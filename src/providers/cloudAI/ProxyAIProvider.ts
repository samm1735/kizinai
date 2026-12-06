import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  AIProvider,
  AIProviderError,
  ProposeCustomMealParams,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  BilingualList,
  BilingualSteps,
  BilingualText,
  ParsedQueryIntent,
  Recipe,
  RecipeStep,
  UserNutritionProfile,
} from "../../core/interfaces/types";
import { OfflineAIProvider } from "../offlineAI/OfflineAIProvider";

function coerceBilingualText(value: unknown): BilingualText {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return { ht: trimmed, fr: trimmed };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const ht = typeof obj.ht === "string" ? obj.ht.trim() : "";
    const fr = typeof obj.fr === "string" ? obj.fr.trim() : "";
    return { ht: ht || fr, fr: fr || ht };
  }
  return { ht: "", fr: "" };
}

function coerceBilingualList(value: unknown): BilingualList {
  if (Array.isArray(value)) {
    const list = value.filter((x): x is string => typeof x === "string");
    return { ht: list, fr: list };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const ht = Array.isArray(obj.ht)
      ? obj.ht.filter((x): x is string => typeof x === "string")
      : [];
    const fr = Array.isArray(obj.fr)
      ? obj.fr.filter((x): x is string => typeof x === "string")
      : [];
    return {
      ht: ht.length > 0 ? ht : fr,
      fr: fr.length > 0 ? fr : ht,
    };
  }
  return { ht: [], fr: [] };
}

function coerceStepArray(value: unknown): RecipeStep[] {
  if (!Array.isArray(value)) return [];
  const result: RecipeStep[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed) result.push(trimmed);
      continue;
    }
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const title =
        typeof obj.title === "string"
          ? obj.title.trim()
          : typeof obj.text === "string"
            ? obj.text.trim()
            : "";
      const substeps = Array.isArray(obj.substeps)
        ? obj.substeps
            .filter((s): s is string => typeof s === "string")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      if (title) {
        result.push(substeps.length > 0 ? { title, substeps } : { title });
      }
    }
  }
  return result;
}

function coerceBilingualSteps(value: unknown): BilingualSteps {
  if (Array.isArray(value)) {
    const list = coerceStepArray(value);
    return { ht: list, fr: list };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const ht = coerceStepArray(obj.ht);
    const fr = coerceStepArray(obj.fr);
    return {
      ht: ht.length > 0 ? ht : fr,
      fr: fr.length > 0 ? fr : ht,
    };
  }
  return { ht: [], fr: [] };
}

export class ProxyAIProvider implements AIProvider {
  name = "cloud-ai-proxy";
  private readonly offline = new OfflineAIProvider();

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
    const proxyUrl = APP_CONFIG.providers.aiProxyUrl.trim();
    if (!proxyUrl) {
      throw new AIProviderError(
        "MISSING_KEY",
        "Missing EXPO_PUBLIC_AI_PROXY_URL",
      );
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      APP_CONFIG.providers.aiTimeoutMs,
    );

    try {
      const response = await fetch(proxyUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          ...params,
          currencyCode: APP_CONFIG.currency.code,
          model: APP_CONFIG.providers.aiModel,
        }),
      });

      if (response.status === 429) {
        throw new AIProviderError("RATE_LIMIT", "AI proxy rate limit reached");
      }
      if (response.status === 401 || response.status === 403) {
        throw new AIProviderError("MISSING_KEY", "AI proxy unauthorized");
      }
      if (!response.ok) {
        throw new AIProviderError(
          "FAILED",
          `AI proxy request failed (${response.status})`,
        );
      }

      const payload = (await response.json()) as Record<string, unknown>;
      const title = coerceBilingualText(payload.title);
      const ingredients = coerceBilingualList(payload.ingredients);
      const steps = coerceBilingualSteps(payload.steps);

      if (
        (!title.ht && !title.fr) ||
        ingredients.ht.length === 0 ||
        steps.ht.length === 0
      ) {
        throw new AIProviderError("FAILED", "Invalid AI proxy payload");
      }

      const didYouMean = coerceBilingualText(payload.didYouMean);

      return {
        title,
        summary: coerceBilingualText(payload.summary),
        whyItFits: coerceBilingualText(payload.whyItFits),
        didYouMean: didYouMean.ht || didYouMean.fr ? didYouMean : undefined,
        prepMinutes: Math.max(
          1,
          Math.round(Number(payload.prepMinutes ?? 25) || 25),
        ),
        estimatedCostHTG: Math.max(
          0,
          Math.round(Number(payload.estimatedCostHTG ?? 250) || 250),
        ),
        servings: Math.max(
          1,
          Math.round(
            Number(payload.servings ?? params.householdSize) ||
              params.householdSize,
          ),
        ),
        ingredients,
        steps,
        providerName:
          typeof payload.providerName === "string" && payload.providerName
            ? payload.providerName
            : this.name,
      };
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new AIProviderError("TIMEOUT", "AI proxy request timed out");
      }
      if (
        error instanceof TypeError ||
        (error instanceof Error &&
          /network|fetch|offline|internet/i.test(error.message))
      ) {
        throw new AIProviderError("OFFLINE", "No internet connection");
      }
      throw new AIProviderError(
        "FAILED",
        error instanceof Error ? error.message : "AI proxy error",
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
