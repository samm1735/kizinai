import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  AIProvider,
  AIProviderError,
  ProposeCustomMealParams,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  BilingualList,
  BilingualText,
  KitchenEquipment,
  ParsedQueryIntent,
  Recipe,
  UserNutritionProfile,
} from "../../core/interfaces/types";
import { OfflineAIProvider } from "../offlineAI/OfflineAIProvider";

interface RawMealJson {
  title?: unknown;
  summary?: unknown;
  whyItFits?: unknown;
  didYouMean?: unknown;
  prepMinutes?: unknown;
  estimatedCostHTG?: unknown;
  servings?: unknown;
  ingredients?: unknown;
  steps?: unknown;
}

function debugLog(...args: unknown[]) {
  if (APP_CONFIG.features.debugAILogs) {
    console.log(`[${APP_CONFIG.appName} AI DEBUG]`, ...args);
  }
}

function sanitizeHaitianCreole(text: string): string {
  return text
    .replace(/\bbannann\s+plantyen\b/gi, "Bannann")
    .replace(/\bbannann\s+ptyen\b/gi, "Bannann")
    .replace(/\bbannann\s+plantain\b/gi, "Bannann")
    .replace(/\bòflayn\b/gi, "san entènèt")
    .trim();
}

function extractCleanJson(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1).trim();
  }
  return cleaned;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const text = record.text ?? record.name ?? record.step;
        return typeof text === "string" ? text.trim() : "";
      }
      return "";
    })
    .filter((item) => item.length > 0);
}

function toBilingualText(value: unknown): BilingualText {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return { ht: sanitizeHaitianCreole(trimmed), fr: trimmed };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const rawHt = typeof obj.ht === "string" ? obj.ht.trim() : "";
    const rawFr = typeof obj.fr === "string" ? obj.fr.trim() : "";
    return {
      ht: sanitizeHaitianCreole(rawHt || rawFr),
      fr: rawFr || sanitizeHaitianCreole(rawHt),
    };
  }
  return { ht: "", fr: "" };
}

function toOptionalBilingualText(value: unknown): BilingualText | undefined {
  const parsed = toBilingualText(value);
  if (!parsed.ht && !parsed.fr) return undefined;
  return parsed;
}

function toBilingualList(value: unknown): BilingualList {
  if (Array.isArray(value)) {
    const arr = toStringArray(value);
    return { ht: arr.map(sanitizeHaitianCreole), fr: arr };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const rawHt = toStringArray(obj.ht).map(sanitizeHaitianCreole);
    const rawFr = toStringArray(obj.fr);
    return {
      ht: rawHt.length > 0 ? rawHt : rawFr.map(sanitizeHaitianCreole),
      fr: rawFr.length > 0 ? rawFr : rawHt,
    };
  }
  return { ht: [], fr: [] };
}

function toPositiveNumber(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : fallback;
}

const EQUIPMENT_LABELS: Record<KitchenEquipment, string> = {
  stove_gas: "gas/recho stove",
  charcoal: "charcoal stove (recho chabon)",
  blender: "blender",
  oven: "oven",
};

function buildGeminiPrompt(params: ProposeCustomMealParams): string {
  const {
    prompt,
    locale,
    pantryNames,
    profile,
    userName,
    householdSize,
    equipment,
    conversationHistory,
    usePantryOnly = true,
  } = params;

  const pantrySummary =
    pantryNames.length > 0 ? pantryNames.join(", ") : "standard Haitian staples";
  const restrictionsSummary =
    profile.restrictions.length > 0
      ? profile.restrictions.join(", ")
      : "none";
  const activeEquipment =
    equipment && equipment.length > 0 ? equipment : (["stove_gas"] as KitchenEquipment[]);
  const equipmentSummary = activeEquipment
    .map((eq) => EQUIPMENT_LABELS[eq] ?? eq)
    .join(", ");
  const recentTurns = (conversationHistory ?? []).slice(-4);

  const userRequest =
    prompt.trim().length > 0
      ? prompt.trim()
      : usePantryOnly
        ? locale === "fr"
          ? "Propose un bon repas haïtien équilibré avec ce que j'ai."
          : "Pwopoze yon bon plat ayisyen ekilibre ak sa m genyen."
        : locale === "fr"
          ? "Propose une excellente recette haïtienne équilibrée et savoureuse en mode libre."
          : "Pwopoze yon bon resèt ayisyen ekilibre e gou an mòd lib.";

  const pantryRuleLine = usePantryOnly
    ? `- Pantry on hand (prioritize these ingredients): ${pantrySummary}`
    : `- Pantry scope (OPEN / PANTRY-FREE MODE): Do NOT restrict the recipe to the user's pantry—propose the best authentic/creative recipe matching their request even if they own none of the ingredients yet (still strictly respect allergies, budget, household size, and Haitian context). (User's current pantry for reference only: ${pantrySummary})`;

  const conversationBlock =
    recentTurns.length > 0
      ? [
          ``,
          `Recent conversation history (refine or adjust the previous meal proposal according to the user's latest follow-up request):`,
          ...recentTurns.map(
            (turn) =>
              `- ${turn.role === "assistant" ? "Previous proposal" : "User"}: ${turn.text}`,
          ),
        ]
      : [];

  return [
    `You are a helpful, everyday Haitian home-cooking assistant.`,
    `Respond ONLY with a single valid JSON object (no markdown, no extra text).`,
    `Provide EVERY text field and array in BOTH natural Haitian Creole ("ht") AND natural French ("fr"): title, summary, whyItFits, didYouMean, ingredients, and steps.`,
    ``,
    `STRICT BILINGUAL TRANSLATION RULES (CRITICAL):`,
    `- Even if the user's request or pantry list is in only one language, you MUST write BOTH genuine, idiomatic Haitian Creole in "ht" AND genuine, idiomatic French in "fr" for EVERY field (title, summary, whyItFits, didYouMean, ingredients, and steps).`,
    `- "ht" MUST be natural Haitian Creole — NEVER copy French text into "ht".`,
    `- "fr" MUST be natural French — NEVER leave Haitian Creole text or words untranslated inside "fr" (except authentic dish names when appropriate, explained in French).`,
    `- Both "ht" and "fr" arrays for "ingredients" and "steps" must describe the exact same recipe with matching items/steps.`,
    ``,
    `STRICT Haitian Creole ("ht") vocabulary & Haitian market measurement rules:`,
    `- ALWAYS use "Bannann" for green/cooking plantain (NEVER "bannann plantyen", "bannann ptyen", or "bannann plantain").`,
    `- ALWAYS use "Fig" for sweet yellow banana.`,
    `- ALWAYS use "Anrejistre" for save (NEVER "sove").`,
    `- ALWAYS use "San entènèt" for offline (NEVER "òflayn").`,
    `- For dry grains, rice, beans, cornmeal, oats, and flour: ALWAYS use authentic Haitian market measurements — in "ht" use "ti mamit", "doum", or "gwo mamit" (NEVER "tas"); in "fr" use "petite marmite", "« doum »", or "grande marmite" (NEVER "tasse").`,
    ``,
    `User context:`,
    `- Name: ${userName || "Guest"}`,
    `- Active language: ${locale}`,
    `- Latest request: "${userRequest}"`,
    pantryRuleLine,
    `- Household servings: ${householdSize}`,
    `- Daily budget: ${profile.dailyBudgetHTG} ${APP_CONFIG.currency.code}`,
    `- Weight goal: ${profile.weightGoal}`,
    `- Available kitchen equipment (STRICT: ONLY suggest cooking steps compatible with this equipment — if no blender, do NOT ask to blend; if no oven, do NOT bake): ${equipmentSummary}`,
    `- STRICT dietary restrictions/allergies (NEVER include forbidden items): ${restrictionsSummary}`,
    ...conversationBlock,
    ``,
    `Return JSON with these exact keys:`,
    `{`,
    `  "title": { "ht": "Short appetizing Haitian meal name in natural Kreyòl", "fr": "Nom appétissant du plat en français naturel" },`,
    `  "summary": { "ht": "1 concise sentence in natural Kreyòl", "fr": "1 phrase concise en français naturel" },`,
    `  "whyItFits": { "ht": "1 concise sentence explaining why it fits pantry/budget/goal in natural Kreyòl", "fr": "1 phrase concise expliquant pourquoi ce plat convient en français naturel" },`,
    `  "didYouMean": { "ht": "Optional short line starting with 'Èske w ap chèche...' if vague/misspelled, else ''", "fr": "Ligne optionnelle commençant par 'Vous cherchez peut-être...' si vague, sinon ''" },`,
    `  "prepMinutes": 25,`,
    `  "estimatedCostHTG": 250,`,
    `  "servings": ${householdSize},`,
    `  "ingredients": {`,
    `    "ht": ["quantity + unit + ingredient in natural Kreyòl"],`,
    `    "fr": ["quantité + unité + ingrédient en français naturel"]`,
    `  },`,
    `  "steps": {`,
    `    "ht": ["Clear short cooking step 1 in natural Kreyòl", "Step 2"],`,
    `    "fr": ["Étape claire 1 en français naturel", "Étape 2"]`,
    `  }`,
    `}`,
  ].join("\n");
}

function classifyFetchError(error: unknown): AIProviderError {
  if (error instanceof AIProviderError) return error;

  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return new AIProviderError("TIMEOUT", "AI request timed out");
    }
    const msg = error.message.toLowerCase();
    if (
      error instanceof TypeError ||
      msg.includes("network") ||
      msg.includes("failed to fetch") ||
      msg.includes("offline") ||
      msg.includes("internet")
    ) {
      return new AIProviderError("OFFLINE", "No internet connection");
    }
    return new AIProviderError("FAILED", error.message);
  }

  return new AIProviderError("FAILED", "Unexpected AI error");
}

export class GeminiAIProvider implements AIProvider {
  name = `gemini:${APP_CONFIG.providers.aiModel}`;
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
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() ?? "";
    debugLog("API key check:", {
      present: apiKey.length > 0,
      length: apiKey.length,
      prefix: apiKey.length >= 4 ? `${apiKey.slice(0, 4)}...` : "(none)",
    });

    if (!apiKey) {
      throw new AIProviderError(
        "MISSING_KEY",
        "Missing EXPO_PUBLIC_GEMINI_API_KEY",
      );
    }

    const baseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${APP_CONFIG.providers.aiModel}:generateContent`;
    const endpoint = `${baseUrl}?key=${encodeURIComponent(apiKey)}`;
    debugLog("Sending request:", {
      url: baseUrl,
      model: APP_CONFIG.providers.aiModel,
      locale: params.locale,
      pantryCount: params.pantryNames.length,
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      APP_CONFIG.providers.aiTimeoutMs,
    );

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: buildGeminiPrompt(params) }],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
          },
        }),
      });

      debugLog("HTTP status:", response.status);

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "(unreadable)");
        debugLog("Non-200 error body:", {
          status: response.status,
          body: errorBody.slice(0, 800),
        });

        if (response.status === 429) {
          throw new AIProviderError("RATE_LIMIT", "Gemini rate limit reached");
        }
        if (response.status === 401 || response.status === 403) {
          throw new AIProviderError("MISSING_KEY", "Invalid Gemini API key");
        }
        throw new AIProviderError(
          "FAILED",
          `Gemini request failed (${response.status})`,
        );
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
          finishReason?: string;
        }>;
      };

      const rawText =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";

      if (!rawText) {
        debugLog(
          "Empty candidate text. Raw envelope:",
          JSON.stringify(data).slice(0, 600),
        );
        throw new AIProviderError("FAILED", "Empty Gemini response");
      }

      let parsed: RawMealJson;
      try {
        parsed = JSON.parse(extractCleanJson(rawText)) as RawMealJson;
      } catch (parseErr) {
        debugLog("JSON.parse failed:", {
          error:
            parseErr instanceof Error ? parseErr.message : String(parseErr),
          rawCandidateText: rawText.slice(0, 800),
        });
        throw new AIProviderError("FAILED", "Malformed JSON from Gemini");
      }

      const title = toBilingualText(parsed.title);
      const ingredients = toBilingualList(parsed.ingredients);
      const steps = toBilingualList(parsed.steps);

      if (
        (!title.ht && !title.fr) ||
        (ingredients.ht.length === 0 && ingredients.fr.length === 0) ||
        (steps.ht.length === 0 && steps.fr.length === 0)
      ) {
        debugLog("Incomplete meal proposal payload:", rawText.slice(0, 800));
        throw new AIProviderError("FAILED", "Incomplete meal proposal");
      }

      return {
        title,
        summary: toBilingualText(parsed.summary),
        whyItFits: toBilingualText(parsed.whyItFits),
        didYouMean: toOptionalBilingualText(parsed.didYouMean),
        prepMinutes: toPositiveNumber(parsed.prepMinutes, 25),
        estimatedCostHTG: toPositiveNumber(
          parsed.estimatedCostHTG,
          Math.round(params.profile.dailyBudgetHTG * 0.5),
        ),
        servings: toPositiveNumber(parsed.servings, params.householdSize),
        ingredients,
        steps,
        providerName: this.name,
      };
    } catch (error) {
      const classified = classifyFetchError(error);
      debugLog("Request failed:", {
        code: classified.code,
        message: classified.message,
      });
      throw classified;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
