import { AuthProvider } from "../../core/interfaces/AuthProvider";
import { AuthUser } from "../../core/interfaces/types";

export class GuestAuthProvider implements AuthProvider {
  async getCurrentUser(): Promise<AuthUser> {
    return {
      id: "local-guest",
      displayName: "Guest",
      isGuest: true,
    };
  }

  async signOut(): Promise<void> {
    // No-op in local guest mode
  }
}
