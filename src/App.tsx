import { useEffect, useRef } from "react";
import { LogicalSize, getCurrentWindow } from "@tauri-apps/api/window";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { LockScreen } from "@/components/common/LockScreen";
import { SearchModal } from "@/components/common/SearchModal";
import { ToastHost } from "@/components/common/Toast";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { VaultPage } from "@/features/vault/VaultPage";
import { SubscriptionsPage } from "@/features/subscriptions/SubscriptionsPage";
import { CalendarPage } from "@/features/calendar/CalendarPage";
import { AnalyticsPage } from "@/features/analytics/AnalyticsPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { useVaultStore } from "@/stores/vaultStore";
import { isTauriRuntime } from "@/lib/ipc";

export function App() {
  const status = useVaultStore((s) => s.status);
  const loading = useVaultStore((s) => s.loading);
  const activeNav = useVaultStore((s) => s.activeNav);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);
  const lockVault = useVaultStore((s) => s.lockVault);

  const isUnlocked = Boolean(status?.initialized && status?.unlocked);
  const lastWindowModeRef = useRef<"lock" | "setup" | "main" | null>(null);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  // 闲置自动锁屏
  useEffect(() => {
    const mins = status?.autoLockMinutes ?? 0;
    if (!isUnlocked || mins <= 0) return;

    let timer = window.setTimeout(() => void lockVault(), mins * 60 * 1000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void lockVault(), mins * 60 * 1000);
    };
    window.addEventListener("mousemove", reset);
    window.addEventListener("keydown", reset);
    window.addEventListener("mousedown", reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mousemove", reset);
      window.removeEventListener("keydown", reset);
      window.removeEventListener("mousedown", reset);
    };
  }, [isUnlocked, status?.autoLockMinutes, lockVault]);

  // 登录/锁屏态使用紧凑小窗口，解锁后自动展开并居中为主界面尺寸
  useEffect(() => {
    if (!status || !isTauriRuntime()) return;
    const mode: "lock" | "setup" | "main" = isUnlocked
      ? "main"
      : status.initialized
      ? "lock"
      : "setup";
    if (lastWindowModeRef.current === mode) return;
    lastWindowModeRef.current = mode;

    const win = getCurrentWindow();
    const apply = async () => {
      try {
        if (mode === "main") {
          await win.setResizable(true);
          await win.setMinSize(new LogicalSize(980, 640));
          await win.setSize(new LogicalSize(1220, 780));
          await win.center();
        } else {
          const h = mode === "setup" ? 600 : 490;
          await win.unmaximize();
          await win.setMinSize(new LogicalSize(420, 450));
          await win.setSize(new LogicalSize(460, h));
          await win.setResizable(false);
          await win.center();
        }
      } catch {
        // ignore window resize errors
      }
    };
    void apply();
  }, [status, isUnlocked]);

  if (loading && !status) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#EFF4F1] text-[14px] text-[#4B5563]">
        正在加载 钥册 Keyfolio...
      </div>
    );
  }

  if (!status?.initialized || !status?.unlocked) {
    return <LockScreen />;
  }

  return (
    <div className="app-canvas-bg flex h-full w-full overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-y-auto px-7 py-6">
          <div key={activeNav} className="page-fade-in mx-auto max-w-[1180px]">
            {activeNav === "dashboard" ? (
              <DashboardPage />
            ) : activeNav === "vault" ? (
              <VaultPage />
            ) : activeNav === "subscriptions" ? (
              <SubscriptionsPage />
            ) : activeNav === "calendar" ? (
              <CalendarPage />
            ) : activeNav === "analytics" ? (
              <AnalyticsPage />
            ) : (
              <SettingsPage />
            )}
          </div>
        </main>
      </div>
      <SearchModal />
      <ToastHost />
    </div>
  );
}

export default App;
