import type { Kind, Medicine, MedicineType } from "./types/domain";

import {
  baseUnitLabel,
  convertBaseQuantityToTier,
  defaultDispenseTier,
  dispenseTierOptions,
  formatBaseQuantityWithModules,
  isDispenseTierValid,
  parseTierAmountInput,
  sumTierPartsToBase,
  toBaseQuantity,
} from "../../shared/pharmacyTierQuantity";

export type {
  MedicineType,
  KindLike,
  DispenseTierOption,
  ToBaseQuantityResult,
} from "../../shared/pharmacyTierQuantity";

export {
  baseUnitLabel,
  dispenseTierOptions,
  defaultDispenseTier,
  isDispenseTierValid,
  toBaseQuantity,
  parseTierAmountInput,
  convertBaseQuantityToTier,
  formatBaseQuantityWithModules,
  sumTierPartsToBase,
};

export function medicineTypeForKindInMedicines(
  medicines: Medicine[],
  kindId: string,
): MedicineType | undefined {
  for (const m of medicines) {
    const k = m.kinds?.find((x) => x._id === kindId);
    if (k) return k.medicineType;
  }
  return undefined;
}

export function findKindInMedicines(medicines: Medicine[], kindId: string): Kind | undefined {
  for (const m of medicines) {
    const k = m.kinds?.find((x) => x._id === kindId);
    if (k) return k;
  }
  return undefined;
}

/** Label for inventory forms, e.g. "Stock (pills)". */
export function stockQuantityShortLabel(type: MedicineType): string {
  return `Stock (${baseUnitLabel(type)})`;
}

export function assertWholeDispenseBaseAmount(base: number): boolean {
  return Number.isFinite(base) && Number.isInteger(base) && base > 0;
}
