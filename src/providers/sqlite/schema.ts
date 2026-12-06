import * as SQLite from "expo-sqlite";

export const SQLITE_SCHEMA = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS pantry_items (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    expires_at TEXT
  );

  CREATE TABLE IF NOT EXISTS local_prices (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    price_htg REAL NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ingredient_packaging (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    buy_mode TEXT NOT NULL DEFAULT 'unit',
    pack_size INTEGER NOT NULL DEFAULT 1,
    pack_price_htg REAL,
    open_unit TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meal_plan (
    id TEXT PRIMARY KEY NOT NULL,
    day_index INTEGER NOT NULL,
    meal_type TEXT NOT NULL,
    recipe_id TEXT NOT NULL,
    servings INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS shopping_list (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    needed_quantity REAL NOT NULL,
    unit TEXT NOT NULL,
    estimated_cost_htg REAL NOT NULL,
    checked INTEGER NOT NULL DEFAULT 0,
    substituted_with_id TEXT
  );

  CREATE TABLE IF NOT EXISTS user_profiles (
    id TEXT PRIMARY KEY NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT,
    age INTEGER,
    height_cm REAL,
    weight_kg REAL,
    activity_level TEXT NOT NULL DEFAULT 'moderate',
    household_size INTEGER NOT NULL DEFAULT 1,
    weight_goal TEXT NOT NULL DEFAULT 'maintain',
    restrictions_json TEXT NOT NULL DEFAULT '[]',
    equipment_json TEXT NOT NULL DEFAULT '["stove_gas"]',
    daily_budget_htg REAL NOT NULL DEFAULT 500,
    is_guest INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    synced_at TEXT
  );

  CREATE TABLE IF NOT EXISTS custom_ingredients (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    default_unit TEXT NOT NULL DEFAULT 'inite',
    default_price_htg REAL NOT NULL DEFAULT 50,
    image_uri TEXT,
    created_at TEXT NOT NULL,
    synced_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ingredient_media (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    image_uri TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ingredient_overrides (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    custom_name TEXT,
    default_unit TEXT,
    updated_at TEXT NOT NULL,
    synced_at TEXT
  );

  CREATE TABLE IF NOT EXISTS saved_ai_recipes (
    id TEXT PRIMARY KEY NOT NULL,
    content_hash TEXT UNIQUE NOT NULL,
    locale TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    why_it_fits TEXT NOT NULL,
    prep_minutes INTEGER NOT NULL,
    estimated_cost_htg REAL NOT NULL,
    servings INTEGER NOT NULL,
    ingredients_json TEXT NOT NULL,
    steps_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    synced_at TEXT
  );

  CREATE TABLE IF NOT EXISTS cooking_history (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL,
    title TEXT NOT NULL,
    cooked_at TEXT NOT NULL,
    servings INTEGER NOT NULL DEFAULT 1,
    estimated_cost_htg REAL NOT NULL DEFAULT 0,
    calories_per_serving INTEGER NOT NULL DEFAULT 0,
    synced_at TEXT
  );
`;

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  alterSql: string,
): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`,
  );
  const exists = cols.some((c) => c.name === column);
  if (!exists) {
    await db.execAsync(alterSql);
  }
}

export async function runSafeSchemaMigrations(
  db: SQLite.SQLiteDatabase,
): Promise<void> {
  await ensureColumn(
    db,
    "pantry_items",
    "expires_at",
    "ALTER TABLE pantry_items ADD COLUMN expires_at TEXT;",
  );
  await ensureColumn(
    db,
    "user_profiles",
    "equipment_json",
    `ALTER TABLE user_profiles ADD COLUMN equipment_json TEXT NOT NULL DEFAULT '["stove_gas"]';`,
  );
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS ingredient_packaging (
      ingredient_id TEXT PRIMARY KEY NOT NULL,
      buy_mode TEXT NOT NULL DEFAULT 'unit',
      pack_size INTEGER NOT NULL DEFAULT 1,
      pack_price_htg REAL,
      open_unit TEXT,
      updated_at TEXT NOT NULL
    );
  `);
  await ensureColumn(
    db,
    "ingredient_packaging",
    "open_unit",
    "ALTER TABLE ingredient_packaging ADD COLUMN open_unit TEXT;",
  );
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS ingredient_overrides (
      ingredient_id TEXT PRIMARY KEY NOT NULL,
      custom_name TEXT,
      default_unit TEXT,
      updated_at TEXT NOT NULL,
      synced_at TEXT
    );
  `);
}
