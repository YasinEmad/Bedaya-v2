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

export type RemainingQuantityPart = { dispenseTier: string; tierAmount: number };

export function parseDispensingLine(data: Record<string, unknown>) {
  const rq = Number(data.remainingQuantity ?? 0);
  const rawParts = data.remainingQuantityParts;
  let remainingQuantityParts: RemainingQuantityPart[] = [];
  if (Array.isArray(rawParts)) {
    remainingQuantityParts = rawParts
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .map((rec) => {
        const n = Number(rec.tierAmount ?? 0);
        const tierAmount =
          Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
        return {
          dispenseTier: String(rec.dispenseTier ?? ''),
          tierAmount,
        };
      });
  }
  return {
    kindId: String(data.kindId || ''),
    medicineId: String(data.medicineId || ''),
    quantity: Number(data.quantity ?? 0),
    remainingQuantity: Number.isFinite(rq) && rq >= 0 ? Math.floor(rq) : 0,
    remainingQuantityParts,
    notes: data.notes,
  };
}
