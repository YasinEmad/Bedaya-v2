import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LOG_LEVEL = 'silent';

import { createApp } from '../../server/app.js';

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bedaya-auth-'));
  process.env.BEDAYA_DATA_DIR = tmpDir;
});

afterEach(() => {
  delete process.env.BEDAYA_DATA_DIR;
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
});

describe('Auth API', () => {
  const bootstrapUser = {
    email: 'admin@test.com',
    password: 'password123',
    displayName: 'Test Admin',
    clinicRoles: ['internal-medicine'],
  };

  it('GET /auth/setup-required returns needsBootstrap=true on empty DB', async () => {
    const res = await request(createApp()).get('/api/v1/auth/setup-required');
    expect(res.status).toBe(200);
    expect(res.body.data.needsBootstrap).toBe(true);
  });

  it('POST /auth/bootstrap creates first admin and returns tokens', async () => {
    const res = await request(createApp()).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe('admin@test.com');
    expect(res.body.data.user.isAdmin).toBe(true);
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('POST /auth/bootstrap fails when users already exist', async () => {
    const a = createApp();
    await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const res = await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('POST /auth/bootstrap returns 400 on missing fields', async () => {
    const res = await request(createApp()).post('/api/v1/auth/bootstrap').send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });

  it('POST /auth/login succeeds with correct credentials', async () => {
    const a = createApp();
    await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const res = await request(a)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe('admin@test.com');
  });

  it('POST /auth/login fails with wrong password', async () => {
    const a = createApp();
    await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const res = await request(a)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('GET /auth/me returns user profile when authenticated', async () => {
    const a = createApp();
    const bootstrap = await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const token = bootstrap.body.data.accessToken;
    const res = await request(a)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('admin@test.com');
  });

  it('GET /auth/me returns 401 without token', async () => {
    const res = await request(createApp()).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });
});
