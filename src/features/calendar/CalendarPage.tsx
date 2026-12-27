import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowRight, CalendarCheck2 } from "lucide-react";
import { listSubscriptions, type SubscriptionItem } from "@/lib/ipc";
import { BILLING_CYCLE_SHORT, getSubscriptionTypeMeta } from "@/lib/presets";
import { cn, formatCny } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useVaultStore } from "@/stores/vaultStore";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MONTH_CN = [
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];
const MONTH_EN = [
  "JANUARY",
  "FEBRUARY",
  "MARCH",
  "APRIL",
  "MAY",
  "JUNE",
  "JULY",
  "AUGUST",
  "SEPTEMBER",
  "OCTOBER",
  "NOVEMBER",
  "DECEMBER",
];
const WEEKDAY_FULL = [
  "星期日",
  "星期一",
  "星期二",
  "星期三",
  "星期四",
  "星期五",
  "星期六",
];

const TYPE_DOT: Record<string, string> = {
  ai: "bg-[#065F46]",
  entertainment: "bg-[#DB2777]",
  tools: "bg-[#2563EB]",
  dev: "bg-[#4F46E5]",
  other: "bg-[#6B7280]",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const ZODIAC_ANIMALS = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];

const ZODIAC_EMOJI: Record<string, string> = {
  鼠: "🐭",
  牛: "🐮",
  虎: "🐯",
  兔: "🐰",
  龙: "🐲",
  蛇: "🐍",
  马: "🐴",
  羊: "🐏",
  猴: "🐵",
  鸡: "🐓",
  狗: "🐶",
  猪: "🐷",
};

function getGanzhiInfo(year: number) {
  const idxStem = ((year - 4) % 10 + 10) % 10;
  const idxBranch = ((year - 4) % 12 + 12) % 12;
  const ganzhi = `${STEMS[idxStem]}${BRANCHES[idxBranch]}`;
  const animal = ZODIAC_ANIMALS[idxBranch];
  return {
    ganzhi,
    animal,
    emoji: ZODIAC_EMOJI[animal] || "✨",
    label: `${ganzhi}年 · ${animal}年`,
  };
}

/** 精致国风朱砂印章 / 金边生肖徽章（点击可替换为自定义本地图片） */
function ZodiacMedallion({
  animal,
  ganzhi,
  customIcon,
  onPickCustom,
}: {
  animal: string;
  ganzhi: string;
  customIcon: string | null;
  onPickCustom: () => void;
}) {
  if (customIcon) {
    return (
      <button
        type="button"
        onClick={onPickCustom}
        title="点击更换自定义年份主题图"
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-white/95 p-0.5 ring-1.5 ring-[#F6D28B]/75 shadow-sm transition-transform hover:scale-105 cursor-pointer"
      >
        <img
          src={customIcon}
          alt={`${ganzhi}${animal}年`}
          className="h-full w-full rounded-[10px] object-contain"
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onPickCustom}
      title="点击可上传自定义年份主题图片"
      className="group relative flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[12px] bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] ring-1.5 ring-[#F6D28B]/80 shadow-[0_4px_12px_rgba(0,0,0,0.22)] transition-transform hover:scale-105 cursor-pointer"
    >
      <span className="font-serif text-[21px] font-bold leading-none text-[#FDE68A]">
        {animal}
      </span>
      <span className="mt-0.5 text-[7.5px] font-medium leading-none tracking-widest text-[#FDE68A]/80">
        {ganzhi}
      </span>
    </button>
  );
}

/** 挂历顶部金属装订挂环装饰 */
function BinderRing() {
  return (
    <div className="flex flex-col items-center">
      <div className="h-5 w-2 rounded-full bg-gradient-to-b from-[#E5E7EB] via-white to-[#9CA3AF] shadow-sm ring-1 ring-black/10" />
      <div className="-mt-1.5 h-3 w-3 rounded-full bg-[#043929] shadow-inner ring-1 ring-white/25" />
    </div>
  );
}

export function CalendarPage() {
  const dataVersion = useVaultStore((s) => s.dataVersion);
  const navigateToSubscription = useVaultStore((s) => s.navigateToSubscription);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-11
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [subs, setSubs] = useState<SubscriptionItem[]>([]);
  const [customIcons, setCustomIcons] = useState<Record<number, string>>(() => {
    try {
      const raw = localStorage.getItem("keyfolio_calendar_year_icons");
      return raw ? (JSON.parse(raw) as Record<number, string>) : {};
    } catch {
      return {};
    }
  });

  const handlePickCustomIcon = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/svg+xml,image/webp";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        if (!result) return;
        setCustomIcons((prev) => {
          const next = { ...prev, [viewYear]: result };
          try {
            localStorage.setItem("keyfolio_calendar_year_icons", JSON.stringify(next));
          } catch {
            // ignore quota errors
          }
          return next;
        });
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const load = useCallback(async () => {
    try {
      const list = await listSubscriptions();
      setSubs(list.filter((s) => s.status === "active"));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const monthPrefix = `${viewYear}-${pad(viewMonth + 1)}`;

  const subsByDate = useMemo(() => {
    const map = new Map<string, SubscriptionItem[]>();
    for (const s of subs) {
      const list = map.get(s.nextBillingDate) || [];
      list.push(s);
      map.set(s.nextBillingDate, list);
    }
    return map;
  }, [subs]);

  const monthSubs = useMemo(
    () => subs.filter((s) => s.nextBillingDate.startsWith(monthPrefix)),
    [subs, monthPrefix]
  );

  const monthTotalCents = monthSubs.reduce((sum, s) => sum + s.amountCents, 0);
  const monthAutoCount = monthSubs.filter((s) => s.autoRenew).length;

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // 周一为 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: {
      dateStr: string;
      day: number;
      inMonth: boolean;
      isWeekend: boolean;
    }[] = [];

    const prevDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevDays - i;
      const dt = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        dateStr: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(d)}`,
        day: d,
        inMonth: false,
        isWeekend: cells.length % 7 >= 5,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateStr: `${viewYear}-${pad(viewMonth + 1)}-${pad(d)}`,
        day: d,
        inMonth: true,
        isWeekend: cells.length % 7 >= 5,
      });
    }
    while (cells.length % 7 !== 0) {
      const d = cells.length - (startWeekday + daysInMonth) + 1;
      const dt = new Date(viewYear, viewMonth + 1, d);
      cells.push({
        dateStr: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(d)}`,
        day: d,
        inMonth: false,
        isWeekend: cells.length % 7 >= 5,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  const jumpToToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const selectedSubs = subsByDate.get(selectedDate) || [];
  const viewGanzhi = getGanzhiInfo(viewYear);
  const [selY, selM, selD] = selectedDate.split("-").map(Number);
  const selDt = new Date(selY, selM - 1, selD);
  const selWeekday = WEEKDAY_FULL[selDt.getDay()] || "";
  const selIsToday = selectedDate === todayStr;

  const upcomingFallback = useMemo(
    () =>
      [...subs]
        .sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate))
        .slice(0, 4),
    [subs]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          续费日历
        </h1>
        <button
          type="button"
          onClick={jumpToToday}
          className="h-[34px] rounded-full border border-[#B7E4CE] bg-[#E9F8F0] px-4 text-[12.5px] font-semibold text-[#065F46] transition-colors hover:bg-[#D6F3E4] cursor-pointer"
        >
          回到今天
        </button>
      </div>

      {/* 主体：左侧挂历 + 右侧单日撕页便签 */}
      <div className="grid grid-cols-12 items-start gap-6 pt-2">
        {/* 左侧：实体感挂历 */}
        <div className="col-span-8">
          {/* 挂环顶部 */}
          <div className="relative z-10 -mb-3 flex justify-around px-16">
            <BinderRing />
            <BinderRing />
            <BinderRing />
            <BinderRing />
            <BinderRing />
            <BinderRing />
          </div>

          {/* 纸张叠层阴影 */}
          <div className="relative">
            <div className="absolute inset-x-2 -bottom-2 h-4 rounded-b-[16px] border border-[#DDE6E1] bg-[#F3F7F4]" />
            <div className="absolute inset-x-4 -bottom-3.5 h-4 rounded-b-[16px] border border-[#E4EBE7] bg-[#E9F0EC]" />

            <div className="relative overflow-hidden rounded-[18px] border border-[#D9E4DE] bg-[#FFFDF9] shadow-[0_12px_30px_-14px_rgba(6,95,70,0.22)]">
              {/* 挂历深森绿顶眉 */}
              <div className="hero-forest-bg flex items-center justify-between px-7 pb-4 pt-6 text-white">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22 cursor-pointer"
                  title="上个月"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="flex items-center gap-6">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[44px] font-bold leading-none tracking-tight tabular-nums">
                      {pad(viewMonth + 1)}
                    </span>
                    <div className="text-left leading-tight">
                      <div className="text-[17px] font-bold tracking-wider">
                        {MONTH_CN[viewMonth]}
                      </div>
                      <div className="font-mono text-[11px] tracking-[0.2em] text-white/70">
                        {viewYear} · {MONTH_EN[viewMonth]}
                      </div>
                    </div>
                  </div>

                  {/* 细腻竖分割线 */}
                  <div className="h-9 w-px bg-white/18" />

                  {/* 生肖与天干地支徽章（香槟金国风极简排版） */}
                  <div className="flex items-center gap-3">
                    <ZodiacMedallion
                      animal={viewGanzhi.animal}
                      ganzhi={viewGanzhi.ganzhi}
                      customIcon={customIcons[viewYear] || null}
                      onPickCustom={handlePickCustomIcon}
                    />
                    <div className="text-left leading-tight">
                      <div className="font-serif text-[16px] font-bold tracking-widest text-[#FDE68A]">
                        {viewGanzhi.ganzhi}年 · {viewGanzhi.animal}年
                      </div>
                      <div className="mt-0.5 text-[11px] tracking-[0.18em] text-white/68">
                        点击印章可换主题图
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22 cursor-pointer"
                  title="下个月"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* 挂历底部细微摘要条 */}
              <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#FAF8F2] px-6 py-2 text-[12px] text-[#5C6460]">
                <span>
                  本月待续费{" "}
                  <strong className="font-mono text-[#065F46] tabular-nums">
                    {monthSubs.length}
                  </strong>{" "}
                  笔
                </span>
                <span>
                  预计扣款{" "}
                  <strong className="font-mono text-[#065F46] tabular-nums">
                    {formatCny(monthTotalCents, false)}
                  </strong>
                </span>
                <span>
                  自动 / 手动：
                  <strong className="font-mono text-[#1F2937] tabular-nums">
                    {monthAutoCount} / {monthSubs.length - monthAutoCount}
                  </strong>
                </span>
              </div>

              {/* 星期头（周末经典挂历朱红配色） */}
              <div className="grid grid-cols-7 border-b border-[#F1EDE4] bg-[#FFFDF9] px-4 pt-2.5 pb-1.5">
                {WEEKDAYS.map((d, idx) => (
                  <div
                    key={d}
                    className={cn(
                      "text-center text-[12.5px] font-bold tracking-widest",
                      idx >= 5 ? "text-[#C2410C]" : "text-[#374151]"
                    )}
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* 挂历数字网格（通透留白，无厚重框线） */}
              <div className="grid grid-cols-7 gap-y-1 px-4 pb-5 pt-2">
                {calendarCells.map((cell) => {
                  const items = subsByDate.get(cell.dateStr) || [];
                  const isToday = cell.dateStr === todayStr;
                  const isSelected = cell.dateStr === selectedDate;
                  const totalYuan =
                    items.length > 0
                      ? Math.round(
                          items.reduce((a, b) => a + b.amountCents, 0) / 100
                        )
                      : 0;

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={cn(
                        "group relative flex min-h-[70px] flex-col items-center rounded-[12px] px-1 py-2 transition-all cursor-pointer",
                        isSelected
                          ? "bg-[#E6F6ED] ring-1.5 ring-[#065F46]/60"
                          : "hover:bg-[#F5F2EA]"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-full font-mono text-[17px] font-bold tabular-nums transition-transform group-hover:scale-105",
                          isToday
                            ? "bg-[#065F46] text-white shadow-sm"
                            : cell.inMonth
                            ? cell.isWeekend
                              ? "text-[#C2410C]"
                              : "text-[#1F2937]"
                            : "text-[#D1CEC5]"
                        )}
                      >
                        {cell.day}
                      </span>

                      {items.length > 0 ? (
                        <div className="mt-1 flex items-center gap-1">
                          {items.slice(0, 3).map((s) => (
                            <span
                              key={s.id}
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                TYPE_DOT[s.subType] || TYPE_DOT.other
                              )}
                            />
                          ))}
                          <span className="font-mono text-[10px] font-semibold text-[#065F46] tabular-nums">
                            ¥{totalYuan}
                          </span>
                        </div>
                      ) : isToday ? (
                        <span className="mt-0.5 text-[9.5px] font-semibold text-[#065F46]">
                          今天
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 右侧：撕页式单日台历详情卡 */}
        <div className="col-span-4 pt-2">
          <div className="overflow-hidden rounded-[18px] border border-[#D9E4DE] bg-[#FFFDF9] shadow-[0_10px_24px_-14px_rgba(6,95,70,0.2)]">
            {/* 单日大数字头 */}
            <div className="border-b border-dashed border-[#DFDCD2] bg-[#FAF8F2] px-6 py-5 text-center">
              <div className="text-[12px] font-semibold tracking-[0.2em] text-[#6B7280]">
                {selY} · {MONTH_EN[selM - 1]}
              </div>
              <div
                className={cn(
                  "mt-1 font-mono text-[68px] font-extrabold leading-none tracking-tight tabular-nums",
                  selDt.getDay() === 0 || selDt.getDay() === 6
                    ? "text-[#C2410C]"
                    : "text-[#065F46]"
                )}
              >
                {pad(selD)}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-[12.5px] font-semibold text-[#374151] ring-1 ring-[#E7E3D9]">
                <span>{selWeekday}</span>
                {selIsToday && (
                  <span className="rounded-full bg-[#065F46] px-1.5 py-0.5 text-[10px] text-white">
                    今日
                  </span>
                )}
              </div>
            </div>

            {/* 当日续费列表 */}
            <div className="p-5">
              {selectedSubs.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-[12px] font-semibold text-[#6B7280]">
                    当日待续费（{selectedSubs.length}）
                  </div>
                  {selectedSubs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => navigateToSubscription(s.id)}
                      className="flex w-full items-center justify-between rounded-[12px] border border-[#E7E3D9] bg-white p-3 text-left transition-colors hover:border-[#065F46]/40 hover:bg-[#E9F8F0] cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ServiceIcon iconKey={s.iconKey} name={s.name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-semibold text-[#111827]">
                            {s.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#6B7280]">
                            {getSubscriptionTypeMeta(s.subType).label} ·{" "}
                            {s.autoRenew ? "自动续费" : "手动"}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="font-mono text-[13px] font-bold text-[#065F46] tabular-nums">
                          {formatCny(s.amountCents, false)}/
                          {BILLING_CYCLE_SHORT[s.billingCycle] || "月"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div>
                  <div className="flex flex-col items-center justify-center rounded-[12px] bg-[#F7F5EE] py-6 text-center">
                    <CalendarCheck2
                      className="h-7 w-7 text-[#065F46]/45"
                      strokeWidth={1.6}
                    />
                    <div className="mt-1.5 text-[12.5px] font-medium text-[#6B7280]">
                      今日无待续费账单
                    </div>
                  </div>

                  {upcomingFallback.length > 0 && (
                    <div className="mt-5 space-y-2">
                      <div className="text-[12px] font-semibold text-[#6B7280]">
                        近期续费日程
                      </div>
                      {upcomingFallback.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            const [y, m] = s.nextBillingDate
                              .split("-")
                              .map(Number);
                            setViewYear(y);
                            setViewMonth(m - 1);
                            setSelectedDate(s.nextBillingDate);
                          }}
                          className="flex w-full items-center justify-between rounded-[10px] border border-[#ECE8DF] bg-white px-3 py-2 text-left transition-colors hover:border-[#065F46]/40 hover:bg-[#E9F8F0] cursor-pointer"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <ServiceIcon
                              iconKey={s.iconKey}
                              name={s.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-semibold text-[#111827]">
                                {s.name}
                              </div>
                              <div className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                                {s.nextBillingDate}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-[12.5px] font-bold text-[#065F46] tabular-nums">
                            {formatCny(s.amountCents, false)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
