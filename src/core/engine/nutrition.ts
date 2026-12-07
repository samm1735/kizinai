import { INGREDIENT_BY_ID } from "../../data";
import {
  ActivityLevel,
  Recipe,
  RecipeNutritionTraits,
  UserProfile,
} from "../interfaces/types";

const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  moderate: 1.45,
  active: 1.7,
};

export type RecipeDietBadgeKey =
  | "vegan"
  | "vegetarian"
  | "gluten_free"
  | "high_protein"
  | "low_sodium"
  | "keto";

export interface RecipeNutritionProfile {
  traits: RecipeNutritionTraits;
  badges: RecipeDietBadgeKey[];
}

const ANIMAL_FLESH_IDS = new Set([
  "chicken",
  "fish",
  "herring",
  "sausage",
  "shrimp",
  "goat",
  "ground_beef",
  "codfish",
]);

const EGG_IDS = new Set(["eggs"]);
const DAIRY_IDS = new Set(["butter", "milk", "condensed_milk"]);
const GLUTEN_IDS = new Set(["spaghetti", "bread", "flour", "oats"]);

const HIGH_CARB_IDS = new Set([
  "rice",
  "spaghetti",
  "bread",
  "flour",
  "cornmeal",
  "oats",
  "plantain",
  "fig",
  "sweet_potato",
  "malanga",
  "black_beans",
  "red_beans",
  "lima_beans",
  "sugar",
  "condensed_milk",
]);

const HIGH_FIBER_IDS = new Set([
  "black_beans",
  "red_beans",
  "lima_beans",
  "oats",
  "cabbage",
  "spinach",
  "eggplant",
  "chayote",
  "carrot",
  "squash",
  "avocado",
  "plantain",
  "sweet_potato",
  "malanga",
  "djon_djon",
  "tomato",
  "bell_pepper",
]);

const REFINED_IDS = new Set([
  "spaghetti",
  "bread",
  "flour",
  "sugar",
  "sausage",
  "condensed_milk",
]);

function clampTrait(value: number): number {
  return Math.max(1, Math.min(10, Math.round(value)));
}

export function getRecipeNutritionProfile(
  recipe: Recipe,
): RecipeNutritionProfile {
  const ingredientIds = recipe.ingredients.map((item) => item.ingredientId);

  const hasMeatOrSeafood = ingredientIds.some((id) => ANIMAL_FLESH_IDS.has(id));
  const hasEggs =
    recipe.allergens.includes("eggs") ||
    ingredientIds.some((id) => EGG_IDS.has(id));
  const hasDairy =
    recipe.allergens.includes("dairy") ||
    ingredientIds.some((id) => DAIRY_IDS.has(id));
  const hasGluten =
    recipe.allergens.includes("gluten") ||
    ingredientIds.some((id) => GLUTEN_IDS.has(id));
  const hasHighCarb = ingredientIds.some((id) => HIGH_CARB_IDS.has(id));

  const badges: RecipeDietBadgeKey[] = [];
  if (!hasMeatOrSeafood && !hasEggs && !hasDairy) {
    badges.push("vegan");
  } else if (!hasMeatOrSeafood) {
    badges.push("vegetarian");
  }

  if (!hasGluten) {
    badges.push("gluten_free");
  }

  if (recipe.proteinGrams >= 18) {
    badges.push("high_protein");
  }

  if (recipe.lowSodium) {
    badges.push("low_sodium");
  }

  if (recipe.lowSugar && !hasHighCarb && recipe.caloriesPerServing > 0) {
    badges.push("keto");
  }

  if (recipe.nutritionTraits) {
    return {
      traits: {
        fiberPlants: clampTrait(recipe.nutritionTraits.fiberPlants),
        proteinDensity: clampTrait(recipe.nutritionTraits.proteinDensity),
        wholeFoods: clampTrait(recipe.nutritionTraits.wholeFoods),
        lowGlycemic: clampTrait(recipe.nutritionTraits.lowGlycemic),
      },
      badges,
    };
  }

  // Deterministic estimation for recipes without explicit nutritionTraits
  const totalCount = Math.max(1, ingredientIds.length);
  let plantCount = 0;
  let highFiberHits = 0;
  let refinedHits = 0;
  let starchHits = 0;

  for (const id of ingredientIds) {
    const ing = INGREDIENT_BY_ID[id];
    const cat = ing?.category;
    if (
      cat === "vegetable" ||
      cat === "fruit" ||
      id === "black_beans" ||
      id === "red_beans" ||
      id === "lima_beans" ||
      id === "oats"
    ) {
      plantCount += 1;
    }
    if (HIGH_FIBER_IDS.has(id)) {
      highFiberHits += 1;
    }
    if (REFINED_IDS.has(id)) {
      refinedHits += 1;
    }
    if (HIGH_CARB_IDS.has(id)) {
      starchHits += 1;
    }
  }

  const fiberPlants = clampTrait(
    2.5 + highFiberHits * 1.45 + (plantCount / totalCount) * 2.5,
  );

  const calories = Math.max(1, recipe.caloriesPerServing);
  const proteinRatio = (recipe.proteinGrams * 4) / calories;
  const proteinDensity = clampTrait(
    1.5 +
      recipe.proteinGrams / 4.2 +
      proteinRatio * 8 +
      (recipe.tags.includes("high_protein") ? 1 : 0),
  );

  const wholeFoods = clampTrait(
    9.2 -
      refinedHits * 1.65 -
      (recipe.lowSugar ? 0 : 1.2) +
      (plantCount >= 3 ? 0.6 : 0),
  );

  const lowGlycemic = clampTrait(
    (recipe.lowSugar ? 8.5 : 3.5) -
      starchHits * 1.35 +
      (highFiberHits >= 3 ? 1.2 : 0) +
      (recipe.proteinGrams >= 16 ? 0.8 : 0),
  );

  return {
    traits: {
      fiberPlants,
      proteinDensity,
      wholeFoods,
      lowGlycemic,
    },
    badges,
  };
}

export function estimateDailyCalories(
  profile?: Partial<UserProfile> | null,
): number | null {
  if (!profile) return null;

  const { age, heightCm, weightKg } = profile;
  if (
    typeof age !== "number" ||
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    !Number.isFinite(age) ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    age <= 0 ||
    heightCm <= 0 ||
    weightKg <= 0
  ) {
    return null;
  }

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age - 78;
  const activityFactor =
    ACTIVITY_FACTORS[profile.activityLevel ?? "moderate"] ?? 1.45;
  const goalAdjustment =
    profile.weightGoal === "lose"
      ? -350
      : profile.weightGoal === "gain"
        ? 300
        : 0;

  const rawCalories = bmr * activityFactor + goalAdjustment;
  const clamped = Math.min(3200, Math.max(1400, rawCalories));
  return Math.round(clamped);
}
