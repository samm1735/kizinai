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

const SPOON_UNIT_REGEX =
  /\b(?:cuill[eè]res?\s+[àa]\s+(?:soupe|caf[ée]|th[ée])|cuill[eè]res?|c\.\s*[àa]\s*[sc]\.?|cas|cac|kuy[eè](?:\s+a\s+soup)?|kiy[eè](?:\s+a\s+soup)?|tbsp\.?|tsp\.?)\b/i;

const LIQUID_OR_GRATED_EXCEPTION_REGEX =
  /\b(?:fondu[es]?|rape[es]?|sos|sauce|krem|creme|poud|poudre|pat|pate|lwil|huile|sik|sucre|sel|be|beurre|manba)\b/i;

const SOLID_CHEESE_WORDS = [
  "mozzarella",
  "cheddar",
  "fromage",
  "fwomaj",
  "gouda",
  "parmesan",
];

const SOLID_MEAT_FISH_WORDS = [
  "poul",
  "poulet",
  "pwason",
  "poisson",
  "vyann",
  "viande",
  "aran",
  "hareng",
  "sosis",
  "saucisse",
  "saucisses",
  "kribich",
  "crevette",
  "crevettes",
  "jambon",
  "janbon",
  "bef",
  "boeuf",
  "porc",
  "pok",
];

const SOLID_BREAD_WORDS = ["pen", "pain", "kasav", "cassave"];

const SOLID_PRODUCE_EGG_WORDS = [
  "bannann",
  "banane",
  "bananes",
  "fig",
  "patat",
  "patate",
  "patates",
  "ze",
  "oeuf",
  "oeufs",
  "tomat",
  "tomate",
  "tomates",
  "zonyon",
  "oignon",
  "oignons",
  "zaboka",
  "avocat",
  "avocats",
  "kawot",
  "carotte",
  "carottes",
  "berejen",
  "aubergine",
  "aubergines",
  "militon",
  "mirliton",
  "chou",
  "piman",
  "poivron",
  "poivrons",
];

function normalizeForSanitizer(value: string): string {
  return value
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAnyWord(normText: string, words: string[]): boolean {
  for (const w of words) {
    if (new RegExp(`(?:^|\\s)${w}(?:\\s|$)`).test(normText)) {
      return true;
    }
  }
  return false;
}

function parseLeadingQuantity(line: string): number {
  const match = line.trim().match(/^(\d+(?:[.,]\d+)?)/);
  if (!match) return 1;
  const num = Number(match[1].replace(",", "."));
  return Number.isFinite(num) && num > 0 ? num : 1;
}

function localizeSolidUnit(
  rawUnit: string,
  locale: SupportedLocale,
  isPlural: boolean,
): string | null {
  const norm = normalizeForSanitizer(rawUnit);
  if (!norm || SPOON_UNIT_REGEX.test(rawUnit)) return null;

  if (norm === "inite" || norm === "unite" || norm === "unites") {
    return locale === "fr" ? (isPlural ? "unités" : "unité") : "inite";
  }
  if (norm === "tranch" || norm === "tranche" || norm === "tranches") {
    return locale === "fr" ? (isPlural ? "tranches" : "tranche") : "tranch";
  }
  if (norm === "moso" || norm === "morceau" || norm === "morceaux") {
    return locale === "fr" ? (isPlural ? "morceaux" : "morceau") : "mòso";
  }
  if (norm === "posyon" || norm === "portion" || norm === "portions") {
    return locale === "fr" ? (isPlural ? "portions" : "portion") : "pòsyon";
  }
  if (norm === "pake" || norm === "paquet" || norm === "paquets") {
    return locale === "fr" ? (isPlural ? "paquets" : "paquet") : "pakè";
  }
  if (norm === "liv" || norm === "livre" || norm === "livres" || norm === "lb") {
    return locale === "fr" ? (isPlural ? "livres" : "livre") : "liv";
  }
  if (norm === "boule" || norm === "boules" || norm === "boul") {
    return locale === "fr" ? (isPlural ? "boules" : "boule") : "boul";
  }
  return rawUnit.trim();
}

/**
 * Deterministic post-AI culinary unit sanity guard:
 * Prevents solid foods (cheeses, meats, fish, plantains, eggs, bread, whole produce)
 * from being measured in spoons (cuillères / c. à s. / kuyè) unless explicitly
 * grated, melted, or in a sauce. Prefers the user's stored pantry unit when available.
 */
export function sanitizeAIIngredientLine(
  line: string,
  locale: SupportedLocale,
  pantryItems?: Array<{ name: string; unit: string }>,
): string {
  if (!line || !SPOON_UNIT_REGEX.test(line)) {
    return line;
  }

  const normLine = normalizeForSanitizer(line);
  if (!normLine || LIQUID_OR_GRATED_EXCEPTION_REGEX.test(normLine)) {
    return line;
  }

  const isCheese = hasAnyWord(normLine, SOLID_CHEESE_WORDS);
  const isMeatFish = hasAnyWord(normLine, SOLID_MEAT_FISH_WORDS);
  const isBread = hasAnyWord(normLine, SOLID_BREAD_WORDS);
  const isProduceEgg = hasAnyWord(normLine, SOLID_PRODUCE_EGG_WORDS);

  let matchedPantryUnit: string | null = null;
  const qty = parseLeadingQuantity(line);
  const isPlural = qty > 1;

  if (pantryItems && pantryItems.length > 0) {
    const sortedPantry = [...pantryItems].sort(
      (a, b) => b.name.length - a.name.length,
    );
    for (const item of sortedPantry) {
      const normName = normalizeForSanitizer(item.name);
      if (
        normName.length >= 2 &&
        new RegExp(`(?:^|\\s)${normName}[sx]?(?:\\s|$)`).test(normLine)
      ) {
        matchedPantryUnit = localizeSolidUnit(item.unit, locale, isPlural);
        if (matchedPantryUnit) break;
      }
    }
  }

  if (!isCheese && !isMeatFish && !isBread && !isProduceEgg && !matchedPantryUnit) {
    return line;
  }

  let replacementUnit = matchedPantryUnit;
  if (!replacementUnit) {
    if (isCheese || isBread) {
      replacementUnit =
        locale === "fr" ? (isPlural ? "tranches" : "tranche") : "tranch";
    } else if (isMeatFish) {
      replacementUnit =
        locale === "fr" ? (isPlural ? "morceaux" : "morceau") : "pòsyon";
    } else {
      replacementUnit =
        locale === "fr" ? (isPlural ? "unités" : "unité") : "inite";
    }
  }

  return line
    .replace(SPOON_UNIT_REGEX, replacementUnit)
    .replace(/\s+/g, " ")
    .trim();
}
