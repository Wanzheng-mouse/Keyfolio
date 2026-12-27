import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Plus,
  X,
  ChevronRight,
  Bot,
  CheckCircle2,
  Trash2,
  PauseCircle,
  PlayCircle,
  Globe,
  KeyRound,
  ScanText,
  Sparkles,
} from "lucide-react";
import {
  closeSubscriptionReader,
  confirmSubscriptionRenewed,
  createSubscription,
  deleteSubscription,
  fillReaderCredentials,
  getSubscriptionSummary,
  isSubscriptionReaderOpen,
  isTauriRuntime,
  listAccounts,
  listSubscriptions,
  openSubscriptionReader,
  triggerReaderExtract,
  updateSubscription,
  type AccountItem,
  type ExtractedSubscription,
  type SubscriptionItem,
  type SubscriptionSummary,
} from "@/lib/ipc";
import {
  BILLING_CYCLE_LABELS,
  BILLING_CYCLE_SHORT,
  PLAN_SUGGESTIONS,
  REMIND_OPTIONS,
  SERVICE_PRESETS,
  SUBSCRIPTION_TYPES,
  getSubscriptionTypeMeta,
  matchPreset,
  type SubscriptionType,
} from "@/lib/presets";
import { cn, formatCny } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useVaultStore } from "@/stores/vaultStore";

type SubFilter = "all" | "auto" | "manual";

function getTodayPlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function SubscriptionsPage() {
  const selectedSubscriptionId = useVaultStore((s) => s.selectedSubscriptionId);
  const setSelectedSubscriptionId = useVaultStore((s) => s.setSelectedSubscriptionId);
  const dataVersion = useVaultStore((s) => s.dataVersion);
  const bumpDataVersion = useVaultStore((s) => s.bumpDataVersion);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);
  const showToast = useVaultStore((s) => s.showToast);

  const [summary, setSummary] = useState<SubscriptionSummary>({
    activeCount: 0,
    paidThisMonthCents: 0,
    dueNext7DaysCents: 0,
  });
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<SubFilter>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | SubscriptionType>("all");
  const [creatingNew, setCreatingNew] = useState(false);

  // 编辑表单状态
  const [formName, setFormName] = useState("");
  const [formIconKey, setFormIconKey] = useState("chatgpt");
  const [formSubType, setFormSubType] = useState<SubscriptionType>("ai");
  const [formAccountId, setFormAccountId] = useState("");
  const [formPlan, setFormPlan] = useState("Plus");
  const [formAmountYuan, setFormAmountYuan] = useState("145.00");
  const [formCycle, setFormCycle] = useState("monthly");
  const [formNextDate, setFormNextDate] = useState(getTodayPlusDays(30));
  const [formAutoRenew, setFormAutoRenew] = useState(true);
  const [formRemindDays, setFormRemindDays] = useState(3);
  const [formStatus, setFormStatus] = useState("active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 内置 WebView2 自动读取助手状态
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerUrl, setReaderUrl] = useState("https://chatgpt.com/#settings/Subscription");
  const [lastExtractNote, setLastExtractNote] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sum, subs, accs] = await Promise.all([
        getSubscriptionSummary(),
        listSubscriptions(),
        listAccounts(),
      ]);
      setSummary(sum);
      setSubscriptions(subs);
      setAccounts(accs);
      if (
        selectedSubscriptionId &&
        !subs.some((s) => s.id === selectedSubscriptionId)
      ) {
        setSelectedSubscriptionId(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setLoading(false);
    }
  }, [selectedSubscriptionId, setSelectedSubscriptionId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  // 监听内置读取窗口回传的订阅信息
  useEffect(() => {
    if (!isTauriRuntime()) return;
    isSubscriptionReaderOpen().then(setReaderOpen).catch(() => {});

    let unlisten: (() => void) | undefined;
    listen<string>("reader-extracted", (event) => {
      setExtracting(false);
      try {
        const data = JSON.parse(event.payload) as ExtractedSubscription;

        // 明确检测到「未开通 / 已过期」时，不误填推广 Tab 套餐和促销价格
        if (data.memberStatus === "inactive") {
          const statusLabel = data.nextBillingDate ? "已过期" : "未开通";
          const baseName = formName.split(" ")[0].replace(/（.*）$/, "") || "";
          if (baseName) {
            setFormName(`${baseName}（${statusLabel}）`);
          }
          setFormPlan(data.planName || statusLabel);
          setFormAmountYuan("0.00");
          setFormStatus("paused");
          setFormAutoRenew(false);
          setFormRemindDays(-1);
          if (data.nextBillingDate) {
            setFormNextDate(data.nextBillingDate);
          }
          const reason = data.matchedSnippet
            ? `（${data.matchedSnippet}）`
            : "";
          setLastExtractNote(
            `⚠️ 检测到当前账号会员「${statusLabel}」${reason}，已清空续费金额与提醒。`
          );
          showToast(`检测到该账号会员${statusLabel}`, "error");
          return;
        }

        const fields: string[] = [];

        if (data.planName) {
          setFormPlan(data.planName);
          const base = formName.split(" ")[0] || "";
          if (creatingNew && base) {
            setFormName(`${base} ${data.planName}`.trim());
          }
          fields.push(`套餐 ${data.planName}`);
        }
        if (data.amountYuan !== null && data.amountYuan !== undefined) {
          setFormAmountYuan(data.amountYuan.toFixed(2));
          fields.push(
            data.currencyHint === "USD"
              ? `金额 $${data.amountYuan}（请核对人民币）`
              : `金额 ¥${data.amountYuan}`
          );
        }
        if (data.billingCycle) {
          setFormCycle(data.billingCycle);
          fields.push(`周期 ${BILLING_CYCLE_LABELS[data.billingCycle] || data.billingCycle}`);
        }
        if (data.nextBillingDate) {
          setFormNextDate(data.nextBillingDate);
          fields.push(`续费日 ${data.nextBillingDate}`);
        }
        if (typeof data.autoRenew === "boolean") {
          setFormAutoRenew(data.autoRenew);
          fields.push(data.autoRenew ? "自动续费" : "手动续费");
        }

        if (fields.length > 0) {
          const msg = `已自动识别：${fields.join(" · ")}`;
          setLastExtractNote(
            data.matchedSnippet ? `${msg}（原文：${data.matchedSnippet}）` : msg
          );
          showToast("已读取并自动填入订阅信息");
        } else {
          setLastExtractNote("当前页面未检测到明显的套餐/日期信息，请确认已进入会员详情或账单页面后重试。");
          showToast("未识别到有效订阅信息，请确认已在会员/账单页", "error");
        }
      } catch {
        setLastExtractNote("解析读取结果失败，请重试。");
        showToast("解析读取结果失败", "error");
      }
    }).then((fn) => {
      unlisten = fn;
    });

    let unlistenClosed: (() => void) | undefined;
    listen("reader-closed", () => {
      setReaderOpen(false);
      setExtracting(false);
    }).then((fn) => {
      unlistenClosed = fn;
    });

    return () => {
      if (unlisten) unlisten();
      if (unlistenClosed) unlistenClosed();
    };
  }, [creatingNew, formName, showToast]);

  const activeSub = useMemo(() => {
    if (creatingNew) return null;
    return subscriptions.find((s) => s.id === selectedSubscriptionId) || null;
  }, [creatingNew, subscriptions, selectedSubscriptionId]);

  const resolveBillingUrlForAccount = useCallback((acc?: AccountItem | null, iconKey?: string) => {
    const preset =
      SERVICE_PRESETS.find((p) => p.key === (acc?.iconKey || iconKey)) ||
      (acc ? matchPreset(acc.serviceName) : undefined);
    if (preset?.billingUrl) return preset.billingUrl;
    if (acc?.loginUrl) {
      return /^https?:\/\//i.test(acc.loginUrl) ? acc.loginUrl : `https://${acc.loginUrl}`;
    }
    return "https://chatgpt.com/#settings/Subscription";
  }, []);

  useEffect(() => {
    setError(null);
    setLastExtractNote(null);
    if (creatingNew) {
      const firstAcc = accounts[0];
      const preset = firstAcc
        ? SERVICE_PRESETS.find((p) => p.key === firstAcc.iconKey) || matchPreset(firstAcc.serviceName)
        : SERVICE_PRESETS[0];
      const plan = preset?.plans?.[1] || preset?.plans?.[0] || "Plus";
      setFormAccountId(firstAcc?.id || "");
      setFormIconKey(preset?.key || firstAcc?.iconKey || "chatgpt");
      setFormSubType(preset?.subType || "ai");
      setFormName(preset ? `${preset.name} ${plan}`.trim() : firstAcc?.serviceName || "ChatGPT Plus");
      setFormPlan(plan);
      setFormAmountYuan((preset?.defaultPriceYuan ?? 145).toFixed(2));
      setFormCycle("monthly");
      setFormNextDate(getTodayPlusDays(30));
      setFormAutoRenew(true);
      setFormRemindDays(3);
      setFormStatus("active");
      setReaderUrl(resolveBillingUrlForAccount(firstAcc, preset?.key));
      return;
    }
    if (activeSub) {
      setFormName(activeSub.name);
      setFormIconKey(activeSub.iconKey || "default");
      setFormSubType((activeSub.subType as SubscriptionType) || "ai");
      setFormAccountId(activeSub.accountId || "");
      setFormPlan(activeSub.planName || "");
      setFormAmountYuan((activeSub.amountCents / 100).toFixed(2));
      setFormCycle(activeSub.billingCycle || "monthly");
      setFormNextDate(activeSub.nextBillingDate);
      setFormAutoRenew(activeSub.autoRenew);
      setFormRemindDays(activeSub.remindDaysBefore);
      setFormStatus(activeSub.status || "active");
      const acc = accounts.find((a) => a.id === activeSub.accountId);
      setReaderUrl(resolveBillingUrlForAccount(acc, activeSub.iconKey));
    }
  }, [creatingNew, activeSub, accounts, resolveBillingUrlForAccount]);

  const filteredSubs = useMemo(() => {
    let list = subscriptions;
    if (typeFilter !== "all") {
      list = list.filter((s) => (s.subType || "ai") === typeFilter);
    }
    if (filter === "auto") return list.filter((s) => s.autoRenew);
    if (filter === "manual") return list.filter((s) => !s.autoRenew);
    return list;
  }, [subscriptions, filter, typeFilter]);

  const applyAiPreset = (key: string) => {
    const preset = SERVICE_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    const plan = preset.plans?.[1] || preset.plans?.[0] || "Pro";
    setFormIconKey(preset.key);
    setFormSubType(preset.subType);
    setFormPlan(plan);
    setFormName(`${preset.name} ${plan}`.trim());
    if (preset.defaultPriceYuan !== undefined) {
      setFormAmountYuan(preset.defaultPriceYuan.toFixed(2));
    }
    if (preset.billingUrl) setReaderUrl(preset.billingUrl);
    const matchedAcc = accounts.find(
      (a) => a.iconKey === preset.key || a.serviceName.toLowerCase().includes(preset.key)
    );
    if (matchedAcc) setFormAccountId(matchedAcc.id);
  };

  const handleAccountChange = (accId: string) => {
    setFormAccountId(accId);
    const acc = accounts.find((a) => a.id === accId);
    if (!acc) return;
    const preset = SERVICE_PRESETS.find((p) => p.key === acc.iconKey) || matchPreset(acc.serviceName);
    setReaderUrl(resolveBillingUrlForAccount(acc, preset?.key));
    if (creatingNew) {
      if (preset) {
        const plan = preset.plans?.[1] || preset.plans?.[0] || "Pro";
        setFormIconKey(preset.key);
        setFormSubType(preset.subType);
        setFormName(`${preset.name} ${plan}`.trim());
        setFormPlan(plan);
        if (preset.defaultPriceYuan !== undefined) {
          setFormAmountYuan(preset.defaultPriceYuan.toFixed(2));
        }
      } else {
        setFormIconKey(acc.iconKey || "default");
        setFormSubType("other");
        setFormName(acc.serviceName);
      }
    }
  };

  const handleOpenReader = async () => {
    if (!isTauriRuntime()) {
      showToast("内置读取助手仅在 Windows 桌面端可用", "error");
      return;
    }
    try {
      await openSubscriptionReader(readerUrl, `钥册读取助手 - ${formName || "登录并打开会员页"}`);
      setReaderOpen(true);
      setLastExtractNote("已打开内置窗口：登录并进入会员/账单页后点「读取当前页」。海外站点（如 ChatGPT）需先开启系统代理。");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleFillReader = async () => {
    if (!formAccountId) {
      showToast("请先选择要填入的关联账号", "error");
      return;
    }
    try {
      await fillReaderCredentials(formAccountId);
      showToast("已将加密账号和密码填入网页（如需验证码/扫码请手动完成）");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleTriggerExtract = async () => {
    setExtracting(true);
    try {
      await triggerReaderExtract();
      window.setTimeout(() => setExtracting(false), 3000);
    } catch (err) {
      setExtracting(false);
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleCloseReader = async () => {
    try {
      await closeSubscriptionReader();
      setReaderOpen(false);
    } catch {
      setReaderOpen(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedYuan = Number(formAmountYuan);
    if (Number.isNaN(parsedYuan) || parsedYuan < 0) {
      setError("请输入有效的金额（人民币）");
      return;
    }
    const amountCents = Math.round(parsedYuan * 100);
    const finalName = formName.trim() || `${formPlan.trim()} 订阅`;
    if (!finalName) {
      setError("请输入订阅名称");
      return;
    }

    setSaving(true);
    try {
      if (creatingNew) {
        const id = await createSubscription({
          accountId: formAccountId || null,
          name: finalName,
          planName: formPlan.trim(),
          iconKey: formIconKey,
          subType: formSubType,
          amountCents,
          billingCycle: formCycle,
          nextBillingDate: formNextDate,
          autoRenew: formAutoRenew,
          remindDaysBefore: formRemindDays,
          status: formStatus,
        });
        setCreatingNew(false);
        setSelectedSubscriptionId(id);
        showToast("已添加订阅");
      } else if (activeSub) {
        await updateSubscription({
          id: activeSub.id,
          accountId: formAccountId || null,
          name: finalName,
          planName: formPlan.trim(),
          iconKey: formIconKey,
          subType: formSubType,
          amountCents,
          billingCycle: formCycle,
          nextBillingDate: formNextDate,
          autoRenew: formAutoRenew,
          remindDaysBefore: formRemindDays,
          status: formStatus,
        });
        showToast("订阅修改已保存");
      }
      bumpDataVersion();
      void fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRenewed = async () => {
    if (!activeSub) return;
    const ok = window.confirm(
      `确定要为「${activeSub.name}」记录一笔 ${formatCny(activeSub.amountCents)} 的续费扣款吗？\n\n确认后将生成扣款记录，并把下次续费日期（当前：${activeSub.nextBillingDate}）顺延一个${BILLING_CYCLE_LABELS[activeSub.billingCycle] || "周期"}。`
    );
    if (!ok) return;
    try {
      const nextDate = await confirmSubscriptionRenewed(activeSub.id);
      showToast(`已记录本次扣款，下次续费日顺延至 ${nextDate}`);
      bumpDataVersion();
      void fetchStatus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleTogglePause = async () => {
    if (!activeSub) return;
    const nextStatus = activeSub.status === "paused" ? "active" : "paused";
    try {
      await updateSubscription({
        id: activeSub.id,
        accountId: activeSub.accountId,
        name: activeSub.name,
        planName: activeSub.planName,
        iconKey: activeSub.iconKey,
        subType: activeSub.subType,
        amountCents: activeSub.amountCents,
        billingCycle: activeSub.billingCycle,
        nextBillingDate: activeSub.nextBillingDate,
        autoRenew: activeSub.autoRenew,
        remindDaysBefore: activeSub.remindDaysBefore,
        status: nextStatus,
      });
      showToast(nextStatus === "paused" ? "已暂停该订阅" : "已恢复该订阅");
      bumpDataVersion();
      void fetchStatus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleDelete = async () => {
    if (!activeSub) return;
    if (!window.confirm(`确定要删除订阅「${activeSub.name}」吗？`)) return;
    try {
      await deleteSubscription(activeSub.id);
      showToast("已删除订阅");
      setSelectedSubscriptionId(null);
      bumpDataVersion();
      void fetchStatus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const showEditor = creatingNew || Boolean(activeSub);

  return (
    <div className="space-y-5">
      {/* 标题行 */}
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          订阅管理
        </h1>
        <button
          type="button"
          onClick={() => setCreatingNew(true)}
          className="flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[#065F46] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#054E3A] cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          <span>添加订阅</span>
        </button>
      </div>

      {/* 订阅类型分类切换 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTypeFilter("all")}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
            typeFilter === "all"
              ? "border-[#065F46] bg-[#065F46] text-white"
              : "border-[#E4EBE7] bg-white text-[#374151] hover:bg-[#EFF4F1]"
          )}
        >
          <span>全部</span>
          <span className="tabular-nums opacity-80">{subscriptions.length}</span>
        </button>
        {SUBSCRIPTION_TYPES.map((t) => {
          const count = subscriptions.filter((s) => (s.subType || "ai") === t.key).length;
          const active = typeFilter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                active
                  ? "border-[#065F46] bg-[#065F46] text-white"
                  : "border-[#E4EBE7] bg-white text-[#374151] hover:bg-[#EFF4F1]"
              )}
            >
              <span>{t.label}</span>
              {count > 0 && (
                <span className="tabular-nums opacity-80">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* 顶部三栏汇总卡 */}
      <div className="grid grid-cols-3 divide-x divide-[#E4EBE7] rounded-[16px] border border-[#E4EBE7] bg-white px-2 py-5">
        <div className="px-6">
          <div className="text-[13px] text-[#4B5563]">有效订阅</div>
          <div className="mt-1.5 font-mono text-[28px] font-bold leading-none text-[#065F46] tabular-nums">
            {summary.activeCount}
          </div>
        </div>
        <div className="px-6">
          <div className="text-[13px] text-[#4B5563]">本月已付</div>
          <div className="mt-1.5 font-mono text-[28px] font-bold leading-none text-[#065F46] tabular-nums">
            {formatCny(summary.paidThisMonthCents, false)}
          </div>
        </div>
        <div className="px-6">
          <div className="text-[13px] text-[#4B5563]">未来 7 天待付</div>
          <div className="mt-1.5 font-mono text-[28px] font-bold leading-none text-[#065F46] tabular-nums">
            {formatCny(summary.dueNext7DaysCents, false)}
          </div>
        </div>
      </div>

      {/* 主体双栏（未选中且非新增时，列表自动铺满全宽） */}
      <div className="grid min-h-[500px] grid-cols-12 gap-5">
        {/* 左侧订阅列表 */}
        <div
          className={cn(
            "flex flex-col rounded-[16px] border border-[#E4EBE7] bg-white p-4 transition-all",
            showEditor ? "col-span-7" : "col-span-12"
          )}
        >
          <div className="flex items-center gap-2 pb-3.5">
            {(
              [
                { k: "all", l: "全部" },
                { k: "auto", l: "自动续费" },
                { k: "manual", l: "手动续费" },
              ] as const
            ).map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setFilter(f.k)}
                className={cn(
                  "rounded-[9px] px-4 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                  filter === f.k
                    ? "bg-[#065F46] font-semibold text-white"
                    : "bg-[#F1F5F3] text-[#374151] hover:bg-[#E4EEE8]"
                )}
              >
                {f.l}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {loading ? (
              <div className="py-16 text-center text-[13px] text-[#9CA3AF]">
                正在加载订阅列表...
              </div>
            ) : filteredSubs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#E9F8F0] text-[#065F46]">
                  <Bot className="h-6 w-6" />
                </div>
                <div className="mt-3 text-[14px] font-medium text-[#374151]">
                  {subscriptions.length === 0
                    ? "还没有添加订阅"
                    : "当前筛选条件下没有订阅"}
                </div>
                <p className="mt-1 text-[12.5px] text-[#9CA3AF]">
                  点击右上角「+ 添加订阅」，支持打开网页自动读取套餐与到期日期
                </p>
              </div>
            ) : (
              filteredSubs.map((sub) => {
                const isSelected = !creatingNew && activeSub?.id === sub.id;
                return (
                  <div
                    key={sub.id}
                    onClick={() => {
                      setCreatingNew(false);
                      setSelectedSubscriptionId(sub.id);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-[12px] border px-3.5 py-3 transition-colors cursor-pointer",
                      isSelected
                        ? "border-[#86EFAC]/70 bg-[#E9F8F0]"
                        : "border-transparent border-b-[#EEF2F0] hover:bg-[#F6FAF7]",
                      sub.status === "paused" && "opacity-60"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ServiceIcon
                        iconKey={sub.iconKey}
                        name={sub.name}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[14.5px] font-semibold text-[#111827]">
                            {sub.name}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-medium",
                              getSubscriptionTypeMeta(sub.subType).badgeClass
                            )}
                          >
                            {getSubscriptionTypeMeta(sub.subType).label}
                          </span>
                          {sub.status === "paused" && (
                            <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-medium text-[#6B7280]">
                              已暂停
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[12.5px] text-[#6B7280]">
                          {sub.accountUsername || "未关联账号"}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[14.5px] font-semibold text-[#111827] tabular-nums">
                        {formatCny(sub.amountCents, false)}/
                        {BILLING_CYCLE_SHORT[sub.billingCycle] || "月"}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#6B7280]" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 右侧编辑 / 新增面板（仅在选中订阅或点击添加时展示） */}
        {showEditor && (
        <div className="col-span-5 flex flex-col rounded-[16px] border border-[#E4EBE7] bg-white p-6">
            <form onSubmit={handleSave} className="flex h-full flex-col">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-bold text-[#111827]">
                  {creatingNew ? "添加订阅" : "编辑订阅"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    if (creatingNew) setCreatingNew(false);
                    else setSelectedSubscriptionId(null);
                  }}
                  className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 新增模式预设模板 */}
              {creatingNew && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {SERVICE_PRESETS.slice(0, 8).map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyAiPreset(p.key)}
                      className={cn(
                        "rounded-[7px] border px-2.5 py-1 text-[11.5px] font-medium cursor-pointer",
                        formIconKey === p.key
                          ? "border-[#B7E4CE] bg-[#E9F8F0] text-[#065F46]"
                          : "border-[#E4EBE7] bg-[#F8FAF9] text-[#4B5563] hover:bg-[#EFF4F1]"
                      )}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}

              {/* 内置浏览器一键读取订阅卡片 */}
              <div className="mt-3.5 rounded-[12px] border border-[#B7E4CE] bg-[#E9F8F0] p-3">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#065F46]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>内置窗口一键读取订阅信息</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={readerUrl}
                    onChange={(e) => setReaderUrl(e.target.value)}
                    placeholder="会员或账单页网址"
                    className="h-[32px] min-w-0 flex-1 rounded-[8px] border border-[#B7E4CE] bg-white px-2.5 text-[12px] text-[#111827] outline-none focus:border-[#065F46]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleOpenReader()}
                    className="flex h-[32px] shrink-0 items-center gap-1 rounded-[8px] bg-[#065F46] px-2.5 text-[12px] font-semibold text-white hover:bg-[#054E3A] cursor-pointer"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{readerOpen ? "重开" : "打开读取"}</span>
                  </button>
                </div>

                {readerOpen && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleFillReader()}
                      className="flex h-[29px] items-center gap-1 rounded-[7px] border border-[#B7E4CE] bg-white px-2.5 text-[11.5px] font-medium text-[#065F46] hover:bg-[#F4FBF7] cursor-pointer"
                    >
                      <KeyRound className="h-3 w-3" />
                      <span>填入账号密码</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTriggerExtract()}
                      disabled={extracting}
                      className="flex h-[29px] items-center gap-1 rounded-[7px] bg-[#065F46] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#054E3A] disabled:opacity-60 cursor-pointer"
                    >
                      <ScanText className="h-3 w-3" />
                      <span>{extracting ? "读取中..." : "读取当前页"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCloseReader()}
                      className="h-[29px] rounded-[7px] border border-[#D1DBD5] bg-white px-2 text-[11.5px] text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
                    >
                      关闭窗口
                    </button>
                  </div>
                )}

                {lastExtractNote && (
                  <div className="mt-2 text-[11.5px] leading-snug text-[#065F46]/90">
                    {lastExtractNote}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                      订阅类型
                    </label>
                    <select
                      value={formSubType}
                      onChange={(e) => setFormSubType(e.target.value as SubscriptionType)}
                      className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                    >
                      {SUBSCRIPTION_TYPES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                      套餐 Plan
                    </label>
                    <input
                      list="plan-suggestions"
                      value={formPlan}
                      onChange={(e) => setFormPlan(e.target.value)}
                      placeholder="如 Plus / Pro / 黑胶VIP"
                      className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                    />
                    <datalist id="plan-suggestions">
                      {PLAN_SUGGESTIONS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                    订阅名称
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="如 ChatGPT Plus / 网易云黑胶VIP"
                    className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                    关联账号
                  </label>
                  <select
                    value={formAccountId}
                    onChange={(e) => handleAccountChange(e.target.value)}
                    className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                  >
                    <option value="">暂不关联账号</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.username}（{a.serviceName}）
                      </option>
                    ))}
                  </select>
                </div>

                {formStatus === "paused" ? (
                  <div className="rounded-[12px] border border-[#E4EBE7] bg-[#F8FAF9] p-3.5 text-[12.5px] text-[#4B5563]">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#111827]">
                        当前状态：未开通 / 已过期（已暂停）
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFormStatus("active");
                          setFormRemindDays(3);
                        }}
                        className="text-[12px] font-medium text-[#065F46] hover:underline cursor-pointer"
                      >
                        改为有效订阅
                      </button>
                    </div>
                    {formNextDate && (
                      <div className="mt-1.5 font-mono text-[12px] text-[#6B7280] tabular-nums">
                        上次到期日期：{formNextDate}
                      </div>
                    )}
                    <div className="mt-1 text-[11.5px] text-[#9CA3AF]">
                      无需填写续费金额、计费周期与到期提醒；保存后将归档记录该状态。
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                          订阅金额（¥）
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formAmountYuan}
                          onChange={(e) => setFormAmountYuan(e.target.value)}
                          className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 font-mono text-[13.5px] tabular-nums outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                          计费周期
                        </label>
                        <select
                          value={formCycle}
                          onChange={(e) => setFormCycle(e.target.value)}
                          className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                        >
                          {Object.entries(BILLING_CYCLE_LABELS).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                        下次续费日期
                      </label>
                      <input
                        type="date"
                        value={formNextDate}
                        onChange={(e) => setFormNextDate(e.target.value)}
                        className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 font-mono text-[13.5px] tabular-nums outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                      />
                    </div>

                    <div className="flex items-center justify-between py-1">
                      <span className="text-[13.5px] font-medium text-[#111827]">
                        自动续费
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={formAutoRenew}
                        onClick={() => setFormAutoRenew((v) => !v)}
                        className={cn(
                          "relative inline-flex h-[24px] w-[44px] shrink-0 items-center rounded-full transition-colors cursor-pointer",
                          formAutoRenew ? "bg-[#065F46]" : "bg-[#D1D5DB]"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform",
                            formAutoRenew ? "translate-x-[22px]" : "translate-x-[3px]"
                          )}
                        />
                      </button>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                        续费提醒
                      </label>
                      <select
                        value={formRemindDays}
                        onChange={(e) => setFormRemindDays(Number(e.target.value))}
                        className="h-[38px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                      >
                        {REMIND_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              {error && (
                <div className="mt-3 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
                  {error}
                </div>
              )}

              {/* 编辑模式辅助动作 */}
              {!creatingNew && activeSub && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EEF2F0] pt-3.5">
                  <button
                    type="button"
                    onClick={() => void handleConfirmRenewed()}
                    title="记录一笔扣款并将下次续费日期顺延一个周期"
                    className="flex items-center gap-1.5 rounded-[8px] border border-[#B7E4CE] bg-[#E9F8F0] px-2.5 py-1.5 text-[12px] font-semibold text-[#065F46] hover:bg-[#D6F3E4] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>记录本次续费</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePause()}
                    className="flex items-center gap-1.5 rounded-[8px] border border-[#E4EBE7] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    {activeSub.status === "paused" ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>恢复</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" />
                        <span>暂停</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="flex items-center gap-1.5 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>删除</span>
                  </button>
                </div>
              )}

              {/* 底部按钮 */}
              <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
                <button
                  type="button"
                  onClick={() => {
                    if (creatingNew) setCreatingNew(false);
                    else setSelectedSubscriptionId(null);
                  }}
                  className="h-[42px] rounded-[10px] border border-[#D1DBD5] bg-white text-[14px] font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[42px] rounded-[10px] bg-[#065F46] text-[14px] font-semibold text-white hover:bg-[#054E3A] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "保存中..." : creatingNew ? "添加订阅" : "保存修改"}
                </button>
              </div>
            </form>
        </div>
        )}
      </div>
    </div>
  );
}
