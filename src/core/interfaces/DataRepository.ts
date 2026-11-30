import {
    LocalPriceOverride,
    MealPlanEntry,
    PantryItem,
    ShoppingListItem,
} from "./types";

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

  // Meal Plan
  getMealPlan(): Promise<MealPlanEntry[]>;
  saveMealPlan(entries: MealPlanEntry[]): Promise<void>;

  // Shopping List
  getShoppingList(): Promise<ShoppingListItem[]>;
  saveShoppingList(items: ShoppingListItem[]): Promise<void>;
  toggleShoppingItem(ingredientId: string, checked: boolean): Promise<void>;
}
