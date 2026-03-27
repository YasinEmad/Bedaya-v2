import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LOG_LEVEL = 'silent';

import { createApp } from '../../server/app.js';

let tmpDir: string;
let token: string;

const bootstrapUser = {
  email: 'admin@test.com',
  password: 'pass123',
  displayName: 'Admin',
  clinicRoles: ['internal-medicine'],
};

const validPatient = {
  patientCode: 'P-001',
  houseNumber: 'H12',
  patientName: 'John Doe',
  sex: 'male',
  mobileNumber: '01234567890',
  age: 30,
};

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bedaya-patients-'));
  process.env.BEDAYA_DATA_DIR = tmpDir;
  const a = createApp();
  const res = await request(a).post('/api/v1/auth/bootstrap').send(bootstrapUser);
  token = res.body.data.accessToken;
});

afterEach(() => {
  delete process.env.BEDAYA_DATA_DIR;
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
});

describe('Adult Patients API', () => {
  it('POST /patients/adults creates a patient', async () => {
    const a = createApp();
    const res = await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    expect(res.status).toBe(201);
    expect(res.body.data.patientCode).toBe('P-001');
    expect(res.body.data._id).toBeTruthy();
  });

  it('POST /patients/adults returns 400 on missing required fields', async () => {
    const a = createApp();
    const res = await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send({ patientName: 'NoCode' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /patients/adults returns 409 on duplicate patient code', async () => {
    const a = createApp();
    await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    expect(res.status).toBe(409);
  });

  it('GET /patients/adults lists patients', async () => {
    const a = createApp();
    await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(a)
      .get('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBe(1);
  });

  it('GET /patients/adults/:patientId gets a patient by code', async () => {
    const a = createApp();
    await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(a)
      .get('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.patientName).toBe('John Doe');
  });

  it('GET /patients/adults/:patientId returns 404 for missing patient', async () => {
    const res = await request(createApp())
      .get('/api/v1/patients/adults/NONEXISTENT')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('PUT /patients/adults/:patientId updates a patient', async () => {
    const a = createApp();
    await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(a)
      .put('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPatient, patientName: 'Jane Doe' });
    expect(res.status).toBe(200);
    expect(res.body.data.patientName).toBe('Jane Doe');
  });

  it('DELETE /patients/adults/:patientId deletes a patient', async () => {
    const a = createApp();
    await request(a)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const del = await request(a)
      .delete('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);

    const check = await request(a)
      .get('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`);
    expect(check.status).toBe(404);
  });

  it('requires authentication', async () => {
    const res = await request(createApp()).get('/api/v1/patients/adults');
    expect(res.status).toBe(401);
  });
});
