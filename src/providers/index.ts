import { APP_CONFIG } from "../config/app.config";
import { AIProvider } from "../core/interfaces/AIProvider";
import { AuthProvider } from "../core/interfaces/AuthProvider";
import { DataRepository } from "../core/interfaces/DataRepository";
import { GeminiAIProvider } from "./cloudAI/GeminiAIProvider";
import { ProxyAIProvider } from "./cloudAI/ProxyAIProvider";
import { GuestAuthProvider } from "./guestAuth/GuestAuthProvider";
import { HybridAIProvider } from "./hybridAI/HybridAIProvider";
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
    switch (APP_CONFIG.providers.ai) {
      case "hybrid":
        aiInstance = new HybridAIProvider();
        break;
      case "gemini":
        aiInstance = new GeminiAIProvider();
        break;
      case "proxy":
        aiInstance = new ProxyAIProvider();
        break;
      case "offline":
      default:
        aiInstance = new OfflineAIProvider();
        break;
    }
  }
  return aiInstance;
}
