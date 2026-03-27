import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../server/app.js';
import { setupTempDataDir } from './helpers.js';

setupTempDataDir('bedaya-auth-vitest-');

describe('Auth API (Node/Vitest)', () => {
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
    const app = createApp();
    await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const res = await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('POST /auth/login succeeds with correct credentials', async () => {
    const app = createApp();
    await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
  });

  it('GET /auth/me returns user profile when authenticated', async () => {
    const app = createApp();
    const bootstrap = await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    const token = bootstrap.body.data.accessToken;
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('admin@test.com');
  });
});
