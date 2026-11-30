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

export interface SubstitutionOption {
  ingredientId: string;
  note: BilingualText;
}

export interface DemoSeedData {
  pantry: Array<Omit<PantryItem, "updatedAt">>;
  dailyBudgetHTG: number;
  samplePrompts: BilingualText;
}

export const INGREDIENTS: Ingredient[] = ingredientsRaw as Ingredient[];
export const RECIPES: Recipe[] = recipesRaw as Recipe[];
export const SUBSTITUTIONS: Record<string, SubstitutionOption[]> =
  substitutionsRaw as Record<string, SubstitutionOption[]>;
export const DEMO_SEED: DemoSeedData = demoSeedRaw as DemoSeedData;

export const INGREDIENT_BY_ID: Record<string, Ingredient> = Object.fromEntries(
  INGREDIENTS.map((ing) => [ing.id, ing]),
);

export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(
  RECIPES.map((rec) => [rec.id, rec]),
);

export function getIngredientPriceHTG(
  ingredientId: string,
  localPriceMap: Record<string, number>,
): number {
  if (ingredientId in localPriceMap) {
    return localPriceMap[ingredientId];
  }
  return INGREDIENT_BY_ID[ingredientId]?.defaultPriceHTG ?? 50;
}
