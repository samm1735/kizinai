export type SupportedLocale = "ht" | "fr";
export type ThemeMode = "light" | "dark";
export type StorageProviderType = "sqlite" | "supabase";
export type AuthProviderType = "sqlite" | "guest" | "supabase";
export type AIProviderType = "offline" | "hybrid";
export type MediaProviderType = "local" | "supabase" | "r2";

export const APP_CONFIG = {
  appName: "KizinAI",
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
    ai: "offline" as AIProviderType,
    aiTimeoutMs: 3000,
    media: "local" as MediaProviderType,
    mediaBaseUrl: "",
  },
  features: {
    showDemoDataButton: true,
    enableOnlineAIBoost: false,
    enableCloudSync: false,
  },
  defaults: {
    dailyBudgetHTG: 500,
    defaultPlanDays: 7,
    maxRecipeSuggestions: 5,
  },
} as const;
