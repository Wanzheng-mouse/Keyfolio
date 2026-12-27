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
    <aside className="flex h-full w-[224px] shrink-0 flex-col border-r border-[#DCE7E1] bg-gradient-to-b from-[#EFF5F1] via-[#EBF2EE] to-[#E5EEE9] select-none">
      {/* 品牌区 */}
      <div className="flex items-center gap-3 px-4 pt-6 pb-6">
        <div className="rounded-[12px] p-0.5 ring-1 ring-[#065F46]/15 shadow-xs">
          <BrandLogo />
        </div>
        <div className="leading-tight">
          <div className="text-[16px] font-bold tracking-tight text-[#0F172A]">
            钥册 Keyfolio
          </div>
          <div className="text-[10.5px] font-medium tracking-wider text-[#64748B]">
            本地加密管家
          </div>
        </div>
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
                "group relative flex h-[42px] w-full items-center gap-3 rounded-[11px] px-3 text-[14px] font-medium transition-all duration-150 cursor-pointer",
                isActive
                  ? "bg-white text-[#065F46] font-semibold shadow-[0_2px_8px_-3px_rgba(6,95,70,0.16)] ring-1 ring-[#C6E8D6]"
                  : "text-[#374151] hover:bg-white/55 hover:text-[#0F172A]"
              )}
            >
              {isActive && (
                <span className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#065F46]" />
              )}
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105",
                  isActive ? "text-[#065F46]" : "text-[#52606D]"
                )}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* 底部设置与用户信息 */}
      <div className="flex flex-col gap-2 px-3 pb-4 pt-2">
        <button
          type="button"
          onClick={() => setActiveNav("settings")}
          className={cn(
            "relative flex h-[40px] w-full items-center gap-3 rounded-[11px] px-3 text-[14px] font-medium transition-all cursor-pointer",
            activeNav === "settings"
              ? "bg-white text-[#065F46] font-semibold shadow-[0_2px_8px_-3px_rgba(6,95,70,0.16)] ring-1 ring-[#C6E8D6]"
              : "text-[#374151] hover:bg-white/55 hover:text-[#0F172A]"
          )}
        >
          <Settings className="h-[18px] w-[18px] text-[#52606D]" strokeWidth={1.8} />
          <span>设置</span>
        </button>

        <div className="flex items-center gap-2.5 rounded-[12px] border border-[#D4E2DA] bg-white/75 px-3 py-2.5 backdrop-blur-xs">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#065F46] to-[#10B981] text-[13px] font-bold text-white shadow-xs">
            {avatarChar}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13.5px] font-semibold text-[#111827]">
              {nickname}
            </div>
            <div className="text-[10.5px] text-[#6B7280]">本地保险库</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
