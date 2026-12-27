import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  UserRound,
  Layers,
  ArrowRight,
  CreditCard,
} from "lucide-react";
import { getDashboardData, type DashboardData, type MonthPoint } from "@/lib/ipc";
import { cn, formatCny, maskEmail } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useVaultStore } from "@/stores/vaultStore";

function TrendAreaChart({ points }: { points: MonthPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(
    points.length > 0 ? points.length - 1 : null
  );

  if (points.length === 0) {
    return (
      <div className="flex h-[210px] items-center justify-center text-[13px] text-[#9CA3AF]">
        暂无支出数据
      </div>
    );
  }

  const w = 520;
  const h = 210;
  const padL = 48;
  const padR = 24;
  const padT = 36;
  const padB = 30;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const maxRaw = Math.max(...points.map((p) => p.amountCents), 10000);
  const maxVal = Math.ceil(maxRaw / 10000) * 10000;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  const coords = points.map((p, i) => ({
    x: padL + (points.length === 1 ? chartW / 2 : (i / (points.length - 1)) * chartW),
    y: padT + chartH - (p.amountCents / maxVal) * chartH,
    ...p,
  }));

  // 平滑三次贝塞尔路径
  const buildSmoothPath = () => {
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    let d = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i];
      const p1 = coords[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath();
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padT + chartH} L ${coords[0].x} ${padT + chartH} Z`;
  const activeIdx = hoverIdx !== null && coords[hoverIdx] ? hoverIdx : coords.length - 1;
  const activePt = coords[activeIdx];

  return (
    <div className="relative h-[215px] w-full">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="kfAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* 水平网格线与 Y 轴刻度 */}
        {ticks.map((t) => {
          const y = padT + chartH - (t / maxVal) * chartH;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#EEF2F0"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#6B7280] font-mono text-[10.5px]"
              >
                ¥{Math.round(t / 100)}
              </text>
            </g>
          );
        })}

        {/* 面积填充 */}
        <path d={areaPath} fill="url(#kfAreaGrad)" />

        {/* 主折线 */}
        <path
          d={linePath}
          fill="none"
          stroke="#065F46"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* X 轴月份与交互节点 */}
        {coords.map((pt, i) => {
          const isAct = i === activeIdx;
          return (
            <g
              key={pt.month}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
            >
              <rect
                x={pt.x - 28}
                y={padT}
                width={56}
                height={chartH + padB}
                fill="transparent"
              />
              <text
                x={pt.x}
                y={h - 6}
                textAnchor="middle"
                className={cn(
                  "text-[11.5px]",
                  isAct ? "fill-[#065F46] font-semibold" : "fill-[#6B7280]"
                )}
              >
                {pt.label}
              </text>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isAct ? 5.5 : 4}
                fill={isAct ? "#065F46" : "#FFFFFF"}
                stroke="#065F46"
                strokeWidth={isAct ? 2.5 : 2}
              />
            </g>
          );
        })}

        {/* 顶部悬浮气泡 Tooltip */}
        {activePt && (
          <g transform={`translate(${activePt.x}, ${Math.max(18, activePt.y - 26)})`}>
            <rect
              x={-28}
              y={-13}
              width={56}
              height={22}
              rx={6}
              fill="#065F46"
            />
            <polygon points="-4,9 4,9 0,14" fill="#065F46" />
            <text
              x={0}
              y={2}
              textAnchor="middle"
              className="fill-white font-mono text-[11px] font-semibold"
            >
              ¥{Math.round(activePt.amountCents / 100)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

export function DashboardPage() {
  const setActiveNav = useVaultStore((s) => s.setActiveNav);
  const navigateToAccount = useVaultStore((s) => s.navigateToAccount);
  const navigateToSubscription = useVaultStore((s) => s.navigateToSubscription);
  const dataVersion = useVaultStore((s) => s.dataVersion);

  const [data, setData] = useState<DashboardData | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await getDashboardData();
      setData(res);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const monthSpend = data?.monthSpendCents ?? 0;
  const budget = data?.budgetCents ?? 60000;
  const pctRaw = budget > 0 ? Math.round((monthSpend / budget) * 100) : 0;
  const pctBar = Math.min(100, Math.max(0, pctRaw));
  const barColor =
    pctRaw > 100 ? "bg-[#EF4444]" : pctRaw >= 85 ? "bg-[#F59E0B]" : "bg-[#D6F3E4]";

  const formatDaysLeft = (days: number) => {
    if (days < 0) return { label: `逾期 ${-days} 天`, urgent: true };
    if (days === 0) return { label: "今天", urgent: true };
    if (days === 1) return { label: "明天", urgent: true };
    return { label: `${days}天后`, urgent: false };
  };

  return (
    <div className="space-y-5">
      {/* 标题行 */}
      <div className="relative flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          总览
        </h1>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[#065F46] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#054E3A] cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>新增</span>
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-11 z-20 w-[160px] overflow-hidden rounded-[12px] border border-[#E4EBE7] bg-white p-1.5 shadow-lg"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveNav("vault");
                }}
                className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#E9F8F0] hover:text-[#065F46] cursor-pointer"
              >
                <UserRound className="h-4 w-4" />
                <span>添加账号</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveNav("subscriptions");
                }}
                className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#E9F8F0] hover:text-[#065F46] cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                <span>添加订阅</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 第一行 KPI 卡片（还原原型 3） */}
      <div className="grid grid-cols-12 gap-4">
        <div className="hero-forest-bg relative col-span-6 overflow-hidden rounded-[16px] p-6 text-white shadow-xs">
          <div className="relative z-10">
            <div className="text-[13px] font-medium text-white/85">
              本月订阅支出
            </div>
            <div className="mt-2 font-mono text-[38px] font-bold leading-none tabular-nums">
              {formatCny(monthSpend)}
            </div>
            <div className="mt-5 flex items-center justify-between text-[13px] text-white/85">
              <span>预算 {formatCny(budget, false)}</span>
              <span className="font-mono tabular-nums">{pctRaw}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className={cn("h-full rounded-full transition-all duration-500", barColor)}
                style={{ width: `${pctBar}%` }}
              />
            </div>
          </div>
          <svg
            className="pointer-events-none absolute -right-10 -bottom-10 h-56 w-56 text-white/10"
            viewBox="0 0 200 200"
            fill="none"
          >
            {[35, 55, 75, 95, 115, 135, 155].map((r) => (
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

        <button
          type="button"
          onClick={() => setActiveNav("vault")}
          className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5 text-left transition-colors hover:border-[#B7E4CE] cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <UserRound className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#4B5563]">网站账号</div>
            <div className="mt-1 font-mono text-[32px] font-bold leading-none text-[#111827] tabular-nums">
              {data?.accountCount ?? 0}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav("subscriptions")}
          className="col-span-3 flex flex-col justify-between rounded-[16px] border border-[#E4EBE7] bg-white p-5 text-left transition-colors hover:border-[#B7E4CE] cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
            <Layers className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="mt-4">
            <div className="text-[13px] text-[#4B5563]">有效订阅</div>
            <div className="mt-1 font-mono text-[32px] font-bold leading-none text-[#111827] tabular-nums">
              {data?.activeSubscriptionCount ?? 0}
            </div>
          </div>
        </button>
      </div>

      {/* 第二行：近半年支出 + 即将续费 */}
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-7 rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-[#111827]">近半年支出</h2>
            <button
              type="button"
              onClick={() => setActiveNav("analytics")}
              className="text-[12.5px] font-medium text-[#065F46] hover:underline cursor-pointer"
            >
              费用分析 →
            </button>
          </div>
          <TrendAreaChart points={data?.trend6Months ?? []} />
        </div>

        <div className="col-span-5 flex flex-col rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-[#111827]">即将续费</h2>
            <button
              type="button"
              onClick={() => setActiveNav("calendar")}
              className="text-[12.5px] font-medium text-[#065F46] hover:underline cursor-pointer"
            >
              日历 →
            </button>
          </div>

          {!data?.upcomingRenewals || data.upcomingRenewals.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-[13px] text-[#9CA3AF]">
              暂无即将续费的有效订阅
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {data.upcomingRenewals.map((item) => {
                const badge = formatDaysLeft(item.daysLeft);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToSubscription(item.id)}
                    className="flex w-full items-center justify-between rounded-[10px] px-1.5 py-2.5 text-left transition-colors hover:bg-[#F6FAF7] cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ServiceIcon
                        iconKey={item.iconKey}
                        name={item.name}
                        size="sm"
                      />
                      <span className="truncate text-[14px] font-semibold text-[#111827]">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-mono text-[14px] font-semibold text-[#111827] tabular-nums">
                        {formatCny(item.amountCents, false)}
                      </span>
                      <span
                        className={cn(
                          "rounded-[6px] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums",
                          badge.urgent
                            ? "bg-[#FEF3C7] text-[#B45309]"
                            : "bg-[#F3F4F6] text-[#4B5563]"
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 第三行：常用账号 */}
      <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[16px] font-bold text-[#111827]">常用账号</h2>
          <button
            type="button"
            onClick={() => setActiveNav("vault")}
            className="flex items-center gap-1 text-[13px] font-semibold text-[#065F46] hover:underline cursor-pointer"
          >
            <span>查看全部</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!data?.frequentAccounts || data.frequentAccounts.length === 0 ? (
          <div className="py-6 text-center text-[13px] text-[#9CA3AF]">
            暂无账号，前往「账号库」添加或扫描本机软件
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-3.5">
            {data.frequentAccounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => navigateToAccount(acc.id)}
                className="flex items-center gap-3 rounded-[12px] border border-[#E4EBE7] bg-[#FBFDFC] p-3.5 text-left transition-colors hover:border-[#B7E4CE] hover:bg-[#F3FAF6] cursor-pointer"
              >
                <ServiceIcon
                  iconKey={acc.iconKey}
                  name={acc.serviceName}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[#111827]">
                    {acc.serviceName}
                  </div>
                  <div className="truncate text-[12px] text-[#6B7280]">
                    {acc.loginMethod === "linked" && acc.linkedAccountName
                      ? `通过 ${acc.linkedAccountName} 登录`
                      : maskEmail(acc.username)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
