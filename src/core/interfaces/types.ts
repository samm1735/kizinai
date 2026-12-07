import { SupportedLocale } from "../../config/app.config";
import { DietaryRestriction, WeightGoal } from "../../store/useAppStore";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type MealTag =
  | "filling"
  | "light"
  | "high_protein"
  | "low_cal"
  | "energizing"
  | "easy_digest"
  | "quick"
  | "budget";

export interface BilingualText {
  ht: string;
  fr: string;
}

export interface BilingualList {
  ht: string[];
  fr: string[];
}

export interface RecipeStepDetail {
  title: string;
  substeps?: string[];
}

export type RecipeStep = string | RecipeStepDetail;

export interface BilingualSteps {
  ht: RecipeStep[];
  fr: RecipeStep[];
}

export interface Ingredient {
  id: string;
  name: BilingualText;
  synonyms: string[]; // lowercase ht + fr + common spelling variants
  category:
    | "grain"
    | "protein"
    | "vegetable"
    | "fruit"
    | "dairy"
    | "spice"
    | "oil"
    | "other";
  defaultUnit: string; // e.g., "g", "cups", "unit", "tbsp"
  defaultPriceHTG: number; // reference price per defaultUnit or standard market portion
  allergens: DietaryRestriction[];
}

export interface RecipeIngredient {
  ingredientId: string;
  quantity: number;
  unit: string;
}

export interface RecipeNutritionTraits {
  fiberPlants: number;
  proteinDensity: number;
  wholeFoods: number;
  lowGlycemic: number;
}

export interface Recipe {
  id: string;
  title: BilingualText;
  description: BilingualText;
  mealTypes: MealType[];
  tags: MealTag[];
  prepMinutes: number;
  servings: number;
  caloriesPerServing: number;
  proteinGrams: number;
  allergens: DietaryRestriction[];
  lowSodium: boolean;
  lowSugar: boolean;
  nutritionTraits?: RecipeNutritionTraits;
  ingredients: RecipeIngredient[];
  steps: BilingualSteps;
}

export interface PantryItem {
  ingredientId: string;
  quantity: number;
  unit: string;
  updatedAt: string;
  expiresAt?: string | null;
}

export interface LocalPriceOverride {
  ingredientId: string;
  priceHTG: number;
  updatedAt: string;
}

export type IngredientBuyMode = "unit" | "pack";

export type FlexibleStapleBuyUnit =
  | "as_needed"
  | "pack"
  | "pound"
  | "bottle";

export interface IngredientPackaging {
  ingredientId: string;
  buyMode: IngredientBuyMode;
  packSize: number;
  packPriceHTG?: number;
  openUnit?: FlexibleStapleBuyUnit;
}

export interface CustomIngredient {
  id: string;
  name: string;
  category: Ingredient["category"];
  defaultUnit: string;
  defaultPriceHTG: number;
  imageUri?: string | null;
  createdAt: string;
  syncedAt?: string | null;
}

export interface IngredientMediaOverride {
  ingredientId: string;
  imageUri: string;
  updatedAt: string;
}

export interface IngredientOverride {
  ingredientId: string;
  customName?: string | null;
  defaultUnit?: string | null;
  updatedAt: string;
  syncedAt?: string | null;
}

export interface MealPlanEntry {
  id: string;
  dayIndex: number; // 0..6
  mealType: MealType;
  recipeId: string;
  servings: number;
}

export interface ShoppingListItem {
  ingredientId: string;
  neededQuantity: number;
  unit: string;
  estimatedCostHTG: number;
  checked: boolean;
  substitutedWithId?: string | null;
}

export interface ParsedQueryIntent {
  rawQuery: string;
  locale: SupportedLocale;
  mentionedIngredientIds: string[];
  mealType?: MealType;
  maxPrepMinutes?: number;
  maxBudgetHTG?: number;
  desiredTags: MealTag[];
}

export interface RecipeRecommendation {
  recipe: Recipe;
  score: number;
  matchedIngredientIds: string[];
  missingIngredientIds: string[];
  estimatedCostHTG: number;
  explanation: BilingualText;
}

export type ActivityLevel = "sedentary" | "moderate" | "active";

export type KitchenEquipment = "stove_gas" | "charcoal" | "blender" | "oven";

export interface UserProfile {
  id: string;
  fullName: string;
  email?: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  activityLevel: ActivityLevel;
  householdSize: number;
  weightGoal: WeightGoal;
  restrictions: DietaryRestriction[];
  equipment: KitchenEquipment[];
  dailyBudgetHTG: number;
  isGuest: boolean;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string | null;
}

export interface AuthUser {
  id: string;
  displayName: string;
  isGuest: boolean;
  email?: string;
}

export interface UserNutritionProfile {
  weightGoal: WeightGoal;
  restrictions: DietaryRestriction[];
  dailyBudgetHTG: number;
}

export interface AICustomMealProposal {
  title: BilingualText;
  summary: BilingualText;
  whyItFits: BilingualText;
  didYouMean?: BilingualText;
  prepMinutes: number;
  estimatedCostHTG: number;
  servings: number;
  ingredients: BilingualList;
  steps: BilingualSteps;
  providerName: string;
}

export interface SavedAIRecipe extends AICustomMealProposal {
  id: string;
  contentHash: string;
  locale: SupportedLocale;
  createdAt: string;
  syncedAt?: string | null;
}

export interface CookingHistoryEntry {
  id: string;
  recipeId: string;
  title: BilingualText;
  cookedAt: string;
  servings: number;
  estimatedCostHTG: number;
  caloriesPerServing: number;
  syncedAt?: string | null;
}
