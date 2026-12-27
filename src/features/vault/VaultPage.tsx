import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Filter,
  Star,
  Pencil,
  Globe,
  UserRound,
  Lock,
  ShieldCheck,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  CreditCard,
  ArrowRight,
  Layers,
  X,
  MonitorDown,
  Link2,
} from "lucide-react";
import {
  copyAccountPassword,
  copyText,
  createCategory,
  deleteCategory,
  launchLocalApp,
  listAccounts,
  listCategories,
  openExternalUrl,
  revealAccountPassword,
  toggleAccountFavorite,
  touchAccountUsed,
  type AccountItem,
  type CategoryItem,
} from "@/lib/ipc";
import { BILLING_CYCLE_SHORT } from "@/lib/presets";
import { cn, formatCny } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { AccountModal } from "@/features/vault/AccountModal";
import { ScanAppsModal } from "@/features/vault/ScanAppsModal";
import { useVaultStore } from "@/stores/vaultStore";

type ListTab = "all" | "favorite" | "recent";

export function VaultPage() {
  const selectedAccountId = useVaultStore((s) => s.selectedAccountId);
  const setSelectedAccountId = useVaultStore((s) => s.setSelectedAccountId);
  const navigateToSubscription = useVaultStore((s) => s.navigateToSubscription);
  const dataVersion = useVaultStore((s) => s.dataVersion);
  const bumpDataVersion = useVaultStore((s) => s.bumpDataVersion);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);
  const showToast = useVaultStore((s) => s.showToast);

  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<ListTab>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterCategoryId, setFilterCategoryId] = useState<string>("");
  const [filter2fa, setFilter2fa] = useState<"all" | "on" | "off">("all");
  const [filterHasSub, setFilterHasSub] = useState(false);

  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const hideTimerRef = useRef<number | undefined>(undefined);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [accs, cats] = await Promise.all([listAccounts(), listCategories()]);
      setAccounts(accs);
      setCategories(cats);
      if (
        selectedAccountId &&
        !accs.some((a) => a.id === selectedAccountId)
      ) {
        setSelectedAccountId(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, setSelectedAccountId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  // 切换选中账号时立即隐藏已显示的明文密码
  useEffect(() => {
    setRevealedPassword(null);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
  }, [selectedAccountId]);

  const filteredAccounts = useMemo(() => {
    let list = [...accounts];
    if (tab === "favorite") {
      list = list.filter((a) => a.isFavorite);
    } else if (tab === "recent") {
      list = list
        .filter((a) => Boolean(a.lastUsedAt))
        .sort((a, b) => (b.lastUsedAt || "").localeCompare(a.lastUsedAt || ""));
    }
    if (filterCategoryId === "__none__") {
      list = list.filter((a) => !a.categoryId);
    } else if (filterCategoryId) {
      list = list.filter((a) => a.categoryId === filterCategoryId);
    }
    if (filter2fa === "on") list = list.filter((a) => a.has2fa);
    if (filter2fa === "off") list = list.filter((a) => !a.has2fa);
    if (filterHasSub) list = list.filter((a) => Boolean(a.linkedSubscription));
    return list;
  }, [accounts, tab, filterCategoryId, filter2fa, filterHasSub]);

  const activeAccount =
    accounts.find((a) => a.id === selectedAccountId) || null;

  const hasActiveFilter = Boolean(filterCategoryId) || filter2fa !== "all" || filterHasSub;

  const handleToggleFavorite = async (acc: AccountItem, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const next = await toggleAccountFavorite(acc.id);
      setAccounts((prev) =>
        prev.map((item) =>
          item.id === acc.id ? { ...item, isFavorite: next } : item
        )
      );
      showToast(next ? "已加入收藏" : "已取消收藏");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleRevealToggle = async () => {
    if (!activeAccount) return;
    if (revealedPassword !== null) {
      setRevealedPassword(null);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      return;
    }
    try {
      const pw = await revealAccountPassword(activeAccount.id);
      setRevealedPassword(pw);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      // 15 秒后自动恢复掩码
      hideTimerRef.current = window.setTimeout(() => {
        setRevealedPassword(null);
      }, 15000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleCopyPassword = async () => {
    if (!activeAccount) return;
    try {
      const clearSecs = await copyAccountPassword(activeAccount.id);
      await touchAccountUsed(activeAccount.id);
      showToast(`已复制密码，${clearSecs} 秒后自动清空剪贴板`);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleCopyUsername = async () => {
    if (!activeAccount) return;
    try {
      await copyText(activeAccount.username);
      await touchAccountUsed(activeAccount.id);
      showToast("已复制登录账号");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const isLocalApp = Boolean(activeAccount?.loginUrl?.startsWith("local:"));

  const handleOpenWebsite = async () => {
    if (!activeAccount?.loginUrl) {
      showToast("该账号未填写登录网址或程序路径", "error");
      return;
    }
    try {
      if (activeAccount.loginUrl.startsWith("local:")) {
        const exePath = activeAccount.loginUrl.slice("local:".length);
        await launchLocalApp(exePath);
        showToast(`正在启动 ${activeAccount.serviceName}`);
      } else {
        await openExternalUrl(activeAccount.loginUrl);
      }
      await touchAccountUsed(activeAccount.id);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleSaved = (newId?: string) => {
    if (newId) setSelectedAccountId(newId);
    bumpDataVersion();
    void fetchStatus();
  };

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    try {
      const created = await createCategory(trimmed);
      setCategories((prev) => [...prev, created]);
      setNewCategoryName("");
      setAddingCategory(false);
      setFilterCategoryId(created.id);
      showToast(`已新增分类「${created.name}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const handleDeleteCategory = async (cat: CategoryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`确定删除分类「${cat.name}」吗？（该分类下的账号会保留为未分类）`)) {
      return;
    }
    try {
      await deleteCategory(cat.id);
      if (filterCategoryId === cat.id) setFilterCategoryId("");
      showToast(`已删除分类「${cat.name}」`);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const uncategorizedCount = accounts.filter((a) => !a.categoryId).length;

  return (
    <div className="space-y-5">
      {/* 标题行 */}
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          账号库
        </h1>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="flex h-[38px] items-center gap-1.5 rounded-[10px] border border-[#B7E4CE] bg-[#E9F8F0] px-3.5 text-[13px] font-semibold text-[#065F46] transition-colors hover:bg-[#D6F3E4] cursor-pointer"
          >
            <MonitorDown className="h-4 w-4" strokeWidth={2} />
            <span>扫描本机软件</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingAccount(null);
              setModalOpen(true);
            }}
            className="btn-forest flex h-[38px] items-center gap-1.5 rounded-[10px] px-4 text-[13.5px] font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>添加账号</span>
          </button>
        </div>
      </div>

      {/* 分类快捷切换栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterCategoryId("")}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
            filterCategoryId === ""
              ? "border-[#065F46] bg-[#065F46] text-white"
              : "border-[#E4EBE7] bg-white text-[#374151] hover:bg-[#EFF4F1]"
          )}
        >
          <span>全部</span>
          <span className="tabular-nums opacity-80">{accounts.length}</span>
        </button>

        {categories.map((cat) => {
          const count = accounts.filter((a) => a.categoryId === cat.id).length;
          const active = filterCategoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategoryId(active ? "" : cat.id)}
              className={cn(
                "group flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                active
                  ? "border-[#065F46] bg-[#065F46] text-white"
                  : "border-[#E4EBE7] bg-white text-[#374151] hover:bg-[#EFF4F1]"
              )}
            >
              <span>{cat.name}</span>
              {count > 0 && (
                <span className="tabular-nums opacity-80">{count}</span>
              )}
              <span
                role="button"
                title={`删除分类「${cat.name}」`}
                onClick={(e) => void handleDeleteCategory(cat, e)}
                className={cn(
                  "ml-0.5 hidden rounded-full p-0.5 group-hover:inline-flex",
                  active
                    ? "hover:bg-white/20 text-white/80"
                    : "hover:bg-[#D1DBD5] text-[#9CA3AF] hover:text-[#374151]"
                )}
              >
                <X className="h-3 w-3" />
              </span>
            </button>
          );
        })}

        {uncategorizedCount > 0 && (
          <button
            type="button"
            onClick={() =>
              setFilterCategoryId(filterCategoryId === "__none__" ? "" : "__none__")
            }
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
              filterCategoryId === "__none__"
                ? "border-[#065F46] bg-[#065F46] text-white"
                : "border-[#E4EBE7] bg-white text-[#6B7280] hover:bg-[#EFF4F1]"
            )}
          >
            <span>未分类</span>
            <span className="tabular-nums opacity-80">{uncategorizedCount}</span>
          </button>
        )}

        {addingCategory ? (
          <div className="flex items-center gap-1.5 rounded-full border border-[#B7E4CE] bg-white px-2.5 py-1">
            <input
              autoFocus
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddCategory();
                } else if (e.key === "Escape") {
                  setAddingCategory(false);
                  setNewCategoryName("");
                }
              }}
              placeholder="输入分类名"
              className="w-[88px] bg-transparent text-[12.5px] text-[#111827] outline-none"
            />
            <button
              type="button"
              onClick={() => void handleAddCategory()}
              className="text-[12px] font-semibold text-[#065F46] hover:underline cursor-pointer"
            >
              确定
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingCategory(false);
                setNewCategoryName("");
              }}
              className="text-[#9CA3AF] hover:text-[#374151] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAddingCategory(true)}
            className="flex items-center gap-1 rounded-full border border-dashed border-[#B7E4CE] bg-[#F6FAF7] px-3 py-1.5 text-[12.5px] font-medium text-[#065F46] hover:bg-[#E9F8F0] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建分类</span>
          </button>
        )}
      </div>

      {/* 主体双栏（未选中账号时，列表自动铺满全宽） */}
      <div className="grid min-h-[560px] grid-cols-12 gap-5">
        {/* 左侧账号列表 */}
        <div
          className={cn(
            "card-surface flex flex-col rounded-[18px] p-4 transition-all",
            activeAccount ? "col-span-7" : "col-span-12"
          )}
        >
          {/* Tab + 筛选漏斗 */}
          <div className="relative flex items-center justify-between pb-3.5">
            <div className="flex items-center gap-1">
              {(
                [
                  { key: "all", label: `全部`, count: accounts.length },
                  { key: "favorite", label: "收藏" },
                  { key: "recent", label: "最近使用" },
                ] as const
              ).map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-[9px] px-3.5 py-1.5 text-[13.5px] font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#D6F3E4] font-semibold text-[#065F46]"
                        : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    )}
                  >
                    <span>{t.label}</span>
                    {"count" in t && (
                      <span className="tabular-nums opacity-80">{t.count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-[9px] border transition-colors cursor-pointer",
                hasActiveFilter || filterOpen
                  ? "border-[#B7E4CE] bg-[#E9F8F0] text-[#065F46]"
                  : "border-[#E4EBE7] bg-white text-[#4B5563] hover:bg-[#F3F4F6]"
              )}
              title="筛选"
            >
              <Filter className="h-4 w-4" />
            </button>

            {filterOpen && (
              <div className="absolute right-0 top-11 z-20 w-[250px] rounded-[12px] border border-[#E4EBE7] bg-white p-3.5 shadow-lg">
                <div className="space-y-3 text-[12.5px]">
                  <div>
                    <div className="mb-1 font-medium text-[#374151]">分类</div>
                    <select
                      value={filterCategoryId}
                      onChange={(e) => setFilterCategoryId(e.target.value)}
                      className="h-8 w-full rounded-[8px] border border-[#D1DBD5] px-2 text-[12.5px] outline-none"
                    >
                      <option value="">全部分类</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="mb-1 font-medium text-[#374151]">双重验证</div>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { k: "all", l: "全部" },
                          { k: "on", l: "已开启" },
                          { k: "off", l: "未开启" },
                        ] as const
                      ).map((o) => (
                        <button
                          key={o.k}
                          type="button"
                          onClick={() => setFilter2fa(o.k)}
                          className={cn(
                            "flex-1 rounded-[7px] py-1 text-[12px] cursor-pointer",
                            filter2fa === o.k
                              ? "bg-[#D6F3E4] font-semibold text-[#065F46]"
                              : "bg-[#F3F4F6] text-[#4B5563]"
                          )}
                        >
                          {o.l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filterHasSub}
                      onChange={(e) => setFilterHasSub(e.target.checked)}
                      className="accent-[#065F46]"
                    />
                    <span>仅看有关联订阅</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterCategoryId("");
                      setFilter2fa("all");
                      setFilterHasSub(false);
                      setFilterOpen(false);
                    }}
                    className="w-full rounded-[8px] border border-[#E4EBE7] py-1.5 text-[12px] text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    重置筛选
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 列表内容 */}
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {loading ? (
              <div className="py-20 text-center text-[13px] text-[#9CA3AF]">
                正在加载账号库...
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#E9F8F0] text-[#065F46]">
                  <Layers className="h-6 w-6" />
                </div>
                <div className="mt-3 text-[14px] font-medium text-[#374151]">
                  {accounts.length === 0 ? "还没有保存任何账号" : "当前筛选条件下没有账号"}
                </div>
                <p className="mt-1 text-[12.5px] text-[#9CA3AF]">
                  点击右上角「+ 添加账号」开始安全管理你的网站与 AI 账号
                </p>
              </div>
            ) : (
              filteredAccounts.map((acc) => {
                const isSelected = activeAccount?.id === acc.id;
                return (
                  <div
                    key={acc.id}
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={cn(
                      "flex items-center justify-between rounded-[12px] border px-3.5 py-3 transition-colors cursor-pointer",
                      isSelected
                        ? "border-[#86EFAC]/70 bg-[#E9F8F0]"
                        : "border-transparent border-b-[#EEF2F0] hover:bg-[#F6FAF7]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ServiceIcon
                        iconKey={acc.iconKey}
                        name={acc.serviceName}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14.5px] font-semibold text-[#111827]">
                            {acc.serviceName}
                          </span>
                          {acc.alias && (
                            <span className="shrink-0 rounded-[5px] border border-[#B7E4CE] bg-[#E9F8F0] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                              {acc.alias}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[12.5px] text-[#6B7280]">
                          {acc.loginMethod === "linked" && acc.linkedAccountName ? (
                            <span className="inline-flex items-center gap-1 text-[#065F46]">
                              <Link2 className="h-3 w-3 shrink-0" />
                              <span>
                                通过 {acc.linkedAccountName}
                                {acc.linkedAccountAlias ? ` · ${acc.linkedAccountAlias}` : ""} 登录
                                {acc.linkedAccountUsername
                                  ? ` (${acc.linkedAccountUsername})`
                                  : ""}
                              </span>
                            </span>
                          ) : (
                            acc.username
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      {acc.categoryName && (
                        <span className="rounded-[6px] border border-[#E4EBE7] bg-[#F3F6F4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#4B5563]">
                          {acc.categoryName}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => void handleToggleFavorite(acc, e)}
                        className="rounded-md p-1 transition-transform hover:scale-110 cursor-pointer"
                        title={acc.isFavorite ? "取消收藏" : "加入收藏"}
                      >
                        <Star
                          className={cn(
                            "h-[18px] w-[18px]",
                            acc.isFavorite
                              ? "fill-[#065F46] text-[#065F46]"
                              : "text-[#9CA3AF] hover:text-[#065F46]"
                          )}
                        />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 右侧账号详情（仅在选中账号时展示） */}
        {activeAccount && (
        <div className="col-span-5 flex flex-col rounded-[16px] border border-[#E4EBE7] bg-white p-6">
            <div className="flex h-full flex-col">
              {/* 头部 */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <ServiceIcon
                    iconKey={activeAccount.iconKey}
                    name={activeAccount.serviceName}
                    size="lg"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[22px] font-bold tracking-tight text-[#111827]">
                        {activeAccount.serviceName}
                      </h2>
                      {activeAccount.alias && (
                        <span className="rounded-[6px] border border-[#B7E4CE] bg-[#E9F8F0] px-2 py-0.5 text-[11.5px] font-semibold text-[#065F46]">
                          {activeAccount.alias}
                        </span>
                      )}
                    </div>
                    {activeAccount.linkedSubscription?.planName && (
                      <span className="mt-1 inline-block rounded-[6px] bg-[#16A34A] px-2.5 py-0.5 text-[12px] font-semibold text-white">
                        {activeAccount.linkedSubscription.planName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccount(activeAccount);
                      setModalOpen(true);
                    }}
                    title="编辑账号"
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E4EBE7] text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAccountId(null)}
                    title="关闭详情"
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 详情字段行 */}
              <div className="mt-7 divide-y divide-[#EEF2F0]">
                {/* 登录网址 / 程序路径 */}
                <div className="flex items-center justify-between py-3.5 text-[13.5px]">
                  <div className="flex w-[98px] shrink-0 items-center gap-2 text-[#4B5563]">
                    {isLocalApp ? (
                      <MonitorDown className="h-4 w-4 text-[#6B7280]" />
                    ) : (
                      <Globe className="h-4 w-4 text-[#6B7280]" />
                    )}
                    <span>{isLocalApp ? "本地程序" : "登录网址"}</span>
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {activeAccount.loginUrl ? (
                      <button
                        type="button"
                        onClick={() => void handleOpenWebsite()}
                        className="flex items-center gap-1 truncate font-medium text-[#065F46] underline decoration-[#065F46]/40 underline-offset-2 hover:decoration-[#065F46] cursor-pointer"
                        title={isLocalApp ? activeAccount.loginUrl.slice(6) : activeAccount.loginUrl}
                      >
                        <span className="truncate">
                          {isLocalApp
                            ? activeAccount.loginUrl.slice(6).split("\\").pop()
                            : activeAccount.loginUrl}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    ) : (
                      <span className="text-[#9CA3AF]">未填写</span>
                    )}
                  </div>
                </div>

                {/* 登录账号 */}
                <div className="flex items-center justify-between py-3.5 text-[13.5px]">
                  <div className="flex w-[98px] shrink-0 items-center gap-2 text-[#4B5563]">
                    <UserRound className="h-4 w-4 text-[#6B7280]" />
                    <span>登录账号</span>
                  </div>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#111827]">
                      {activeAccount.username}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyUsername()}
                      className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF4F1] hover:text-[#065F46] cursor-pointer"
                      title="复制账号"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* 密码 */}
                <div className="flex items-center justify-between py-3.5 text-[13.5px]">
                  <div className="flex w-[98px] shrink-0 items-center gap-2 text-[#4B5563]">
                    <Lock className="h-4 w-4 text-[#6B7280]" />
                    <span>密码</span>
                  </div>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="truncate font-mono text-[14px] font-medium tracking-wider text-[#111827]">
                      {revealedPassword !== null
                        ? revealedPassword
                        : "••••••••••••"}
                    </span>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void handleRevealToggle()}
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF4F1] hover:text-[#065F46] cursor-pointer"
                        title={revealedPassword !== null ? "隐藏密码" : "查看密码（15秒后自动隐藏）"}
                      >
                        {revealedPassword !== null ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyPassword()}
                        className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#EFF4F1] hover:text-[#065F46] cursor-pointer"
                        title="复制密码（30秒后自动清空剪贴板）"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 双重验证 */}
                <div className="flex items-center justify-between py-3.5 text-[13.5px]">
                  <div className="flex w-[98px] shrink-0 items-center gap-2 text-[#4B5563]">
                    <ShieldCheck className="h-4 w-4 text-[#6B7280]" />
                    <span>双重验证</span>
                  </div>
                  <div className="flex-1">
                    {activeAccount.has2fa ? (
                      <span className="inline-block rounded-[6px] bg-[#D6F3E4] px-2.5 py-0.5 text-[12px] font-semibold text-[#065F46]">
                        已开启
                      </span>
                    ) : (
                      <span className="inline-block rounded-[6px] bg-[#F3F4F6] px-2.5 py-0.5 text-[12px] font-medium text-[#6B7280]">
                        未开启
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 关联登录账号卡片（如通过 QQ / 微信 / Google 登录） */}
              {activeAccount.loginMethod === "linked" &&
                activeAccount.linkedAccountId && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedAccountId(activeAccount.linkedAccountId!)
                    }
                    className="mt-5 flex w-full items-center justify-between rounded-[12px] border border-[#DBEAFE] bg-[#EFF6FF] p-3.5 text-left transition-colors hover:bg-[#DBEAFE]/70 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <ServiceIcon
                        iconKey={activeAccount.linkedAccountIconKey || "default"}
                        name={activeAccount.linkedAccountName || "主"}
                        size="sm"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#1D4ED8]">
                          <Link2 className="h-3.5 w-3.5" />
                          <span>关联主账号登录</span>
                        </div>
                        <div className="text-[13.5px] font-semibold text-[#111827]">
                          {activeAccount.linkedAccountName}
                          {activeAccount.linkedAccountAlias
                            ? ` · ${activeAccount.linkedAccountAlias}`
                            : ""}
                          <span className="ml-1.5 text-[12px] font-normal text-[#4B5563]">
                            {activeAccount.linkedAccountUsername}
                          </span>
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#1D4ED8]" />
                  </button>
                )}

              {/* 关联订阅卡片 */}
              {activeAccount.linkedSubscription && (
                <button
                  type="button"
                  onClick={() =>
                    navigateToSubscription(activeAccount.linkedSubscription!.id)
                  }
                  className="mt-6 flex w-full flex-col rounded-[14px] border border-[#B7E4CE]/70 bg-[#E9F8F0] p-4 text-left transition-colors hover:bg-[#DCF4E7] cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1F2937]">
                    <CreditCard className="h-4 w-4 text-[#065F46]" />
                    <span>关联订阅</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <ServiceIcon
                        iconKey={activeAccount.linkedSubscription.iconKey}
                        name={activeAccount.linkedSubscription.name}
                        size="md"
                      />
                      <div>
                        <div className="text-[14.5px] font-semibold text-[#111827]">
                          {activeAccount.linkedSubscription.name}
                        </div>
                        <div className="text-[12.5px] text-[#374151] tabular-nums">
                          {formatCny(
                            activeAccount.linkedSubscription.amountCents,
                            false
                          )}{" "}
                          /{" "}
                          {BILLING_CYCLE_SHORT[
                            activeAccount.linkedSubscription.billingCycle
                          ] || "月"}
                        </div>
                        <div className="text-[12px] text-[#6B7280] tabular-nums">
                          下次续费{" "}
                          {activeAccount.linkedSubscription.nextBillingDate}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-5 w-5 text-[#374151]" />
                  </div>
                </button>
              )}

              {/* 底部主操作 */}
              <div className="mt-auto pt-6">
                <button
                  type="button"
                  onClick={() => void handleOpenWebsite()}
                  className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#065F46] text-[14.5px] font-semibold text-white transition-colors hover:bg-[#054E3A] cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>{isLocalApp ? "启动软件" : "打开网站"}</span>
                </button>
              </div>
            </div>
        </div>
        )}
      </div>

      <AccountModal
        open={modalOpen}
        editing={editingAccount}
        categories={categories}
        allAccounts={accounts}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />

      <ScanAppsModal
        open={scanOpen}
        categories={categories}
        onClose={() => setScanOpen(false)}
        onImported={handleSaved}
      />
    </div>
  );
}
