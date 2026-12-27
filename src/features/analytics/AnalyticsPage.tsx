import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { getAnalyticsData, type AnalyticsData } from "@/lib/ipc";
import { getSubscriptionTypeMeta } from "@/lib/presets";
import { formatCny } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useVaultStore } from "@/stores/vaultStore";

const TYPE_COLORS: Record<string, string> = {
  ai: "#065F46",
  entertainment: "#DB2777",
  tools: "#2563EB",
  dev: "#4F46E5",
  other: "#6B7280",
};

export function AnalyticsPage() {
  const dataVersion = useVaultStore((s) => s.dataVersion);
  const showToast = useVaultStore((s) => s.showToast);

  const [data, setData] = useState<AnalyticsData | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await getAnalyticsData();
      setData(res);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const totalMonthly = data?.monthlyAmortizedCents ?? 0;
  const totalTypeCents = (data?.byType ?? []).reduce((s, t) => s + t.monthlyCents, 0);
  const autoCents = data?.autoMonthlyCents ?? 0;
  const manualCents = data?.manualMonthlyCents ?? 0;
  const autoPct = autoCents + manualCents > 0 ? Math.round((autoCents / (autoCents + manualCents)) * 100) : 0;

  const maxBar = Math.max(
    ...(data?.byMonth12 ?? []).map((m) => m.amountCents),
    data?.budgetCents ?? 60000,
    10000
  );

  // 环形图弧段
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const handleExportCsv = () => {
    const records = data?.paymentRecords ?? [];
    if (records.length === 0) {
      showToast("暂无历史扣款流水可导出", "error");
      return;
    }
    const header = "扣款日期,归属月份,订阅名称,金额(CNY)\n";
    const rows = records
      .map(
        (r) =>
          `${r.paidDate},${r.billingMonth},"${r.subscriptionName.replace(/"/g, '""')}",${(
            r.amountCents / 100
          ).toFixed(2)}`
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `keyfolio-bills-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出 CSV 账单流水");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          费用分析
        </h1>
        <button
          type="button"
          onClick={handleExportCsv}
          className="flex h-[38px] items-center gap-1.5 rounded-[10px] border border-[#B7E4CE] bg-[#E9F8F0] px-3.5 text-[13px] font-semibold text-[#065F46] hover:bg-[#D6F3E4] cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>导出 CSV 账单</span>
        </button>
      </div>

      {/* 顶部三项 KPI */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="text-[13px] text-[#6B7280]">月均摊销支出</div>
          <div className="mt-2 font-mono text-[28px] font-bold text-[#065F46] tabular-nums">
            {formatCny(totalMonthly)}
          </div>
          <div className="mt-1 text-[11.5px] text-[#9CA3AF]">
            年付/季付已按月折算
          </div>
        </div>
        <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="text-[13px] text-[#6B7280]">年度预计总支出</div>
          <div className="mt-2 font-mono text-[28px] font-bold text-[#111827] tabular-nums">
            {formatCny(data?.yearlyProjectedCents ?? 0, false)}
          </div>
          <div className="mt-1 text-[11.5px] text-[#9CA3AF]">
            按当前有效订阅估算
          </div>
        </div>
        <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="text-[13px] text-[#6B7280]">最高单项月费</div>
          <div className="mt-2 font-mono text-[28px] font-bold text-[#111827] tabular-nums">
            {formatCny(data?.highestMonthlyCents ?? 0, false)}
          </div>
          <div className="mt-1 truncate text-[11.5px] text-[#6B7280]">
            {data?.highestName || "暂无有效订阅"}
          </div>
        </div>
      </div>

      {/* 中部图表区 */}
      <div className="grid grid-cols-12 gap-5">
        {/* 分类占比环形图 */}
        <div className="col-span-5 rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <h2 className="text-[16px] font-bold text-[#111827]">订阅类型占比</h2>
          {totalTypeCents === 0 ? (
            <div className="py-16 text-center text-[13px] text-[#9CA3AF]">
              暂无有效订阅支出
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-6">
              <svg viewBox="0 0 140 140" className="h-[140px] w-[140px] shrink-0 -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#EEF2F0"
                  strokeWidth="18"
                />
                {(data?.byType ?? []).map((item) => {
                  const pct = item.monthlyCents / totalTypeCents;
                  const dash = pct * circumference;
                  const offset = -cumulative * circumference;
                  cumulative += pct;
                  return (
                    <circle
                      key={item.subType}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={TYPE_COLORS[item.subType] || "#6B7280"}
                      strokeWidth="18"
                      strokeDasharray={`${dash} ${circumference - dash}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>

              <div className="min-w-0 flex-1 space-y-2.5">
                {(data?.byType ?? []).map((item) => {
                  const meta = getSubscriptionTypeMeta(item.subType);
                  const pct = Math.round((item.monthlyCents / totalTypeCents) * 100);
                  return (
                    <div key={item.subType} className="flex items-center justify-between text-[12.5px]">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: TYPE_COLORS[item.subType] || "#6B7280" }}
                        />
                        <span className="font-medium text-[#374151]">{meta.label}</span>
                      </div>
                      <span className="font-mono font-semibold text-[#111827] tabular-nums">
                        {formatCny(item.monthlyCents, false)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 自动 vs 手动续费条 */}
          <div className="mt-5 border-t border-[#EEF2F0] pt-4">
            <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#4B5563]">
              <span>自动续费 {formatCny(autoCents, false)}</span>
              <span>手动续费 {formatCny(manualCents, false)}</span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E4EBE7]">
              <div
                className="h-full bg-[#065F46] transition-all"
                style={{ width: `${autoPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 近 12 个月柱状图 */}
        <div className="col-span-7 rounded-[16px] border border-[#E4EBE7] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-[#111827]">近 12 个月支出</h2>
            <span className="text-[11.5px] text-[#6B7280] tabular-nums">
              预算线 {formatCny(data?.budgetCents ?? 60000, false)}
            </span>
          </div>

          <div className="relative mt-6 flex h-[190px] items-end justify-between gap-2 border-b border-[#E4EBE7] pb-1">
            {/* 预算虚线 */}
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#F59E0B]/80"
              style={{
                bottom: `${Math.min(100, ((data?.budgetCents ?? 60000) / maxBar) * 100)}%`,
              }}
            />

            {(data?.byMonth12 ?? []).map((pt) => {
              const hPct = Math.max(2, (pt.amountCents / maxBar) * 100);
              return (
                <div
                  key={pt.month}
                  className="group flex h-full flex-1 flex-col items-center justify-end"
                  title={`${pt.month}：${formatCny(pt.amountCents)}`}
                >
                  <div
                    className="w-full max-w-[26px] rounded-t-[6px] bg-[#10B981]/80 transition-colors group-hover:bg-[#065F46]"
                    style={{ height: `${pt.amountCents > 0 ? hPct : 2}%`, opacity: pt.amountCents > 0 ? 1 : 0.2 }}
                  />
                  <span className="mt-1.5 text-[10.5px] text-[#6B7280]">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 历史扣款流水 */}
      <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-5">
        <h2 className="text-[16px] font-bold text-[#111827]">历史扣款流水</h2>
        {!data?.paymentRecords || data.paymentRecords.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[#9CA3AF]">
            暂无历史扣款记录（在「订阅管理」中点击「记录本次续费」后会自动生成）
          </div>
        ) : (
          <div className="mt-3 divide-y divide-[#EEF2F0]">
            {data.paymentRecords.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  <ServiceIcon
                    iconKey={r.iconKey}
                    name={r.subscriptionName}
                    size="sm"
                  />
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#111827]">
                      {r.subscriptionName}
                    </div>
                    <div className="font-mono text-[11.5px] text-[#6B7280] tabular-nums">
                      扣款日期 {r.paidDate}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[14px] font-semibold text-[#111827] tabular-nums">
                  -{formatCny(r.amountCents)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
