import { create } from "zustand";
import {
  getVaultStatus,
  lockVault as ipcLockVault,
  setupVault as ipcSetupVault,
  unlockVault as ipcUnlockVault,
  type VaultStatus,
} from "@/lib/ipc";

export type NavKey =
  | "dashboard"
  | "vault"
  | "subscriptions"
  | "calendar"
  | "analytics"
  | "settings";

interface ToastState {
  message: string;
  type: "success" | "error";
}

interface VaultStore {
  status: VaultStatus | null;
  loading: boolean;
  error: string | null;
  activeNav: NavKey;
  searchOpen: boolean;

  selectedAccountId: string | null;
  selectedSubscriptionId: string | null;
  dataVersion: number;
  toast: ToastState | null;

  setActiveNav: (nav: NavKey) => void;
  setSearchOpen: (open: boolean) => void;
  setSelectedAccountId: (id: string | null) => void;
  setSelectedSubscriptionId: (id: string | null) => void;
  navigateToAccount: (id: string) => void;
  navigateToSubscription: (id: string) => void;
  bumpDataVersion: () => void;
  showToast: (message: string, type?: "success" | "error") => void;

  clearError: () => void;
  fetchStatus: () => Promise<void>;
  setupVault: (masterPassword: string, nickname?: string) => Promise<boolean>;
  unlockVault: (masterPassword: string) => Promise<boolean>;
  lockVault: () => Promise<void>;
}

let toastTimer: number | undefined;

export const useVaultStore = create<VaultStore>((set) => ({
  status: null,
  loading: true,
  error: null,
  activeNav: "dashboard",
  searchOpen: false,

  selectedAccountId: null,
  selectedSubscriptionId: null,
  dataVersion: 0,
  toast: null,

  setActiveNav: (nav) => set({ activeNav: nav }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setSelectedAccountId: (id) => set({ selectedAccountId: id }),
  setSelectedSubscriptionId: (id) => set({ selectedSubscriptionId: id }),

  navigateToAccount: (id) =>
    set({ activeNav: "vault", selectedAccountId: id, searchOpen: false }),

  navigateToSubscription: (id) =>
    set({ activeNav: "subscriptions", selectedSubscriptionId: id, searchOpen: false }),

  bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),

  showToast: (message, type = "success") => {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toast: { message, type } });
    toastTimer = window.setTimeout(() => {
      set({ toast: null });
    }, 2600);
  },

  clearError: () => set({ error: null }),

  fetchStatus: async () => {
    set({ loading: true, error: null });
    try {
      const status = await getVaultStatus();
      set({ status, loading: false });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  setupVault: async (masterPassword, nickname) => {
    set({ error: null });
    try {
      const status = await ipcSetupVault(masterPassword, nickname);
      set({ status });
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return false;
    }
  },

  unlockVault: async (masterPassword) => {
    set({ error: null });
    try {
      const status = await ipcUnlockVault(masterPassword);
      set({ status });
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return false;
    }
  },

  lockVault: async () => {
    try {
      const status = await ipcLockVault();
      set({
        status,
        searchOpen: false,
        selectedAccountId: null,
        selectedSubscriptionId: null,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },
}));
