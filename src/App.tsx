import { useEffect, useRef } from "react";
import { LogicalSize, getCurrentWindow } from "@tauri-apps/api/window";
import {
  ShieldCheck,
  Database,
  Lock,
  Layers,
  Bot,
  CalendarDays,
  BarChart3,
  Settings,
  CheckCircle2,
} from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { LockScreen } from "@/components/common/LockScreen";
import { SearchModal } from "@/components/common/SearchModal";
import { ToastHost } from "@/components/common/Toast";
import { VaultPage } from "@/features/vault/VaultPage";
import { SubscriptionsPage } from "@/features/subscriptions/SubscriptionsPage";
import { useVaultStore, type NavKey } from "@/stores/vaultStore";
import { formatCny } from "@/lib/utils";
import { isTauriRuntime } from "@/lib/ipc";

const PAGE_META: Record<
  NavKey,
  { title: string; subtitle: string; phase: string; icon: typeof ShieldCheck }
> = {
  dashboard: {
    title: "总览",
    subtitle: "阶段三接入月度趋势折线图、即将续费与常用账号脱敏卡片",
    phase: "阶段三完善看板",
    icon: ShieldCheck,
  },
  vault: {
    title: "账号库",
    subtitle: "多账号管理、分类筛选、一键复制与 30 秒剪贴板自动清空",
    phase: "已就绪",
    icon: Layers,
  },
  subscriptions: {
    title: "订阅管理",
    subtitle: "按 AI 订阅、影音娱乐、效率办公、开发云服分类管理所有周期订阅",
    phase: "已就绪",
    icon: Bot,
  },
  calendar: {
    title: "续费日历",
    subtitle: "按月查看自动与手动续费日程，避免遗漏扣款",
    phase: "阶段三开发",
    icon: CalendarDays,
  },
  analytics: {
    title: "费用分析",
    subtitle: "统计月均摊销、年度预计支出与各服务费用占比",
    phase: "阶段三开发",
    icon: BarChart3,
  },
  settings: {
    title: "设置",
    subtitle: "预算、主密码、自动锁屏与本地 .keyfolio 加密备份",
    phase: "阶段四完善",
    icon: Settings,
  },
};

function DashboardPreview() {
  const status = useVaultStore((s) => s.status);
  const setActiveNav = useVaultStore((s) => s.setActiveNav);
  const budget = status?.monthlyBudgetCents ?? 60000;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          总览
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveNav("vault")}
            className="h-[38px] rounded-[10px] border border-[#D1DBD5] bg-white px-4 text-[13.5px] font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
          >
            前往账号库
          </button>
          <button
            type="button"
            onClick={() => setActiveNav("subscriptions")}
            className="h-[38px] rounded-[10px] bg-[#065F46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#054E3A] cursor-pointer"
          >
            前往订阅管理
          </button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <div className="hero-forest-bg relative col-span-6 overflow-hidden rounded-[16px] p-6 text-white shadow-xs">
          <div className="relative z-10">
            <div className="text-[13px] font-medium text-white/85">
              本月订阅支出（CNY）
            </div>
            <div className="mt-2 font-mono text-[38px] font-bold leading-none tabular-nums">
              {formatCny(0)}
            </div>
            <div className="mt-5 flex items-center justify-between text-[13px] text-white/85">
              <span>预算 {formatCny(budget, false)}</span>
              <span className="tabular-nums">阶段三接入实时统计</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full w-0 rounded-full bg-[#D6F3E4]" />
            </div>
          </div>
          <svg
            className="pointer-events-none absolute -right-10 -bottom-10 h-52 w-52 text-white/10"
            viewBox="0 0 200 200"
            fill="none"
          >
            {[35, 55, 75, 95, 115, 135].map((r) => (
              <circle key={r} cx="130" cy="130" r={r} stroke="currentColor" strokeWidth="1.2" />
            ))}
          </svg>
        </div>

        <button
          type="button"
          onClick={() => setActiveNav("vault")}
          className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5 text-left transition-colors hover:border-[#B7E4CE] cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <Layers className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#6B7280]">网站账号</div>
            <div className="mt-1 font-mono text-[30px] font-bold leading-none text-[#111827] tabular-nums">
              {status?.accountCount ?? 0}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav("subscriptions")}
          className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5 text-left transition-colors hover:border-[#B7E4CE] cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <Bot className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#6B7280]">有效订阅</div>
            <div className="mt-1 font-mono text-[30px] font-bold leading-none text-[#111827] tabular-nums">
              {status?.activeSubscriptionCount ?? 0}
            </div>
          </div>
        </button>
      </div>

      <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-6">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-[#065F46]" />
          <h2 className="text-[16px] font-semibold text-[#111827]">
            阶段二已完成：账号库与 AI 订阅闭环
          </h2>
          <span className="rounded-full bg-[#D6F3E4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#065F46]">
            {isTauriRuntime() ? "Tauri 原生模式" : "浏览器预览模式"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-4">
          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[#065F46]" />
              <span>账号库加密 CRUD</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
              支持多账号管理、预设填充、强密码生成、15s 自动隐藏与 30s 剪贴板清空。
            </p>
          </div>
          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <Database className="h-4 w-4 text-[#065F46]" />
              <span>AI 订阅与双向联动</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
              支持自动/手动续费筛选、套餐金额管理、确认已续费自动顺延日期。
            </p>
          </div>
          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <Lock className="h-4 w-4 text-[#065F46]" />
              <span>Ctrl + K 全局搜索</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
              随时按下 Ctrl + K 检索任意账号、邮箱、标签或 AI 订阅并一键跳转。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PhasePlaceholder({ navKey }: { navKey: NavKey }) {
  const meta = PAGE_META[navKey];
  const Icon = meta.icon;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          {meta.title}
        </h1>
        <span className="rounded-full border border-[#B7E4CE] bg-[#E9F8F0] px-3 py-1 text-[12px] font-medium text-[#065F46]">
          {meta.phase}
        </span>
      </div>

      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-[16px] border border-dashed border-[#CBE0D4] bg-white p-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#E9F8F0] text-[#065F46]">
          <Icon className="h-7 w-7" strokeWidth={1.8} />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold text-[#111827]">
          {meta.title} 模块已预留
        </h2>
        <p className="mt-2 max-w-[440px] text-[13.5px] leading-relaxed text-[#6B7280]">
          {meta.subtitle}。将在下一阶段接入真实图表与交互。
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
            {activeNav === "vault" ? (
              <VaultPage />
            ) : activeNav === "subscriptions" ? (
              <SubscriptionsPage />
            ) : activeNav === "dashboard" ? (
              <DashboardPreview />
            ) : (
              <PhasePlaceholder navKey={activeNav} />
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
