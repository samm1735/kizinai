import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  formatDisplayQuantity,
  sanitizeAIIngredientLine,
} from "../../core/engine/units";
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
  KitchenEquipment,
  ParsedQueryIntent,
  Recipe,
  RecipeStep,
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

function toRecipeStepArray(value: unknown, isCreole: boolean): RecipeStep[] {
  if (!Array.isArray(value)) return [];
  const clean = (text: string) =>
    isCreole ? sanitizeHaitianCreole(text) : text.trim();
  const steps: RecipeStep[] = [];

  for (const item of value) {
    if (typeof item === "string") {
      const text = clean(item);
      if (text.length > 0) steps.push(text);
      continue;
    }
    if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      const rawTitle = record.title ?? record.text ?? record.step;
      const title = typeof rawTitle === "string" ? clean(rawTitle) : "";
      const substeps = toStringArray(record.substeps).map(clean).filter(Boolean);
      if (title.length > 0) {
        steps.push(substeps.length > 0 ? { title, substeps } : { title });
      }
    }
  }
  return steps;
}

function toBilingualSteps(value: unknown): BilingualSteps {
  if (Array.isArray(value)) {
    const ht = toRecipeStepArray(value, true);
    const fr = toRecipeStepArray(value, false);
    return { ht, fr };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const rawHt = toRecipeStepArray(obj.ht, true);
    const rawFr = toRecipeStepArray(obj.fr, false);
    return {
      ht: rawHt.length > 0 ? rawHt : toRecipeStepArray(obj.fr, true),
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
    pantryItems,
    customPantryNames,
    profile,
    userName,
    householdSize,
    equipment,
    conversationHistory,
    usePantryOnly = true,
  } = params;

  const pantrySummary =
    pantryItems && pantryItems.length > 0
      ? pantryItems
          .map(
            (item) =>
              `${item.name} (${formatDisplayQuantity(item.quantity, item.unit, undefined, "pantry", locale)} ${item.unit})`,
          )
          .join(", ")
      : pantryNames.length > 0
        ? pantryNames.join(", ")
        : "standard Haitian staples";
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
    ? `- Pantry on hand (ACTIVELY incorporate available pantry ingredients using their exact names whenever they fit the dish): ${pantrySummary}`
    : `- Pantry scope (OPEN / PANTRY-FREE MODE): Do NOT restrict the recipe to the user's pantry—propose the best authentic/creative recipe matching their request even if they own none of the ingredients yet (still strictly respect allergies, budget, household size, and Haitian context). (User's current pantry for reference only: ${pantrySummary})`;

  const customPantryLine =
    customPantryNames && customPantryNames.length > 0
      ? usePantryOnly
        ? `- User's custom/specialty pantry items (HIGH PRIORITY — actively feature these by their exact names when fitting the request): ${customPantryNames.join(", ")}`
        : `- User's custom/specialty pantry items (if requested, preserve their exact names in the ingredients list): ${customPantryNames.join(", ")}`
      : null;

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
    `- STRICT MEASUREMENT UNITS & CULINARY REALISM (FORBID "tas", "tasse", and "tasses" everywhere in ingredients AND steps):`,
    `  * Respect each pantry ingredient's stored user unit (e.g., if the user has Mozzarella in "unité", use "unité", "tranche", "morceau", or "boule" — NEVER invent incompatible units).`,
    `  * NO ABSURD UNITS: NEVER measure solid cheeses (mozzarella, cheddar, fromage, fwomaj), meats, fish, plantains, eggs, bread, or whole vegetables in "cuillère" / "c. à s." / "kuyè" (unless explicitly melted, grated, or in a sauce, e.g. "fromage râpé").`,
    `  * Reserve "cuillère" / "kuyè" strictly for oils, butter, pastes, spices, salt, sugar, and sauces.`,
    `  * For dry grains, rice, beans, cornmeal, oats, and flour: ALWAYS use "ti mamit", "doum", or "gwo mamit" in "ht", and "petite marmite", "« doum »", or "grande marmite" in "fr".`,
    `  * For water, milk, and other liquids: ALWAYS use "vè" in "ht" (e.g., "2 vè dlo") and "verre" / "verres" in "fr" (e.g., "2 verres d'eau").`,
    `  * For solids (cheeses, meats, fish, produce, bread, eggs): use "unité"/"inite", "tranche"/"tranch", "morceau"/"mòso", "portion"/"pòsyon", "liv", or "g".`,
    `  * Verify every ingredient listed is physically realistic and actually used in the cooking steps.`,
    `  * NEVER write "tas", "tasse", or "tasses".`,
    ``,
    `User context:`,
    `- Name: ${userName || "Guest"}`,
    `- Active language: ${locale}`,
    `- Latest request: "${userRequest}"`,
    pantryRuleLine,
    ...(customPantryLine ? [customPantryLine] : []),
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
    `    "ht": [`,
    `      { "title": "Main step 1 with timing in natural Kreyòl (e.g. 'Kwit diri a (18 minit)')", "substeps": ["Short beginner-friendly sub-step with heat level/visual cue", "Short actionable sub-step 2"] },`,
    `      { "title": "Main step 2 in natural Kreyòl", "substeps": ["Sub-step 1", "Sub-step 2"] }`,
    `    ],`,
    `    "fr": [`,
    `      { "title": "Étape principale 1 avec durée en français naturel (ex. 'Cuire le riz (18 min)')", "substeps": ["Sous-étape claire avec feu et repère visuel", "Sous-étape pratique 2"] },`,
    `      { "title": "Étape principale 2 en français naturel", "substeps": ["Sous-étape 1", "Sous-étape 2"] }`,
    `    ]`,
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
      const rawIngredients = toBilingualList(parsed.ingredients);
      const ingredients: BilingualList = {
        ht: rawIngredients.ht.map((line) =>
          sanitizeAIIngredientLine(line, "ht", params.pantryItems),
        ),
        fr: rawIngredients.fr.map((line) =>
          sanitizeAIIngredientLine(line, "fr", params.pantryItems),
        ),
      };
      const steps = toBilingualSteps(parsed.steps);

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
