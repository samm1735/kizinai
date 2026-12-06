import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  AIProvider,
  AIProviderError,
  ProposeCustomMealParams,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  ParsedQueryIntent,
  Recipe,
  UserNutritionProfile,
} from "../../core/interfaces/types";
import { GeminiAIProvider } from "../cloudAI/GeminiAIProvider";
import { OfflineAIProvider } from "../offlineAI/OfflineAIProvider";
import { OfflineSmartComposer } from "./OfflineSmartComposer";

const FALLBACK_ERROR_CODES = new Set([
  "OFFLINE",
  "TIMEOUT",
  "RATE_LIMIT",
  "MISSING_KEY",
  "FAILED",
]);

function debugLog(...args: unknown[]) {
  if (APP_CONFIG.features.debugAILogs) {
    console.log(`[${APP_CONFIG.appName} HYBRID AI]`, ...args);
  }
}

export class HybridAIProvider implements AIProvider {
  name = "hybrid-ai";
  private readonly offline = new OfflineAIProvider();
  private readonly gemini = new GeminiAIProvider();
  private readonly smartComposer = new OfflineSmartComposer();

  async parseUserQuery(
    rawQuery: string,
    locale: SupportedLocale,
  ): Promise<ParsedQueryIntent> {
    return this.offline.parseUserQuery(rawQuery, locale);
  }

  async explainMatch(params: {
    recipe: Recipe;
    matchedCount: number;
    totalCount: number;
    estimatedCostHTG: number;
    profile: UserNutritionProfile;
    locale: SupportedLocale;
  }): Promise<string> {
    return this.offline.explainMatch(params);
  }

  async proposeCustomMeal(
    params: ProposeCustomMealParams,
  ): Promise<AICustomMealProposal> {
    try {
      return await this.gemini.proposeCustomMeal(params);
    } catch (error) {
      if (
        error instanceof AIProviderError &&
        FALLBACK_ERROR_CODES.has(error.code)
      ) {
        debugLog(
          `Gemini unavailable (${error.code}); falling back to OfflineSmartComposer.`,
        );
        return this.smartComposer.proposeCustomMeal(params);
      }
      debugLog(
        "Unexpected error from Gemini; falling back to OfflineSmartComposer.",
        error,
      );
      return this.smartComposer.proposeCustomMeal(params);
    }
  }
}
