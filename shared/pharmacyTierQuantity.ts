/** Shared tier ↔ base-unit math for pharmacy (used by server dispensing + client UI). */

export type MedicineType = 'Pills' | 'Effervescent' | 'Syrup';

export type KindLike = {
  medicineType: MedicineType;
  pillsPerStrip?: number | null;
  stripsPerBox?: number | null;
  sachetsPerBox?: number | null;
};

/** Human-readable stock / dispense unit for kind quantity (base units). */
export function baseUnitLabel(type: MedicineType): 'pills' | 'sachets' | 'bottles' {
  switch (type) {
    case 'Pills':
      return 'pills';
    case 'Effervescent':
      return 'sachets';
    case 'Syrup':
      return 'bottles';
  }
}

export type DispenseTierOption = { value: string; label: string };

export function dispenseTierOptions(type: MedicineType): DispenseTierOption[] {
  switch (type) {
    case 'Pills':
      return [
        { value: 'box', label: 'Box' },
        { value: 'strip', label: 'Strip' },
        { value: 'pill', label: 'Pill' },
      ];
    case 'Effervescent':
      return [
        { value: 'box', label: 'Box' },
        { value: 'sachet', label: 'Sachet' },
      ];
    case 'Syrup':
      return [{ value: 'bottle', label: 'Bottle' }];
  }
}

export function defaultDispenseTier(type: MedicineType): string {
  switch (type) {
    case 'Pills':
      return 'pill';
    case 'Effervescent':
      return 'sachet';
    case 'Syrup':
      return 'bottle';
  }
}

export function isDispenseTierValid(type: MedicineType, tier: string): boolean {
  return dispenseTierOptions(type).some((o) => o.value === tier);
}

export type ToBaseQuantityResult =
  | { ok: true; base: number }
  | { ok: false; error: string };

export function toBaseQuantity(kind: KindLike, tier: string, amount: number): ToBaseQuantityResult {
  if (!Number.isFinite(amount)) {
    return { ok: false, error: 'Invalid amount' };
  }
  if (!Number.isInteger(amount) || amount < 0) {
    return { ok: false, error: 'Amount must be a non-negative integer' };
  }
  const t = kind.medicineType;
  if (t === 'Syrup') {
    if (tier !== 'bottle') {
      return { ok: false, error: 'Invalid unit for syrup' };
    }
    return { ok: true, base: amount };
  }
  if (t === 'Pills') {
    const pps = kind.pillsPerStrip;
    const spb = kind.stripsPerBox;
    if (tier === 'pill') {
      return { ok: true, base: amount };
    }
    if (tier === 'strip') {
      if (typeof pps !== 'number' || !Number.isInteger(pps) || pps <= 0) {
        return { ok: false, error: 'Pills per strip is missing or invalid' };
      }
      return { ok: true, base: amount * pps };
    }
    if (tier === 'box') {
      if (typeof pps !== 'number' || !Number.isInteger(pps) || pps <= 0) {
        return { ok: false, error: 'Pills per strip is missing or invalid' };
      }
      if (typeof spb !== 'number' || !Number.isInteger(spb) || spb <= 0) {
        return { ok: false, error: 'Strips per box is missing or invalid' };
      }
      return { ok: true, base: amount * spb * pps };
    }
    return { ok: false, error: 'Invalid unit for pills' };
  }
  if (t === 'Effervescent') {
    const spb = kind.sachetsPerBox;
    if (tier === 'sachet') {
      return { ok: true, base: amount };
    }
    if (tier === 'box') {
      if (typeof spb !== 'number' || !Number.isInteger(spb) || spb <= 0) {
        return { ok: false, error: 'Sachets per box is missing or invalid' };
      }
      return { ok: true, base: amount * spb };
    }
    return { ok: false, error: 'Invalid unit for effervescent' };
  }
  return { ok: false, error: 'Unknown medicine type' };
}

export function parseTierAmountInput(raw: string): number | null {
  const t = raw.trim();
  if (t === '') return null;
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

export function convertBaseQuantityToTier(
  kind: KindLike,
  tier: string,
  baseQuantity: number,
): ToBaseQuantityResult {
  if (!Number.isFinite(baseQuantity)) {
    return { ok: false, error: 'Invalid base quantity' };
  }
  const t = kind.medicineType;
  if (t === 'Syrup') {
    if (tier !== 'bottle') return { ok: false, error: 'Invalid unit for syrup' };
    return { ok: true, base: baseQuantity };
  }
  if (t === 'Pills') {
    if (tier === 'pill') return { ok: true, base: baseQuantity };
    const pps = kind.pillsPerStrip;
    if (typeof pps !== 'number' || !Number.isInteger(pps) || pps <= 0) {
      return { ok: false, error: 'Pills per strip is missing or invalid' };
    }
    if (tier === 'strip') return { ok: true, base: baseQuantity / pps };
    const spb = kind.stripsPerBox;
    if (typeof spb !== 'number' || !Number.isInteger(spb) || spb <= 0) {
      return { ok: false, error: 'Strips per box is missing or invalid' };
    }
    if (tier === 'box') return { ok: true, base: baseQuantity / (pps * spb) };
    return { ok: false, error: 'Invalid unit for pills' };
  }
  if (tier === 'sachet') return { ok: true, base: baseQuantity };
  const spb = kind.sachetsPerBox;
  if (typeof spb !== 'number' || !Number.isInteger(spb) || spb <= 0) {
    return { ok: false, error: 'Sachets per box is missing or invalid' };
  }
  if (tier === 'box') return { ok: true, base: baseQuantity / spb };
  return { ok: false, error: 'Invalid unit for effervescent' };
}

export function formatBaseQuantityWithModules(kind: KindLike, baseQuantity: number): string {
  if (!Number.isFinite(baseQuantity) || baseQuantity < 0) {
    return `0 ${baseUnitLabel(kind.medicineType)}`;
  }
  const qty = Math.floor(baseQuantity);
  if (kind.medicineType === 'Syrup') {
    return `${qty} bottle${qty === 1 ? '' : 's'}`;
  }
  if (kind.medicineType === 'Effervescent') {
    const spb = kind.sachetsPerBox;
    if (typeof spb !== 'number' || !Number.isInteger(spb) || spb <= 0) {
      return `${qty} sachet${qty === 1 ? '' : 's'}`;
    }
    const boxes = Math.floor(qty / spb);
    const sachets = qty % spb;
    const parts: string[] = [];
    if (boxes > 0) parts.push(`${boxes} box${boxes === 1 ? '' : 'es'}`);
    if (sachets > 0 || parts.length === 0) parts.push(`${sachets} sachet${sachets === 1 ? '' : 's'}`);
    return parts.join(' ');
  }
  const pps = kind.pillsPerStrip;
  const spb = kind.stripsPerBox;
  if (
    typeof pps !== 'number' ||
    !Number.isInteger(pps) ||
    pps <= 0 ||
    typeof spb !== 'number' ||
    !Number.isInteger(spb) ||
    spb <= 0
  ) {
    return `${qty} pill${qty === 1 ? '' : 's'}`;
  }
  const pillsPerBox = pps * spb;
  const boxes = Math.floor(qty / pillsPerBox);
  const remAfterBoxes = qty % pillsPerBox;
  const strips = Math.floor(remAfterBoxes / pps);
  const pills = remAfterBoxes % pps;
  const parts: string[] = [];
  if (boxes > 0) parts.push(`${boxes} box${boxes === 1 ? '' : 'es'}`);
  if (strips > 0) parts.push(`${strips} strip${strips === 1 ? '' : 's'}`);
  if (pills > 0 || parts.length === 0) parts.push(`${pills} pill${pills === 1 ? '' : 's'}`);
  return parts.join(' ');
}

/** Sum tier parts to base units (e.g. dispensing line payloads). */
export function sumTierPartsToBase(
  kind: KindLike,
  parts: Array<{ dispenseTier: string; tierAmount: unknown }>,
): ToBaseQuantityResult {
  if (!Array.isArray(parts) || parts.length === 0) {
    return { ok: true, base: 0 };
  }
  let total = 0;
  for (const part of parts) {
    let tier = String(part.dispenseTier ?? '');
    const rawAmt = part.tierAmount;
    const amt =
      typeof rawAmt === 'number' && Number.isInteger(rawAmt) && rawAmt >= 0
        ? rawAmt
        : typeof rawAmt === 'string' && /^\d+$/.test(rawAmt.trim())
          ? Number.parseInt(rawAmt.trim(), 10)
          : NaN;
    if (!Number.isFinite(amt) || !Number.isInteger(amt) || amt < 0) {
      return { ok: false, error: 'Invalid tier amount in remainingQuantityParts' };
    }
    if (!isDispenseTierValid(kind.medicineType, tier)) {
      tier = defaultDispenseTier(kind.medicineType);
    }
    const conv = toBaseQuantity(kind, tier, amt);
    if (!conv.ok) return conv;
    total += conv.base;
  }
  return { ok: true, base: total };
}
