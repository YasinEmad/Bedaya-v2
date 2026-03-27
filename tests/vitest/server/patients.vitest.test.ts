import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../server/app.js';
import { setupTempDataDir } from './helpers.js';

setupTempDataDir('bedaya-patients-vitest-');

describe('Adult Patients API (Node/Vitest)', () => {
  let token = '';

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
    const app = createApp();
    const res = await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    token = res.body.data.accessToken;
  });

  it('POST /patients/adults creates a patient', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    expect(res.status).toBe(201);
    expect(res.body.data.patientCode).toBe('P-001');
  });

  it('POST /patients/adults returns 409 on duplicate patient code', async () => {
    const app = createApp();
    await request(app)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(app)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    expect(res.status).toBe(409);
  });

  it('PUT /patients/adults updates a patient', async () => {
    const app = createApp();
    await request(app)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const res = await request(app)
      .put('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validPatient, patientName: 'Jane Doe' });
    expect(res.status).toBe(200);
    expect(res.body.data.patientName).toBe('Jane Doe');
  });

  it('DELETE /patients/adults deletes a patient', async () => {
    const app = createApp();
    await request(app)
      .post('/api/v1/patients/adults')
      .set('Authorization', `Bearer ${token}`)
      .send(validPatient);
    const del = await request(app)
      .delete('/api/v1/patients/adults/P-001')
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);
  });
});
