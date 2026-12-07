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

function estimateRecipeOutOfPocketHTG(
  recipe: Recipe,
  pantryIds: Set<string>,
  localPriceMap: Record<string, number>,
  servings: number,
  selectedDepartment?: string,
): number {
  const scale = servings / Math.max(1, recipe.servings);
  let missingCost = 0;
  for (const ing of recipe.ingredients) {
    if (pantryIds.has(ing.ingredientId)) continue;
    const unitPrice = getIngredientPriceHTG(
      ing.ingredientId,
      localPriceMap,
      selectedDepartment,
    );
    missingCost += unitPrice * ing.quantity * scale;
  }
  return Math.round(missingCost);
}

export function generateMealPlan(params: {
  days: number;
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  servings?: number;
  totalBudgetHTG?: number;
  selectedDepartment?: string;
}): MealPlanEntry[] {
  const {
    days,
    pantry,
    profile,
    localPriceMap,
    servings,
    totalBudgetHTG,
    selectedDepartment,
  } = params;
  const resolvedServings = Math.max(1, Math.round(servings ?? 1));
  const targetTotalBudget =
    typeof totalBudgetHTG === "number" &&
    Number.isFinite(totalBudgetHTG) &&
    totalBudgetHTG > 0
      ? totalBudgetHTG
      : profile.dailyBudgetHTG * days;
  const perMealBudgetTarget = targetTotalBudget / Math.max(1, days * 3);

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

      const aHitsRatio =
        a.ingredients.length > 0
          ? a.ingredients.filter((i) => pantryIds.has(i.ingredientId)).length /
            a.ingredients.length
          : 0;
      const bHitsRatio =
        b.ingredients.length > 0
          ? b.ingredients.filter((i) => pantryIds.has(i.ingredientId)).length /
            b.ingredients.length
          : 0;

      const aGoal =
        profile.weightGoal === "lose"
          ? -a.caloriesPerServing / 55
          : profile.weightGoal === "gain"
            ? a.caloriesPerServing / 55
            : a.proteinGrams / 6;
      const bGoal =
        profile.weightGoal === "lose"
          ? -b.caloriesPerServing / 55
          : profile.weightGoal === "gain"
            ? b.caloriesPerServing / 55
            : b.proteinGrams / 6;

      const aOutOfPocket = estimateRecipeOutOfPocketHTG(
        a,
        pantryIds,
        localPriceMap,
        resolvedServings,
        selectedDepartment,
      );
      const bOutOfPocket = estimateRecipeOutOfPocketHTG(
        b,
        pantryIds,
        localPriceMap,
        resolvedServings,
        selectedDepartment,
      );

      const aBudgetFit =
        aOutOfPocket <= perMealBudgetTarget
          ? 12
          : -Math.min(45, ((aOutOfPocket - perMealBudgetTarget) / Math.max(50, perMealBudgetTarget)) * 28);
      const bBudgetFit =
        bOutOfPocket <= perMealBudgetTarget
          ? 12
          : -Math.min(45, ((bOutOfPocket - perMealBudgetTarget) / Math.max(50, perMealBudgetTarget)) * 28);

      const aScore =
        aRepeatPenalty +
        aSameDayPenalty +
        aHitsRatio * 28 +
        aBudgetFit +
        aGoal -
        aOutOfPocket / 45;
      const bScore =
        bRepeatPenalty +
        bSameDayPenalty +
        bHitsRatio * 28 +
        bBudgetFit +
        bGoal -
        bOutOfPocket / 45;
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

export function optimizeMealPlanForBudget(params: {
  mealPlan: MealPlanEntry[];
  days: number;
  totalBudgetHTG: number;
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  packagingMap?: Record<string, IngredientPackaging>;
  doumInTiMamit?: number;
  selectedDepartment?: string;
}): {
  mealPlan: MealPlanEntry[];
  outOfPocketHTG: number;
  fitsBudget: boolean;
} {
  const {
    mealPlan,
    totalBudgetHTG,
    pantry,
    profile,
    localPriceMap,
    packagingMap,
    doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
    selectedDepartment,
  } = params;

  const computeOutOfPocket = (plan: MealPlanEntry[]): number => {
    const list = buildSmartShoppingList({
      mealPlan: plan,
      pantry,
      localPriceMap,
      packagingMap,
      doumInTiMamit,
      selectedDepartment,
    });
    return list.reduce((sum, item) => sum + item.estimatedCostHTG, 0);
  };

  let currentPlan = mealPlan.map((entry) => ({ ...entry }));
  let currentOutOfPocket = computeOutOfPocket(currentPlan);

  if (currentPlan.length === 0 || currentOutOfPocket <= totalBudgetHTG) {
    return {
      mealPlan: currentPlan,
      outOfPocketHTG: currentOutOfPocket,
      fitsBudget: currentOutOfPocket <= totalBudgetHTG,
    };
  }

  const pantryIds = new Set(pantry.map((p) => p.ingredientId));
  const safeRecipes = RECIPES.filter((r) =>
    isRecipeSafeForProfile(r, profile.restrictions),
  );

  for (let iteration = 0; iteration < 15; iteration++) {
    if (currentOutOfPocket <= totalBudgetHTG) break;

    // Rank current meal entries from highest estimated cost to lowest
    const rankedIndices = currentPlan
      .map((entry, idx) => {
        const recipe = RECIPE_BY_ID[entry.recipeId];
        const cost = recipe
          ? estimateRecipeCostHTG(
              recipe,
              localPriceMap,
              entry.servings,
              selectedDepartment,
            )
          : 0;
        return { idx, cost };
      })
      .sort((a, b) => b.cost - a.cost);

    let improvedInPass = false;

    for (const { idx } of rankedIndices) {
      const entry = currentPlan[idx];
      const sameDayRecipeIds = new Set(
        currentPlan
          .filter((other, otherIdx) => otherIdx !== idx && other.dayIndex === entry.dayIndex)
          .map((other) => other.recipeId),
      );

      const slotSafe = safeRecipes.filter(
        (r) =>
          r.id !== entry.recipeId &&
          !sameDayRecipeIds.has(r.id) &&
          r.mealTypes.includes(entry.mealType),
      );
      const fallbackSafe =
        slotSafe.length > 0
          ? slotSafe
          : safeRecipes.filter(
              (r) => r.id !== entry.recipeId && !sameDayRecipeIds.has(r.id),
            );

      if (fallbackSafe.length === 0) continue;

      // Sort alternatives by lowest out-of-pocket missing cost, then lowest full cost
      const cheapestAlternatives = [...fallbackSafe]
        .sort((a, b) => {
          const aMiss = estimateRecipeOutOfPocketHTG(
            a,
            pantryIds,
            localPriceMap,
            entry.servings,
            selectedDepartment,
          );
          const bMiss = estimateRecipeOutOfPocketHTG(
            b,
            pantryIds,
            localPriceMap,
            entry.servings,
            selectedDepartment,
          );
          if (aMiss !== bMiss) return aMiss - bMiss;
          return (
            estimateRecipeCostHTG(
              a,
              localPriceMap,
              entry.servings,
              selectedDepartment,
            ) -
            estimateRecipeCostHTG(
              b,
              localPriceMap,
              entry.servings,
              selectedDepartment,
            )
          );
        })
        .slice(0, 6);

      let bestCandidateId: string | null = null;
      let bestCost = currentOutOfPocket;

      for (const candidate of cheapestAlternatives) {
        const trialPlan = currentPlan.map((item, i) =>
          i === idx ? { ...item, recipeId: candidate.id } : item,
        );
        const trialCost = computeOutOfPocket(trialPlan);
        if (trialCost < bestCost) {
          bestCost = trialCost;
          bestCandidateId = candidate.id;
        }
      }

      if (bestCandidateId) {
        currentPlan = currentPlan.map((item, i) =>
          i === idx ? { ...item, recipeId: bestCandidateId! } : item,
        );
        currentOutOfPocket = bestCost;
        improvedInPass = true;
        break;
      }
    }

    if (!improvedInPass) {
      break;
    }
  }

  return {
    mealPlan: currentPlan,
    outOfPocketHTG: currentOutOfPocket,
    fitsBudget: currentOutOfPocket <= totalBudgetHTG,
  };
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
  selectedDepartment?: string;
}): ShoppingListItem[] {
  const {
    mealPlan,
    pantry,
    localPriceMap,
    packagingMap,
    doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
    selectedDepartment,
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
      const baseUnitPrice = getIngredientPriceHTG(
        ingredientId,
        localPriceMap,
        selectedDepartment,
      );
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
