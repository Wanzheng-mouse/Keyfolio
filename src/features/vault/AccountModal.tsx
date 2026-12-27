import { useEffect, useState, type FormEvent } from "react";
import { X, Wand2, Eye, EyeOff, Trash2, Link2, KeyRound } from "lucide-react";
import {
  createAccount,
  deleteAccount,
  revealAccountNotes,
  updateAccount,
  type AccountItem,
  type CategoryItem,
} from "@/lib/ipc";
import {
  SERVICE_PRESETS,
  generateStrongPassword,
  getPasswordStrength,
  matchPreset,
} from "@/lib/presets";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { cn } from "@/lib/utils";
import { useVaultStore } from "@/stores/vaultStore";

interface AccountModalProps {
  open: boolean;
  editing: AccountItem | null;
  categories: CategoryItem[];
  allAccounts: AccountItem[];
  onClose: () => void;
  onSaved: (accountId?: string) => void;
}

export function AccountModal({
  open,
  editing,
  categories,
  allAccounts,
  onClose,
  onSaved,
}: AccountModalProps) {
  const showToast = useVaultStore((s) => s.showToast);

  const [serviceName, setServiceName] = useState("");
  const [alias, setAlias] = useState("");
  const [iconKey, setIconKey] = useState("default");
  const [loginUrl, setLoginUrl] = useState("");
  const [loginMethod, setLoginMethod] = useState<"password" | "linked">("password");
  const [linkedAccountId, setLinkedAccountId] = useState<string>("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [categoryId, setCategoryId] = useState<string>("");
  const [has2fa, setHas2fa] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowPassword(false);

    if (editing) {
      setServiceName(editing.serviceName);
      setAlias(editing.alias || "");
      setIconKey(editing.iconKey || "default");
      setLoginUrl(editing.loginUrl || "");
      setLoginMethod(editing.loginMethod === "linked" ? "linked" : "password");
      setLinkedAccountId(editing.linkedAccountId || "");
      setUsername(editing.username);
      setPassword("");
      setCategoryId(editing.categoryId || "");
      setHas2fa(editing.has2fa);
      setIsFavorite(editing.isFavorite);
      setNotes("");
      setNotesLoaded(!editing.hasNotes);
      if (editing.hasNotes) {
        revealAccountNotes(editing.id)
          .then((n) => {
            setNotes(n);
            setNotesLoaded(true);
          })
          .catch(() => setNotesLoaded(true));
      }
    } else {
      setServiceName("");
      setAlias("");
      setIconKey("default");
      setLoginUrl("");
      setLoginMethod("password");
      setLinkedAccountId("");
      setUsername("");
      setPassword("");
      setCategoryId(categories[0]?.id || "");
      setHas2fa(false);
      setIsFavorite(false);
      setNotes("");
      setNotesLoaded(true);
    }
  }, [open, editing, categories]);

  if (!open) return null;

  const strength = getPasswordStrength(password);

  const handleSelectPreset = (presetKey: string) => {
    const preset = SERVICE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setServiceName(preset.name);
    setIconKey(preset.key);
    setLoginUrl(preset.url);
    if (categories.some((c) => c.id === preset.defaultCategoryId)) {
      setCategoryId(preset.defaultCategoryId);
    }
  };

  const handleServiceNameChange = (val: string) => {
    setServiceName(val);
    if (!editing) {
      const m = matchPreset(val);
      if (m) {
        setIconKey(m.key);
        if (!loginUrl) setLoginUrl(m.url);
        if (categories.some((c) => c.id === m.defaultCategoryId)) {
          setCategoryId(m.defaultCategoryId);
        }
      }
    }
  };

  const handleGenerate = () => {
    const pw = generateStrongPassword(16);
    setPassword(pw);
    setShowPassword(true);
    showToast("已生成 16 位强随机密码");
  };

  const linkableAccounts = allAccounts.filter(
    (a) => a.id !== editing?.id && a.loginMethod !== "linked"
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!serviceName.trim()) {
      setError("请输入服务名称");
      return;
    }
    if (loginMethod === "linked") {
      if (!linkedAccountId) {
        setError("请选择要关联的第三方账号（如 QQ / 微信 / Google）");
        return;
      }
    } else {
      if (!username.trim()) {
        setError("请输入登录账号或邮箱");
        return;
      }
      if (!editing && !password) {
        setError("请输入或生成登录密码");
        return;
      }
    }

    const parent = linkableAccounts.find((a) => a.id === linkedAccountId);
    const finalUsername =
      loginMethod === "linked"
        ? username.trim() || parent?.username || ""
        : username.trim();

    setSaving(true);
    try {
      if (editing) {
        await updateAccount({
          id: editing.id,
          serviceName: serviceName.trim(),
          alias: alias.trim(),
          iconKey,
          loginUrl: loginUrl.trim(),
          username: finalUsername,
          loginMethod,
          linkedAccountId: loginMethod === "linked" ? linkedAccountId : null,
          password: loginMethod === "password" ? password || undefined : undefined,
          has2fa,
          notes: notesLoaded ? notes : undefined,
          categoryId: categoryId || null,
          isFavorite,
        });
        showToast("账号信息已更新");
        onSaved(editing.id);
      } else {
        const id = await createAccount({
          serviceName: serviceName.trim(),
          alias: alias.trim(),
          iconKey,
          loginUrl: loginUrl.trim(),
          username: finalUsername,
          loginMethod,
          linkedAccountId: loginMethod === "linked" ? linkedAccountId : null,
          password: loginMethod === "password" ? password : "",
          has2fa,
          notes,
          categoryId: categoryId || null,
          isFavorite,
        });
        showToast("已加密保存新账号");
        onSaved(id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!window.confirm(`确定要删除「${editing.serviceName} (${editing.username})」吗？`)) {
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(editing.id);
      showToast("已删除账号");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-[18px] border border-[#E4EBE7] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ServiceIcon iconKey={iconKey} name={serviceName || "K"} size="sm" />
            <h2 className="text-[18px] font-bold text-[#111827]">
              {editing ? "编辑账号" : "添加账号"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 快速预设选择（新增模式） */}
        {!editing && (
          <div className="mt-4">
            <div className="mb-1.5 text-[12px] font-medium text-[#6B7280]">
              常用服务快速填充
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_PRESETS.slice(0, 9).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleSelectPreset(p.key)}
                  className={`rounded-[7px] border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                    iconKey === p.key
                      ? "border-[#B7E4CE] bg-[#E9F8F0] text-[#065F46]"
                      : "border-[#E4EBE7] bg-[#F8FAF9] text-[#374151] hover:bg-[#EFF4F1]"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                服务名称 *
              </label>
              <input
                type="text"
                value={serviceName}
                onChange={(e) => handleServiceNameChange(e.target.value)}
                placeholder="如 ChatGPT"
                className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                分类标签
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
              >
                <option value="">未分类</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[13px] font-medium text-[#374151]">
                账号别名 / 用途（多账号区分，可选）
              </label>
              <div className="flex items-center gap-1">
                {["主号", "工作号", "小号", "美区号", "备用"].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setAlias(tag)}
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[11px] cursor-pointer",
                      alias === tag
                        ? "border-[#065F46] bg-[#E9F8F0] font-semibold text-[#065F46]"
                        : "border-[#E4EBE7] bg-[#F8FAF9] text-[#6B7280] hover:bg-[#EFF4F1]"
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="如 主号 / 工作号 / 个人美区（用于区分同平台多个账号）"
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              登录网址
            </label>
            <input
              type="text"
              value={loginUrl}
              onChange={(e) => setLoginUrl(e.target.value)}
              placeholder="如 chatgpt.com"
              className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            />
          </div>

          {/* 登录方式切换：账号密码 / 关联 QQ、微信、Google */}
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              登录方式
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-[10px] border border-[#E4EBE7] bg-[#F4F6F5] p-1">
              <button
                type="button"
                onClick={() => setLoginMethod("password")}
                className={cn(
                  "flex h-[34px] items-center justify-center gap-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer",
                  loginMethod === "password"
                    ? "bg-white font-semibold text-[#065F46] shadow-xs"
                    : "text-[#4B5563] hover:text-[#111827]"
                )}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>独立账号密码</span>
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod("linked")}
                className={cn(
                  "flex h-[34px] items-center justify-center gap-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer",
                  loginMethod === "linked"
                    ? "bg-white font-semibold text-[#065F46] shadow-xs"
                    : "text-[#4B5563] hover:text-[#111827]"
                )}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>关联其他账号登录</span>
              </button>
            </div>
          </div>

          {loginMethod === "linked" ? (
            <div className="rounded-[12px] border border-[#B7E4CE] bg-[#E9F8F0] p-3.5">
              <label className="mb-1.5 block text-[12.5px] font-semibold text-[#065F46]">
                选择主登录账号（如 QQ / 微信 / Google）*
              </label>
              <select
                value={linkedAccountId}
                onChange={(e) => {
                  const id = e.target.value;
                  setLinkedAccountId(id);
                  const found = linkableAccounts.find((a) => a.id === id);
                  if (found && (!username || username === "待填写账号")) {
                    setUsername(found.username);
                  }
                }}
                className="h-[38px] w-full rounded-[9px] border border-[#B7E4CE] bg-white px-3 text-[13px] outline-none focus:border-[#065F46]"
              >
                <option value="">请选择要关联的主账号...</option>
                {linkableAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.serviceName}
                    {a.alias ? ` · ${a.alias}` : ""}（{a.username}）
                  </option>
                ))}
              </select>
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#065F46]/85">
                无需重复填写密码；在详情页查看或复制密码时，将自动调用主账号的加密凭证。
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                  登录账号 / 邮箱 *
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="如 lin@example.com"
                  className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[13px] font-medium text-[#374151]">
                    {editing ? "登录密码（留空则保留原密码）" : "登录密码 *"}
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    className="flex items-center gap-1 text-[12px] font-medium text-[#065F46] hover:underline cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>生成强密码</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editing ? "输入新密码以覆盖原密码" : "输入或点击右上角生成"}
                    className="h-[40px] w-full rounded-[10px] border border-[#D1DBD5] bg-white pl-3 pr-10 font-mono text-[13.5px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {password && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E7EB]">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${(strength.score / 3) * 100}%`,
                          backgroundColor: strength.color,
                        }}
                      />
                    </div>
                    <span className="text-[11.5px] font-medium" style={{ color: strength.color }}>
                      强度：{strength.label}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="flex items-center justify-between rounded-[10px] border border-[#E4EBE7] bg-[#F8FAF9] px-3.5 py-2.5">
            <label className="flex items-center gap-2 text-[13px] font-medium text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={has2fa}
                onChange={(e) => setHas2fa(e.target.checked)}
                className="h-4 w-4 accent-[#065F46]"
              />
              <span>已开启双重验证 (2FA)</span>
            </label>

            <label className="flex items-center gap-2 text-[13px] font-medium text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={isFavorite}
                onChange={(e) => setIsFavorite(e.target.checked)}
                className="h-4 w-4 accent-[#065F46]"
              />
              <span>加入收藏</span>
            </label>
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              加密备注（可选）
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="例如：绑定的手机号、恢复码提示或用途说明..."
              className="w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
            />
          </div>

          {error && (
            <div className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            {editing ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex h-[40px] items-center gap-1.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[13px] font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>{deleting ? "删除中..." : "删除账号"}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-[40px] rounded-[10px] border border-[#D1DBD5] bg-white px-5 text-[13.5px] font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-[40px] rounded-[10px] bg-[#065F46] px-6 text-[13.5px] font-semibold text-white hover:bg-[#054E3A] disabled:opacity-60 cursor-pointer"
              >
                {saving ? "保存中..." : editing ? "保存修改" : "保存账号"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
