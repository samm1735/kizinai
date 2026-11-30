import { AuthUser } from "./types";

export interface AuthProvider {
  getCurrentUser(): Promise<AuthUser>;
  signInWithEmail?(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
}
