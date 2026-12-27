import { useEffect, useState, type FormEvent } from "react";
import {
  UserRound,
  ShieldCheck,
  HardDrive,
  FileUp,
  FolderOpen,
  Download,
  Upload,
  KeyRound,
} from "lucide-react";
import {
  changeMasterPassword,
  exportEncryptedBackup,
  importAccountsCsv,
  importEncryptedBackup,
  openDataFolder,
  updateAppSettings,
  type CsvAccountRow,
} from "@/lib/ipc";
import { useVaultStore } from "@/stores/vaultStore";

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function parseBrowserCsv(content: string): CsvAccountRow[] {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const findIdx = (keys: string[]) => header.findIndex((h) => keys.includes(h));

  const nameIdx = findIdx(["name", "title", "service", "网站", "名称"]);
  const urlIdx = findIdx(["url", "login_uri", "website", "网址"]);
  const userIdx = findIdx(["username", "login_username", "email", "账号", "用户名"]);
  const passIdx = findIdx(["password", "login_password", "密码"]);
  const noteIdx = findIdx(["note", "notes", "备注"]);

  const rows: CsvAccountRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const username = userIdx >= 0 ? (cols[userIdx] || "").trim() : "";
    const password = passIdx >= 0 ? cols[passIdx] || "" : "";
    const url = urlIdx >= 0 ? (cols[urlIdx] || "").trim() : "";
    let name = nameIdx >= 0 ? (cols[nameIdx] || "").trim() : "";
    if (!name && url) {
      try {
        name = new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
      } catch {
        name = url;
      }
    }
    const notes = noteIdx >= 0 ? (cols[noteIdx] || "").trim() : "";
    if (!name || !username) continue;
    rows.push({
      serviceName: name,
      loginUrl: url,
      username,
      password,
      notes: notes || undefined,
    });
  }
  return rows;
}

export function SettingsPage() {
  const status = useVaultStore((s) => s.status);
  const fetchStatus = useVaultStore((s) => s.fetchStatus);
  const bumpDataVersion = useVaultStore((s) => s.bumpDataVersion);
  const showToast = useVaultStore((s) => s.showToast);

  // 基础与预算
  const [nickname, setNickname] = useState(status?.nickname || "林舟");
  const [budgetYuan, setBudgetYuan] = useState(
    ((status?.monthlyBudgetCents ?? 60000) / 100).toFixed(0)
  );
  const [autoLockMinutes, setAutoLockMinutes] = useState(
    status?.autoLockMinutes ?? 15
  );
  const [clipboardSeconds, setClipboardSeconds] = useState(
    status?.clipboardClearSeconds ?? 30
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // 修改主密码
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  // 备份/恢复
  const [backupPw, setBackupPw] = useState("");
  const [exporting, setExporting] = useState(false);
  const [restorePw, setRestorePw] = useState("");
  const [restoreFileText, setRestoreFileText] = useState("");
  const [restoreFileName, setRestoreFileName] = useState("");
  const [restoring, setRestoring] = useState(false);

  // CSV 导入
  const [csvRows, setCsvRows] = useState<CsvAccountRow[]>([]);
  const [csvFileName, setCsvFileName] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);

  useEffect(() => {
    if (!status) return;
    setNickname(status.nickname);
    setBudgetYuan((status.monthlyBudgetCents / 100).toFixed(0));
    setAutoLockMinutes(status.autoLockMinutes);
    setClipboardSeconds(status.clipboardClearSeconds);
  }, [status]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const yuan = Number(budgetYuan);
    if (Number.isNaN(yuan) || yuan < 0) {
      showToast("请输入有效的月度预算金额", "error");
      return;
    }
    setSavingSettings(true);
    try {
      await updateAppSettings({
        nickname: nickname.trim(),
        monthlyBudgetCents: Math.round(yuan * 100),
        autoLockMinutes,
        clipboardClearSeconds: clipboardSeconds,
      });
      await fetchStatus();
      bumpDataVersion();
      showToast("设置已保存");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      showToast("新主密码至少需要 6 位", "error");
      return;
    }
    if (newPw !== confirmPw) {
      showToast("两次输入的新主密码不一致", "error");
      return;
    }
    setChangingPw(true);
    try {
      await changeMasterPassword(oldPw, newPw);
      setOldPw("");
      setNewPw("");
      setConfirmPw("");
      showToast("主密码已修改");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setChangingPw(false);
    }
  };

  const handleExportBackup = async () => {
    if (backupPw.length < 6) {
      showToast("请设置至少 6 位的备份密码", "error");
      return;
    }
    setExporting(true);
    try {
      const json = await exportEncryptedBackup(backupPw);
      const blob = new Blob([json], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `keyfolio-backup-${new Date().toISOString().slice(0, 10)}.keyfolio`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupPw("");
      showToast("已导出加密备份文件 .keyfolio");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setExporting(false);
    }
  };

  const handlePickRestoreFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".keyfolio,.json";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      setRestoreFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        setRestoreFileText(typeof reader.result === "string" ? reader.result : "");
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleRestoreBackup = async () => {
    if (!restoreFileText) {
      showToast("请先选择 .keyfolio 备份文件", "error");
      return;
    }
    if (!restorePw) {
      showToast("请输入该备份文件的密码", "error");
      return;
    }
    setRestoring(true);
    try {
      const res = await importEncryptedBackup(restoreFileText, restorePw);
      setRestorePw("");
      setRestoreFileText("");
      setRestoreFileName("");
      await fetchStatus();
      bumpDataVersion();
      showToast(`恢复完成：新增 ${res.importedCount} 个账号，跳过 ${res.skippedCount} 个`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setRestoring(false);
    }
  };

  const handlePickCsv = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv,text/csv";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      setCsvFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const parsed = parseBrowserCsv(text);
        setCsvRows(parsed);
        if (parsed.length === 0) {
          showToast("未识别到有效的 CSV 账号记录", "error");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleImportCsv = async () => {
    if (csvRows.length === 0) return;
    setImportingCsv(true);
    try {
      const res = await importAccountsCsv(csvRows);
      setCsvRows([]);
      setCsvFileName("");
      await fetchStatus();
      bumpDataVersion();
      showToast(`导入成功：新增 ${res.importedCount} 个，跳过重复 ${res.skippedCount} 个`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-tight text-[#111827]">
          设置
        </h1>
        <span className="rounded-full border border-[#B7E4CE] bg-[#E9F8F0] px-3 py-1 font-mono text-[12px] font-semibold text-[#065F46]">
          v1.0.0
        </span>
      </div>

      {/* 基础资料、预算与安全策略 */}
      <form
        onSubmit={handleSaveSettings}
        className="card-surface rounded-[18px] p-6"
      >
        <div className="flex items-center gap-2 text-[15.5px] font-bold text-[#111827]">
          <UserRound className="h-4.5 w-4.5 text-[#065F46]" />
          <span>基础资料、预算与安全策略</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
              显示昵称
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
              月度订阅总预算（¥ CNY）
            </label>
            <input
              type="number"
              min="0"
              step="10"
              value={budgetYuan}
              onChange={(e) => setBudgetYuan(e.target.value)}
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 font-mono text-[13.5px] tabular-nums outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
              闲置自动锁屏
            </label>
            <select
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            >
              <option value={5}>5 分钟无操作自动锁屏</option>
              <option value={15}>15 分钟无操作自动锁屏</option>
              <option value={30}>30 分钟无操作自动锁屏</option>
              <option value={60}>60 分钟无操作自动锁屏</option>
              <option value={0}>不自动锁屏</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
              剪贴板自动清空
            </label>
            <select
              value={clipboardSeconds}
              onChange={(e) => setClipboardSeconds(Number(e.target.value))}
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            >
              <option value={15}>复制密码 15 秒后清空</option>
              <option value={30}>复制密码 30 秒后清空</option>
              <option value={60}>复制密码 60 秒后清空</option>
              <option value={0}>不自动清空</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="btn-forest h-[38px] rounded-[10px] px-5 text-[13.5px] font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {savingSettings ? "保存中..." : "保存设置"}
          </button>
        </div>
      </form>

      {/* 修改主密码 */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-[16px] border border-[#E4EBE7] bg-white p-6"
      >
        <div className="flex items-center gap-2 text-[15.5px] font-bold text-[#111827]">
          <KeyRound className="h-4.5 w-4.5 text-[#065F46]" />
          <span>修改主密码</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-4">
          <input
            type="password"
            value={oldPw}
            onChange={(e) => setOldPw(e.target.value)}
            placeholder="当前主密码"
            className="h-[40px] rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46]"
          />
          <input
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="新主密码（至少 6 位）"
            className="h-[40px] rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46]"
          />
          <input
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="确认新主密码"
            className="h-[40px] rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46]"
          />
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-[12px] text-[#6B7280]">
            仅需重新包裹数据密钥 DEK，无需重加密全部账号记录。
          </span>
          <button
            type="submit"
            disabled={changingPw || !oldPw || !newPw}
            className="h-[38px] rounded-[10px] border border-[#B7E4CE] bg-[#E9F8F0] px-5 text-[13.5px] font-semibold text-[#065F46] hover:bg-[#D6F3E4] disabled:opacity-50 cursor-pointer"
          >
            {changingPw ? "修改中..." : "更新主密码"}
          </button>
        </div>
      </form>

      {/* 本地加密备份与恢复 */}
      <div className="grid grid-cols-2 gap-5">
        <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-6">
          <div className="flex items-center gap-2 text-[15.5px] font-bold text-[#111827]">
            <ShieldCheck className="h-4.5 w-4.5 text-[#065F46]" />
            <span>导出加密备份 (.keyfolio)</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
            将所有账号、订阅与账单流水整包加密导出，可放心保存在 U 盘或网盘做冷备份。
          </p>
          <input
            type="password"
            value={backupPw}
            onChange={(e) => setBackupPw(e.target.value)}
            placeholder="设置备份文件密码（至少 6 位）"
            className="mt-4 h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46]"
          />
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={exporting}
            className="mt-3 flex h-[40px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#065F46] text-[13.5px] font-semibold text-white hover:bg-[#054E3A] disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? "正在加密导出..." : "导出加密备份"}</span>
          </button>
        </div>

        <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-6">
          <div className="flex items-center gap-2 text-[15.5px] font-bold text-[#111827]">
            <Upload className="h-4.5 w-4.5 text-[#065F46]" />
            <span>恢复加密备份 (.keyfolio)</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B7280]">
            选择之前导出的备份包并输入对应密码，已存在的记录将自动跳过保留。
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handlePickRestoreFile}
              className="h-[40px] shrink-0 rounded-[10px] border border-[#D1DBD5] bg-[#F8FAF9] px-3.5 text-[13px] font-medium text-[#374151] hover:bg-[#EFF4F1] cursor-pointer"
            >
              {restoreFileName ? "重选文件" : "选择文件"}
            </button>
            <input
              type="password"
              value={restorePw}
              onChange={(e) => setRestorePw(e.target.value)}
              placeholder="备份文件密码"
              className="h-[40px] min-w-0 flex-1 rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46]"
            />
          </div>
          {restoreFileName && (
            <div className="mt-1.5 truncate text-[11.5px] text-[#065F46]">
              已选：{restoreFileName}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleRestoreBackup()}
            disabled={restoring || !restoreFileText}
            className="mt-3 flex h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#B7E4CE] bg-[#E9F8F0] text-[13.5px] font-semibold text-[#065F46] hover:bg-[#D6F3E4] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{restoring ? "正在解密恢复..." : "解密并合并恢复"}</span>
          </button>
        </div>
      </div>

      {/* 导入浏览器密码 CSV */}
      <div className="rounded-[16px] border border-[#E4EBE7] bg-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-[15.5px] font-bold text-[#111827]">
              <FileUp className="h-4.5 w-4.5 text-[#065F46]" />
              <span>导入浏览器密码（CSV）</span>
            </div>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              支持 Chrome / Edge / Bitwarden 导出的标准 CSV 文件，导入后请及时删除明文 CSV。
            </p>
          </div>
          <button
            type="button"
            onClick={handlePickCsv}
            className="h-[38px] shrink-0 rounded-[10px] border border-[#D1DBD5] bg-white px-4 text-[13px] font-medium text-[#374151] hover:bg-[#EFF4F1] cursor-pointer"
          >
            选择 CSV 文件
          </button>
        </div>

        {csvRows.length > 0 && (
          <div className="mt-4 rounded-[12px] border border-[#B7E4CE] bg-[#F5FBF8] p-4">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold text-[#065F46]">
                已解析 {csvFileName}（共 {csvRows.length} 条记录，以下预览前 5 条）
              </div>
              <button
                type="button"
                onClick={() => void handleImportCsv()}
                disabled={importingCsv}
                className="h-[34px] rounded-[9px] bg-[#065F46] px-4 text-[12.5px] font-semibold text-white hover:bg-[#054E3A] cursor-pointer"
              >
                {importingCsv ? "加密导入中..." : `确认导入 (${csvRows.length})`}
              </button>
            </div>
            <div className="mt-3 space-y-1.5 text-[12px] text-[#374151]">
              {csvRows.slice(0, 5).map((r, i) => (
                <div
                  key={`${r.serviceName}-${r.username}-${i}`}
                  className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5"
                >
                  <span className="font-semibold">{r.serviceName}</span>
                  <span className="text-[#6B7280]">{r.username}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 本地数据目录 */}
      <div className="flex items-center justify-between rounded-[16px] border border-[#E4EBE7] bg-white px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <HardDrive className="h-5 w-5 shrink-0 text-[#065F46]" />
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-[#111827]">
              本地 SQLite 数据库路径
            </div>
            <div className="truncate font-mono text-[12px] text-[#6B7280]">
              {status?.dbPath}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void openDataFolder()}
          className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-[9px] border border-[#D1DBD5] bg-white px-3.5 text-[12.5px] font-medium text-[#374151] hover:bg-[#EFF4F1] cursor-pointer"
        >
          <FolderOpen className="h-4 w-4" />
          <span>打开目录</span>
        </button>
      </div>
    </div>
  );
}
