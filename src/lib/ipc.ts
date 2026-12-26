import { invoke } from "@tauri-apps/api/core";

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  nickname: string;
  monthlyBudgetCents: number;
  autoLockMinutes: number;
  clipboardClearSeconds: number;
  accountCount: number;
  activeSubscriptionCount: number;
  dbPath: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// 仅在纯浏览器预览模式 (vite dev) 下的临时模拟状态，Tauri 桌面运行时始终走 Rust 加密引擎
const PREVIEW_KEY = "keyfolio_preview_vault";

interface PreviewState {
  initialized: boolean;
  unlocked: boolean;
  nickname: string;
  passwordHash: string;
}

function readPreview(): PreviewState {
  try {
    const raw = localStorage.getItem(PREVIEW_KEY);
    if (raw) return JSON.parse(raw) as PreviewState;
  } catch {
    // ignore
  }
  return {
    initialized: false,
    unlocked: false,
    nickname: "林舟",
    passwordHash: "",
  };
}

function writePreview(state: PreviewState) {
  localStorage.setItem(PREVIEW_KEY, JSON.stringify(state));
}

function toPreviewStatus(s: PreviewState): VaultStatus {
  return {
    initialized: s.initialized,
    unlocked: s.unlocked,
    nickname: s.nickname || "林舟",
    monthlyBudgetCents: 60000,
    autoLockMinutes: 15,
    clipboardClearSeconds: 30,
    accountCount: 0,
    activeSubscriptionCount: 0,
    dbPath: "浏览器预览模式（未连接本地 SQLite）",
  };
}

export async function getVaultStatus(): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("get_vault_status");
  }
  return toPreviewStatus(readPreview());
}

export async function setupVault(
  masterPassword: string,
  nickname?: string
): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("setup_vault", {
      masterPassword,
      nickname: nickname?.trim() || null,
    });
  }
  if (masterPassword.length < 6) {
    throw new Error("主密码长度至少需要 6 位");
  }
  const next: PreviewState = {
    initialized: true,
    unlocked: true,
    nickname: nickname?.trim() || "林舟",
    passwordHash: btoa(masterPassword),
  };
  writePreview(next);
  return toPreviewStatus(next);
}

export async function unlockVault(masterPassword: string): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("unlock_vault", { masterPassword });
  }
  const cur = readPreview();
  if (!cur.initialized) throw new Error("保险库尚未初始化");
  if (btoa(masterPassword) !== cur.passwordHash) {
    throw new Error("主密码错误，请重试");
  }
  const next = { ...cur, unlocked: true };
  writePreview(next);
  return toPreviewStatus(next);
}

export async function lockVault(): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("lock_vault");
  }
  const cur = readPreview();
  const next = { ...cur, unlocked: false };
  writePreview(next);
  return toPreviewStatus(next);
}

export async function changeMasterPassword(
  oldPassword: string,
  newPassword: string
): Promise<void> {
  if (isTauriRuntime()) {
    return invoke<void>("change_master_password", { oldPassword, newPassword });
  }
  const cur = readPreview();
  if (btoa(oldPassword) !== cur.passwordHash) {
    throw new Error("主密码错误，请重试");
  }
  if (newPassword.length < 6) {
    throw new Error("新主密码长度至少需要 6 位");
  }
  writePreview({ ...cur, passwordHash: btoa(newPassword) });
}
