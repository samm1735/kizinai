import { SupportedLocale } from "../../config/app.config";

export type MarmiteUnit = "ti_mamit" | "doum" | "gwo_mamit";

export const MARMITE_UNIT_OPTIONS: readonly MarmiteUnit[] = [
  "ti_mamit",
  "doum",
  "gwo_mamit",
] as const;

export const DEFAULT_DOUM_IN_TI_MAMIT = 2.5;
export const MIN_DOUM_IN_TI_MAMIT = 1.0;
export const MAX_DOUM_IN_TI_MAMIT = 5.0;
export const GWO_MAMIT_IN_TI_MAMIT = 5;

export function clampDoumInTiMamit(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DOUM_IN_TI_MAMIT;
  const clamped = Math.max(
    MIN_DOUM_IN_TI_MAMIT,
    Math.min(MAX_DOUM_IN_TI_MAMIT, value),
  );
  return Math.round(clamped * 10) / 10;
}

export function normalizeUnitKey(unit: string): string {
  const normalized = unit.trim().toLowerCase();
  if (
    normalized === "tas" ||
    normalized === "tasse" ||
    normalized === "ti mamit" ||
    normalized === "ti_mamit" ||
    normalized === "petite marmite"
  ) {
    return "ti_mamit";
  }
  if (normalized === "doum" || normalized === "« doum »") {
    return "doum";
  }
  if (
    normalized === "gwo mamit" ||
    normalized === "gwo_mamit" ||
    normalized === "grande marmite"
  ) {
    return "gwo_mamit";
  }
  return normalized;
}

export function isMarmiteUnit(unit: string): boolean {
  const key = normalizeUnitKey(unit);
  return key === "ti_mamit" || key === "doum" || key === "gwo_mamit";
}

export function areMarmiteUnits(u1: string, u2: string): boolean {
  return isMarmiteUnit(u1) && isMarmiteUnit(u2);
}

export function getMarmiteFactor(
  unit: string,
  doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
): number {
  const key = normalizeUnitKey(unit);
  if (key === "doum") return clampDoumInTiMamit(doumInTiMamit);
  if (key === "gwo_mamit") return GWO_MAMIT_IN_TI_MAMIT;
  return 1;
}

/**
 * Converts a quantity in any Haitian marmite unit (ti_mamit, legacy tas, doum, gwo_mamit)
 * into base `ti_mamit` units. Non-marmite units are returned unchanged.
 */
export function toBaseMarmite(
  qty: number,
  unit: string,
  doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
): number {
  if (!Number.isFinite(qty)) return 0;
  if (!isMarmiteUnit(unit)) return qty;
  return Number((qty * getMarmiteFactor(unit, doumInTiMamit)).toFixed(3));
}

/**
 * Converts a base `ti_mamit` quantity into the requested marmite target unit.
 */
export function fromBaseMarmite(
  baseTiMamit: number,
  targetUnit: string,
  doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
): number {
  if (!Number.isFinite(baseTiMamit)) return 0;
  if (!isMarmiteUnit(targetUnit)) return Number(baseTiMamit.toFixed(2));
  const factor = getMarmiteFactor(targetUnit, doumInTiMamit);
  return Number((baseTiMamit / factor).toFixed(2));
}

/**
 * Converts a quantity from `fromUnit` to `toUnit` if both are marmite units;
 * otherwise returns `qty` unchanged.
 */
export function convertMarmiteQuantity(
  qty: number,
  fromUnit: string,
  toUnit: string,
  doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
): number {
  if (!areMarmiteUnits(fromUnit, toUnit)) {
    return Number(qty.toFixed(2));
  }
  const base = toBaseMarmite(qty, fromUnit, doumInTiMamit);
  return fromBaseMarmite(base, toUnit, doumInTiMamit);
}

/**
 * In French UI, `« doum »` is styled in italics to indicate an authentic
 * untranslated Haitian Creole market measurement.
 */
export function isItalicUnit(unit: string, locale: SupportedLocale): boolean {
  return locale === "fr" && normalizeUnitKey(unit) === "doum";
}

export function formatQuantity(qty: number, locale: SupportedLocale): string {
  const rounded = Number(qty.toFixed(2));
  const text = String(rounded);
  return locale === "fr" ? text.replace(".", ",") : text;
}
