import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import { parseOfflineQuery } from "../../core/engine/nlpParser";
import { AIProvider } from "../../core/interfaces/AIProvider";
import {
    ParsedQueryIntent,
    Recipe,
    UserNutritionProfile,
} from "../../core/interfaces/types";

export class OfflineAIProvider implements AIProvider {
  name = "offline-deterministic-nlp";

  async parseUserQuery(
    rawQuery: string,
    locale: SupportedLocale,
  ): Promise<ParsedQueryIntent> {
    return parseOfflineQuery(rawQuery, locale);
  }

  async explainMatch(params: {
    recipe: Recipe;
    matchedCount: number;
    totalCount: number;
    estimatedCostHTG: number;
    profile: UserNutritionProfile;
    locale: SupportedLocale;
  }): Promise<string> {
    const { recipe, matchedCount, totalCount, estimatedCostHTG, locale } =
      params;
    if (locale === "fr") {
      return `Recommandé car vous avez ${matchedCount}/${totalCount} ingrédients, prêt en ${recipe.prepMinutes} min (~${estimatedCostHTG} ${APP_CONFIG.currency.code}).`;
    }
    return `Nou rekòmande l paske ou gen ${matchedCount}/${totalCount} engredyan yo, li pare nan ${recipe.prepMinutes} min (~${estimatedCostHTG} ${APP_CONFIG.currency.code}).`;
  }
}
