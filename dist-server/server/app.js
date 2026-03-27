import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { randomUUID } from 'node:crypto';
import { createV1Router } from './routes/v1.js';
const isProduction = process.env.NODE_ENV === 'production';
const isRateLimitDisabled = ['1', 'true', 'yes', 'on'].includes((process.env.DISABLE_RATE_LIMIT ?? '').toLowerCase());
export const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    transport: isProduction
        ? undefined
        : {
            target: 'pino-pretty',
            options: {
                colorize: true,
                translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
                ignore: 'pid,hostname,req,res,responseTime',
                singleLine: true,
            },
        },
});
function parseCorsOrigin() {
    const raw = process.env.CORS_ORIGIN;
    if (!raw) {
        if (process.env.NODE_ENV === 'production') {
            logger.warn('CORS_ORIGIN not set in production — defaulting to same-origin only');
            return false;
        }
        return true;
    }
    const origins = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return origins.length === 1 ? origins[0] : origins;
}
export function getCorsOrigin() {
    return parseCorsOrigin();
}
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later' },
});
export function createApp() {
    const app = express();
    if (process.env.NODE_ENV === 'production') {
        app.set('trust proxy', 1);
    }
    app.use(cors({ origin: parseCorsOrigin(), credentials: true }));
    app.use(pinoHttp({
        logger,
        genReqId: (req) => req.headers['x-request-id'] || randomUUID(),
        customSuccessMessage: (req, res, responseTime) => `${req.method} ${req.originalUrl ?? req.url} ${res.statusCode} (${responseTime}ms)`,
        customErrorMessage: (req, _res, err, responseTime) => `${req.method} ${req.originalUrl ?? req.url} ${err.message} (${responseTime}ms)`,
    }));
    app.use(express.json({ limit: '10mb' }));
    app.use(cookieParser());
    app.use(compression({ level: 6 }));
    app.get('/api/health', (_req, res) => {
        res.json({
            success: true,
            data: {
                status: 'OK',
                uptime: process.uptime(),
                memoryMB: Math.round(process.memoryUsage.rss() / 1024 / 1024),
            },
            message: 'OK',
        });
    });
    if (isRateLimitDisabled) {
        logger.warn('Rate limiting is disabled via DISABLE_RATE_LIMIT');
    }
    else {
        app.use('/api/v1/auth/login', authLimiter);
        app.use('/api/v1/auth/refresh', authLimiter);
        app.use('/api/v1/auth/bootstrap', authLimiter);
    }
    app.use('/api/v1', createV1Router());
    return app;
}
