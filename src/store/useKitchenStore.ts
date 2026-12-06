import { create } from "zustand";
import { SupportedLocale } from "../config/app.config";
import {
  buildSmartShoppingList,
  calculateShoppingItemPricing,
  generateMealPlan,
} from "../core/engine/planner";
import {
  areMarmiteUnits,
  convertMarmiteQuantity,
} from "../core/engine/units";
import {
  AddCookingHistoryInput,
  SaveAIRecipeResult,
} from "../core/interfaces/DataRepository";
import { useAppStore } from "./useAppStore";
import {
  AICustomMealProposal,
  CookingHistoryEntry,
  CustomIngredient,
  Ingredient,
  IngredientPackaging,
  MealPlanEntry,
  PantryItem,
  SavedAIRecipe,
  ShoppingListItem,
  UserNutritionProfile,
} from "../core/interfaces/types";
import {
  DEMO_SEED,
  getIngredientPriceHTG,
  INGREDIENT_BY_ID,
  INGREDIENTS,
} from "../data";
import { getDataRepository } from "../providers";

export function customToIngredient(custom: CustomIngredient): Ingredient {
  return {
    id: custom.id,
    name: { ht: custom.name, fr: custom.name },
    synonyms: [custom.name.toLowerCase()],
    category: custom.category,
    defaultUnit: custom.defaultUnit,
    defaultPriceHTG: custom.defaultPriceHTG,
    allergens: [],
  };
}

export function getAllIngredients(
  customIngredients: CustomIngredient[],
): Ingredient[] {
  return [...customIngredients.map(customToIngredient), ...INGREDIENTS];
}

export function getIngredientById(
  ingredientId: string,
  customIngredients: CustomIngredient[],
): Ingredient | undefined {
  if (ingredientId in INGREDIENT_BY_ID) {
    return INGREDIENT_BY_ID[ingredientId];
  }
  const custom = customIngredients.find((c) => c.id === ingredientId);
  return custom ? customToIngredient(custom) : undefined;
}

export function getResolvedIngredientPriceHTG(
  ingredientId: string,
  localPriceMap: Record<string, number>,
  customIngredients: CustomIngredient[],
): number {
  if (ingredientId in localPriceMap) {
    return localPriceMap[ingredientId];
  }
  const custom = customIngredients.find((c) => c.id === ingredientId);
  if (custom) {
    return custom.defaultPriceHTG;
  }
  return getIngredientPriceHTG(ingredientId, localPriceMap);
}

export interface CreateCustomIngredientInput {
  name: string;
  category?: Ingredient["category"];
  defaultUnit: string;
  defaultPriceHTG: number;
  imageUri?: string | null;
  addToPantry?: boolean;
  initialQuantity?: number;
}

interface KitchenState {
  initialized: boolean;
  pantry: PantryItem[];
  localPriceMap: Record<string, number>;
  ingredientPackaging: Record<string, IngredientPackaging>;
  customIngredients: CustomIngredient[];
  ingredientMediaMap: Record<string, string>;
  savedAIRecipes: SavedAIRecipe[];
  cookingHistory: CookingHistoryEntry[];
  mealPlan: MealPlanEntry[];
  shoppingList: ShoppingListItem[];

  hydrate: () => Promise<void>;
  upsertPantryItem: (
    ingredientId: string,
    quantity: number,
    unit?: string,
    expiresAt?: string | null,
  ) => Promise<void>;
  setPantryItemExpiry: (
    ingredientId: string,
    expiresAt: string | null,
  ) => Promise<void>;
  removePantryItem: (ingredientId: string) => Promise<void>;
  setLocalPrice: (ingredientId: string, priceHTG: number) => Promise<void>;
  setIngredientPackaging: (packaging: IngredientPackaging) => Promise<void>;
  addCustomIngredient: (
    input: CreateCustomIngredientInput,
  ) => Promise<Ingredient>;
  setIngredientMedia: (
    ingredientId: string,
    imageUri: string | null,
  ) => Promise<void>;
  saveAIRecipe: (
    proposal: AICustomMealProposal,
    locale: SupportedLocale,
  ) => Promise<SaveAIRecipeResult>;
  deleteSavedAIRecipe: (id: string) => Promise<void>;
  addCookingHistory: (
    entry: AddCookingHistoryInput,
  ) => Promise<CookingHistoryEntry>;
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
  moveCheckedShoppingToPantry: () => Promise<number>;
  addManualShoppingItem: (
    ingredientId: string,
    quantity: number,
    unit?: string,
  ) => Promise<void>;
  removeShoppingItem: (ingredientId: string) => Promise<void>;
  applySubstitution: (
    ingredientId: string,
    substituteId: string,
  ) => Promise<void>;
  loadDemoData: (
    profile: UserNutritionProfile,
    servings?: number,
  ) => Promise<void>;
  deductRecipeFromPantry: (
    ingredients: Array<{
      ingredientId: string;
      quantity: number;
      unit?: string;
    }>,
  ) => Promise<void>;
  addMissingToShoppingList: (
    items: Array<{ ingredientId: string; quantity: number; unit: string }>,
  ) => Promise<void>;
}

function makeCustomIngredientId(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 20);
  const rand = Date.now().toString(36).slice(-5);
  return `custom_${slug || "item"}_${rand}`;
}

function repriceShoppingItems(params: {
  items: ShoppingListItem[];
  localPriceMap: Record<string, number>;
  ingredientPackaging: Record<string, IngredientPackaging>;
  customIngredients: CustomIngredient[];
  doumInTiMamit: number;
}): ShoppingListItem[] {
  const {
    items,
    localPriceMap,
    ingredientPackaging,
    customIngredients,
    doumInTiMamit,
  } = params;
  return items
    .map((item) => {
      const ing = getIngredientById(item.ingredientId, customIngredients);
      const defaultUnit = ing?.defaultUnit ?? item.unit ?? "inite";
      const baseUnitPriceHTG = getResolvedIngredientPriceHTG(
        item.ingredientId,
        localPriceMap,
        customIngredients,
      );
      const { estimatedCostHTG } = calculateShoppingItemPricing({
        ingredientId: item.ingredientId,
        neededQuantity: item.neededQuantity,
        unit: item.unit,
        baseUnitPriceHTG,
        defaultUnit,
        packaging: ingredientPackaging[item.ingredientId],
        doumInTiMamit,
      });
      return { ...item, estimatedCostHTG };
    })
    .sort((a, b) => b.estimatedCostHTG - a.estimatedCostHTG);
}

export const useKitchenStore = create<KitchenState>((set, get) => ({
  initialized: false,
  pantry: [],
  localPriceMap: {},
  ingredientPackaging: {},
  customIngredients: [],
  ingredientMediaMap: {},
  savedAIRecipes: [],
  cookingHistory: [],
  mealPlan: [],
  shoppingList: [],

  hydrate: async () => {
    const repo = getDataRepository();
    await repo.init();
    const [
      pantry,
      prices,
      packagingRows,
      customIngredients,
      mediaRows,
      savedAIRecipes,
      cookingHistory,
      mealPlan,
      shoppingList,
    ] = await Promise.all([
      repo.getPantry(),
      repo.getLocalPrices(),
      repo.getIngredientPackaging(),
      repo.getCustomIngredients(),
      repo.getIngredientMedia(),
      repo.getSavedAIRecipes(),
      repo.getCookingHistory(),
      repo.getMealPlan(),
      repo.getShoppingList(),
    ]);

    const localPriceMap = Object.fromEntries(
      prices.map((p) => [p.ingredientId, p.priceHTG]),
    );
    const ingredientPackaging = Object.fromEntries(
      packagingRows.map((p) => [p.ingredientId, p]),
    );

    const ingredientMediaMap: Record<string, string> = {};
    for (const custom of customIngredients) {
      if (custom.imageUri) {
        ingredientMediaMap[custom.id] = custom.imageUri;
      }
    }
    for (const row of mediaRows) {
      ingredientMediaMap[row.ingredientId] = row.imageUri;
    }

    set({
      initialized: true,
      pantry,
      localPriceMap,
      ingredientPackaging,
      customIngredients,
      ingredientMediaMap,
      savedAIRecipes,
      cookingHistory,
      mealPlan,
      shoppingList,
    });
  },

  upsertPantryItem: async (ingredientId, quantity, unit, expiresAt) => {
    const repo = getDataRepository();
    const resolvedUnit =
      unit ??
      getIngredientById(ingredientId, get().customIngredients)?.defaultUnit ??
      "inite";
    await repo.upsertPantryItem({
      ingredientId,
      quantity,
      unit: resolvedUnit,
      expiresAt,
    });
    const pantry = await repo.getPantry();
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
      packagingMap: get().ingredientPackaging,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ pantry, shoppingList });
  },

  setPantryItemExpiry: async (ingredientId, expiresAt) => {
    const existing = get().pantry.find((p) => p.ingredientId === ingredientId);
    if (!existing) return;
    const repo = getDataRepository();
    await repo.upsertPantryItem({
      ingredientId: existing.ingredientId,
      quantity: existing.quantity,
      unit: existing.unit,
      expiresAt,
    });
    const pantry = await repo.getPantry();
    set({ pantry });
  },

  removePantryItem: async (ingredientId) => {
    const repo = getDataRepository();
    await repo.removePantryItem(ingredientId);
    const pantry = await repo.getPantry();
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
      packagingMap: get().ingredientPackaging,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ pantry, shoppingList });
  },

  setLocalPrice: async (ingredientId, priceHTG) => {
    const repo = getDataRepository();
    await repo.setLocalPrice(ingredientId, priceHTG);
    const localPriceMap = { ...get().localPriceMap, [ingredientId]: priceHTG };
    const shoppingList = repriceShoppingItems({
      items: get().shoppingList,
      localPriceMap,
      ingredientPackaging: get().ingredientPackaging,
      customIngredients: get().customIngredients,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ localPriceMap, shoppingList });
  },

  setIngredientPackaging: async (packaging) => {
    const repo = getDataRepository();
    await repo.setIngredientPackaging(packaging);
    const ingredientPackaging = {
      ...get().ingredientPackaging,
      [packaging.ingredientId]: packaging,
    };
    const shoppingList = repriceShoppingItems({
      items: get().shoppingList,
      localPriceMap: get().localPriceMap,
      ingredientPackaging,
      customIngredients: get().customIngredients,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ ingredientPackaging, shoppingList });
  },

  addCustomIngredient: async (input) => {
    const repo = getDataRepository();
    const trimmedName = input.name.trim();
    const id = makeCustomIngredientId(trimmedName);
    const now = new Date().toISOString();
    const price = Math.max(0, Math.round(input.defaultPriceHTG));
    const unit = input.defaultUnit.trim() || "inite";

    const record: CustomIngredient = {
      id,
      name: trimmedName,
      category: input.category ?? "other",
      defaultUnit: unit,
      defaultPriceHTG: price,
      imageUri: input.imageUri ?? null,
      createdAt: now,
      syncedAt: null,
    };

    await repo.upsertCustomIngredient(record);
    if (record.imageUri) {
      await repo.setIngredientMedia(id, record.imageUri);
    }

    if (input.addToPantry !== false) {
      await repo.upsertPantryItem({
        ingredientId: id,
        quantity: input.initialQuantity ?? 1,
        unit,
      });
    }

    const [customIngredients, pantry] = await Promise.all([
      repo.getCustomIngredients(),
      repo.getPantry(),
    ]);

    const ingredientMediaMap = { ...get().ingredientMediaMap };
    if (record.imageUri) {
      ingredientMediaMap[id] = record.imageUri;
    }

    set({ customIngredients, pantry, ingredientMediaMap });
    return customToIngredient(record);
  },

  setIngredientMedia: async (ingredientId, imageUri) => {
    const repo = getDataRepository();
    await repo.setIngredientMedia(ingredientId, imageUri);

    // If this is a custom ingredient, also keep its custom_ingredients.image_uri in sync
    const matchingCustom = get().customIngredients.find(
      (c) => c.id === ingredientId,
    );
    if (matchingCustom) {
      await repo.upsertCustomIngredient({
        ...matchingCustom,
        imageUri,
      });
    }

    const nextMediaMap = { ...get().ingredientMediaMap };
    if (imageUri) {
      nextMediaMap[ingredientId] = imageUri;
    } else {
      delete nextMediaMap[ingredientId];
    }

    const nextCustom = matchingCustom
      ? get().customIngredients.map((c) =>
          c.id === ingredientId ? { ...c, imageUri } : c,
        )
      : get().customIngredients;

    set({
      ingredientMediaMap: nextMediaMap,
      customIngredients: nextCustom,
    });
  },

  saveAIRecipe: async (proposal, locale) => {
    const repo = getDataRepository();
    const result = await repo.saveAIRecipe(proposal, locale);
    const savedAIRecipes = await repo.getSavedAIRecipes();
    set({ savedAIRecipes });
    return result;
  },

  deleteSavedAIRecipe: async (id) => {
    const repo = getDataRepository();
    await repo.deleteSavedAIRecipe(id);
    const savedAIRecipes = await repo.getSavedAIRecipes();
    set({ savedAIRecipes });
  },

  addCookingHistory: async (entry) => {
    const repo = getDataRepository();
    const saved = await repo.addCookingHistory(entry);
    const cookingHistory = await repo.getCookingHistory();
    set({ cookingHistory });
    return saved;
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
      packagingMap: get().ingredientPackaging,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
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
      packagingMap: get().ingredientPackaging,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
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

  moveCheckedShoppingToPantry: async () => {
    const repo = getDataRepository();
    const movedCount = await repo.moveCheckedShoppingToPantry(
      useAppStore.getState().doumInTiMamit,
    );
    const [pantry, shoppingList] = await Promise.all([
      repo.getPantry(),
      repo.getShoppingList(),
    ]);
    set({ pantry, shoppingList });
    return movedCount;
  },

  addManualShoppingItem: async (ingredientId, quantity, unit) => {
    const repo = getDataRepository();
    const customIngredients = get().customIngredients;
    const localPriceMap = get().localPriceMap;
    const doumInTiMamit = useAppStore.getState().doumInTiMamit;
    const ingredient = getIngredientById(ingredientId, customIngredients);
    const defaultUnit = ingredient?.defaultUnit ?? "inite";
    const resolvedUnit = unit ?? defaultUnit;
    const safeQty = Math.max(0.1, Number(quantity.toFixed(2)));
    const baseUnitPrice = getResolvedIngredientPriceHTG(
      ingredientId,
      localPriceMap,
      customIngredients,
    );
    const { estimatedCostHTG } = calculateShoppingItemPricing({
      ingredientId,
      neededQuantity: safeQty,
      unit: resolvedUnit,
      baseUnitPriceHTG: baseUnitPrice,
      defaultUnit,
      packaging: get().ingredientPackaging[ingredientId],
      doumInTiMamit,
    });

    await repo.addManualShoppingItem(
      ingredientId,
      safeQty,
      resolvedUnit,
      estimatedCostHTG,
    );
    const rawList = await repo.getShoppingList();
    const shoppingList = repriceShoppingItems({
      items: rawList,
      localPriceMap,
      ingredientPackaging: get().ingredientPackaging,
      customIngredients,
      doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ shoppingList });
  },

  removeShoppingItem: async (ingredientId) => {
    const repo = getDataRepository();
    await repo.removeShoppingItem(ingredientId);
    const shoppingList = await repo.getShoppingList();
    set({ shoppingList });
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
      packagingMap: get().ingredientPackaging,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveMealPlan(mealPlan);
    await repo.saveShoppingList(shoppingList);
    set({ pantry, mealPlan, shoppingList });
  },

  deductRecipeFromPantry: async (ingredients) => {
    const repo = getDataRepository();
    const currentPantry = get().pantry;
    const doumInTiMamit = useAppStore.getState().doumInTiMamit;
    const pantryMap = new Map(
      currentPantry.map((item) => [item.ingredientId, item]),
    );

    for (const used of ingredients) {
      const existing = pantryMap.get(used.ingredientId);
      if (!existing) continue;
      const deductedQty =
        used.unit && areMarmiteUnits(used.unit, existing.unit)
          ? convertMarmiteQuantity(
              used.quantity,
              used.unit,
              existing.unit,
              doumInTiMamit,
            )
          : used.quantity;
      const remaining = Number((existing.quantity - deductedQty).toFixed(2));
      if (remaining <= 0) {
        await repo.removePantryItem(used.ingredientId);
      } else {
        await repo.upsertPantryItem({
          ingredientId: existing.ingredientId,
          quantity: remaining,
          unit: existing.unit,
        });
      }
    }

    const pantry = await repo.getPantry();
    const shoppingList = buildSmartShoppingList({
      mealPlan: get().mealPlan,
      pantry,
      localPriceMap: get().localPriceMap,
      packagingMap: get().ingredientPackaging,
      doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ pantry, shoppingList });
  },

  addMissingToShoppingList: async (items) => {
    if (items.length === 0) return;
    const repo = getDataRepository();
    const localPriceMap = get().localPriceMap;
    const customIngredients = get().customIngredients;
    const existingMap = new Map<string, ShoppingListItem>(
      get().shoppingList.map((item) => [item.ingredientId, { ...item }]),
    );

    for (const incoming of items) {
      const qty = Math.max(0.1, Number(incoming.quantity.toFixed(2)));
      const unitPrice = getResolvedIngredientPriceHTG(
        incoming.ingredientId,
        localPriceMap,
        customIngredients,
      );
      const current = existingMap.get(incoming.ingredientId);
      if (current) {
        const nextQty = Number((current.neededQuantity + qty).toFixed(2));
        existingMap.set(incoming.ingredientId, {
          ...current,
          neededQuantity: nextQty,
          estimatedCostHTG: Math.round(nextQty * unitPrice),
          checked: false,
        });
      } else {
        existingMap.set(incoming.ingredientId, {
          ingredientId: incoming.ingredientId,
          neededQuantity: qty,
          unit:
            incoming.unit ||
            getIngredientById(incoming.ingredientId, customIngredients)
              ?.defaultUnit ||
            "inite",
          estimatedCostHTG: Math.round(qty * unitPrice),
          checked: false,
          substitutedWithId: null,
        });
      }
    }

    const shoppingList = repriceShoppingItems({
      items: Array.from(existingMap.values()),
      localPriceMap,
      ingredientPackaging: get().ingredientPackaging,
      customIngredients,
      doumInTiMamit: useAppStore.getState().doumInTiMamit,
    });
    await repo.saveShoppingList(shoppingList);
    set({ shoppingList });
  },
}));
