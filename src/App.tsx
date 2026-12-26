import { useEffect } from "react";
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
  X,
  Search,
} from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { LockScreen } from "@/components/common/LockScreen";
import { useVaultStore, type NavKey } from "@/stores/vaultStore";
import { formatCny } from "@/lib/utils";
import { isTauriRuntime } from "@/lib/ipc";

const PAGE_META: Record<
  NavKey,
  { title: string; subtitle: string; phase: string; icon: typeof ShieldCheck }
> = {
  dashboard: {
    title: "总览",
    subtitle: "阶段一工程底座与安全加密引擎已就绪",
    phase: "阶段三完善看板与趋势图",
    icon: ShieldCheck,
  },
  vault: {
    title: "账号库",
    subtitle: "支持同平台多账号管理、分类筛选、一键复制与 30 秒剪贴板自动清空",
    phase: "阶段二开发",
    icon: Layers,
  },
  subscriptions: {
    title: "AI 订阅",
    subtitle: "集中管理 ChatGPT、Claude、Cursor、Gemini 等 CNY 周期订阅",
    phase: "阶段二开发",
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

function PhaseOneHome() {
  const status = useVaultStore((s) => s.status);
  const lockVault = useVaultStore((s) => s.lockVault);
  const budget = status?.monthlyBudgetCents ?? 60000;

  return (
    <div className="space-y-5">
      {/* 标题行 */}
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          总览
        </h1>
        <button
          type="button"
          onClick={() => void lockVault()}
          className="flex h-[38px] items-center gap-2 rounded-[10px] bg-[#065F46] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#054E3A] cursor-pointer"
        >
          <Lock className="h-4 w-4" />
          <span>立即锁屏测试</span>
        </button>
      </div>

      {/* Hero 指标区（对齐原型 3 布局） */}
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
              <span className="tabular-nums">0%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full w-0 rounded-full bg-[#D6F3E4]" />
            </div>
          </div>
          {/* 细腻装饰等高线 */}
          <svg
            className="pointer-events-none absolute -right-10 -bottom-10 h-52 w-52 text-white/10"
            viewBox="0 0 200 200"
            fill="none"
          >
            {[35, 55, 75, 95, 115, 135].map((r) => (
              <circle
                key={r}
                cx="130"
                cy="130"
                r={r}
                stroke="currentColor"
                strokeWidth="1.2"
              />
            ))}
          </svg>
        </div>

        <div className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <Layers className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#6B7280]">网站账号</div>
            <div className="mt-1 font-mono text-[30px] font-bold leading-none text-[#111827] tabular-nums">
              {status?.accountCount ?? 0}
            </div>
          </div>
        </div>

        <div className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <Bot className="h-5 w-5" />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#6B7280]">有效订阅</div>
            <div className="mt-1 font-mono text-[30px] font-bold leading-none text-[#111827] tabular-nums">
              {status?.activeSubscriptionCount ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* 阶段一底座状态卡 */}
      <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-6">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-[#065F46]" />
          <h2 className="text-[16px] font-semibold text-[#111827]">
            阶段一已完成：工程底座与本地加密引擎
          </h2>
          <span className="rounded-full bg-[#D6F3E4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#065F46]">
            {isTauriRuntime() ? "Tauri 原生模式" : "浏览器预览模式"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-4">
          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[#065F46]" />
              <span>零知识加密引擎</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
              Argon2id（64MiB / 3轮）派生 KEK + AES-256-GCM 包裹 DEK，锁定即调用
              zeroize 擦除内存。
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <Database className="h-4 w-4 text-[#065F46]" />
              <span>SQLite 本地数据库</span>
            </div>
            <p className="mt-1.5 truncate text-[12.5px] leading-relaxed text-[#6B7280]" title={status?.dbPath}>
              {status?.dbPath || "等待初始化..."}
            </p>
          </div>

          <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#111827]">
              <Lock className="h-4 w-4 text-[#065F46]" />
              <span>安全参数默认配置</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280] tabular-nums">
              自动锁屏：{status?.autoLockMinutes ?? 15} 分钟 · 剪贴板清理：
              {status?.clipboardClearSeconds ?? 30} 秒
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
          {meta.subtitle}。当前已完成导航骨架与加密数据库表结构创建，进入对应开发阶段后即可直接接入完整交互。
        </p>
      </div>
    </div>
  );
}

function SearchModal() {
  const searchOpen = useVaultStore((s) => s.searchOpen);
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen);

  useEffect(() => {
    if (!searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, setSearchOpen]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-[16px] border border-[#E4EBE7] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E4EBE7] px-4 py-3">
          <Search className="h-4 w-4 text-[#6B7280]" />
          <input
            autoFocus
            type="text"
            placeholder="搜索账号、邮箱或 AI 订阅..."
            className="flex-1 bg-transparent text-[14px] text-[#111827] outline-none placeholder:text-[#9CA3AF]"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-4 py-10 text-center text-[13px] text-[#9CA3AF]">
          暂无数据，将在阶段二接入账号库与 AI 订阅实时搜索
        </div>
      </div>
    </div>
  );
}

export function App() {
  const status = useVaultStore((s) => s.status);
  const loading = useVaultStore((s) => s.loading);
  const activeNav = useVaultStore((s) => s.activeNav);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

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
              <PhaseOneHome />
            ) : (
              <PhasePlaceholder navKey={activeNav} />
            )}
          </div>
        </main>
      </div>
      <SearchModal />
    </div>
  );
}

export default App;
