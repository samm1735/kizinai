import * as SQLite from "expo-sqlite";
import { APP_CONFIG } from "../../config/app.config";
import { DataRepository } from "../../core/interfaces/DataRepository";
import {
    LocalPriceOverride,
    MealPlanEntry,
    MealType,
    PantryItem,
    ShoppingListItem,
} from "../../core/interfaces/types";
import { SQLITE_SCHEMA } from "./schema";

export class SQLiteRepository implements DataRepository {
  private db: SQLite.SQLiteDatabase | null = null;

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.db) {
      const dbName = `${APP_CONFIG.appName.toLowerCase()}.db`;
      this.db = await SQLite.openDatabaseAsync(dbName);
      await this.db.execAsync(SQLITE_SCHEMA);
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
    }>("SELECT * FROM pantry_items ORDER BY updated_at DESC");

    return rows.map((r) => ({
      ingredientId: r.ingredient_id,
      quantity: r.quantity,
      unit: r.unit,
      updatedAt: r.updated_at,
    }));
  }

  async upsertPantryItem(item: Omit<PantryItem, "updatedAt">): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO pantry_items (ingredient_id, quantity, unit, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ingredient_id) DO UPDATE SET
         quantity = excluded.quantity,
         unit = excluded.unit,
         updated_at = excluded.updated_at`,
      [item.ingredientId, item.quantity, item.unit, new Date().toISOString()],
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
}
