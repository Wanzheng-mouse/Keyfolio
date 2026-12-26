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

interface VaultStore {
  status: VaultStatus | null;
  loading: boolean;
  error: string | null;
  activeNav: NavKey;
  searchOpen: boolean;

  setActiveNav: (nav: NavKey) => void;
  setSearchOpen: (open: boolean) => void;
  clearError: () => void;
  fetchStatus: () => Promise<void>;
  setupVault: (masterPassword: string, nickname?: string) => Promise<boolean>;
  unlockVault: (masterPassword: string) => Promise<boolean>;
  lockVault: () => Promise<void>;
}

export const useVaultStore = create<VaultStore>((set) => ({
  status: null,
  loading: true,
  error: null,
  activeNav: "dashboard",
  searchOpen: false,

  setActiveNav: (nav) => set({ activeNav: nav }),
  setSearchOpen: (open) => set({ searchOpen: open }),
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
      set({ status, searchOpen: false });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },
}));
