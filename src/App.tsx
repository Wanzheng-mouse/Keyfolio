import { useEffect, useRef } from "react";
import { LogicalSize, getCurrentWindow } from "@tauri-apps/api/window";
import { Settings } from "lucide-react";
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
import { useVaultStore } from "@/stores/vaultStore";
import { isTauriRuntime } from "@/lib/ipc";

function SettingsPlaceholder() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          设置
        </h1>
        <span className="rounded-full border border-[#B7E4CE] bg-[#E9F8F0] px-3 py-1 text-[12px] font-medium text-[#065F46]">
          阶段四开发
        </span>
      </div>

      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-[16px] border border-dashed border-[#CBE0D4] bg-white p-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#E9F8F0] text-[#065F46]">
          <Settings className="h-7 w-7" strokeWidth={1.8} />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold text-[#111827]">
          设置与数据备份
        </h2>
        <p className="mt-2 max-w-[440px] text-[13.5px] leading-relaxed text-[#6B7280]">
          将在阶段四接入月度预算修改、主密码修改、自动锁屏配置、.keyfolio 加密备份导出与浏览器 CSV 导入。
        </p>
      </div>
    </div>
  );
}

export function App() {
  const status = useVaultStore((s) => s.status);
  const loading = useVaultStore((s) => s.loading);
  const activeNav = useVaultStore((s) => s.activeNav);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);

  const isUnlocked = Boolean(status?.initialized && status?.unlocked);
  const lastWindowModeRef = useRef<"lock" | "setup" | "main" | null>(null);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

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
    <div className="flex h-full w-full overflow-hidden bg-[#F8FAF9]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-[1160px]">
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
              <SettingsPlaceholder />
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
