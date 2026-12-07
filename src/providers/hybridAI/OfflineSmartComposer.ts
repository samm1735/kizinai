import { APP_CONFIG } from "../../config/app.config";
import { parseOfflineQuery } from "../../core/engine/nlpParser";
import {
  estimateRecipeCostHTG,
  isExpiringSoon,
  isRecipeSafeForProfile,
} from "../../core/engine/recommender";
import { formatDisplayQuantity } from "../../core/engine/units";
import { ProposeCustomMealParams } from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  KitchenEquipment,
  Recipe,
  RecipeStep,
} from "../../core/interfaces/types";
import { INGREDIENT_BY_ID, RECIPES, SUBSTITUTIONS } from "../../data";
import { formatUnit } from "../../i18n";
import { DietaryRestriction, useAppStore } from "../../store/useAppStore";
import { useKitchenStore } from "../../store/useKitchenStore";

export const OFFLINE_SMART_COMPOSER_NAME = "offline-smart-composer";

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

const STOP_WORDS = new Set([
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

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTokens(raw: string): string[] {
  const norm = normalizeText(raw);
  if (!norm) return [];
  const all = norm.split(" ").filter((t) => t.length >= 2);
  const meaningful = all.filter((t) => !STOP_WORDS.has(t));
  return meaningful.length > 0 ? meaningful : all;
}

function isSubstituteSafe(
  ingredientId: string,
  restrictions: DietaryRestriction[],
): boolean {
  const ing = INGREDIENT_BY_ID[ingredientId];
  if (!ing) return false;
  for (const r of restrictions) {
    if (r === "vegetarian" && NON_VEGETARIAN_IDS.has(ingredientId)) {
      return false;
    }
    if (ing.allergens.includes(r)) {
      return false;
    }
  }
  return true;
}

function findBestSafeSubstitute(
  ingredientId: string,
  pantryIds: Set<string>,
  restrictions: DietaryRestriction[],
): { ingredientId: string; inPantry: boolean } | null {
  const options = SUBSTITUTIONS[ingredientId];
  if (!options || options.length === 0) return null;

  const safeOptions = options.filter((opt) =>
    isSubstituteSafe(opt.ingredientId, restrictions),
  );
  if (safeOptions.length === 0) return null;

  const inPantryOption = safeOptions.find((opt) =>
    pantryIds.has(opt.ingredientId),
  );
  if (inPantryOption) {
    return { ingredientId: inPantryOption.ingredientId, inPantry: true };
  }
  return { ingredientId: safeOptions[0].ingredientId, inPantry: false };
}

function stepToPlainText(step: RecipeStep): string {
  if (typeof step === "string") return step;
  return [step.title, ...(step.substeps ?? [])].join(" ");
}

function matchesEquipment(
  recipe: Recipe,
  equipment?: KitchenEquipment[],
): boolean {
  if (!equipment || equipment.length === 0) return true;
  const stepsNorm = normalizeText(
    `${recipe.steps.ht.map(stepToPlainText).join(" ")} ${recipe.steps.fr.map(stepToPlainText).join(" ")}`,
  );
  if (
    !equipment.includes("blender") &&
    /\b(blend|blender|blennde|mixeur|mixer|mixez)\b/.test(stepsNorm)
  ) {
    return false;
  }
  if (
    !equipment.includes("oven") &&
    /\b(oven|four|au four|enfournez|nan fou)\b/.test(stepsNorm)
  ) {
    return false;
  }
  return true;
}

function sanitizeCreole(text: string): string {
  return text
    .replace(/\bbannann\s+plantyen\b/gi, "Bannann")
    .replace(/\bbannann\s+ptyen\b/gi, "Bannann")
    .replace(/\bbannann\s+plantain\b/gi, "Bannann")
    .replace(/\bòflayn\b/gi, "san entènèt")
    .trim();
}

function sanitizeStepCreole(step: RecipeStep): RecipeStep {
  if (typeof step === "string") {
    return sanitizeCreole(step);
  }
  const title = sanitizeCreole(step.title);
  const substeps = step.substeps
    ?.map(sanitizeCreole)
    .filter((sub) => sub.length > 0);
  return substeps && substeps.length > 0 ? { title, substeps } : { title };
}

export class OfflineSmartComposer {
  private recentProposedIds: string[] = [];

  async proposeCustomMeal(
    params: ProposeCustomMealParams,
  ): Promise<AICustomMealProposal> {
    const usePantryOnly = params.usePantryOnly ?? true;
    const householdSize = Math.max(1, Math.round(params.householdSize || 1));
    const { profile, prompt, locale, equipment, conversationHistory } = params;

    const { pantry, localPriceMap, cookingHistory } =
      useKitchenStore.getState();
    const selectedDepartment = useAppStore.getState().selectedDepartment;

    const pantryIds = new Set(pantry.map((item) => item.ingredientId));
    const expiringSoonIds = new Set(
      pantry
        .filter((item) => isExpiringSoon(item.expiresAt, 3))
        .map((item) => item.ingredientId),
    );
    const recentCookedIds = new Set(
      cookingHistory.slice(0, 6).map((entry) => entry.recipeId),
    );

    const intent = parseOfflineQuery(prompt, locale);
    const normalizedPrompt = normalizeText(prompt);
    const promptTokens = extractTokens(prompt);
    const previousTurnText = normalizeText(
      (conversationHistory ?? []).map((turn) => turn.text).join(" "),
    );

    const wantsCheaper =
      /bon mache|moins cher|ekonomik|economique|budget|bidje|cheap|pas cher/.test(
        normalizedPrompt,
      );
    const wantsQuicker = /rapid|rapide|vit|vite|quick|prese|presse/.test(
      normalizedPrompt,
    );
    const wantsFreshOrSwap =
      /chanje|changer|autre|lot|discover|dekouvri|decouvrir|nouvo|nouveau|swap|remplac/.test(
        normalizedPrompt,
      );

    const safeRecipes = RECIPES.filter((r) =>
      isRecipeSafeForProfile(r, profile.restrictions),
    );
    const candidates = safeRecipes.length > 0 ? safeRecipes : RECIPES;

    const scored = candidates.map((recipe) => {
      const scaledCostHTG = estimateRecipeCostHTG(
        recipe,
        localPriceMap,
        householdSize,
        selectedDepartment,
      );
      const costPerServing = scaledCostHTG / householdSize;

      const matchedIngredients = recipe.ingredients.filter((item) =>
        pantryIds.has(item.ingredientId),
      );
      const missingIngredients = recipe.ingredients.filter(
        (item) => !pantryIds.has(item.ingredientId),
      );
      const matchRatio =
        recipe.ingredients.length > 0
          ? matchedIngredients.length / recipe.ingredients.length
          : 0;

      let score = 0;

      // 1. Prompt & keyword matching
      if (normalizedPrompt.length > 0) {
        const titleNorm = normalizeText(
          `${recipe.title.ht} ${recipe.title.fr}`,
        );
        const descNorm = normalizeText(
          `${recipe.description.ht} ${recipe.description.fr}`,
        );
        const ingText = normalizeText(
          recipe.ingredients
            .map((item) => {
              const ing = INGREDIENT_BY_ID[item.ingredientId];
              return ing
                ? `${ing.name.ht} ${ing.name.fr} ${ing.synonyms.join(" ")}`
                : item.ingredientId;
            })
            .join(" "),
        );

        if (normalizedPrompt.length >= 3 && titleNorm.includes(normalizedPrompt)) {
          score += 65;
        }
        for (const token of promptTokens) {
          if (titleNorm.includes(token)) score += 32;
          if (ingText.includes(token)) score += 22;
          if (descNorm.includes(token)) score += 10;
        }

        const mentionedHits = recipe.ingredients.filter((item) =>
          intent.mentionedIngredientIds.includes(item.ingredientId),
        ).length;
        score += mentionedHits * 20;

        if (intent.mealType && recipe.mealTypes.includes(intent.mealType)) {
          score += 16;
        }
        const tagHits = intent.desiredTags.filter((tag) =>
          recipe.tags.includes(tag),
        ).length;
        score += tagHits * 15;

        if (intent.maxPrepMinutes) {
          score += recipe.prepMinutes <= intent.maxPrepMinutes ? 14 : -12;
        }
        if (intent.maxBudgetHTG) {
          score += scaledCostHTG <= intent.maxBudgetHTG ? 14 : -14;
        }
      }

      // 2. Pantry-only vs Pantry-free (open discovery) scoring
      if (usePantryOnly) {
        score += matchRatio * 55;

        for (const missing of missingIngredients) {
          const sub = findBestSafeSubstitute(
            missing.ingredientId,
            pantryIds,
            profile.restrictions,
          );
          if (sub) {
            score += sub.inPantry ? 10 : 5;
          }
        }

        const usesExpiring = recipe.ingredients.some((item) =>
          expiringSoonIds.has(item.ingredientId),
        );
        if (usesExpiring) {
          score += 12;
        }
      } else {
        // Pantry-free mode: freely pick the best matching or fresh recipe
        if (!recentCookedIds.has(recipe.id)) {
          score += 18;
        } else {
          score -= 14;
        }
        if (recipe.proteinGrams >= 15) {
          score += 5;
        }
      }

      // 3. Profile alignment (budget & weight goal)
      const budgetCap = intent.maxBudgetHTG ?? profile.dailyBudgetHTG;
      if (costPerServing <= budgetCap * 0.45) {
        score += wantsCheaper ? 22 : 10;
      } else if (costPerServing > budgetCap) {
        score -= wantsCheaper ? 24 : 12;
      }
      if (wantsCheaper) {
        score += Math.max(0, 20 - Math.round(costPerServing / 25));
      }

      if (profile.weightGoal === "lose" && recipe.caloriesPerServing <= 400) {
        score += 10;
      } else if (
        profile.weightGoal === "gain" &&
        recipe.caloriesPerServing >= 430
      ) {
        score += 10;
      } else if (
        profile.weightGoal === "maintain" &&
        recipe.proteinGrams >= 14
      ) {
        score += 6;
      }

      if (wantsQuicker && recipe.prepMinutes <= 25) {
        score += 18;
      }

      if (!matchesEquipment(recipe, equipment)) {
        score -= 22;
      }

      // 4. Avoid repeating the exact dish just proposed or in follow-up history
      const htTitleNorm = normalizeText(recipe.title.ht);
      const frTitleNorm = normalizeText(recipe.title.fr);
      if (
        previousTurnText.length > 0 &&
        (previousTurnText.includes(htTitleNorm) ||
          previousTurnText.includes(frTitleNorm))
      ) {
        score -= wantsFreshOrSwap ? 55 : 35;
      }

      const recentIdx = this.recentProposedIds.indexOf(recipe.id);
      if (recentIdx !== -1) {
        // Penalize most recently proposed dishes so "Another idea" cycles smoothly
        score -= 36 - recentIdx * 8;
      }

      return {
        recipe,
        score,
        scaledCostHTG,
        matchedCount: matchedIngredients.length,
        missingIngredients,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const chosen = scored[0];
    const recipe = chosen.recipe;

    // Remember recent proposals (keep last 4)
    this.recentProposedIds = [
      recipe.id,
      ...this.recentProposedIds.filter((id) => id !== recipe.id),
    ].slice(0, 4);

    const scale = householdSize / Math.max(1, recipe.servings);
    const ingredientsHt: string[] = [];
    const ingredientsFr: string[] = [];
    const notedSwapsHt: string[] = [];
    const notedSwapsFr: string[] = [];

    for (const item of recipe.ingredients) {
      const scaledQty = Math.max(0.1, Number((item.quantity * scale).toFixed(2)));
      const ing = INGREDIENT_BY_ID[item.ingredientId];
      const nameHt = sanitizeCreole(ing?.name.ht ?? item.ingredientId);
      const nameFr = ing?.name.fr ?? item.ingredientId;

      let lineHt = `${formatDisplayQuantity(scaledQty, item.unit, item.ingredientId, "recipe", "ht")} ${formatUnit(item.unit, "ht")} ${nameHt}`;
      let lineFr = `${formatDisplayQuantity(scaledQty, item.unit, item.ingredientId, "recipe", "fr")} ${formatUnit(item.unit, "fr")} ${nameFr}`;

      if (usePantryOnly && !pantryIds.has(item.ingredientId)) {
        const sub = findBestSafeSubstitute(
          item.ingredientId,
          pantryIds,
          profile.restrictions,
        );
        if (sub) {
          const subIng = INGREDIENT_BY_ID[sub.ingredientId];
          const subNameHt = sanitizeCreole(subIng?.name.ht ?? sub.ingredientId);
          const subNameFr = subIng?.name.fr ?? sub.ingredientId;
          lineHt += ` (altènativ: ${subNameHt})`;
          lineFr += ` (alternative : ${subNameFr})`;
          notedSwapsHt.push(`${nameHt} → ${subNameHt}`);
          notedSwapsFr.push(`${nameFr} → ${subNameFr}`);
        }
      }

      ingredientsHt.push(lineHt);
      ingredientsFr.push(lineFr);
    }

    const totalCount = recipe.ingredients.length;
    const currency = APP_CONFIG.currency.code;

    const swapSummaryHt =
      notedSwapsHt.length > 0
        ? ` • altènativ lokal: ${notedSwapsHt.slice(0, 2).join(", ")}`
        : "";
    const swapSummaryFr =
      notedSwapsFr.length > 0
        ? ` • échanges locaux : ${notedSwapsFr.slice(0, 2).join(", ")}`
        : "";

    const whyItFits = usePantryOnly
      ? {
          ht: sanitizeCreole(
            `Konpoze san entènèt ak motè lokal la selon pwofil ou : ${chosen.matchedCount}/${totalCount} engredyan nan gadmanje w, ~${chosen.scaledCostHTG} ${currency} pou ${householdSize} pòsyon${swapSummaryHt}.`,
          ),
          fr: `Composé hors ligne avec le moteur local selon votre profil : ${chosen.matchedCount}/${totalCount} ingrédients en stock, ~${chosen.scaledCostHTG} ${currency} pour ${householdSize} portion${householdSize > 1 ? "s" : ""}${swapSummaryFr}.`,
        }
      : {
          ht: sanitizeCreole(
            `Konpoze san entènèt ak motè lokal la an mòd lib selon pwofil ou : ~${chosen.scaledCostHTG} ${currency}, pare nan ${recipe.prepMinutes} min pou ${householdSize} pòsyon.`,
          ),
          fr: `Composé hors ligne avec le moteur local en mode libre selon votre profil : ~${chosen.scaledCostHTG} ${currency}, prêt en ${recipe.prepMinutes} min pour ${householdSize} portion${householdSize > 1 ? "s" : ""}.`,
        };

    return {
      title: {
        ht: sanitizeCreole(recipe.title.ht),
        fr: recipe.title.fr,
      },
      summary: {
        ht: sanitizeCreole(recipe.description.ht),
        fr: recipe.description.fr,
      },
      whyItFits,
      prepMinutes: recipe.prepMinutes,
      estimatedCostHTG: chosen.scaledCostHTG,
      servings: householdSize,
      ingredients: {
        ht: ingredientsHt,
        fr: ingredientsFr,
      },
      steps: {
        ht: recipe.steps.ht.map(sanitizeStepCreole),
        fr: recipe.steps.fr,
      },
      providerName: OFFLINE_SMART_COMPOSER_NAME,
    };
  }
}
