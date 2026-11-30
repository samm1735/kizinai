import { SupportedLocale } from "../../config/app.config";
import { ParsedQueryIntent, Recipe, UserNutritionProfile } from "./types";

export interface AIProvider {
  name: string;
  parseUserQuery(
    rawQuery: string,
    locale: SupportedLocale,
  ): Promise<ParsedQueryIntent>;
  explainMatch(params: {
    recipe: Recipe;
    matchedCount: number;
    totalCount: number;
    estimatedCostHTG: number;
    profile: UserNutritionProfile;
    locale: SupportedLocale;
  }): Promise<string>;
}
