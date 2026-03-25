import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { createV1Router } from './routes/v1.js';
import { setDashboardIo } from './realtime.js';
import compression from 'compression';
import cookieParser from 'cookie-parser';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

async function main() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());
  app.use(
    compression({
      level: 6, // balanced (size vs CPU)
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'OK' }, message: 'OK' });
  });
  app.use('/api/v1', createV1Router());

  const vite = await createViteServer({
    root,
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  app.use(async (req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    try {
      const url = req.originalUrl;
      let template = fs.readFileSync(path.join(root, 'index.html'), 'utf-8');
      template = await vite.transformIndexHtml(url, template);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error(String(e));
      vite.ssrFixStacktrace(err);
      console.error(err);
      res.status(500).end(err.message);
    }
  });

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST ?? '0.0.0.0';
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true },
  });
  setDashboardIo(io);

  httpServer.listen(port, host, () => {
    console.log(
      `Bedaya dev: http://localhost:${port} (embedded API at /api/v1, Socket.IO) — listening on ${host}`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
