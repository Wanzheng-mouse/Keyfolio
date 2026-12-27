import {
  Home,
  Layers,
  CreditCard,
  CalendarDays,
  BarChart3,
  Settings,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useVaultStore, type NavKey } from "@/stores/vaultStore";
import { cn } from "@/lib/utils";

interface NavItem {
  key: NavKey;
  label: string;
  icon: typeof Home;
}

const MAIN_NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "总览", icon: Home },
  { key: "vault", label: "账号库", icon: Layers },
  { key: "subscriptions", label: "订阅管理", icon: CreditCard },
  { key: "calendar", label: "续费日历", icon: CalendarDays },
  { key: "analytics", label: "费用分析", icon: BarChart3 },
];

export function Sidebar() {
  const activeNav = useVaultStore((s) => s.activeNav);
  const setActiveNav = useVaultStore((s) => s.setActiveNav);
  const nickname = useVaultStore((s) => s.status?.nickname || "林舟");
  const avatarChar = nickname.trim().charAt(0).toUpperCase() || "K";

  return (
    <aside className="flex h-full w-[216px] shrink-0 flex-col border-r border-[#E4EBE7] bg-[#EFF4F1] select-none">
      {/* 品牌区 */}
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-6">
        <BrandLogo />
        <span className="text-[16px] font-bold tracking-tight text-[#111827]">
          钥册 Keyfolio
        </span>
      </div>

      {/* 主导航 */}
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {MAIN_NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const isActive = activeNav === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveNav(key)}
              className={cn(
                "flex h-[42px] w-full items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium transition-colors cursor-pointer",
                isActive
                  ? "bg-[#D6F3E4] text-[#065F46] font-semibold"
                  : "text-[#374151] hover:bg-[#E4EEE8] hover:text-[#111827]"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0",
                  isActive ? "text-[#065F46]" : "text-[#4B5563]"
                )}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* 底部设置与用户信息 */}
      <div className="flex flex-col gap-1 px-3 pb-4 pt-2">
        <button
          type="button"
          onClick={() => setActiveNav("settings")}
          className={cn(
            "flex h-[40px] w-full items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium transition-colors cursor-pointer",
            activeNav === "settings"
              ? "bg-[#D6F3E4] text-[#065F46] font-semibold"
              : "text-[#374151] hover:bg-[#E4EEE8] hover:text-[#111827]"
          )}
        >
          <Settings className="h-[18px] w-[18px] text-[#4B5563]" strokeWidth={1.8} />
          <span>设置</span>
        </button>

        <div className="mt-1 flex items-center gap-2.5 rounded-[10px] px-3 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C7D2FE] text-[13px] font-semibold text-[#3730A3]">
            {avatarChar}
          </div>
          <span className="truncate text-[14px] font-medium text-[#1F2937]">
            {nickname}
          </span>
        </div>
      </div>
    </aside>
  );
}
