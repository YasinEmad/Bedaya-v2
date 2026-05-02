import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../server/app.js';
import { setupTestDb } from './helpers.js';

setupTestDb();

describe('Pharmacy Stock Ledger API (Node/Vitest)', () => {
  let token = '';
  let kindId = '';
  let medicineId = '';
  let dispensingId = '';

  const bootstrapUser = {
    email: 'pharmacy-admin@test.com',
    password: 'pass123',
    displayName: 'Pharmacy Admin',
    clinicRoles: ['internal-medicine'],
  };

  beforeEach(async () => {
    const app = createApp();
    const auth = await request(app).post('/api/v1/auth/bootstrap').send(bootstrapUser);
    token = auth.body.data.accessToken;

    const createMedicine = await request(app)
      .post('/api/v1/pharmacy/medicines')
      .set('Authorization', `Bearer ${token}`)
      .send({
        barcode: `BC-${Date.now()}`,
        name: 'Paracetamol',
        kinds: [
          {
            kindName: 'Tablet 500mg',
            medicineType: 'Pills',
            quantity: 10,
            pillsPerStrip: 10,
            stripsPerBox: 10,
          },
        ],
      });
    medicineId = createMedicine.body.data._id;
    kindId = createMedicine.body.data.kinds[0]._id;
  });

  it('records IN movement and updates cached quantity', async () => {
    const app = createApp();
    const movement = await request(app)
      .post('/api/v1/pharmacy/stock/movements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        kindId,
        medicineId,
        direction: 'IN',
        quantity: 5,
        reason: 'restock',
      });
    expect(movement.status).toBe(201);
    expect(movement.body.data.kind.quantity).toBe(15);

    const balance = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balance.status).toBe(200);
    expect(balance.body.data.ledgerBalance).toBe(5);
    expect(balance.body.data.cachedQuantity).toBe(15);
  });

  it('creates OUT movement on dispense, supports edit and delete with reversals', async () => {
    const app = createApp();
    const stockIn = await request(app)
      .post('/api/v1/pharmacy/stock/movements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        kindId,
        medicineId,
        direction: 'IN',
        quantity: 5,
        reason: 'restock',
      });
    expect(stockIn.status).toBe(201);

    const dispense = await request(app)
      .post('/api/v1/pharmacy/dispensing')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId: 'patient-1',
        patientName: 'Test Patient',
        lines: [{ kindId, quantity: 3, notes: 'first dispense' }],
      });
    expect(dispense.status).toBe(201);
    expect(dispense.body.data).toHaveLength(1);
    dispensingId = dispense.body.data[0]._id;

    const balanceAfterDispense = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balanceAfterDispense.body.data.cachedQuantity).toBe(12);
    expect(balanceAfterDispense.body.data.ledgerBalance).toBe(2);

    const edit = await request(app)
      .put(`/api/v1/pharmacy/dispensing/${dispensingId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 5, notes: 'edited' });
    expect(edit.status).toBe(200);
    expect(edit.body.data.quantity).toBe(5);

    const balanceAfterEdit = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balanceAfterEdit.body.data.cachedQuantity).toBe(10);
    expect(balanceAfterEdit.body.data.ledgerBalance).toBe(0);

    const del = await request(app)
      .delete(`/api/v1/pharmacy/dispensing/${dispensingId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);

    const balanceAfterDelete = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balanceAfterDelete.body.data.cachedQuantity).toBe(15);
    expect(balanceAfterDelete.body.data.ledgerBalance).toBe(5);
  });

  it('remaining later does not reduce cached quantity', async () => {
    const app = createApp();
    const dispense = await request(app)
      .post('/api/v1/pharmacy/dispensing')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId: 'patient-1',
        patientName: 'Test Patient',
        lines: [
          {
            kindId,
            quantity: 2,
            remainingQuantityParts: [{ dispenseTier: 'pill', tierAmount: 50 }],
            notes: 'partial now',
          },
        ],
      });
    expect(dispense.status).toBe(201);
    expect(dispense.body.data[0].quantity).toBe(2);
    expect(dispense.body.data[0].remainingQuantity).toBe(50);

    const balance = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balance.body.data.cachedQuantity).toBe(8);
  });

  it('dispensing with quantity zero and remaining creates no OUT movement', async () => {
    const app = createApp();
    const dispense = await request(app)
      .post('/api/v1/pharmacy/dispensing')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId: 'patient-2',
        patientName: 'Later Patient',
        lines: [
          {
            kindId,
            quantity: 0,
            remainingQuantityParts: [{ dispenseTier: 'pill', tierAmount: 3 }],
          },
        ],
      });
    expect(dispense.status).toBe(201);
    expect(dispense.body.data[0].quantity).toBe(0);
    expect(dispense.body.data[0].remainingQuantity).toBe(3);
    expect(dispense.body.data[0].stockMovementId).toBeUndefined();

    const balance = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(balance.body.data.cachedQuantity).toBe(10);
    expect(balance.body.data.movementCount).toBe(0);
  });

  it('PUT updates remaining without changing stock when quantity unchanged', async () => {
    const app = createApp();
    const dispense = await request(app)
      .post('/api/v1/pharmacy/dispensing')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId: 'patient-1',
        patientName: 'Test Patient',
        lines: [
          {
            kindId,
            quantity: 4,
            remainingQuantityParts: [{ dispenseTier: 'pill', tierAmount: 5 }],
          },
        ],
      });
    expect(dispense.status).toBe(201);
    const id = dispense.body.data[0]._id;

    const midBal = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(midBal.body.data.cachedQuantity).toBe(6);

    const edit = await request(app)
      .put(`/api/v1/pharmacy/dispensing/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        quantity: 4,
        remainingQuantityParts: [{ dispenseTier: 'pill', tierAmount: 20 }],
      });
    expect(edit.status).toBe(200);
    expect(edit.body.data.quantity).toBe(4);
    expect(edit.body.data.remainingQuantity).toBe(20);

    const after = await request(app)
      .get(`/api/v1/pharmacy/kinds/${kindId}/balance`)
      .set('Authorization', `Bearer ${token}`);
    expect(after.body.data.cachedQuantity).toBe(6);
  });

  it('blocks deprecated direct quantity endpoint', async () => {
    const app = createApp();
    const res = await request(app)
      .put(`/api/v1/pharmacy/kinds/${kindId}/quantity`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 999 });
    expect(res.status).toBe(410);
  });
});
