import { SupportedLocale } from "../../config/app.config";
import { INGREDIENTS } from "../../data";
import { MealTag, MealType, ParsedQueryIntent } from "../interfaces/types";

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const TAG_KEYWORDS: Record<MealTag, string[]> = {
  filling: [
    "rassasiant",
    "plen vant",
    "plen",
    "konsistan",
    "consistant",
    "bourratif",
  ],
  light: [
    "leger",
    "leje",
    "pas trop gras",
    "pa two gra",
    "san gres",
    "sans gras",
    "frais",
    "fre",
  ],
  high_protein: ["proteine", "pwoteyin", "muscle", "misk", "fòs", "fos"],
  low_cal: [
    "moins calorique",
    "mwens kalori",
    "regime",
    "rejim",
    "maigrir",
    "pedi pwa",
    "perdre",
  ],
  energizing: ["energetique", "eneji", "energie", "force", "fos"],
  easy_digest: ["facile a digerer", "dijere", "digeste", "dou", "doux"],
  quick: [
    "rapide",
    "rapid",
    "vite",
    "vit",
    "pas beaucoup de temps",
    "pa gen tan",
    "presse",
    "prese",
  ],
  budget: [
    "petit budget",
    "ti bidje",
    "bidje",
    "economique",
    "ekonomik",
    "pas cher",
    "bon mache",
    "abordable",
  ],
};

const MEAL_TYPE_KEYWORDS: Record<MealType, string[]> = {
  breakfast: ["matin", "maten", "petit-dejeuner", "petit dejeuner", "dejene"],
  lunch: ["midi", "dejeuner", "dine"],
  dinner: ["soir", "aswe", "diner", "soupe"],
  snack: ["collation", "gouter", "kolasyon", "ti manje"],
};

export function parseOfflineQuery(
  rawQuery: string,
  locale: SupportedLocale,
): ParsedQueryIntent {
  const norm = normalizeText(rawQuery);

  // 1. Extract mentioned ingredients via bilingual synonyms
  const mentionedIngredientIds: string[] = [];
  for (const ing of INGREDIENTS) {
    const matched = ing.synonyms.some((syn) => {
      const nSyn = normalizeText(syn);
      const regex = new RegExp(
        `(^|\\W)${nSyn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`,
      );
      return regex.test(norm);
    });
    if (matched) {
      mentionedIngredientIds.push(ing.id);
    }
  }

  // 2. Extract meal time
  let mealType: MealType | undefined;
  for (const [type, words] of Object.entries(MEAL_TYPE_KEYWORDS) as Array<
    [MealType, string[]]
  >) {
    if (words.some((w) => norm.includes(normalizeText(w)))) {
      mealType = type;
      break;
    }
  }

  // 3. Extract desired tags
  const desiredTags: MealTag[] = [];
  for (const [tag, words] of Object.entries(TAG_KEYWORDS) as Array<
    [MealTag, string[]]
  >) {
    if (words.some((w) => norm.includes(normalizeText(w)))) {
      desiredTags.push(tag);
    }
  }

  // 4. Extract explicit prep time cap (e.g., "15 min", "20 minit")
  let maxPrepMinutes: number | undefined;
  const timeMatch = norm.match(/(\d{1,3})\s*(min|minit|minutes)/);
  if (timeMatch) {
    maxPrepMinutes = parseInt(timeMatch[1], 10);
  } else if (desiredTags.includes("quick")) {
    maxPrepMinutes = 25;
  }

  // 5. Extract explicit HTG budget cap (e.g., "300 HTG", "250 goud")
  let maxBudgetHTG: number | undefined;
  const budgetMatch = norm.match(/(\d{2,5})\s*(htg|gourdes|gourde|goud|g\b)/);
  if (budgetMatch) {
    maxBudgetHTG = parseInt(budgetMatch[1], 10);
  }

  return {
    rawQuery,
    locale,
    mentionedIngredientIds,
    mealType,
    maxPrepMinutes,
    maxBudgetHTG,
    desiredTags,
  };
}
