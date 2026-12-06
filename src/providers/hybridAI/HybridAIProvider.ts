import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  AIProvider,
  ProposeCustomMealParams,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  ParsedQueryIntent,
  Recipe,
  UserNutritionProfile,
} from "../../core/interfaces/types";
import { useAppStore } from "../../store/useAppStore";
import { GeminiAIProvider } from "../cloudAI/GeminiAIProvider";
import {
  GemmaLocalProvider,
  getGemmaModelStatus,
} from "../localAI/GemmaLocalProvider";
import { OfflineAIProvider } from "../offlineAI/OfflineAIProvider";
import { OfflineSmartComposer } from "./OfflineSmartComposer";

function debugLog(...args: unknown[]) {
  if (APP_CONFIG.features.debugAILogs) {
    console.log(`[${APP_CONFIG.appName} HYBRID AI]`, ...args);
  }
}

export class HybridAIProvider implements AIProvider {
  name = "hybrid-ai";
  private readonly offline = new OfflineAIProvider();
  private readonly gemini = new GeminiAIProvider();
  private readonly gemma = new GemmaLocalProvider();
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
    const preferOfflineGemma = useAppStore.getState().preferOfflineGemma;

    // 1. Investor Demo / Force On-Device Gemma 3 path
    if (preferOfflineGemma) {
      const gemmaStatus = await getGemmaModelStatus();
      if (gemmaStatus === "ready") {
        try {
          debugLog("preferOfflineGemma enabled; trying on-device Gemma 3 first.");
          return await this.gemma.proposeCustomMeal(params);
        } catch (gemmaError) {
          debugLog(
            "Forced Gemma 3 failed; falling back to OfflineSmartComposer.",
            gemmaError,
          );
          return this.smartComposer.proposeCustomMeal(params);
        }
      }
    }

    // 2. Tier 1: Gemini Online
    try {
      return await this.gemini.proposeCustomMeal(params);
    } catch (geminiError) {
      debugLog("Gemini unavailable; checking Tier 2 on-device Gemma 3.", geminiError);
    }

    // 3. Tier 2: On-Device Gemma 3 (when supported & downloaded)
    try {
      const gemmaStatus = await getGemmaModelStatus();
      if (gemmaStatus === "ready") {
        debugLog("Running Tier 2 on-device Gemma 3.");
        return await this.gemma.proposeCustomMeal(params);
      }
    } catch (gemmaError) {
      debugLog(
        "Tier 2 Gemma 3 failed; falling back to Tier 3 OfflineSmartComposer.",
        gemmaError,
      );
    }

    // 4. Tier 3: Guaranteed OfflineSmartComposer fallback (never crashes)
    return this.smartComposer.proposeCustomMeal(params);
  }
}
