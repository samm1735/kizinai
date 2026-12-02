import { create } from "zustand";
import { CreateAccountInput } from "../core/interfaces/AuthProvider";
import { UserProfile } from "../core/interfaces/types";
import { getAuthProvider } from "../providers";
import { useAppStore } from "./useAppStore";

interface AuthState {
  user: UserProfile | null;
  localAccounts: UserProfile[];
  hydrated: boolean;

  hydrateAuth: () => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<UserProfile>;
  signInLocal: (userId: string) => Promise<UserProfile>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile | null>;
  signOut: () => Promise<void>;
}

let isSyncingFromAuth = false;

function syncUserPrefsToAppStore(user: UserProfile) {
  isSyncingFromAuth = true;
  try {
    useAppStore.setState({
      weightGoal: user.weightGoal,
      restrictions: user.restrictions,
      dailyBudgetHTG: user.dailyBudgetHTG,
      hasCompletedOnboarding: true,
    });
  } finally {
    isSyncingFromAuth = false;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  localAccounts: [],
  hydrated: false,

  hydrateAuth: async () => {
    try {
      const auth = getAuthProvider();
      await auth.init();
      const [currentUser, accounts] = await Promise.all([
        auth.getCurrentUser(),
        auth.listLocalAccounts ? auth.listLocalAccounts() : Promise.resolve([]),
      ]);
      if (currentUser) {
        syncUserPrefsToAppStore(currentUser);
      }
      set({
        user: currentUser,
        localAccounts: accounts,
        hydrated: true,
      });
    } catch {
      set({ hydrated: true });
    }
  },

  createAccount: async (input) => {
    const auth = getAuthProvider();
    await auth.init();
    const appState = useAppStore.getState();

    const created = await auth.createAccount({
      weightGoal: appState.weightGoal,
      restrictions: appState.restrictions,
      dailyBudgetHTG: appState.dailyBudgetHTG,
      ...input,
    });

    const accounts = auth.listLocalAccounts
      ? await auth.listLocalAccounts()
      : [created];

    syncUserPrefsToAppStore(created);
    set({
      user: created,
      localAccounts: accounts,
      hydrated: true,
    });
    return created;
  },

  signInLocal: async (userId) => {
    const auth = getAuthProvider();
    await auth.init();

    let signedIn: UserProfile;
    if (auth.signInLocal) {
      signedIn = await auth.signInLocal(userId);
    } else {
      const match = get().localAccounts.find((a) => a.id === userId);
      if (!match) {
        throw new Error(`Account not found: ${userId}`);
      }
      signedIn = match;
    }

    const accounts = auth.listLocalAccounts
      ? await auth.listLocalAccounts()
      : get().localAccounts;

    syncUserPrefsToAppStore(signedIn);
    set({
      user: signedIn,
      localAccounts: accounts,
      hydrated: true,
    });
    return signedIn;
  },

  updateProfile: async (patch) => {
    const activeUser = get().user;
    if (!activeUser) return null;

    const auth = getAuthProvider();
    const updated = await auth.updateProfile(activeUser.id, patch);
    const accounts = auth.listLocalAccounts
      ? await auth.listLocalAccounts()
      : get().localAccounts.map((acc) =>
          acc.id === updated.id ? updated : acc,
        );

    syncUserPrefsToAppStore(updated);
    set({ user: updated, localAccounts: accounts });
    return updated;
  },

  signOut: async () => {
    const auth = getAuthProvider();
    await auth.signOut();
    const accounts = auth.listLocalAccounts
      ? await auth.listLocalAccounts()
      : get().localAccounts;

    isSyncingFromAuth = true;
    try {
      useAppStore.getState().resetOnboarding();
    } finally {
      isSyncingFromAuth = false;
    }
    set({ user: null, localAccounts: accounts });
  },
}));

// Keep active UserProfile in SQLite synced whenever app nutrition prefs change
useAppStore.subscribe((state, prev) => {
  if (isSyncingFromAuth) return;
  const activeUser = useAuthStore.getState().user;
  if (!activeUser) return;

  const changed =
    state.weightGoal !== prev.weightGoal ||
    state.restrictions !== prev.restrictions ||
    state.dailyBudgetHTG !== prev.dailyBudgetHTG;

  if (!changed) return;

  useAuthStore
    .getState()
    .updateProfile({
      weightGoal: state.weightGoal,
      restrictions: state.restrictions,
      dailyBudgetHTG: state.dailyBudgetHTG,
    })
    .catch(() => {
      // Ignore transient local persistence errors
    });
});
