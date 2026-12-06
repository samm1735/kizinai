export type SupportedLocale = "ht" | "fr";
export type ThemeMode = "light" | "dark";
export type StorageProviderType = "sqlite" | "supabase";
export type AuthProviderType = "sqlite" | "guest" | "supabase";
export type AIProviderType = "hybrid" | "gemini" | "proxy" | "offline";
export type MediaProviderType = "local" | "supabase" | "r2";

export const APP_CONFIG = {
  appName: "KizinAI",
  splashMotto: "Manje pi byen !",
  version: "1.0.0",
  defaultLocale: "ht" as SupportedLocale,
  supportedLocales: ["ht", "fr"] as SupportedLocale[],
  defaultTheme: "light" as ThemeMode,
  currency: {
    code: "HTG",
    symbol: "G",
  },
  providers: {
    storage: "sqlite" as StorageProviderType,
    auth: "sqlite" as AuthProviderType,
    ai: "hybrid" as AIProviderType,
    aiModel: "gemini-3.5-flash-lite",
    aiProxyUrl: process.env.EXPO_PUBLIC_AI_PROXY_URL ?? "",
    aiTimeoutMs: 12000,
    localLLM: {
      modelName: "Gemma 3 1B",
      fileName: "gemma-3-1b-it-Q4_K_M.gguf",
      downloadUrl:
        "https://huggingface.co/unsloth/gemma-3-1b-it-GGUF/resolve/main/gemma-3-1b-it-Q4_K_M.gguf",
      approxSizeMB: 810,
    },
    media: "local" as MediaProviderType,
    mediaBaseUrl: "",
  },
  features: {
    showDemoDataButton: true,
    enableOnlineAIBoost: true,
    enableCloudSync: false,
    allowCustomIngredientPhotos: true,
    debugAILogs: false,
  },
  defaults: {
    dailyBudgetHTG: 500,
    defaultPlanDays: 7,
    maxRecipeSuggestions: 5,
  },
} as const;
