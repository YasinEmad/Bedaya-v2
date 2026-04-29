import { Op, type Transaction } from 'sequelize';
import { ClinicVisit } from '../../models/ClinicVisit.js';
import { Dispensing } from '../../models/Dispensing.js';
import { Kind } from '../../models/Kind.js';
import { LabTest } from '../../models/LabTest.js';
import { createStockMovement, parseDispensingLine } from '../pharmacy/service.js';
import { nowIso } from '../../utils/http.js';

async function reverseDispensingAndDestroy(
  row: Dispensing,
  transaction: Transaction,
  opts: {
    createdBy?: string;
    movementReason: string;
    referenceType: string;
  },
): Promise<void> {
  const data = row.data as Record<string, unknown>;
  const parsed = parseDispensingLine(data);
  if (!parsed.kindId || !parsed.medicineId || parsed.quantity <= 0) {
    throw new Error(
      `Cannot remove dispensing ${String(row._id)}: malformed pharmacy row`,
    );
  }

  const kind = await Kind.findByPk(parsed.kindId, { transaction, lock: true });
  if (!kind) {
    throw new Error(`Cannot remove dispensing ${String(row._id)}: kind not found`);
  }

  const ts = nowIso();
  kind.quantity += parsed.quantity;
  kind.updatedAt = ts;
  await kind.save({ transaction });

  await createStockMovement({
    kindId: kind._id,
    medicineId: parsed.medicineId,
    direction: 'IN',
    quantity: parsed.quantity,
    reason: opts.movementReason,
    referenceType: opts.referenceType,
    referenceId: String(row._id),
    createdBy: opts.createdBy,
    transaction,
  });

  await row.destroy({ transaction });
}

export function patientCascadeIdentifiers(row: {
  _id: string;
  patientCode: string;
}): string[] {
  const out = new Set<string>();
  for (const k of [row._id, row.patientCode]) {
    const s = String(k ?? '').trim();
    if (s) out.add(s);
  }
  return [...out];
}

/**
 * Deletes labs, clinic visits, and pharmacy dispensing rows for this patient.
 * Dispensing rows are removed with the same stock reversal logic as DELETE /pharmacy/dispensing/:id.
 */
export async function cascadeDeletePatientRelatedRecords(
  identifiers: string[],
  transaction: Transaction,
  opts?: { dispensingDeletedBy?: string },
): Promise<{ labTests: number; clinicVisits: number; dispensing: number }> {
  if (identifiers.length === 0) {
    return { labTests: 0, clinicVisits: 0, dispensing: 0 };
  }

  const keyClause = {
    [Op.or]: [
      { patientId: { [Op.in]: identifiers } },
      { patientCode: { [Op.in]: identifiers } },
    ],
  };

  const labDestroyed = await LabTest.destroy({ where: keyClause, transaction });
  const clinicDestroyed = await ClinicVisit.destroy({ where: keyClause, transaction });

  const dispensingRows = await Dispensing.findAll({
    where: { patientId: { [Op.in]: identifiers } },
    transaction,
    lock: true,
  });

  let dispensingCount = 0;
  for (const row of dispensingRows) {
    await reverseDispensingAndDestroy(row, transaction, {
      createdBy: opts?.dispensingDeletedBy,
      movementReason: 'patient-delete-dispensing-reversal',
      referenceType: 'patient-delete',
    });
    dispensingCount++;
  }

  return {
    labTests: labDestroyed,
    clinicVisits: clinicDestroyed,
    dispensing: dispensingCount,
  };
}
