import { APP_CONFIG } from "../../config/app.config";
import {
  getIngredientPriceHTG,
  INGREDIENT_BY_ID,
  RECIPES,
} from "../../data";
import { DietaryRestriction } from "../../store/useAppStore";
import {
  MealTag,
  PantryItem,
  ParsedQueryIntent,
  Recipe,
  RecipeRecommendation,
  UserNutritionProfile,
} from "../interfaces/types";

const NON_VEGETARIAN_IDS = new Set([
  "chicken",
  "fish",
  "herring",
  "sausage",
  "shrimp",
  "goat",
  "ground_beef",
  "codfish",
]);

const QUERY_STOP_WORDS = new Set([
  "a",
  "ai",
  "ak",
  "au",
  "aux",
  "avec",
  "de",
  "des",
  "du",
  "en",
  "et",
  "gen",
  "j",
  "je",
  "ki",
  "la",
  "le",
  "les",
  "m",
  "mwen",
  "nan",
  "ou",
  "pa",
  "pou",
  "pour",
  "san",
  "sans",
  "un",
  "une",
  "veux",
  "vle",
  "yo",
  "yon",
]);

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSearchTokens(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const allTokens = normalized.split(" ").filter((t) => t.length >= 2);
  const meaningful = allTokens.filter((t) => !QUERY_STOP_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : allTokens;
}

function getRecipeSearchFields(recipe: Recipe): {
  titleNorm: string;
  descNorm: string;
  ingredientsNorm: string;
} {
  const titleNorm = normalizeSearchText(
    `${recipe.title.ht} ${recipe.title.fr}`,
  );
  const descNorm = normalizeSearchText(
    `${recipe.description.ht} ${recipe.description.fr}`,
  );
  const ingredientParts: string[] = [];
  for (const item of recipe.ingredients) {
    const ing = INGREDIENT_BY_ID[item.ingredientId];
    if (ing) {
      ingredientParts.push(ing.name.ht, ing.name.fr, ...ing.synonyms);
    } else {
      ingredientParts.push(item.ingredientId);
    }
  }
  const ingredientsNorm = normalizeSearchText(ingredientParts.join(" "));
  return { titleNorm, descNorm, ingredientsNorm };
}

function computeBigramSimilarity(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return 0;
  const aBigrams = new Set<string>();
  for (let i = 0; i < a.length - 1; i++) {
    aBigrams.add(a.slice(i, i + 2));
  }
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    if (aBigrams.has(b.slice(i, i + 2))) hits++;
  }
  return hits / Math.max(aBigrams.size, 1);
}

export function isRecipeSafeForProfile(
  recipe: Recipe,
  restrictions: DietaryRestriction[],
): boolean {
  for (const r of restrictions) {
    if (r === "low_sodium") {
      if (!recipe.lowSodium) return false;
      continue;
    }
    if (r === "low_sugar") {
      if (!recipe.lowSugar) return false;
      continue;
    }
    if (r === "vegetarian") {
      const hasMeatOrFish = recipe.ingredients.some((i) =>
        NON_VEGETARIAN_IDS.has(i.ingredientId),
      );
      if (hasMeatOrFish) return false;
      continue;
    }
    if (recipe.allergens.includes(r)) {
      return false;
    }
  }
  return true;
}

export function estimateRecipeCostHTG(
  recipe: Recipe,
  localPriceMap: Record<string, number>,
  servingsOverride?: number,
  selectedDepartment?: string,
): number {
  const scale = servingsOverride ? servingsOverride / recipe.servings : 1;
  const total = recipe.ingredients.reduce((sum, item) => {
    const unitPrice = getIngredientPriceHTG(
      item.ingredientId,
      localPriceMap,
      selectedDepartment,
    );
    return sum + unitPrice * item.quantity * scale;
  }, 0);
  return Math.round(total);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getDaysUntilExpiry(expiresAt?: string | null): number | null {
  if (!expiresAt) return null;
  const targetMs = Date.parse(expiresAt);
  if (!Number.isFinite(targetMs)) return null;
  return Math.ceil((targetMs - Date.now()) / MS_PER_DAY);
}

export function isExpiringSoon(
  expiresAt?: string | null,
  withinDays = 3,
): boolean {
  const days = getDaysUntilExpiry(expiresAt);
  return days !== null && days <= withinDays;
}

function buildRecommendationEntry(params: {
  recipe: Recipe;
  score: number;
  availableIds: Set<string>;
  allDesiredTags: MealTag[];
  localPriceMap: Record<string, number>;
  selectedDepartment?: string;
  usesExpiringSoon?: boolean;
}): RecipeRecommendation {
  const {
    recipe,
    score,
    availableIds,
    allDesiredTags,
    localPriceMap,
    selectedDepartment,
    usesExpiringSoon = false,
  } = params;

  const matchedIngredientIds = recipe.ingredients
    .filter((i) => availableIds.has(i.ingredientId))
    .map((i) => i.ingredientId);
  const missingIngredientIds = recipe.ingredients
    .filter((i) => !availableIds.has(i.ingredientId))
    .map((i) => i.ingredientId);

  const estimatedCostHTG = estimateRecipeCostHTG(
    recipe,
    localPriceMap,
    undefined,
    selectedDepartment,
  );
  const tagHits = allDesiredTags.filter((t) => recipe.tags.includes(t)).length;

  const htReasons: string[] = [
    `Ou gen ${matchedIngredientIds.length}/${recipe.ingredients.length} engredyan yo`,
    `${recipe.prepMinutes} minit`,
    `~${estimatedCostHTG} ${APP_CONFIG.currency.code}`,
  ];
  const frReasons: string[] = [
    `${matchedIngredientIds.length}/${recipe.ingredients.length} ingrédients disponibles`,
    `${recipe.prepMinutes} min`,
    `~${estimatedCostHTG} ${APP_CONFIG.currency.code}`,
  ];

  if (usesExpiringSoon) {
    htReasons.push("itilize sa k ap gate vit");
    frReasons.push("anti-gaspi");
  }

  if (tagHits > 0) {
    htReasons.push("koresponn ak preferans ou");
    frReasons.push("correspond à vos préférences");
  }

  return {
    recipe,
    score: Math.round(score),
    matchedIngredientIds,
    missingIngredientIds,
    estimatedCostHTG,
    explanation: {
      ht: htReasons.join(" • "),
      fr: frReasons.join(" • "),
    },
  };
}

export function recommendRecipes(params: {
  intent: ParsedQueryIntent;
  selectedTags?: MealTag[];
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  selectedDepartment?: string;
  limit?: number;
}): RecipeRecommendation[] {
  const {
    intent,
    selectedTags = [],
    pantry,
    profile,
    localPriceMap,
    selectedDepartment,
    limit = APP_CONFIG.defaults.maxRecipeSuggestions,
  } = params;

  const trimmedQuery = intent.rawQuery.trim();
  const hasQuery = trimmedQuery.length > 0;
  const normalizedQuery = normalizeSearchText(trimmedQuery);
  const queryTokens = extractSearchTokens(trimmedQuery);

  const availableIds = new Set<string>([
    ...pantry.map((p) => p.ingredientId),
    ...intent.mentionedIngredientIds,
  ]);
  const expiringSoonIds = new Set<string>(
    pantry
      .filter((p) => isExpiringSoon(p.expiresAt, 3))
      .map((p) => p.ingredientId),
  );
  const allDesiredTags = Array.from(
    new Set([...intent.desiredTags, ...selectedTags]),
  );

  const safeRecipes = RECIPES.filter((r) =>
    isRecipeSafeForProfile(r, profile.restrictions),
  );

  const scoredEntries: Array<{
    rec: RecipeRecommendation;
    queryMatchScore: number;
  }> = [];

  for (const recipe of safeRecipes) {
    const matchedCount = recipe.ingredients.filter((i) =>
      availableIds.has(i.ingredientId),
    ).length;
    const matchRatio =
      recipe.ingredients.length > 0
        ? matchedCount / recipe.ingredients.length
        : 0;

    const estimatedCostHTG = estimateRecipeCostHTG(
      recipe,
      localPriceMap,
      undefined,
      selectedDepartment,
    );
    let score = matchRatio * 55;
    let queryMatchScore = 0;

    if (hasQuery) {
      const { titleNorm, descNorm, ingredientsNorm } =
        getRecipeSearchFields(recipe);

      if (normalizedQuery.length >= 2 && titleNorm.includes(normalizedQuery)) {
        queryMatchScore += 75;
      }

      for (const token of queryTokens) {
        if (titleNorm.includes(token)) {
          queryMatchScore += 42;
        }
        if (ingredientsNorm.includes(token)) {
          queryMatchScore += 28;
        }
        if (descNorm.includes(token)) {
          queryMatchScore += 14;
        }
      }

      const promptHits = recipe.ingredients.filter((i) =>
        intent.mentionedIngredientIds.includes(i.ingredientId),
      ).length;
      if (promptHits > 0) {
        queryMatchScore += promptHits * 20;
      }

      if (intent.mealType && recipe.mealTypes.includes(intent.mealType)) {
        queryMatchScore += 18;
      }

      const intentTagHits = intent.desiredTags.filter((t) =>
        recipe.tags.includes(t),
      ).length;
      if (intentTagHits > 0) {
        queryMatchScore += intentTagHits * 16;
      }

      if (
        intent.maxPrepMinutes &&
        recipe.prepMinutes <= intent.maxPrepMinutes
      ) {
        queryMatchScore += 12;
      }

      // Filter out unrelated dishes when the user typed a search query
      if (queryMatchScore === 0) {
        continue;
      }

      score += queryMatchScore;
    }

    // Selected quick-preference tag boosts
    const selectedTagHits = selectedTags.filter((t) =>
      recipe.tags.includes(t),
    ).length;
    score += selectedTagHits * 12;

    // Prep time fit
    if (intent.maxPrepMinutes) {
      score += recipe.prepMinutes <= intent.maxPrepMinutes ? 10 : -12;
    }

    // Budget fit
    const cap = intent.maxBudgetHTG ?? profile.dailyBudgetHTG;
    const costPerServing = estimatedCostHTG / recipe.servings;
    if (costPerServing <= cap * 0.45) {
      score += 8;
    } else if (costPerServing > cap) {
      score -= 10;
    }

    // Weight goal alignment
    if (profile.weightGoal === "lose" && recipe.caloriesPerServing <= 400)
      score += 8;
    if (profile.weightGoal === "gain" && recipe.caloriesPerServing >= 430)
      score += 8;
    if (profile.weightGoal === "maintain" && recipe.proteinGrams >= 14)
      score += 5;

    // Anti-waste bonus (+12) if recipe uses any pantry ingredient expiring within 3 days
    const usesExpiringSoon = recipe.ingredients.some((i) =>
      expiringSoonIds.has(i.ingredientId),
    );
    if (usesExpiringSoon) {
      score += 12;
    }

    scoredEntries.push({
      queryMatchScore,
      rec: buildRecommendationEntry({
        recipe,
        score,
        availableIds,
        allDesiredTags,
        localPriceMap,
        selectedDepartment,
        usesExpiringSoon,
      }),
    });
  }

  return scoredEntries
    .sort((a, b) => {
      if (hasQuery && b.queryMatchScore !== a.queryMatchScore) {
        return b.queryMatchScore - a.queryMatchScore;
      }
      return b.rec.score - a.rec.score;
    })
    .slice(0, limit)
    .map((entry) => entry.rec);
}

export function findClosestRecipeSuggestions(params: {
  rawQuery: string;
  pantry: PantryItem[];
  profile: UserNutritionProfile;
  localPriceMap: Record<string, number>;
  selectedDepartment?: string;
  excludeIds?: string[];
  limit?: number;
}): RecipeRecommendation[] {
  const {
    rawQuery,
    pantry,
    profile,
    localPriceMap,
    selectedDepartment,
    excludeIds = [],
    limit = 2,
  } = params;

  const excluded = new Set(excludeIds);
  const availableIds = new Set(pantry.map((p) => p.ingredientId));
  const tokens = extractSearchTokens(rawQuery);

  const safeRecipes = RECIPES.filter(
    (r) => !excluded.has(r.id) && isRecipeSafeForProfile(r, profile.restrictions),
  );

  const ranked = safeRecipes.map((recipe) => {
    const { titleNorm, ingredientsNorm } = getRecipeSearchFields(recipe);
    const words = `${titleNorm} ${ingredientsNorm}`.split(" ");

    let similarityScore = 0;
    for (const token of tokens) {
      let bestWordScore = 0;
      for (const word of words) {
        if (word.startsWith(token.slice(0, Math.min(3, token.length)))) {
          bestWordScore = Math.max(bestWordScore, 0.55);
        }
        bestWordScore = Math.max(
          bestWordScore,
          computeBigramSimilarity(token, word),
        );
      }
      similarityScore += bestWordScore * 40;
    }

    const pantryHits = recipe.ingredients.filter((i) =>
      availableIds.has(i.ingredientId),
    ).length;
    const totalScore = similarityScore + pantryHits * 4;

    return buildRecommendationEntry({
      recipe,
      score: totalScore,
      availableIds,
      allDesiredTags: [],
      localPriceMap,
      selectedDepartment,
    });
  });

  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}
