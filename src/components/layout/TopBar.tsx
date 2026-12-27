import { useCallback, useEffect, useState } from "react";
import { Bell, Lock, Search, CheckCheck } from "lucide-react";
import {
  checkRenewalNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from "@/lib/ipc";
import { useVaultStore } from "@/stores/vaultStore";
import { cn } from "@/lib/utils";

export function TopBar() {
  const lockVault = useVaultStore((s) => s.lockVault);
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen);
  const navigateToSubscription = useVaultStore((s) => s.navigateToSubscription);
  const dataVersion = useVaultStore((s) => s.dataVersion);

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const loadNotifications = useCallback(async () => {
    try {
      const list = await listNotifications();
      setItems(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    checkRenewalNotifications()
      .then(() => loadNotifications())
      .catch(() => loadNotifications());
  }, [loadNotifications, dataVersion]);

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

  const unreadCount = items.filter((n) => !n.isRead).length;

  const handleClickItem = async (n: NotificationItem) => {
    if (!n.isRead) {
      await markNotificationRead(n.id).catch(() => {});
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x))
      );
    }
    setOpen(false);
    if (n.subscriptionId) {
      navigateToSubscription(n.subscriptionId);
    }
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead().catch(() => {});
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
  };

  return (
    <header className="relative z-20 flex h-[62px] shrink-0 items-center justify-between border-b border-[#DCE7E1]/80 bg-white/85 px-6 backdrop-blur-md">
      {/* 全局搜索入口 */}
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="flex h-[38px] w-full max-w-[460px] items-center justify-between rounded-[11px] border border-[#DCE7E1] bg-[#F5F8F6] px-3.5 text-[13px] text-[#64748B] shadow-2xs transition-all hover:border-[#9AD4B7] hover:bg-white cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Search className="h-4 w-4 text-[#64748B]" strokeWidth={1.9} />
          <span>搜索账号、邮箱或订阅...</span>
        </span>
        <kbd className="rounded-[6px] border border-[#D1DDD6] bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#64748B] shadow-2xs">
          Ctrl K
        </kbd>
      </button>

      {/* 右侧提醒与锁屏 */}
      <div className="relative flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            void loadNotifications();
          }}
          title="续费提醒"
          className="relative flex h-9 w-9 items-center justify-center rounded-[10px] text-[#374151] transition-colors hover:bg-[#EFF4F1] cursor-pointer"
        >
          <Bell className="h-[19px] w-[19px]" strokeWidth={1.8} />
          {unreadCount > 0 && (
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#F59E0B] ring-2 ring-white" />
          )}
        </button>

        {open && (
          <div className="absolute right-10 top-11 z-40 w-[320px] overflow-hidden rounded-[14px] border border-[#E4EBE7] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EEF2F0] px-4 py-2.5">
              <span className="text-[13.5px] font-bold text-[#111827]">
                续费提醒 {unreadCount > 0 ? `(${unreadCount})` : ""}
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAll()}
                  className="flex items-center gap-1 text-[11.5px] font-medium text-[#065F46] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>全部已读</span>
                </button>
              )}
            </div>
            <div className="max-h-[300px] overflow-y-auto">
              {items.length === 0 ? (
                <div className="py-10 text-center text-[12.5px] text-[#9CA3AF]">
                  暂无续费提醒
                </div>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleClickItem(n)}
                    className={cn(
                      "flex w-full flex-col border-b border-[#F3F6F4] px-4 py-3 text-left transition-colors hover:bg-[#F6FAF7] cursor-pointer",
                      !n.isRead && "bg-[#FFFBEB]/60"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-[#111827]">
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" />
                      )}
                    </div>
                    <span className="mt-1 text-[12px] text-[#6B7280]">
                      {n.body}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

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
