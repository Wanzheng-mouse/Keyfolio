import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, ArrowRight, KeyRound } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useVaultStore } from "@/stores/vaultStore";
import { isTauriRuntime } from "@/lib/ipc";

export function LockScreen() {
  const status = useVaultStore((s) => s.status);
  const error = useVaultStore((s) => s.error);
  const clearError = useVaultStore((s) => s.clearError);
  const setupVault = useVaultStore((s) => s.setupVault);
  const unlockVault = useVaultStore((s) => s.unlockVault);

  const isSetupMode = !status?.initialized;
  const [nickname, setNickname] = useState(status?.nickname || "林舟");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const displayError = localError || error;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (isSetupMode) {
      if (password.length < 6) {
        setLocalError("主密码长度至少需要 6 位");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("两次输入的主密码不一致");
        return;
      }
      setSubmitting(true);
      const ok = await setupVault(password, nickname);
      setSubmitting(false);
      if (ok) {
        setPassword("");
        setConfirmPassword("");
      }
    } else {
      if (!password) {
        setLocalError("请输入主密码");
        return;
      }
      setSubmitting(true);
      const ok = await unlockVault(password);
      setSubmitting(false);
      if (ok) {
        setPassword("");
      }
    }
  };

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#EFF4F1] p-6">
      <div className="w-full max-w-[420px] rounded-[20px] border border-[#E4EBE7] bg-white p-8 shadow-sm">
        {/* 品牌头部 */}
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="lg" className="mb-4" />
          <h1 className="text-[22px] font-bold tracking-tight text-[#111827]">
            钥册 Keyfolio
          </h1>
          <p className="mt-1.5 text-[13px] text-[#6B7280]">
            {isSetupMode
              ? "首次使用，请设置本地保险库主密码"
              : "保险库已锁定，请输入主密码解锁"}
          </p>
        </div>

        {/* 安全算法标识 */}
        <div className="mt-5 flex items-center justify-center gap-1.5 rounded-[10px] border border-[#B7E4CE] bg-[#E9F8F0] px-3 py-2 text-[12px] font-medium text-[#065F46]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Argon2id + AES-256-GCM 纯本地零知识加密</span>
        </div>

        {/* 表单 */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {isSetupMode && (
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                显示昵称
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="例如：林舟"
                className="h-[42px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3.5 text-[14px] text-[#111827] outline-none transition-colors focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              {isSetupMode ? "设置主密码" : "主密码"}
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]">
                {isSetupMode ? (
                  <KeyRound className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
              </div>
              <input
                type={showPassword ? "text" : "password"}
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setLocalError(null);
                  clearError();
                }}
                placeholder={isSetupMode ? "至少 6 位字符" : "输入主密码解锁"}
                className="h-[42px] w-full rounded-[10px] border border-[#D1DBD5] bg-white pl-9 pr-10 text-[14px] text-[#111827] outline-none transition-colors focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {isSetupMode && (
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                确认主密码
              </label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setLocalError(null);
                }}
                placeholder="再次输入主密码"
                className="h-[42px] w-full rounded-[10px] border border-[#D1DBD5] bg-white px-3.5 text-[14px] text-[#111827] outline-none transition-colors focus:border-[#065F46] focus:ring-2 focus:ring-[#D6F3E4]"
              />
            </div>
          )}

          {displayError && (
            <div className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#065F46] text-[14px] font-semibold text-white transition-colors hover:bg-[#054E3A] disabled:opacity-60 cursor-pointer"
          >
            <span>
              {submitting
                ? isSetupMode
                  ? "正在生成密钥并初始化..."
                  : "正在验证解密..."
                : isSetupMode
                ? "创建并解锁保险库"
                : "解锁保险库"}
            </span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        {/* 底部提示 */}
        <p className="mt-5 text-center text-[11.5px] leading-relaxed text-[#9CA3AF]">
          {isTauriRuntime()
            ? "所有加密密钥仅驻留本地内存，锁定后自动清零。请牢记主密码，本地零知识架构无法找回。"
            : "当前处于浏览器 UI 预览模式；安装 Rust 与 MSVC 后启动桌面端将连接真实 SQLite + Argon2id 加密引擎。"}
        </p>
      </div>
    </div>
  );
}
