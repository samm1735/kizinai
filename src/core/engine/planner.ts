import {
    getIngredientPriceHTG,
    INGREDIENT_BY_ID,
    RECIPE_BY_ID,
    RECIPES,
    SubstitutionOption,
    SUBSTITUTIONS,
} from "../../data";
import {
    IngredientPackaging,
    MealPlanEntry,
    MealType,
    PantryItem,
    Recipe,
    ShoppingListItem,
    UserNutritionProfile,
} from "../interfaces/types";
import { estimateRecipeCostHTG, isRecipeSafeForProfile } from "./recommender";
import {
  areMarmiteUnits,
  DEFAULT_DOUM_IN_TI_MAMIT,
  fromBaseMarmite,
  getMarmiteFactor,
  isFlexibleStaple,
  isWholeProduceItem,
  normalizeUnitKey,
  toBaseMarmite,
} from "./units";

export function generateMealPlan(params: {
  days: number;
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  servings?: number;
}): MealPlanEntry[] {
  const { days, pantry, profile, localPriceMap, servings } = params;
  const resolvedServings = Math.max(1, Math.round(servings ?? 1));
  const pantryIds = new Set(pantry.map((p) => p.ingredientId));
  const safeRecipes = RECIPES.filter((r) =>
    isRecipeSafeForProfile(r, profile.restrictions),
  );

  const pickBest = (
    mealType: MealType,
    lastRecipeId: string | undefined,
    usedToday: Set<string>,
  ): Recipe | undefined => {
    const candidates = safeRecipes.filter((r) =>
      r.mealTypes.includes(mealType),
    );
    const pool = candidates.length > 0 ? candidates : safeRecipes;

    const ranked = [...pool].sort((a, b) => {
      const aRepeatPenalty = a.id === lastRecipeId ? -50 : 0;
      const bRepeatPenalty = b.id === lastRecipeId ? -50 : 0;

      const aSameDayPenalty = usedToday.has(a.id) ? -100 : 0;
      const bSameDayPenalty = usedToday.has(b.id) ? -100 : 0;

      const aHits = a.ingredients.filter((i) =>
        pantryIds.has(i.ingredientId),
      ).length;
      const bHits = b.ingredients.filter((i) =>
        pantryIds.has(i.ingredientId),
      ).length;

      const aGoal =
        profile.weightGoal === "lose"
          ? -a.caloriesPerServing / 50
          : profile.weightGoal === "gain"
            ? a.caloriesPerServing / 50
            : a.proteinGrams / 5;
      const bGoal =
        profile.weightGoal === "lose"
          ? -b.caloriesPerServing / 50
          : profile.weightGoal === "gain"
            ? b.caloriesPerServing / 50
            : b.proteinGrams / 5;

      const aCost = estimateRecipeCostHTG(a, localPriceMap) / a.servings;
      const bCost = estimateRecipeCostHTG(b, localPriceMap) / b.servings;

      const aScore =
        aRepeatPenalty + aSameDayPenalty + aHits * 5 + aGoal - aCost / 60;
      const bScore =
        bRepeatPenalty + bSameDayPenalty + bHits * 5 + bGoal - bCost / 60;
      return bScore - aScore;
    });

    return ranked[0];
  };

  const entries: MealPlanEntry[] = [];
  const lastByType: Partial<Record<MealType, string>> = {};
  const slots: MealType[] = ["breakfast", "lunch", "dinner"];

  for (let day = 0; day < days; day++) {
    const usedToday = new Set<string>();
    for (const slot of slots) {
      const chosen = pickBest(slot, lastByType[slot], usedToday);
      if (chosen) {
        lastByType[slot] = chosen.id;
        usedToday.add(chosen.id);
        entries.push({
          id: `day-${day}-${slot}`,
          dayIndex: day,
          mealType: slot,
          recipeId: chosen.id,
          servings: resolvedServings,
        });
      }
    }
  }

  return entries;
}

export function calculateShoppingItemPricing(params: {
  ingredientId: string;
  neededQuantity: number;
  unit: string;
  baseUnitPriceHTG: number;
  defaultUnit: string;
  packaging?: IngredientPackaging;
  doumInTiMamit?: number;
}): {
  estimatedCostHTG: number;
  packsNeeded: number;
  isPackMode: boolean;
} {
  const {
    ingredientId,
    neededQuantity,
    unit,
    baseUnitPriceHTG,
    defaultUnit,
    packaging,
    doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
  } = params;

  const isPackMode = Boolean(
    packaging && packaging.buyMode === "pack" && packaging.packSize > 1,
  );

  if (isPackMode && packaging) {
    const packSize = Math.max(2, Math.round(packaging.packSize));
    const packsNeeded = Math.max(1, Math.ceil(neededQuantity / packSize));
    const packPrice =
      typeof packaging.packPriceHTG === "number" &&
      Number.isFinite(packaging.packPriceHTG) &&
      packaging.packPriceHTG >= 0
        ? packaging.packPriceHTG
        : Math.round(baseUnitPriceHTG * packSize);
    return {
      estimatedCostHTG: Math.round(packsNeeded * packPrice),
      packsNeeded,
      isPackMode: true,
    };
  }

  if (isFlexibleStaple(ingredientId)) {
    const staplePrice =
      typeof packaging?.packPriceHTG === "number" &&
      Number.isFinite(packaging.packPriceHTG) &&
      packaging.packPriceHTG >= 0
        ? packaging.packPriceHTG
        : baseUnitPriceHTG;
    return {
      estimatedCostHTG: Math.round(staplePrice),
      packsNeeded: 0,
      isPackMode: false,
    };
  }

  const priceFactor = areMarmiteUnits(unit, defaultUnit)
    ? getMarmiteFactor(unit, doumInTiMamit) /
      getMarmiteFactor(defaultUnit, doumInTiMamit)
    : 1;

  const billableQty = isWholeProduceItem(unit, ingredientId)
    ? Math.max(1, Math.ceil(neededQuantity))
    : neededQuantity;

  return {
    estimatedCostHTG: Math.round(billableQty * baseUnitPriceHTG * priceFactor),
    packsNeeded: 0,
    isPackMode: false,
  };
}

export function buildSmartShoppingList(params: {
  mealPlan: MealPlanEntry[];
  pantry: PantryItem[];
  localPriceMap: Record<string, number>;
  packagingMap?: Record<string, IngredientPackaging>;
  doumInTiMamit?: number;
}): ShoppingListItem[] {
  const {
    mealPlan,
    pantry,
    localPriceMap,
    packagingMap,
    doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
  } = params;

  const neededMap: Record<string, { qty: number; unit: string }> = {};

  for (const entry of mealPlan) {
    const recipe = RECIPE_BY_ID[entry.recipeId];
    if (!recipe) continue;
    const scale = entry.servings / recipe.servings;
    for (const ing of recipe.ingredients) {
      const current = neededMap[ing.ingredientId];
      const scaledQty = ing.quantity * scale;
      if (current) {
        if (areMarmiteUnits(current.unit, ing.unit)) {
          const currentBase = toBaseMarmite(
            current.qty,
            current.unit,
            doumInTiMamit,
          );
          const addedBase = toBaseMarmite(scaledQty, ing.unit, doumInTiMamit);
          current.qty = fromBaseMarmite(
            currentBase + addedBase,
            current.unit,
            doumInTiMamit,
          );
        } else {
          current.qty += scaledQty;
        }
      } else {
        neededMap[ing.ingredientId] = {
          qty: scaledQty,
          unit: normalizeUnitKey(ing.unit),
        };
      }
    }
  }

  const pantryByIngredient: Record<string, PantryItem[]> = {};
  for (const p of pantry) {
    const list = pantryByIngredient[p.ingredientId] ?? [];
    list.push(p);
    pantryByIngredient[p.ingredientId] = list;
  }

  const items: ShoppingListItem[] = [];
  for (const [ingredientId, { qty, unit }] of Object.entries(neededMap)) {
    const resolvedUnit =
      normalizeUnitKey(unit) ||
      INGREDIENT_BY_ID[ingredientId]?.defaultUnit ||
      "inite";
    const matchingPantry = pantryByIngredient[ingredientId] ?? [];
    let inStockInNeededUnit = 0;

    for (const p of matchingPantry) {
      if (areMarmiteUnits(p.unit, resolvedUnit)) {
        const base = toBaseMarmite(p.quantity, p.unit, doumInTiMamit);
        inStockInNeededUnit += fromBaseMarmite(
          base,
          resolvedUnit,
          doumInTiMamit,
        );
      } else {
        inStockInNeededUnit += p.quantity;
      }
    }

    const missing = Math.max(0, Number((qty - inStockInNeededUnit).toFixed(2)));
    if (missing > 0) {
      const baseUnitPrice = getIngredientPriceHTG(ingredientId, localPriceMap);
      const defaultUnit = INGREDIENT_BY_ID[ingredientId]?.defaultUnit ?? "inite";
      const { estimatedCostHTG } = calculateShoppingItemPricing({
        ingredientId,
        neededQuantity: missing,
        unit: resolvedUnit,
        baseUnitPriceHTG: baseUnitPrice,
        defaultUnit,
        packaging: packagingMap?.[ingredientId],
        doumInTiMamit,
      });
      items.push({
        ingredientId,
        neededQuantity: missing,
        unit: resolvedUnit,
        estimatedCostHTG,
        checked: false,
        substitutedWithId: null,
      });
    }
  }

  return items.sort((a, b) => b.estimatedCostHTG - a.estimatedCostHTG);
}

export function getAvailableSubstitutions(
  ingredientId: string,
  pantry: PantryItem[],
): Array<SubstitutionOption & { inPantry: boolean }> {
  const pantryIds = new Set(pantry.map((p) => p.ingredientId));
  const options = SUBSTITUTIONS[ingredientId] ?? [];
  return options
    .map((opt) => ({
      ...opt,
      inPantry: pantryIds.has(opt.ingredientId),
    }))
    .sort((a, b) => Number(b.inPantry) - Number(a.inPantry));
}
