import { SupportedLocale } from "../../config/app.config";
import {
  AICustomMealProposal,
  CookingHistoryEntry,
  CustomIngredient,
  IngredientMediaOverride,
  IngredientOverride,
  IngredientPackaging,
  LocalPriceOverride,
  MealPlanEntry,
  PantryItem,
  SavedAIRecipe,
  ShoppingListItem,
} from "./types";

export interface SaveAIRecipeResult {
  recipe: SavedAIRecipe;
  alreadyExists: boolean;
}

export type AddCookingHistoryInput = Omit<
  CookingHistoryEntry,
  "id" | "cookedAt"
> & {
  cookedAt?: string;
};

export interface DataRepository {
  init(): Promise<void>;

  // Pantry
  getPantry(): Promise<PantryItem[]>;
  upsertPantryItem(item: Omit<PantryItem, "updatedAt">): Promise<void>;
  removePantryItem(ingredientId: string): Promise<void>;
  clearPantry(): Promise<void>;

  // Custom Local Prices (HTG)
  getLocalPrices(): Promise<LocalPriceOverride[]>;
  setLocalPrice(ingredientId: string, priceHTG: number): Promise<void>;

  // Ingredient Packaging (Unit vs. Pack & Open Staple Units)
  getIngredientPackaging(): Promise<IngredientPackaging[]>;
  setIngredientPackaging(packaging: IngredientPackaging): Promise<void>;

  // Custom Unlisted Ingredients
  getCustomIngredients(): Promise<CustomIngredient[]>;
  upsertCustomIngredient(
    item: Omit<CustomIngredient, "createdAt"> & { createdAt?: string },
  ): Promise<void>;
  deleteCustomIngredient(ingredientId: string): Promise<void>;

  // Built-in Ingredient Overrides (Custom Name & Default Unit)
  getIngredientOverrides(): Promise<IngredientOverride[]>;
  upsertIngredientOverride(
    override: Omit<IngredientOverride, "updatedAt"> & { updatedAt?: string },
  ): Promise<void>;
  deleteIngredientOverride(ingredientId: string): Promise<void>;

  // Custom Ingredient Photos
  getIngredientMedia(): Promise<IngredientMediaOverride[]>;
  setIngredientMedia(
    ingredientId: string,
    imageUri: string | null,
  ): Promise<void>;

  // Saved AI Recipes
  getSavedAIRecipes(): Promise<SavedAIRecipe[]>;
  saveAIRecipe(
    proposal: AICustomMealProposal,
    locale: SupportedLocale,
  ): Promise<SaveAIRecipeResult>;
  deleteSavedAIRecipe(id: string): Promise<void>;

  // Cooking History
  getCookingHistory(): Promise<CookingHistoryEntry[]>;
  addCookingHistory(
    entry: AddCookingHistoryInput,
  ): Promise<CookingHistoryEntry>;

  // Meal Plan
  getMealPlan(): Promise<MealPlanEntry[]>;
  saveMealPlan(entries: MealPlanEntry[]): Promise<void>;

  // Shopping List
  getShoppingList(): Promise<ShoppingListItem[]>;
  saveShoppingList(items: ShoppingListItem[]): Promise<void>;
  toggleShoppingItem(ingredientId: string, checked: boolean): Promise<void>;
  moveCheckedShoppingToPantry(doumInTiMamit?: number): Promise<number>;
  addManualShoppingItem(
    ingredientId: string,
    quantity: number,
    unit: string,
    estimatedCostHTG?: number,
  ): Promise<void>;
  removeShoppingItem(ingredientId: string): Promise<void>;
}
