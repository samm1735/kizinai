import { APP_CONFIG } from "../../config/app.config";
import {
  AuthProvider,
  CreateAccountInput,
} from "../../core/interfaces/AuthProvider";
import { UserProfile } from "../../core/interfaces/types";

export class GuestAuthProvider implements AuthProvider {
  private guestProfile: UserProfile = {
    id: "local-guest",
    fullName: "Guest",
    activityLevel: "moderate",
    householdSize: 1,
    weightGoal: "maintain",
    restrictions: [],
    equipment: ["stove_gas"],
    dailyBudgetHTG: APP_CONFIG.defaults.dailyBudgetHTG,
    isGuest: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    syncedAt: null,
  };

  async init(): Promise<void> {
    // No-op in guest mode
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    return this.guestProfile;
  }

  async listLocalAccounts(): Promise<UserProfile[]> {
    return [this.guestProfile];
  }

  async createAccount(input: CreateAccountInput): Promise<UserProfile> {
    const now = new Date().toISOString();
    this.guestProfile = {
      ...this.guestProfile,
      ...input,
      fullName: input.fullName.trim() || "Guest",
      updatedAt: now,
    };
    return this.guestProfile;
  }

  async updateProfile(
    _userId: string,
    patch: Partial<UserProfile>,
  ): Promise<UserProfile> {
    this.guestProfile = {
      ...this.guestProfile,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return this.guestProfile;
  }

  async signOut(): Promise<void> {
    // No-op in local guest mode
  }
}
