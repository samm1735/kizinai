import { SupportedLocale } from "../../config/app.config";
import {
  AICustomMealProposal,
  KitchenEquipment,
  ParsedQueryIntent,
  Recipe,
  UserNutritionProfile,
} from "./types";

export type AIErrorCode =
  | "OFFLINE"
  | "MISSING_KEY"
  | "TIMEOUT"
  | "RATE_LIMIT"
  | "FAILED";

export class AIProviderError extends Error {
  readonly code: AIErrorCode;

  constructor(code: AIErrorCode, message: string) {
    super(message);
    this.name = "AIProviderError";
    this.code = code;
  }
}

export interface AIConversationTurn {
  role: "user" | "assistant";
  text: string;
}

export interface PantryItemPromptSummary {
  name: string;
  quantity: number;
  unit: string;
}

export interface ProposeCustomMealParams {
  prompt: string;
  locale: SupportedLocale;
  pantryNames: string[];
  pantryItems?: PantryItemPromptSummary[];
  customPantryNames?: string[];
  profile: UserNutritionProfile;
  userName?: string;
  householdSize: number;
  equipment?: KitchenEquipment[];
  conversationHistory?: AIConversationTurn[];
  usePantryOnly?: boolean;
}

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
  proposeCustomMeal(
    params: ProposeCustomMealParams,
  ): Promise<AICustomMealProposal>;
}
