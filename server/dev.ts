import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { createApp, getCorsOrigin, logger } from './app.js';
import { setDashboardIo } from './realtime.js';
import { initDb } from './db/sequelize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

async function main() {
  await initDb();

  const app = createApp();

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
      logger.error(err);
      res.status(500).end(err.message);
    }
  });

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST ?? '0.0.0.0';
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: getCorsOrigin(), credentials: true },
  });
  setDashboardIo(io);

  httpServer.listen(port, host, () => {
    logger.info(
      `Bedaya dev: http://localhost:${port} (API at /api/v1, Socket.IO) — listening on ${host}`,
    );
  });
}

main().catch((err) => {
  logger.fatal(err);
  process.exit(1);
});
