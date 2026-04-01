import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { createApp, getCorsOrigin, logger } from './app.js';
import { setDashboardIo } from './realtime.js';
import { initDb } from './db/sequelize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');

async function main() {
  await initDb();

  const app = createApp();

  app.use(express.static(dist));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ success: false, message: 'Not found' });
      return;
    }
    res.sendFile(path.join(dist, 'index.html'));
  });

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST ?? '0.0.0.0';
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: getCorsOrigin(), credentials: true },
  });
  setDashboardIo(io);

  httpServer.listen(port, host, () => {
    logger.info(`Bedaya: http://localhost:${port} (Socket.IO) — listening on ${host}`);
  });
}

main().catch((err) => {
  logger.fatal(err);
  process.exit(1);
});
