import { randomUUID } from 'node:crypto';
import type { Transaction } from 'sequelize';
import { nowIso } from '../../utils/http.js';
import { StockMovement } from './model.js';

export function signedMovementQuantity(direction: string, quantity: number): number {
  if (direction === 'OUT') return -Math.abs(quantity);
  return Math.abs(quantity);
}

export function isThresholdActive(threshold: number | null | undefined): threshold is number {
  return typeof threshold === 'number' && Number.isFinite(threshold) && threshold >= 0;
}

export async function createStockMovement(params: {
  kindId: string;
  medicineId: string;
  direction: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  createdBy?: string;
  transaction?: Transaction;
}) {
  const ts = nowIso();
  return StockMovement.create(
    {
      _id: randomUUID(),
      kindId: params.kindId,
      medicineId: params.medicineId,
      direction: params.direction,
      quantity: Math.abs(params.quantity),
      reason: params.reason,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
      createdBy: params.createdBy ?? null,
      createdAt: ts,
    },
    { transaction: params.transaction },
  );
}

export function parseDispensingLine(data: Record<string, unknown>) {
  return {
    kindId: String(data.kindId || ''),
    medicineId: String(data.medicineId || ''),
    quantity: Number(data.quantity ?? 0),
    notes: data.notes,
  };
}
