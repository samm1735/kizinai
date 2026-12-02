import { create } from "zustand";
import {
    buildSmartShoppingList,
    generateMealPlan,
} from "../core/engine/planner";
import {
    MealPlanEntry,
    PantryItem,
    ShoppingListItem,
    UserNutritionProfile,
} from "../core/interfaces/types";
import { DEMO_SEED, INGREDIENT_BY_ID } from "../data";
import { getDataRepository } from "../providers";

interface KitchenState {
  initialized: boolean;
  pantry: PantryItem[];
  localPriceMap: Record<string, number>;
  mealPlan: MealPlanEntry[];
  shoppingList: ShoppingListItem[];

  hydrate: () => Promise<void>;
  upsertPantryItem: (
    ingredientId: string,
    quantity: number,
    unit?: string,
  ) => Promise<void>;
  removePantryItem: (ingredientId: string) => Promise<void>;
  setLocalPrice: (ingredientId: string, priceHTG: number) => Promise<void>;
  generateAndSavePlan: (
    days: number,
    profile: UserNutritionProfile,
    servings?: number,
  ) => Promise<void>;
  swapMealInPlan: (entryId: string, newRecipeId: string) => Promise<void>;
  toggleShoppingChecked: (
    ingredientId: string,
    checked: boolean,
  ) => Promise<void>;
  applySubstitution: (
    ingredientId: string,
    substituteId: string,
  ) => Promise<void>;
  loadDemoData: (
    profile: UserNutritionProfile,
    servings?: number,
  ) => Promise<void>;
}

export const useKitchenStore = create<KitchenState>((set, get) => ({
  initialized: false,
  pantry: [],
  localPriceMap: {},
  mealPlan: [],
  shoppingList: [],

  hydrate: async () => {
    const repo = getDataRepository();
    await repo.init();
    const [pantry, prices, mealPlan, shoppingList] = await Promise.all([
      repo.getPantry(),
      repo.getLocalPrices(),
      repo.getMealPlan(),
      repo.getShoppingList(),
    ]);
    const localPriceMap = Object.fromEntries(
      prices.map((p) => [p.ingredientId, p.priceHTG]),
    );
    set({ initialized: true, pantry, localPriceMap, mealPlan, shoppingList });
  },

  upsertPantryItem: async (ingredientId, quantity, unit) => {
    const repo = getDataRepository();
    const resolvedUnit =
      unit ?? INGREDIENT_BY_ID[ingredientId]?.defaultUnit ?? "inite";
    await repo.upsertPantryItem({ ingredientId, quantity, unit: resolvedUnit });
    const pantry = await repo.getPantry();
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
    });
    await repo.saveShoppingList(shoppingList);
    set({ pantry, shoppingList });
  },

  removePantryItem: async (ingredientId) => {
    const repo = getDataRepository();
    await repo.removePantryItem(ingredientId);
    const pantry = await repo.getPantry();
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
    });
    await repo.saveShoppingList(shoppingList);
    set({ pantry, shoppingList });
  },

  setLocalPrice: async (ingredientId, priceHTG) => {
    const repo = getDataRepository();
    await repo.setLocalPrice(ingredientId, priceHTG);
    const localPriceMap = { ...get().localPriceMap, [ingredientId]: priceHTG };
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry: get().pantry,
      localPriceMap,
    });
    await repo.saveShoppingList(shoppingList);
    set({ localPriceMap, shoppingList });
  },

  generateAndSavePlan: async (days, profile, servings) => {
    const repo = getDataRepository();
    const mealPlan = generateMealPlan({
      days,
      pantry: get().pantry,
      profile,
      localPriceMap: get().localPriceMap,
      servings,
    });
    const shoppingList = buildSmartShoppingList({
      mealPlan,
      pantry: get().pantry,
      localPriceMap: get().localPriceMap,
    });
    await repo.saveMealPlan(mealPlan);
    await repo.saveShoppingList(shoppingList);
    set({ mealPlan, shoppingList });
  },

  swapMealInPlan: async (entryId, newRecipeId) => {
    const repo = getDataRepository();
    const mealPlan = get().mealPlan.map((e) =>
      e.id === entryId ? { ...e, recipeId: newRecipeId } : e,
    );
    const shoppingList = buildSmartShoppingList({
      mealPlan,
      pantry: get().pantry,
      localPriceMap: get().localPriceMap,
    });
    await repo.saveMealPlan(mealPlan);
    await repo.saveShoppingList(shoppingList);
    set({ mealPlan, shoppingList });
  },

  toggleShoppingChecked: async (ingredientId, checked) => {
    const repo = getDataRepository();
    await repo.toggleShoppingItem(ingredientId, checked);
    set((state) => ({
      shoppingList: state.shoppingList.map((item) =>
        item.ingredientId === ingredientId ? { ...item, checked } : item,
      ),
    }));
  },

  applySubstitution: async (ingredientId, substituteId) => {
    const repo = getDataRepository();
    const updated = get().shoppingList.map((item) =>
      item.ingredientId === ingredientId
        ? { ...item, substitutedWithId: substituteId, checked: true }
        : item,
    );
    await repo.saveShoppingList(updated);
    set({ shoppingList: updated });
  },

  loadDemoData: async (profile, servings) => {
    const repo = getDataRepository();
    await repo.clearPantry();
    for (const item of DEMO_SEED.pantry) {
      await repo.upsertPantryItem(item);
    }
    const pantry = await repo.getPantry();
    const mealPlan = generateMealPlan({
      days: 7,
      pantry,
      profile,
      localPriceMap: get().localPriceMap,
      servings,
    });
    const shoppingList = buildSmartShoppingList({
      mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
    });
    await repo.saveMealPlan(mealPlan);
    await repo.saveShoppingList(shoppingList);
    set({ pantry, mealPlan, shoppingList });
  },
}));
