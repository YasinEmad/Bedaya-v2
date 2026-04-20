import { describe, expect, it } from "vitest";
import {
  assertWholeDispenseBaseAmount,
  baseUnitLabel,
  defaultDispenseTier,
  dispenseTierOptions,
  isDispenseTierValid,
  parseTierAmountInput,
  toBaseQuantity,
} from "../../../src/lib/pharmacyUnits.js";

describe("pharmacyUnits", () => {
  it("baseUnitLabel maps types", () => {
    expect(baseUnitLabel("Pills")).toBe("pills");
    expect(baseUnitLabel("Effervescent")).toBe("sachets");
    expect(baseUnitLabel("Syrup")).toBe("bottles");
  });

  it("dispenseTierOptions and defaultDispenseTier", () => {
    expect(dispenseTierOptions("Pills").map((o) => o.value)).toEqual(["box", "strip", "pill"]);
    expect(defaultDispenseTier("Pills")).toBe("pill");
    expect(dispenseTierOptions("Effervescent").map((o) => o.value)).toEqual(["box", "sachet"]);
    expect(defaultDispenseTier("Effervescent")).toBe("sachet");
    expect(dispenseTierOptions("Syrup").map((o) => o.value)).toEqual(["bottle"]);
    expect(defaultDispenseTier("Syrup")).toBe("bottle");
  });

  it("isDispenseTierValid", () => {
    expect(isDispenseTierValid("Pills", "strip")).toBe(true);
    expect(isDispenseTierValid("Pills", "bottle")).toBe(false);
    expect(isDispenseTierValid("Syrup", "bottle")).toBe(true);
  });

  it("toBaseQuantity Pills: pill, strip, box", () => {
    const kind = {
      medicineType: "Pills" as const,
      pillsPerStrip: 10,
      stripsPerBox: 3,
    };
    expect(toBaseQuantity(kind, "pill", 5)).toEqual({ ok: true, base: 5 });
    expect(toBaseQuantity(kind, "strip", 2)).toEqual({ ok: true, base: 20 });
    expect(toBaseQuantity(kind, "box", 1)).toEqual({ ok: true, base: 30 });
  });

  it("toBaseQuantity Effervescent: sachet, box", () => {
    const kind = {
      medicineType: "Effervescent" as const,
      sachetsPerBox: 20,
    };
    expect(toBaseQuantity(kind, "sachet", 4)).toEqual({ ok: true, base: 4 });
    expect(toBaseQuantity(kind, "box", 2)).toEqual({ ok: true, base: 40 });
  });

  it("toBaseQuantity Syrup: bottle", () => {
    const kind = { medicineType: "Syrup" as const };
    expect(toBaseQuantity(kind, "bottle", 3)).toEqual({ ok: true, base: 3 });
    expect(toBaseQuantity(kind, "pill", 1).ok).toBe(false);
  });

  it("toBaseQuantity rejects missing packaging for box/strip", () => {
    const pillsIncomplete = { medicineType: "Pills" as const, pillsPerStrip: 10 };
    expect(toBaseQuantity(pillsIncomplete, "strip", 1).ok).toBe(true);
    expect(toBaseQuantity(pillsIncomplete, "box", 1).ok).toBe(false);

    const effIncomplete = { medicineType: "Effervescent" as const };
    expect(toBaseQuantity(effIncomplete, "box", 1).ok).toBe(false);
  });

  it("parseTierAmountInput and assertWholeDispenseBaseAmount", () => {
    expect(parseTierAmountInput("12")).toBe(12);
    expect(parseTierAmountInput("")).toBe(null);
    expect(parseTierAmountInput("1.5")).toBe(null);
    expect(assertWholeDispenseBaseAmount(10)).toBe(true);
    expect(assertWholeDispenseBaseAmount(0)).toBe(false);
    expect(assertWholeDispenseBaseAmount(1.5)).toBe(false);
  });
});
