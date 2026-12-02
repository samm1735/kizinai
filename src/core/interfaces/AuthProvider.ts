import { UserProfile } from "./types";

export type CreateAccountInput = Partial<UserProfile> & { fullName: string };

export interface AuthProvider {
  init(): Promise<void>;
  getCurrentUser(): Promise<UserProfile | null>;
  listLocalAccounts?(): Promise<UserProfile[]>;
  createAccount(input: CreateAccountInput): Promise<UserProfile>;
  signInLocal?(userId: string): Promise<UserProfile>;
  signInWithEmail?(email: string, password: string): Promise<UserProfile>;
  updateProfile(
    userId: string,
    patch: Partial<UserProfile>,
  ): Promise<UserProfile>;
  signOut(): Promise<void>;
}
