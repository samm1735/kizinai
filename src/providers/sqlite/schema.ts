export const SQLITE_SCHEMA = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS pantry_items (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS local_prices (
    ingredient_id TEXT PRIMARY KEY NOT NULL,
    price_htg REAL NOT NULL,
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
`;
