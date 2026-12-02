import { APP_CONFIG } from "../config/app.config";
import { AIProvider } from "../core/interfaces/AIProvider";
import { AuthProvider } from "../core/interfaces/AuthProvider";
import { DataRepository } from "../core/interfaces/DataRepository";
import { GuestAuthProvider } from "./guestAuth/GuestAuthProvider";
import { OfflineAIProvider } from "./offlineAI/OfflineAIProvider";
import { SQLiteRepository } from "./sqlite/SQLiteRepository";
import { SQLiteAuthProvider } from "./sqliteAuth/SQLiteAuthProvider";

let repositoryInstance: DataRepository | null = null;
let authInstance: AuthProvider | null = null;
let aiInstance: AIProvider | null = null;

export function getDataRepository(): DataRepository {
  if (!repositoryInstance) {
    repositoryInstance = new SQLiteRepository();
  }
  return repositoryInstance;
}

export function getAuthProvider(): AuthProvider {
  if (!authInstance) {
    authInstance =
      APP_CONFIG.providers.auth === "sqlite"
        ? new SQLiteAuthProvider()
        : new GuestAuthProvider();
  }
  return authInstance;
}

export function getAIProvider(): AIProvider {
  if (!aiInstance) {
    // Future: wrap OfflineAIProvider with CloudAIProvider + APP_CONFIG.providers.aiTimeoutMs fallback
    aiInstance = new OfflineAIProvider();
  }
  return aiInstance;
}
