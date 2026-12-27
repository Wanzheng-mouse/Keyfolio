import { useEffect, useMemo, useState } from "react";
import { X, Search, RefreshCw, Check, MonitorDown, Loader2 } from "lucide-react";
import {
  createAccount,
  scanInstalledApps,
  type CategoryItem,
  type InstalledApp,
} from "@/lib/ipc";
import { matchPreset } from "@/lib/presets";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { cn } from "@/lib/utils";
import { useVaultStore } from "@/stores/vaultStore";

interface ScanAppsModalProps {
  open: boolean;
  categories: CategoryItem[];
  onClose: () => void;
  onImported: (lastCreatedId?: string) => void;
}

export function ScanAppsModal({
  open,
  categories,
  onClose,
  onImported,
}: ScanAppsModalProps) {
  const showToast = useVaultStore((s) => s.showToast);

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [defaultCategoryId, setDefaultCategoryId] = useState("cat-office");
  const [error, setError] = useState<string | null>(null);

  const runScan = async () => {
    setLoading(true);
    setError(null);
    setSelectedPaths(new Set());
    try {
      const list = await scanInstalledApps();
      setApps(list);
      if (list.length === 0) {
        setError("未扫描到可用软件，请确认桌面或开始菜单中存在程序快捷方式。");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setQuery("");
    if (categories.length > 0 && !categories.some((c) => c.id === defaultCategoryId)) {
      setDefaultCategoryId(categories[0].id);
    }
    void runScan();
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) || a.exePath.toLowerCase().includes(q)
    );
  }, [apps, query]);

  if (!open) return null;

  const toggleSelect = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleImport = async () => {
    if (selectedPaths.size === 0) return;
    setImporting(true);
    let lastId: string | undefined;
    let count = 0;
    try {
      for (const app of apps) {
        if (!selectedPaths.has(app.exePath)) continue;
        const preset = matchPreset(app.name);
        const categoryId = preset?.defaultCategoryId || defaultCategoryId || null;
        const id = await createAccount({
          serviceName: app.name,
          iconKey: app.iconDataUrl || preset?.key || "default",
          loginUrl: `local:${app.exePath}`,
          username: "待填写账号",
          password: "",
          has2fa: false,
          notes: `本地程序路径：${app.exePath}`,
          categoryId: categories.some((c) => c.id === categoryId) ? categoryId : null,
          isFavorite: false,
        });
        lastId = id;
        count++;
      }
      showToast(`已导入 ${count} 个本地软件（含真实图标）`);
      onImported(lastId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[18px] border border-[#E4EBE7] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-[#E4EBE7] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#E9F8F0] text-[#065F46]">
              <MonitorDown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#111827]">
                扫描本机已安装软件
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                自动读取软件名称、路径与真实图标，一键导入账号库
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 搜索 + 重新扫描 + 默认分类 */}
        <div className="flex items-center gap-2.5 border-b border-[#EEF2F0] px-6 py-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="筛选软件名称（如 网易云、Cursor、微信）"
              className="h-[36px] w-full rounded-[9px] border border-[#D1DBD5] bg-[#F8FAF9] pl-9 pr-3 text-[13px] outline-none focus:border-[#065F46] focus:bg-white"
            />
          </div>

          <select
            value={defaultCategoryId}
            onChange={(e) => setDefaultCategoryId(e.target.value)}
            className="h-[36px] rounded-[9px] border border-[#D1DBD5] bg-white px-2.5 text-[12.5px] outline-none"
            title="默认导入分类"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                默认：{c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void runScan()}
            disabled={loading}
            className="flex h-[36px] items-center gap-1 rounded-[9px] border border-[#D1DBD5] bg-white px-3 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <span>重扫</span>
          </button>
        </div>

        {/* 软件列表 */}
        <div className="flex-1 overflow-y-auto px-6 py-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-[13px] text-[#6B7280]">
              <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#065F46]" />
              <span>正在扫描桌面与开始菜单软件图标...</span>
            </div>
          ) : error ? (
            <div className="my-8 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-[#9CA3AF]">
              没有匹配的软件
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filtered.map((app) => {
                const checked = selectedPaths.has(app.exePath);
                return (
                  <button
                    key={app.exePath}
                    type="button"
                    onClick={() => toggleSelect(app.exePath)}
                    className={cn(
                      "flex items-center gap-3 rounded-[11px] border p-2.5 text-left transition-colors cursor-pointer",
                      checked
                        ? "border-[#86EFAC] bg-[#E9F8F0]"
                        : "border-[#E4EBE7] bg-white hover:bg-[#F6FAF7]"
                    )}
                  >
                    <ServiceIcon
                      iconKey={app.iconDataUrl || "default"}
                      name={app.name}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-[#111827]">
                        {app.name}
                      </div>
                      <div
                        className="truncate text-[11px] text-[#9CA3AF]"
                        title={app.exePath}
                      >
                        {app.exePath}
                      </div>
                    </div>
                    <div
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                        checked
                          ? "border-[#065F46] bg-[#065F46] text-white"
                          : "border-[#D1DBD5] bg-white"
                      )}
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="flex items-center justify-between border-t border-[#E4EBE7] bg-[#F8FAF9] px-6 py-3.5">
          <div className="text-[12.5px] text-[#6B7280] tabular-nums">
            共发现 {apps.length} 个软件 · 已选中 {selectedPaths.size} 个
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-[38px] rounded-[9px] border border-[#D1DBD5] bg-white px-4 text-[13px] font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleImport()}
              disabled={selectedPaths.size === 0 || importing}
              className="h-[38px] rounded-[9px] bg-[#065F46] px-5 text-[13px] font-semibold text-white hover:bg-[#054E3A] disabled:opacity-50 cursor-pointer"
            >
              {importing
                ? "导入中..."
                : `导入选中 (${selectedPaths.size})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
