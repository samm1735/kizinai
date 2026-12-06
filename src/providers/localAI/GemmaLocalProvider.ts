import * as FileSystem from "expo-file-system/legacy";
import { NativeModules, Platform, TurboModuleRegistry } from "react-native";
import { APP_CONFIG } from "../../config/app.config";
import {
  formatDisplayQuantity,
  sanitizeAIIngredientLine,
} from "../../core/engine/units";
import {
  AIProviderError,
  ProposeCustomMealParams,
} from "../../core/interfaces/AIProvider";
import {
  AICustomMealProposal,
  BilingualList,
  BilingualSteps,
  BilingualText,
  KitchenEquipment,
  RecipeStep,
} from "../../core/interfaces/types";

export const GEMMA_LOCAL_PROVIDER_NAME = "gemma-3-on-device";

export type GemmaModelStatus = "unsupported" | "not_downloaded" | "ready";

interface LlamaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface LlamaCompletionResult {
  text?: string;
  content?: string;
}

interface LlamaContextLike {
  completion(params: {
    messages: LlamaMessage[];
    n_predict?: number;
    temperature?: number;
  }): Promise<LlamaCompletionResult>;
  clearCache?: (clearData?: boolean) => Promise<void>;
  release?: () => Promise<void>;
}

interface LlamaModuleLike {
  initLlama: (params: {
    model: string;
    n_ctx?: number;
    n_gpu_layers?: number;
  }) => Promise<LlamaContextLike>;
}

interface RawGemmaMealJson {
  title?: unknown;
  summary?: unknown;
  whyItFits?: unknown;
  prepMinutes?: unknown;
  estimatedCostHTG?: unknown;
  servings?: unknown;
  ingredients?: unknown;
  steps?: unknown;
}

const MIN_VALID_MODEL_BYTES = 10 * 1024 * 1024; // 10 MB sanity floor

let cachedContext: LlamaContextLike | null = null;
let pendingInitPromise: Promise<LlamaContextLike> | null = null;

function debugLog(...args: unknown[]) {
  if (APP_CONFIG.features.debugAILogs) {
    console.log(`[${APP_CONFIG.appName} GEMMA LOCAL]`, ...args);
  }
}

function hasNativeLlamaBinary(): boolean {
  if (Platform.OS === "web") return false;
  try {
    const turbo = TurboModuleRegistry?.get?.("RNLlama");
    if (turbo) return true;
  } catch {
    // Ignore and check legacy NativeModules
  }
  try {
    if (NativeModules && "RNLlama" in NativeModules && NativeModules.RNLlama) {
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

function loadLlamaModule(): LlamaModuleLike | null {
  if (!hasNativeLlamaBinary()) return null;
  try {
    // Guarded lazy dynamic require so Expo Go never crashes
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("llama.rn") as Partial<LlamaModuleLike> | undefined;
    if (mod && typeof mod.initLlama === "function") {
      return mod as LlamaModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

export function isNativeGemmaSupported(): boolean {
  return loadLlamaModule() !== null;
}

export function getGemmaModelPath(): string {
  const baseDir = FileSystem.documentDirectory ?? "";
  return `${baseDir}${APP_CONFIG.providers.localLLM.fileName}`;
}

function getGemmaTempDownloadPath(): string {
  return `${getGemmaModelPath()}.downloading`;
}

export async function getGemmaModelStatus(): Promise<GemmaModelStatus> {
  if (!isNativeGemmaSupported()) {
    return "unsupported";
  }

  try {
    const path = getGemmaModelPath();
    if (!path) return "not_downloaded";
    const info = await FileSystem.getInfoAsync(path);
    if (
      info.exists &&
      !info.isDirectory &&
      typeof info.size === "number" &&
      info.size >= MIN_VALID_MODEL_BYTES
    ) {
      return "ready";
    }
    return "not_downloaded";
  } catch {
    return "not_downloaded";
  }
}

export async function downloadGemmaModel(
  onProgress: (pct: number) => void,
): Promise<void> {
  if (!isNativeGemmaSupported()) {
    throw new Error("On-device Gemma 3 requires a standalone native build.");
  }

  const finalPath = getGemmaModelPath();
  const tempPath = getGemmaTempDownloadPath();
  if (!finalPath) {
    throw new Error("Document directory unavailable.");
  }

  const fallbackTotalBytes =
    APP_CONFIG.providers.localLLM.approxSizeMB * 1024 * 1024;
  let lastReportedPct = -1;

  onProgress(0);

  await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(() => {});

  const downloadResumable = FileSystem.createDownloadResumable(
    APP_CONFIG.providers.localLLM.downloadUrl,
    tempPath,
    {},
    (progressData) => {
      const total =
        progressData.totalBytesExpectedToWrite > 0
          ? progressData.totalBytesExpectedToWrite
          : fallbackTotalBytes;
      const pct = Math.min(
        99,
        Math.max(0, Math.round((progressData.totalBytesWritten / total) * 100)),
      );
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        onProgress(pct);
      }
    },
  );

  try {
    const result = await downloadResumable.downloadAsync();
    if (!result || result.status < 200 || result.status >= 300) {
      throw new Error(
        `Model download failed (HTTP ${result?.status ?? "unknown"})`,
      );
    }

    const tempInfo = await FileSystem.getInfoAsync(tempPath);
    if (
      !tempInfo.exists ||
      tempInfo.isDirectory ||
      (tempInfo.size ?? 0) < MIN_VALID_MODEL_BYTES
    ) {
      throw new Error("Downloaded model file is incomplete.");
    }

    await FileSystem.deleteAsync(finalPath, { idempotent: true }).catch(
      () => {},
    );
    await FileSystem.moveAsync({ from: tempPath, to: finalPath });
    onProgress(100);
  } catch (error) {
    await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(
      () => {},
    );
    throw error;
  }
}

export async function releaseGemmaContext(): Promise<void> {
  const ctx = cachedContext;
  cachedContext = null;
  pendingInitPromise = null;
  if (ctx?.release) {
    try {
      await ctx.release();
    } catch {
      // Ignore release errors
    }
  }
}

export async function deleteGemmaModel(): Promise<void> {
  await releaseGemmaContext();
  const finalPath = getGemmaModelPath();
  const tempPath = getGemmaTempDownloadPath();
  if (finalPath) {
    await FileSystem.deleteAsync(finalPath, { idempotent: true }).catch(
      () => {},
    );
  }
  if (tempPath) {
    await FileSystem.deleteAsync(tempPath, { idempotent: true }).catch(
      () => {},
    );
  }
}

async function getOrInitLlamaContext(): Promise<LlamaContextLike> {
  if (cachedContext) return cachedContext;
  if (pendingInitPromise) return pendingInitPromise;

  const llama = loadLlamaModule();
  if (!llama) {
    throw new AIProviderError("OFFLINE", "Native llama.rn unavailable");
  }

  const modelPath = getGemmaModelPath();
  pendingInitPromise = llama
    .initLlama({
      model: modelPath,
      n_ctx: 2048,
      n_gpu_layers: 0,
    })
    .then((ctx) => {
      cachedContext = ctx;
      pendingInitPromise = null;
      return ctx;
    })
    .catch((err) => {
      pendingInitPromise = null;
      throw err;
    });

  return pendingInitPromise;
}

function sanitizeCreole(text: string): string {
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
        const rec = item as Record<string, unknown>;
        const txt = rec.text ?? rec.name ?? rec.step;
        return typeof txt === "string" ? txt.trim() : "";
      }
      return "";
    })
    .filter((line) => line.length > 0);
}

function toBilingualText(value: unknown): BilingualText {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return { ht: sanitizeCreole(trimmed), fr: trimmed };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const rawHt = typeof obj.ht === "string" ? obj.ht.trim() : "";
    const rawFr = typeof obj.fr === "string" ? obj.fr.trim() : "";
    return {
      ht: sanitizeCreole(rawHt || rawFr),
      fr: rawFr || sanitizeCreole(rawHt),
    };
  }
  return { ht: "", fr: "" };
}

function toBilingualList(value: unknown): BilingualList {
  if (Array.isArray(value)) {
    const arr = toStringArray(value);
    return { ht: arr.map(sanitizeCreole), fr: arr };
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const rawHt = toStringArray(obj.ht).map(sanitizeCreole);
    const rawFr = toStringArray(obj.fr);
    return {
      ht: rawHt.length > 0 ? rawHt : rawFr.map(sanitizeCreole),
      fr: rawFr.length > 0 ? rawFr : rawHt,
    };
  }
  return { ht: [], fr: [] };
}

function toRecipeStepArray(value: unknown, isCreole: boolean): RecipeStep[] {
  if (!Array.isArray(value)) return [];
  const clean = (s: string) => (isCreole ? sanitizeCreole(s) : s.trim());
  const result: RecipeStep[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const txt = clean(item);
      if (txt) result.push(txt);
      continue;
    }
    if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const rawTitle = rec.title ?? rec.text ?? rec.step;
      const title = typeof rawTitle === "string" ? clean(rawTitle) : "";
      const substeps = toStringArray(rec.substeps).map(clean).filter(Boolean);
      if (title) {
        result.push(substeps.length > 0 ? { title, substeps } : { title });
      }
    }
  }
  return result;
}

function toBilingualSteps(value: unknown): BilingualSteps {
  if (Array.isArray(value)) {
    return {
      ht: toRecipeStepArray(value, true),
      fr: toRecipeStepArray(value, false),
    };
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
  stove_gas: "gas stove",
  charcoal: "charcoal stove",
  blender: "blender",
  oven: "oven",
};

function buildGemmaMessages(params: ProposeCustomMealParams): LlamaMessage[] {
  const usePantryOnly = params.usePantryOnly ?? true;
  const pantrySummary =
    params.pantryItems && params.pantryItems.length > 0
      ? params.pantryItems
          .slice(0, 14)
          .map(
            (item) =>
              `${item.name} (${formatDisplayQuantity(item.quantity, item.unit, undefined, "pantry", params.locale)} ${item.unit})`,
          )
          .join(", ")
      : params.pantryNames.length > 0
        ? params.pantryNames.slice(0, 14).join(", ")
        : "basic Haitian staples";
  const allergies =
    params.profile.restrictions.length > 0
      ? params.profile.restrictions.join(", ")
      : "none";
  const equip =
    params.equipment && params.equipment.length > 0
      ? params.equipment.map((e) => EQUIPMENT_LABELS[e] ?? e).join(", ")
      : "gas stove";
  const request =
    params.prompt.trim() ||
    (params.locale === "fr"
      ? "Propose un plat haïtien équilibré."
      : "Pwopoze yon bon plat ayisyen ekilibre.");

  const customNote =
    params.customPantryNames && params.customPantryNames.length > 0
      ? ` Include user's custom pantry items by exact name when fitting: ${params.customPantryNames.join(", ")}.`
      : "";

  const scopeInstruction = usePantryOnly
    ? `Actively use pantry items by exact name and respect their stored units: ${pantrySummary}.${customNote}`
    : `OPEN MODE: Do NOT restrict to pantry; propose the best Haitian dish for the request.${customNote}`;

  const systemPrompt = [
    `You are a Haitian home-cooking assistant. Output ONLY one valid JSON object (no markdown, no extra text).`,
    `Write EVERY text field in BOTH Haitian Creole ("ht") and French ("fr").`,
    `Kreyòl & culinary unit rules: use "Bannann" (plantain), "Fig" (sweet banana), "ti mamit"/"doum" for dry grains, "vè"/"verre" for water/milk, "cuillère"/"kuyè" ONLY for oils/butter/pastes/spices/sauces, and "unité"/"tranche"/"morceau"/"portion"/"liv"/"g" for solids. NEVER measure solid cheese (mozzarella, fromage, fwomaj), meat, fish, plantains, eggs, bread, or whole vegetables in spoons unless grated/melted/sauce. Respect user pantry units and ensure every listed ingredient is realistic and used in the steps. NEVER use "tas", "tasse", "tasses", "òflayn", or "bannann plantyen".`,
    `JSON format:`,
    `{"title":{"ht":"...","fr":"..."},"summary":{"ht":"...","fr":"..."},"whyItFits":{"ht":"...","fr":"..."},"prepMinutes":25,"estimatedCostHTG":250,"servings":${params.householdSize},"ingredients":{"ht":["..."],"fr":["..."]},"steps":{"ht":[{"title":"...","substeps":["...","..."]}],"fr":[{"title":"...","substeps":["...","..."]}]}}`,
  ].join("\n");

  const userPrompt = [
    `Request: "${request}"`,
    scopeInstruction,
    `Servings: ${params.householdSize} | Daily budget: ${params.profile.dailyBudgetHTG} ${APP_CONFIG.currency.code} | Goal: ${params.profile.weightGoal}`,
    `Equipment: ${equip} | STRICT Allergies/Restrictions (NEVER include): ${allergies}`,
    `Keep 3 concise steps (2 short substeps each) so JSON fits cleanly.`,
  ].join("\n");

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

export class GemmaLocalProvider {
  name = GEMMA_LOCAL_PROVIDER_NAME;

  async proposeCustomMeal(
    params: ProposeCustomMealParams,
  ): Promise<AICustomMealProposal> {
    const status = await getGemmaModelStatus();
    if (status !== "ready") {
      throw new AIProviderError(
        "OFFLINE",
        `On-device Gemma 3 unavailable (${status})`,
      );
    }

    try {
      const context = await getOrInitLlamaContext();
      if (typeof context.clearCache === "function") {
        await context.clearCache(false).catch(() => {});
      }

      const messages = buildGemmaMessages(params);
      debugLog("Running on-device completion...");
      const result = await context.completion({
        messages,
        n_predict: 550,
        temperature: 0.6,
      });

      const rawText = (result?.content || result?.text || "").trim();
      if (!rawText) {
        throw new AIProviderError("FAILED", "Empty Gemma 3 completion");
      }

      let parsed: RawGemmaMealJson;
      try {
        parsed = JSON.parse(extractCleanJson(rawText)) as RawGemmaMealJson;
      } catch (err) {
        debugLog("Gemma JSON parse failed:", rawText.slice(0, 400), err);
        throw new AIProviderError("FAILED", "Malformed JSON from Gemma 3");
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
        throw new AIProviderError("FAILED", "Incomplete Gemma 3 meal payload");
      }

      return {
        title,
        summary: toBilingualText(parsed.summary),
        whyItFits: toBilingualText(parsed.whyItFits),
        prepMinutes: toPositiveNumber(parsed.prepMinutes, 25),
        estimatedCostHTG: toPositiveNumber(
          parsed.estimatedCostHTG,
          Math.round(params.profile.dailyBudgetHTG * 0.5),
        ),
        servings: toPositiveNumber(parsed.servings, params.householdSize),
        ingredients,
        steps,
        providerName: GEMMA_LOCAL_PROVIDER_NAME,
      };
    } catch (error) {
      if (error instanceof AIProviderError) {
        throw error;
      }
      debugLog("Gemma inference error:", error);
      throw new AIProviderError(
        "FAILED",
        error instanceof Error ? error.message : "On-device Gemma 3 failed",
      );
    }
  }
}
