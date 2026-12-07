import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { APP_CONFIG, SupportedLocale, ThemeMode } from "../config/app.config";
import {
  clampDoumInTiMamit,
  DEFAULT_DOUM_IN_TI_MAMIT,
} from "../core/engine/units";
import { Namespace, translate } from "../i18n";

export type WeightGoal = "maintain" | "lose" | "gain";

export type LocationRegionStatus = "unknown" | "in_haiti" | "outside_haiti";

export type DietaryRestriction =
  | "peanuts"
  | "fish"
  | "shellfish"
  | "eggs"
  | "dairy"
  | "gluten"
  | "pork"
  | "vegetarian"
  | "low_sodium"
  | "low_sugar";

interface AppState {
  locale: SupportedLocale;
  theme: ThemeMode;
  hasCompletedOnboarding: boolean;
  weightGoal: WeightGoal;
  restrictions: DietaryRestriction[];
  dailyBudgetHTG: number;
  doumInTiMamit: number;
  favoriteRecipeIds: string[];
  preferOfflineGemma: boolean;
  selectedDepartment: string;
  locationRegionStatus: LocationRegionStatus;

  setLocale: (locale: SupportedLocale) => void;
  toggleLocale: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  setWeightGoal: (goal: WeightGoal) => void;
  toggleRestriction: (restriction: DietaryRestriction) => void;
  setDailyBudgetHTG: (amount: number) => void;
  setDoumInTiMamit: (val: number) => void;
  toggleFavorite: (recipeId: string) => void;
  setPreferOfflineGemma: (value: boolean) => void;
  setSelectedDepartment: (department: string) => void;
  setLocationRegionStatus: (status: LocationRegionStatus) => void;
  t: (
    namespace: Namespace,
    key: string,
    params?: Record<string, string | number>,
  ) => string;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      locale: APP_CONFIG.defaultLocale,
      theme: APP_CONFIG.defaultTheme,
      hasCompletedOnboarding: false,
      weightGoal: "maintain",
      restrictions: [],
      dailyBudgetHTG: APP_CONFIG.defaults.dailyBudgetHTG,
      doumInTiMamit: DEFAULT_DOUM_IN_TI_MAMIT,
      favoriteRecipeIds: [],
      preferOfflineGemma: false,
      selectedDepartment: "West",
      locationRegionStatus: "unknown",

      setLocale: (locale) => set({ locale }),
      toggleLocale: () =>
        set((state) => ({ locale: state.locale === "ht" ? "fr" : "ht" })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      resetOnboarding: () => set({ hasCompletedOnboarding: false }),
      setWeightGoal: (weightGoal) => set({ weightGoal }),
      toggleRestriction: (restriction) =>
        set((state) => ({
          restrictions: state.restrictions.includes(restriction)
            ? state.restrictions.filter((r) => r !== restriction)
            : [...state.restrictions, restriction],
        })),
      setDailyBudgetHTG: (dailyBudgetHTG) => set({ dailyBudgetHTG }),
      setDoumInTiMamit: (val) =>
        set({ doumInTiMamit: clampDoumInTiMamit(val) }),
      toggleFavorite: (recipeId) =>
        set((state) => ({
          favoriteRecipeIds: state.favoriteRecipeIds.includes(recipeId)
            ? state.favoriteRecipeIds.filter((id) => id !== recipeId)
            : [...state.favoriteRecipeIds, recipeId],
        })),
      setPreferOfflineGemma: (preferOfflineGemma) => set({ preferOfflineGemma }),
      setSelectedDepartment: (selectedDepartment) =>
        set({ selectedDepartment }),
      setLocationRegionStatus: (locationRegionStatus) =>
        set({ locationRegionStatus }),
      t: (namespace, key, params) =>
        translate(get().locale, namespace, key, params),
    }),
    {
      name: `${APP_CONFIG.appName.toLowerCase()}-app-prefs`,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        locale: state.locale,
        theme: state.theme,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        weightGoal: state.weightGoal,
        restrictions: state.restrictions,
        dailyBudgetHTG: state.dailyBudgetHTG,
        doumInTiMamit: state.doumInTiMamit,
        favoriteRecipeIds: state.favoriteRecipeIds,
        preferOfflineGemma: state.preferOfflineGemma,
        selectedDepartment: state.selectedDepartment,
        locationRegionStatus: state.locationRegionStatus,
      }),
    },
  ),
);
