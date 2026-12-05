import * as SQLite from "expo-sqlite";
import { APP_CONFIG, SupportedLocale } from "../../config/app.config";
import {
  computeProposalHash,
  isDuplicateProposal,
} from "../../core/engine/proposalHash";
import {
  areMarmiteUnits,
  convertMarmiteQuantity,
  DEFAULT_DOUM_IN_TI_MAMIT,
} from "../../core/engine/units";
import {
  AddCookingHistoryInput,
  DataRepository,
  SaveAIRecipeResult,
} from "../../core/interfaces/DataRepository";
import {
  AICustomMealProposal,
  BilingualList,
  BilingualText,
  CookingHistoryEntry,
  CustomIngredient,
  Ingredient,
  IngredientMediaOverride,
  LocalPriceOverride,
  MealPlanEntry,
  MealType,
  PantryItem,
  SavedAIRecipe,
  ShoppingListItem,
} from "../../core/interfaces/types";
import { runSafeSchemaMigrations, SQLITE_SCHEMA } from "./schema";

interface SavedAIRecipeRow {
  id: string;
  content_hash: string;
  locale: string;
  title: string;
  summary: string;
  why_it_fits: string;
  prep_minutes: number;
  estimated_cost_htg: number;
  servings: number;
  ingredients_json: string;
  steps_json: string;
  created_at: string;
  synced_at: string | null;
}

function normalizeBilingualText(text: BilingualText): BilingualText {
  const ht = (text?.ht ?? "").trim();
  const fr = (text?.fr ?? "").trim();
  return { ht: ht || fr, fr: fr || ht };
}

function normalizeBilingualList(list: BilingualList): BilingualList {
  const ht = (list?.ht ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const fr = (list?.fr ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return {
    ht: ht.length > 0 ? ht : fr,
    fr: fr.length > 0 ? fr : ht,
  };
}

function parseBilingualTextColumn(raw: string): BilingualText {
  const trimmed = (raw ?? "").trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const ht = typeof parsed.ht === "string" ? parsed.ht.trim() : "";
      const fr = typeof parsed.fr === "string" ? parsed.fr.trim() : "";
      if (ht || fr) {
        return { ht: ht || fr, fr: fr || ht };
      }
    } catch {
      // Legacy plain string fallback below
    }
  }
  return { ht: trimmed, fr: trimmed };
}

function parseBilingualListColumn(raw: string): BilingualList {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const list = parsed
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter((x) => x.length > 0);
      return { ht: list, fr: list };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      const ht = Array.isArray(obj.ht)
        ? obj.ht
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter((x) => x.length > 0)
        : [];
      const fr = Array.isArray(obj.fr)
        ? obj.fr
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter((x) => x.length > 0)
        : [];
      return {
        ht: ht.length > 0 ? ht : fr,
        fr: fr.length > 0 ? fr : ht,
      };
    }
  } catch {
    // Fallback empty
  }
  return { ht: [], fr: [] };
}

function mapSavedAIRecipeRow(row: SavedAIRecipeRow): SavedAIRecipe {
  return {
    id: row.id,
    contentHash: row.content_hash,
    locale: (row.locale === "fr" ? "fr" : "ht") as SupportedLocale,
    title: parseBilingualTextColumn(row.title),
    summary: parseBilingualTextColumn(row.summary),
    whyItFits: parseBilingualTextColumn(row.why_it_fits),
    prepMinutes: row.prep_minutes,
    estimatedCostHTG: row.estimated_cost_htg,
    servings: row.servings,
    ingredients: parseBilingualListColumn(row.ingredients_json),
    steps: parseBilingualListColumn(row.steps_json),
    providerName: "ai-saved",
    createdAt: row.created_at,
    syncedAt: row.synced_at,
  };
}

export class SQLiteRepository implements DataRepository {
  private db: SQLite.SQLiteDatabase | null = null;

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.db) {
      const dbName = `${APP_CONFIG.appName.toLowerCase()}.db`;
      this.db = await SQLite.openDatabaseAsync(dbName);
      await this.db.execAsync(SQLITE_SCHEMA);
      await runSafeSchemaMigrations(this.db);
    }
    return this.db;
  }

  async init(): Promise<void> {
    await this.getDb();
  }

  async getPantry(): Promise<PantryItem[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      ingredient_id: string;
      quantity: number;
      unit: string;
      updated_at: string;
      expires_at: string | null;
    }>("SELECT * FROM pantry_items ORDER BY updated_at DESC");

    return rows.map((r) => ({
      ingredientId: r.ingredient_id,
      quantity: r.quantity,
      unit: r.unit,
      updatedAt: r.updated_at,
      expiresAt: r.expires_at ?? null,
    }));
  }

  async upsertPantryItem(item: Omit<PantryItem, "updatedAt">): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    if (item.expiresAt === undefined) {
      await db.runAsync(
        `INSERT INTO pantry_items (ingredient_id, quantity, unit, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ingredient_id) DO UPDATE SET
           quantity = excluded.quantity,
           unit = excluded.unit,
           updated_at = excluded.updated_at`,
        [item.ingredientId, item.quantity, item.unit, now],
      );
      return;
    }

    await db.runAsync(
      `INSERT INTO pantry_items (ingredient_id, quantity, unit, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(ingredient_id) DO UPDATE SET
         quantity = excluded.quantity,
         unit = excluded.unit,
         updated_at = excluded.updated_at,
         expires_at = excluded.expires_at`,
      [item.ingredientId, item.quantity, item.unit, now, item.expiresAt ?? null],
    );
  }

  async removePantryItem(ingredientId: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync("DELETE FROM pantry_items WHERE ingredient_id = ?", [
      ingredientId,
    ]);
  }

  async clearPantry(): Promise<void> {
    const db = await this.getDb();
    await db.runAsync("DELETE FROM pantry_items");
  }

  async getLocalPrices(): Promise<LocalPriceOverride[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      ingredient_id: string;
      price_htg: number;
      updated_at: string;
    }>("SELECT * FROM local_prices");

    return rows.map((r) => ({
      ingredientId: r.ingredient_id,
      priceHTG: r.price_htg,
      updatedAt: r.updated_at,
    }));
  }

  async setLocalPrice(ingredientId: string, priceHTG: number): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO local_prices (ingredient_id, price_htg, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(ingredient_id) DO UPDATE SET
         price_htg = excluded.price_htg,
         updated_at = excluded.updated_at`,
      [ingredientId, priceHTG, new Date().toISOString()],
    );
  }

  async getCustomIngredients(): Promise<CustomIngredient[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      id: string;
      name: string;
      category: string;
      default_unit: string;
      default_price_htg: number;
      image_uri: string | null;
      created_at: string;
      synced_at: string | null;
    }>("SELECT * FROM custom_ingredients ORDER BY created_at DESC");

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: (r.category || "other") as Ingredient["category"],
      defaultUnit: r.default_unit || "inite",
      defaultPriceHTG: r.default_price_htg ?? 50,
      imageUri: r.image_uri,
      createdAt: r.created_at,
      syncedAt: r.synced_at,
    }));
  }

  async upsertCustomIngredient(
    item: Omit<CustomIngredient, "createdAt"> & { createdAt?: string },
  ): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO custom_ingredients
         (id, name, category, default_unit, default_price_htg, image_uri, created_at, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         category = excluded.category,
         default_unit = excluded.default_unit,
         default_price_htg = excluded.default_price_htg,
         image_uri = excluded.image_uri,
         synced_at = excluded.synced_at`,
      [
        item.id,
        item.name.trim(),
        item.category || "other",
        item.defaultUnit || "inite",
        item.defaultPriceHTG,
        item.imageUri ?? null,
        item.createdAt ?? new Date().toISOString(),
        item.syncedAt ?? null,
      ],
    );
  }

  async getIngredientMedia(): Promise<IngredientMediaOverride[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      ingredient_id: string;
      image_uri: string;
      updated_at: string;
    }>("SELECT * FROM ingredient_media");

    return rows.map((r) => ({
      ingredientId: r.ingredient_id,
      imageUri: r.image_uri,
      updatedAt: r.updated_at,
    }));
  }

  async setIngredientMedia(
    ingredientId: string,
    imageUri: string | null,
  ): Promise<void> {
    const db = await this.getDb();
    if (!imageUri) {
      await db.runAsync(
        "DELETE FROM ingredient_media WHERE ingredient_id = ?",
        [ingredientId],
      );
      return;
    }

    await db.runAsync(
      `INSERT INTO ingredient_media (ingredient_id, image_uri, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(ingredient_id) DO UPDATE SET
         image_uri = excluded.image_uri,
         updated_at = excluded.updated_at`,
      [ingredientId, imageUri, new Date().toISOString()],
    );
  }

  async getSavedAIRecipes(): Promise<SavedAIRecipe[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<SavedAIRecipeRow>(
      "SELECT * FROM saved_ai_recipes ORDER BY created_at DESC",
    );
    return rows.map(mapSavedAIRecipeRow);
  }

  async saveAIRecipe(
    proposal: AICustomMealProposal,
    locale: SupportedLocale,
  ): Promise<SaveAIRecipeResult> {
    const db = await this.getDb();
    const contentHash = computeProposalHash(proposal);

    const existingRow = await db.getFirstAsync<SavedAIRecipeRow>(
      "SELECT * FROM saved_ai_recipes WHERE content_hash = ?",
      [contentHash],
    );
    if (existingRow) {
      return {
        recipe: mapSavedAIRecipeRow(existingRow),
        alreadyExists: true,
      };
    }

    // Secondary semantic check across existing rows (same title + sorted ingredients + steps)
    const allExisting = await this.getSavedAIRecipes();
    const semanticMatch = allExisting.find((existing) =>
      isDuplicateProposal(proposal, existing),
    );
    if (semanticMatch) {
      return {
        recipe: semanticMatch,
        alreadyExists: true,
      };
    }

    const now = new Date().toISOString();
    const id = `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const saved: SavedAIRecipe = {
      ...proposal,
      title: normalizeBilingualText(proposal.title),
      summary: normalizeBilingualText(proposal.summary),
      whyItFits: normalizeBilingualText(proposal.whyItFits),
      ingredients: normalizeBilingualList(proposal.ingredients),
      steps: normalizeBilingualList(proposal.steps),
      id,
      contentHash,
      locale,
      createdAt: now,
      syncedAt: null,
    };

    await db.runAsync(
      `INSERT INTO saved_ai_recipes (
         id, content_hash, locale, title, summary, why_it_fits,
         prep_minutes, estimated_cost_htg, servings,
         ingredients_json, steps_json, created_at, synced_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        saved.id,
        saved.contentHash,
        saved.locale,
        JSON.stringify(saved.title),
        JSON.stringify(saved.summary),
        JSON.stringify(saved.whyItFits),
        saved.prepMinutes,
        saved.estimatedCostHTG,
        saved.servings,
        JSON.stringify(saved.ingredients),
        JSON.stringify(saved.steps),
        saved.createdAt,
        saved.syncedAt ?? null,
      ],
    );

    return { recipe: saved, alreadyExists: false };
  }

  async deleteSavedAIRecipe(id: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync("DELETE FROM saved_ai_recipes WHERE id = ?", [id]);
  }

  async getCookingHistory(): Promise<CookingHistoryEntry[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      id: string;
      recipe_id: string;
      title: string;
      cooked_at: string;
      servings: number;
      estimated_cost_htg: number;
      calories_per_serving: number;
      synced_at: string | null;
    }>("SELECT * FROM cooking_history ORDER BY cooked_at DESC LIMIT 100");

    return rows.map((r) => ({
      id: r.id,
      recipeId: r.recipe_id,
      title: parseBilingualTextColumn(r.title),
      cookedAt: r.cooked_at,
      servings: Math.max(1, r.servings || 1),
      estimatedCostHTG: Math.max(0, Math.round(r.estimated_cost_htg || 0)),
      caloriesPerServing: Math.max(0, Math.round(r.calories_per_serving || 0)),
      syncedAt: r.synced_at,
    }));
  }

  async addCookingHistory(
    input: AddCookingHistoryInput,
  ): Promise<CookingHistoryEntry> {
    const db = await this.getDb();
    const entry: CookingHistoryEntry = {
      id: `cook_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      recipeId: input.recipeId,
      title: normalizeBilingualText(input.title),
      cookedAt: input.cookedAt ?? new Date().toISOString(),
      servings: Math.max(1, Math.round(input.servings || 1)),
      estimatedCostHTG: Math.max(0, Math.round(input.estimatedCostHTG || 0)),
      caloriesPerServing: Math.max(
        0,
        Math.round(input.caloriesPerServing || 0),
      ),
      syncedAt: input.syncedAt ?? null,
    };

    await db.runAsync(
      `INSERT INTO cooking_history (
         id, recipe_id, title, cooked_at, servings,
         estimated_cost_htg, calories_per_serving, synced_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.recipeId,
        JSON.stringify(entry.title),
        entry.cookedAt,
        entry.servings,
        entry.estimatedCostHTG,
        entry.caloriesPerServing,
        entry.syncedAt ?? null,
      ],
    );

    return entry;
  }

  async getMealPlan(): Promise<MealPlanEntry[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      id: string;
      day_index: number;
      meal_type: string;
      recipe_id: string;
      servings: number;
    }>("SELECT * FROM meal_plan ORDER BY day_index ASC");

    return rows.map((r) => ({
      id: r.id,
      dayIndex: r.day_index,
      mealType: r.meal_type as MealType,
      recipeId: r.recipe_id,
      servings: r.servings,
    }));
  }

  async saveMealPlan(entries: MealPlanEntry[]): Promise<void> {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM meal_plan");
      for (const e of entries) {
        await db.runAsync(
          `INSERT INTO meal_plan (id, day_index, meal_type, recipe_id, servings)
           VALUES (?, ?, ?, ?, ?)`,
          [e.id, e.dayIndex, e.mealType, e.recipeId, e.servings],
        );
      }
    });
  }

  async getShoppingList(): Promise<ShoppingListItem[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      ingredient_id: string;
      needed_quantity: number;
      unit: string;
      estimated_cost_htg: number;
      checked: number;
      substituted_with_id: string | null;
    }>("SELECT * FROM shopping_list");

    return rows.map((r) => ({
      ingredientId: r.ingredient_id,
      neededQuantity: r.needed_quantity,
      unit: r.unit,
      estimatedCostHTG: r.estimated_cost_htg,
      checked: r.checked === 1,
      substitutedWithId: r.substituted_with_id,
    }));
  }

  async saveShoppingList(items: ShoppingListItem[]): Promise<void> {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync("DELETE FROM shopping_list");
      for (const item of items) {
        await db.runAsync(
          `INSERT INTO shopping_list
           (ingredient_id, needed_quantity, unit, estimated_cost_htg, checked, substituted_with_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            item.ingredientId,
            item.neededQuantity,
            item.unit,
            item.estimatedCostHTG,
            item.checked ? 1 : 0,
            item.substitutedWithId ?? null,
          ],
        );
      }
    });
  }

  async toggleShoppingItem(
    ingredientId: string,
    checked: boolean,
  ): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      "UPDATE shopping_list SET checked = ? WHERE ingredient_id = ?",
      [checked ? 1 : 0, ingredientId],
    );
  }

  async moveCheckedShoppingToPantry(
    doumInTiMamit = DEFAULT_DOUM_IN_TI_MAMIT,
  ): Promise<number> {
    const db = await this.getDb();
    const checkedRows = await db.getAllAsync<{
      ingredient_id: string;
      needed_quantity: number;
      unit: string;
      substituted_with_id: string | null;
    }>("SELECT * FROM shopping_list WHERE checked = 1");

    if (checkedRows.length === 0) return 0;

    const now = new Date().toISOString();
    let movedToPantryCount = 0;

    await db.withTransactionAsync(async () => {
      for (const row of checkedRows) {
        // Items marked as substituted were already replaced from pantry; only add actually bought items
        if (!row.substituted_with_id) {
          const existing = await db.getFirstAsync<{
            quantity: number;
            unit: string;
          }>(
            "SELECT quantity, unit FROM pantry_items WHERE ingredient_id = ?",
            [row.ingredient_id],
          );

          const rawAddedQty = Math.max(0.1, Number(row.needed_quantity || 1));
          const resolvedUnit = existing?.unit || row.unit || "inite";
          const addedInTargetUnit =
            existing && areMarmiteUnits(row.unit, existing.unit)
              ? convertMarmiteQuantity(
                  rawAddedQty,
                  row.unit,
                  existing.unit,
                  doumInTiMamit,
                )
              : rawAddedQty;
          const nextQty = existing
            ? Number((existing.quantity + addedInTargetUnit).toFixed(2))
            : Number(addedInTargetUnit.toFixed(2));

          await db.runAsync(
            `INSERT INTO pantry_items (ingredient_id, quantity, unit, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(ingredient_id) DO UPDATE SET
               quantity = excluded.quantity,
               unit = excluded.unit,
               updated_at = excluded.updated_at`,
            [row.ingredient_id, nextQty, resolvedUnit, now],
          );
          movedToPantryCount += 1;
        }
      }

      await db.runAsync("DELETE FROM shopping_list WHERE checked = 1");
    });

    return movedToPantryCount;
  }

  async addManualShoppingItem(
    ingredientId: string,
    quantity: number,
    unit: string,
    estimatedCostHTG = 0,
  ): Promise<void> {
    const db = await this.getDb();
    const safeQty = Math.max(0.1, Number(quantity.toFixed(2)));
    const safeCost = Math.max(0, Math.round(estimatedCostHTG));
    const existing = await db.getFirstAsync<{
      needed_quantity: number;
      unit: string;
      estimated_cost_htg: number;
    }>(
      "SELECT needed_quantity, unit, estimated_cost_htg FROM shopping_list WHERE ingredient_id = ?",
      [ingredientId],
    );

    if (existing) {
      const nextQty = Number((existing.needed_quantity + safeQty).toFixed(2));
      const nextCost = Math.round(existing.estimated_cost_htg + safeCost);
      await db.runAsync(
        `UPDATE shopping_list
         SET needed_quantity = ?, unit = ?, estimated_cost_htg = ?, checked = 0, substituted_with_id = NULL
         WHERE ingredient_id = ?`,
        [nextQty, unit || existing.unit, nextCost, ingredientId],
      );
      return;
    }

    await db.runAsync(
      `INSERT INTO shopping_list
       (ingredient_id, needed_quantity, unit, estimated_cost_htg, checked, substituted_with_id)
       VALUES (?, ?, ?, ?, 0, NULL)`,
      [ingredientId, safeQty, unit || "inite", safeCost],
    );
  }

  async removeShoppingItem(ingredientId: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync("DELETE FROM shopping_list WHERE ingredient_id = ?", [
      ingredientId,
    ]);
  }
}
