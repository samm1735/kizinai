import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SQLite from "expo-sqlite";
import { APP_CONFIG } from "../../config/app.config";
import {
  AuthProvider,
  CreateAccountInput,
} from "../../core/interfaces/AuthProvider";
import {
  ActivityLevel,
  KitchenEquipment,
  UserProfile,
} from "../../core/interfaces/types";
import { DietaryRestriction, WeightGoal } from "../../store/useAppStore";
import { runSafeSchemaMigrations, SQLITE_SCHEMA } from "../sqlite/schema";

const ACTIVE_USER_KEY = `${APP_CONFIG.appName.toLowerCase()}-active-user-id`;

interface UserProfileRow {
  id: string;
  full_name: string;
  email: string | null;
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: string;
  household_size: number;
  weight_goal: string;
  restrictions_json: string;
  equipment_json: string | null;
  daily_budget_htg: number;
  is_guest: number;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
}

function parseRestrictions(raw: string | null | undefined): DietaryRestriction[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DietaryRestriction[]) : [];
  } catch {
    return [];
  }
}

const VALID_EQUIPMENT: KitchenEquipment[] = [
  "stove_gas",
  "charcoal",
  "blender",
  "oven",
];

function parseEquipment(raw: string | null | undefined): KitchenEquipment[] {
  if (!raw) return ["stove_gas"];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ["stove_gas"];
    const valid = parsed.filter((item): item is KitchenEquipment =>
      VALID_EQUIPMENT.includes(item as KitchenEquipment),
    );
    return valid.length > 0 ? valid : ["stove_gas"];
  } catch {
    return ["stove_gas"];
  }
}

function mapRowToProfile(row: UserProfileRow): UserProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email ?? undefined,
    age: row.age ?? undefined,
    heightCm: row.height_cm ?? undefined,
    weightKg: row.weight_kg ?? undefined,
    activityLevel: (row.activity_level || "moderate") as ActivityLevel,
    householdSize: Math.max(1, row.household_size || 1),
    weightGoal: (row.weight_goal || "maintain") as WeightGoal,
    restrictions: parseRestrictions(row.restrictions_json),
    equipment: parseEquipment(row.equipment_json),
    dailyBudgetHTG: row.daily_budget_htg ?? APP_CONFIG.defaults.dailyBudgetHTG,
    isGuest: row.is_guest === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncedAt: row.synced_at,
  };
}

function generateLocalId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `local-${Date.now()}-${rand}`;
}

export class SQLiteAuthProvider implements AuthProvider {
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

  async getCurrentUser(): Promise<UserProfile | null> {
    const activeId = await AsyncStorage.getItem(ACTIVE_USER_KEY);
    if (!activeId) return null;

    const db = await this.getDb();
    const row = await db.getFirstAsync<UserProfileRow>(
      "SELECT * FROM user_profiles WHERE id = ?",
      [activeId],
    );
    if (!row) {
      await AsyncStorage.removeItem(ACTIVE_USER_KEY);
      return null;
    }
    return mapRowToProfile(row);
  }

  async listLocalAccounts(): Promise<UserProfile[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<UserProfileRow>(
      "SELECT * FROM user_profiles ORDER BY updated_at DESC",
    );
    return rows.map(mapRowToProfile);
  }

  async createAccount(input: CreateAccountInput): Promise<UserProfile> {
    const db = await this.getDb();
    const now = new Date().toISOString();

    const profile: UserProfile = {
      id: input.id ?? generateLocalId(),
      fullName: input.fullName.trim(),
      email: input.email?.trim() || undefined,
      age: input.age,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      activityLevel: input.activityLevel ?? "moderate",
      householdSize: Math.max(1, Math.round(input.householdSize ?? 1)),
      weightGoal: input.weightGoal ?? "maintain",
      restrictions: input.restrictions ?? [],
      equipment:
        input.equipment && input.equipment.length > 0
          ? input.equipment
          : ["stove_gas"],
      dailyBudgetHTG:
        input.dailyBudgetHTG ?? APP_CONFIG.defaults.dailyBudgetHTG,
      isGuest: input.isGuest ?? false,
      createdAt: input.createdAt ?? now,
      updatedAt: now,
      syncedAt: input.syncedAt ?? null,
    };

    await db.runAsync(
      `INSERT INTO user_profiles (
         id, full_name, email, age, height_cm, weight_kg,
         activity_level, household_size, weight_goal, restrictions_json,
         equipment_json, daily_budget_htg, is_guest, created_at, updated_at, synced_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         full_name = excluded.full_name,
         email = excluded.email,
         age = excluded.age,
         height_cm = excluded.height_cm,
         weight_kg = excluded.weight_kg,
         activity_level = excluded.activity_level,
         household_size = excluded.household_size,
         weight_goal = excluded.weight_goal,
         restrictions_json = excluded.restrictions_json,
         equipment_json = excluded.equipment_json,
         daily_budget_htg = excluded.daily_budget_htg,
         is_guest = excluded.is_guest,
         updated_at = excluded.updated_at,
         synced_at = excluded.synced_at`,
      [
        profile.id,
        profile.fullName,
        profile.email ?? null,
        profile.age ?? null,
        profile.heightCm ?? null,
        profile.weightKg ?? null,
        profile.activityLevel,
        profile.householdSize,
        profile.weightGoal,
        JSON.stringify(profile.restrictions),
        JSON.stringify(profile.equipment),
        profile.dailyBudgetHTG,
        profile.isGuest ? 1 : 0,
        profile.createdAt,
        profile.updatedAt,
        profile.syncedAt ?? null,
      ],
    );

    await AsyncStorage.setItem(ACTIVE_USER_KEY, profile.id);
    return profile;
  }

  async signInLocal(userId: string): Promise<UserProfile> {
    const db = await this.getDb();
    const row = await db.getFirstAsync<UserProfileRow>(
      "SELECT * FROM user_profiles WHERE id = ?",
      [userId],
    );
    if (!row) {
      throw new Error(`Local account not found: ${userId}`);
    }
    const now = new Date().toISOString();
    await db.runAsync(
      "UPDATE user_profiles SET updated_at = ? WHERE id = ?",
      [now, userId],
    );
    await AsyncStorage.setItem(ACTIVE_USER_KEY, userId);
    return mapRowToProfile({ ...row, updated_at: now });
  }

  async updateProfile(
    userId: string,
    patch: Partial<UserProfile>,
  ): Promise<UserProfile> {
    const db = await this.getDb();
    const existingRow = await db.getFirstAsync<UserProfileRow>(
      "SELECT * FROM user_profiles WHERE id = ?",
      [userId],
    );
    if (!existingRow) {
      throw new Error(`User profile not found: ${userId}`);
    }

    const existing = mapRowToProfile(existingRow);
    const now = new Date().toISOString();

    const updated: UserProfile = {
      ...existing,
      ...patch,
      id: existing.id,
      fullName:
        patch.fullName !== undefined
          ? patch.fullName.trim() || existing.fullName
          : existing.fullName,
      email:
        patch.email !== undefined
          ? patch.email.trim() || undefined
          : existing.email,
      householdSize: Math.max(
        1,
        Math.round(patch.householdSize ?? existing.householdSize),
      ),
      restrictions: patch.restrictions ?? existing.restrictions,
      equipment:
        patch.equipment !== undefined
          ? patch.equipment.length > 0
            ? patch.equipment
            : ["stove_gas"]
          : existing.equipment,
      updatedAt: now,
    };

    await db.runAsync(
      `UPDATE user_profiles SET
         full_name = ?,
         email = ?,
         age = ?,
         height_cm = ?,
         weight_kg = ?,
         activity_level = ?,
         household_size = ?,
         weight_goal = ?,
         restrictions_json = ?,
         equipment_json = ?,
         daily_budget_htg = ?,
         is_guest = ?,
         updated_at = ?,
         synced_at = ?
       WHERE id = ?`,
      [
        updated.fullName,
        updated.email ?? null,
        updated.age ?? null,
        updated.heightCm ?? null,
        updated.weightKg ?? null,
        updated.activityLevel,
        updated.householdSize,
        updated.weightGoal,
        JSON.stringify(updated.restrictions),
        JSON.stringify(updated.equipment),
        updated.dailyBudgetHTG,
        updated.isGuest ? 1 : 0,
        updated.updatedAt,
        updated.syncedAt ?? null,
        updated.id,
      ],
    );

    return updated;
  }

  async signOut(): Promise<void> {
    await AsyncStorage.removeItem(ACTIVE_USER_KEY);
  }
}
