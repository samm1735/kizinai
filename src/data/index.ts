import {
  BilingualText,
  Ingredient,
  PantryItem,
  Recipe,
} from "../core/interfaces/types";
import demoSeedRaw from "./demoSeed.json";
import ingredientsRaw from "./ingredients.json";
import recipesRaw from "./recipes.json";
import substitutionsRaw from "./substitutions.json";
import wfpMarketPricesRaw from "./wfpMarketPrices.json";

export interface SubstitutionOption {
  ingredientId: string;
  note: BilingualText;
}

export interface DemoSeedData {
  pantry: Array<Omit<PantryItem, "updatedAt">>;
  dailyBudgetHTG: number;
  samplePrompts: BilingualText;
}

export interface WfpPackDefault {
  packSize: number;
  packPriceHTG: number;
}

export interface WfpDepartmentEntry {
  id: string;
  wfpAdmin1: string;
  label: BilingualText;
  sampleMarkets: string[];
  pricesHTG: Record<string, number>;
  packDefaults?: Record<string, WfpPackDefault>;
}

export interface WfpMarketPricesDataset {
  source: string;
  updatedAt: string;
  coverage: {
    year2026Rows: number;
    year2025Rows: number;
    marketsCount: number;
    departmentsCount: number;
  };
  nationalMedianPricesHTG: Record<string, number>;
  departments: Record<string, WfpDepartmentEntry>;
}

export interface WfpDepartmentOption extends WfpDepartmentEntry {
  key: string;
}

export const INGREDIENTS: Ingredient[] = ingredientsRaw as Ingredient[];
export const RECIPES: Recipe[] = recipesRaw as Recipe[];
export const SUBSTITUTIONS: Record<string, SubstitutionOption[]> =
  substitutionsRaw as Record<string, SubstitutionOption[]>;
export const DEMO_SEED: DemoSeedData = demoSeedRaw as DemoSeedData;
export const WFP_MARKET_DATA: WfpMarketPricesDataset =
  wfpMarketPricesRaw as WfpMarketPricesDataset;

const DEPARTMENT_DISPLAY_ORDER = [
  "West",
  "North",
  "Artibonite",
  "South",
  "South-East",
  "Centre",
  "Grande'Anse",
  "North-East",
  "North-West",
  "Nippes",
];

export const WFP_DEPARTMENTS: WfpDepartmentOption[] = DEPARTMENT_DISPLAY_ORDER
  .filter((key) => key in WFP_MARKET_DATA.departments)
  .map((key) => ({
    key,
    ...WFP_MARKET_DATA.departments[key],
  }));

export function getWfpDepartment(
  departmentKey?: string,
): WfpDepartmentOption {
  const key =
    departmentKey && departmentKey in WFP_MARKET_DATA.departments
      ? departmentKey
      : "West";
  return {
    key,
    ...WFP_MARKET_DATA.departments[key],
  };
}

export const INGREDIENT_BY_ID: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((ing) => [ing.id, ing]),
);

export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(
  RECIPES.map((rec) => [rec.id, rec]),
);

export function getIngredientPriceHTG(
  ingredientId: string,
  localPriceMap: Record<string, number>,
  selectedDepartment?: string,
): number {
  if (ingredientId in localPriceMap) {
    return localPriceMap[ingredientId];
  }
  const wfpKey = ingredientId === "fig" ? "sweet_banana" : ingredientId;
  if (selectedDepartment) {
    const deptPrice =
      WFP_MARKET_DATA.departments[selectedDepartment]?.pricesHTG?.[wfpKey];
    if (typeof deptPrice === "number" && Number.isFinite(deptPrice)) {
      return deptPrice;
    }
  }
  const nationalPrice = WFP_MARKET_DATA.nationalMedianPricesHTG[wfpKey];
  if (typeof nationalPrice === "number" && Number.isFinite(nationalPrice)) {
    return nationalPrice;
  }
  return INGREDIENT_BY_ID[ingredientId]?.defaultPriceHTG ?? 50;
}
