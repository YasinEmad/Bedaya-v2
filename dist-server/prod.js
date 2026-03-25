import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { createV1Router } from './routes/v1.js';
import { setDashboardIo } from './realtime.js';
import compression from 'compression';
import cookieParser from 'cookie-parser';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(compression({
    level: 6, // balanced (size vs CPU)
}));
app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'OK' }, message: 'OK' });
});
app.use('/api/v1', createV1Router());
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
    cors: { origin: true },
});
setDashboardIo(io);
httpServer.listen(port, host, () => {
    console.log(`Bedaya: http://localhost:${port} (Socket.IO) — listening on ${host}`);
});
