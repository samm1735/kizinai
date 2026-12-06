import { APP_CONFIG, SupportedLocale } from "../config/app.config";
import { normalizeUnitKey } from "../core/engine/units";

import htCommon from "./locales/ht/common.json";
import htHome from "./locales/ht/home.json";
import htOnboarding from "./locales/ht/onboarding.json";
import htPantry from "./locales/ht/pantry.json";
import htPlanner from "./locales/ht/planner.json";
import htSettings from "./locales/ht/settings.json";
import htShopping from "./locales/ht/shopping.json";

import frCommon from "./locales/fr/common.json";
import frHome from "./locales/fr/home.json";
import frOnboarding from "./locales/fr/onboarding.json";
import frPantry from "./locales/fr/pantry.json";
import frPlanner from "./locales/fr/planner.json";
import frSettings from "./locales/fr/settings.json";
import frShopping from "./locales/fr/shopping.json";

export const RESOURCES = {
  ht: {
    common: htCommon,
    onboarding: htOnboarding,
    home: htHome,
    pantry: htPantry,
    planner: htPlanner,
    shopping: htShopping,
    settings: htSettings,
  },
  fr: {
    common: frCommon,
    onboarding: frOnboarding,
    home: frHome,
    pantry: frPantry,
    planner: frPlanner,
    shopping: frShopping,
    settings: frSettings,
  },
} as const;

export type Namespace = keyof typeof RESOURCES.ht;

function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }
  return typeof current === "string" ? current : path;
}

export function translate(
  locale: SupportedLocale,
  namespace: Namespace,
  key: string,
  params?: Record<string, string | number>,
): string {
  const dict =
    RESOURCES[locale]?.[namespace] ??
    RESOURCES[APP_CONFIG.defaultLocale][namespace];
  let text = getNestedValue(dict as Record<string, unknown>, key);

  const mergedParams: Record<string, string | number> = {
    appName: APP_CONFIG.appName,
    ...params,
  };

  for (const [paramKey, paramValue] of Object.entries(mergedParams)) {
    text = text.replace(
      new RegExp(`\\{\\{${paramKey}\\}\\}`, "g"),
      String(paramValue),
    );
  }

  return text;
}

const UNIT_LABELS: Record<string, Record<SupportedLocale, string>> = {
  ti_mamit: { ht: "ti mamit", fr: "petite marmite" },
  doum: { ht: "doum", fr: "« doum »" },
  gwo_mamit: { ht: "gwo mamit", fr: "grande marmite" },
  "vè": { ht: "vè", fr: "verre" },
  ve: { ht: "vè", fr: "verre" },
  verre: { ht: "vè", fr: "verre" },
  "kuyè": { ht: "kuyè", fr: "c. à s." },
  pense: { ht: "pense", fr: "pincée" },
  dan: { ht: "dan", fr: "gousse" },
  inite: { ht: "inite", fr: "unité" },
  "pòsyon": { ht: "pòsyon", fr: "portion" },
  liv: { ht: "liv", fr: "livre" },
  "pakè": { ht: "pakè", fr: "paquet" },
  pake: { ht: "pakè", fr: "paquet" },
  "boutèy": { ht: "boutèy", fr: "bouteille" },
  boutey: { ht: "boutèy", fr: "bouteille" },
};

export function formatUnit(unit: string, locale: SupportedLocale): string {
  const normalized = normalizeUnitKey(unit);
  return UNIT_LABELS[normalized]?.[locale] ?? unit;
}
