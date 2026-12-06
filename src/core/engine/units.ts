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

export const FLEXIBLE_STAPLE_IDS = new Set([
  "salt",
  "sugar",
  "oil",
  "garlic",
]);

export const WHOLE_PRODUCE_IDS = new Set([
  "onion",
  "tomato",
  "plantain",
  "fig",
  "avocado",
  "lime",
  "bell_pepper",
  "eggplant",
  "chayote",
  "carrot",
  "sweet_potato",
  "eggs",
  "sausage",
  "bread",
]);

export function isFlexibleStaple(ingredientId?: string): boolean {
  return Boolean(ingredientId && FLEXIBLE_STAPLE_IDS.has(ingredientId));
}

export function isWholeProduceItem(
  unit: string,
  ingredientId?: string,
): boolean {
  if (ingredientId && WHOLE_PRODUCE_IDS.has(ingredientId)) {
    return true;
  }
  return normalizeUnitKey(unit) === "inite";
}

export function isLiquidGlassUnit(unit: string): boolean {
  const key = normalizeUnitKey(unit);
  return key === "vè" || key === "ve" || key === "verre";
}

export function snapToQuarterFraction(qty: number): string {
  if (!Number.isFinite(qty) || qty <= 0) return "0";

  let whole = Math.floor(qty);
  const frac = qty - whole;
  let fracGlyph = "";

  if (frac < 0.01) {
    fracGlyph = "";
  } else if (frac <= 0.37) {
    fracGlyph = "¼";
  } else if (frac <= 0.62) {
    fracGlyph = "½";
  } else if (frac <= 0.87) {
    fracGlyph = "¾";
  } else {
    whole += 1;
    fracGlyph = "";
  }

  if (whole === 0 && !fracGlyph) {
    return "¼";
  }
  if (whole > 0 && fracGlyph) {
    return `${whole} ${fracGlyph}`;
  }
  if (whole > 0) {
    return String(whole);
  }
  return fracGlyph;
}

export function getPracticalShoppingQuantity(
  qty: number,
  unit: string,
  ingredientId?: string,
): number {
  if (!Number.isFinite(qty) || qty <= 0) return 1;
  if (isWholeProduceItem(unit, ingredientId)) {
    return Math.max(1, Math.ceil(qty));
  }
  return Math.max(0.25, Math.ceil(qty * 4) / 4);
}

/**
 * Formats an ingredient quantity into clean human-readable Haitian market values:
 * - Flexible staples in "shopping" context -> "Selon bezwen" / "Au besoin"
 * - Whole produce & eggs in "shopping" context -> rounded up whole numbers (1, 2, 3...)
 * - Whole produce, marmite grains, liquid glass units, and recipe/pantry quantities
 *   -> snapped cleanly to ¼, ½, ¾, or whole numbers (never ugly decimals like 0.17).
 */
export function formatDisplayQuantity(
  qty: number,
  unit: string,
  ingredientId?: string,
  context: "recipe" | "shopping" | "pantry" = "recipe",
  locale: SupportedLocale = "ht",
): string {
  if (context === "shopping" && isFlexibleStaple(ingredientId)) {
    return locale === "fr" ? "Au besoin" : "Selon bezwen";
  }

  if (context === "shopping" && isWholeProduceItem(unit, ingredientId)) {
    return String(Math.max(1, Math.ceil(qty)));
  }

  if (
    isWholeProduceItem(unit, ingredientId) ||
    isMarmiteUnit(unit) ||
    isLiquidGlassUnit(unit)
  ) {
    return snapToQuarterFraction(qty);
  }

  return snapToQuarterFraction(qty);
}
