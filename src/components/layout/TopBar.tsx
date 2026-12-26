import { useEffect } from "react";
import { Bell, Lock, Search } from "lucide-react";
import { useVaultStore } from "@/stores/vaultStore";

export function TopBar() {
  const lockVault = useVaultStore((s) => s.lockVault);
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setSearchOpen]);

  return (
    <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-[#E4EBE7] bg-white px-6">
      {/* 全局搜索入口 */}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="flex h-[36px] w-full max-w-[460px] items-center justify-between rounded-[10px] border border-[#E4EBE7] bg-[#F4F6F5] px-3 text-[13px] text-[#6B7280] transition-colors hover:border-[#B7E4CE] hover:bg-[#EFF5F2] cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Search className="h-4 w-4 text-[#6B7280]" strokeWidth={1.8} />
          <span>搜索账号或订阅</span>
        </span>
        <kbd className="rounded-[6px] border border-[#D1D5DB] bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#6B7280]">
          Ctrl K
        </kbd>
      </button>

      {/* 右侧提醒与锁屏 */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          title="续费提醒（阶段三接入完整通知中心）"
          className="relative flex h-9 w-9 items-center justify-center rounded-[10px] text-[#374151] transition-colors hover:bg-[#EFF4F1] cursor-pointer"
        >
          <Bell className="h-[19px] w-[19px]" strokeWidth={1.8} />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#F59E0B] ring-2 ring-white" />
        </button>

        <button
          type="button"
          onClick={() => void lockVault()}
          title="立即锁定保险库"
          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[#374151] transition-colors hover:bg-[#D6F3E4] hover:text-[#065F46] cursor-pointer"
        >
          <Lock className="h-[19px] w-[19px]" strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}
