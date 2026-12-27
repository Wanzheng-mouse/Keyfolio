import { useEffect, useMemo, useState } from "react";
import { Search, X, ArrowRight } from "lucide-react";
import {
  listAccounts,
  listSubscriptions,
  type AccountItem,
  type SubscriptionItem,
} from "@/lib/ipc";
import { BILLING_CYCLE_SHORT } from "@/lib/presets";
import { formatCny } from "@/lib/utils";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { useVaultStore } from "@/stores/vaultStore";

export function SearchModal() {
  const searchOpen = useVaultStore((s) => s.searchOpen);
  const setSearchOpen = useVaultStore((s) => s.setSearchOpen);
  const navigateToAccount = useVaultStore((s) => s.navigateToAccount);
  const navigateToSubscription = useVaultStore((s) => s.navigateToSubscription);

  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);

  useEffect(() => {
    if (!searchOpen) {
      setQuery("");
      return;
    }
    Promise.all([listAccounts(), listSubscriptions()])
      .then(([accs, subs]) => {
        setAccounts(accs);
        setSubscriptions(subs);
      })
      .catch(() => {});

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, setSearchOpen]);

  const q = query.trim().toLowerCase();
  const matchedAccounts = useMemo(() => {
    if (!q) return accounts.slice(0, 5);
    return accounts.filter(
      (a) =>
        a.serviceName.toLowerCase().includes(q) ||
        (a.alias || "").toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q) ||
        (a.categoryName || "").toLowerCase().includes(q)
    );
  }, [accounts, q]);

  const matchedSubs = useMemo(() => {
    if (!q) return subscriptions.slice(0, 5);
    return subscriptions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q) ||
        (s.accountUsername || "").toLowerCase().includes(q)
    );
  }, [subscriptions, q]);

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
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索账号、邮箱、标签或 AI 订阅..."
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

        <div className="max-h-[400px] overflow-y-auto p-2">
          {matchedAccounts.length === 0 && matchedSubs.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#9CA3AF]">
              未找到匹配的账号或订阅
            </div>
          ) : (
            <div className="space-y-3">
              {matchedAccounts.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1 text-[11.5px] font-semibold text-[#9CA3AF]">
                    账号库
                  </div>
                  <div className="space-y-0.5">
                    {matchedAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => navigateToAccount(acc.id)}
                        className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left hover:bg-[#E9F8F0] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <ServiceIcon
                            iconKey={acc.iconKey}
                            name={acc.serviceName}
                            size="sm"
                          />
                          <div>
                            <div className="text-[13.5px] font-semibold text-[#111827]">
                              {acc.serviceName}
                              {acc.alias ? (
                                <span className="ml-1.5 text-[11.5px] font-medium text-[#065F46]">
                                  · {acc.alias}
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[12px] text-[#6B7280]">
                              {acc.username}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[#9CA3AF]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedSubs.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1 text-[11.5px] font-semibold text-[#9CA3AF]">
                    订阅管理
                  </div>
                  <div className="space-y-0.5">
                    {matchedSubs.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => navigateToSubscription(sub.id)}
                        className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left hover:bg-[#E9F8F0] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <ServiceIcon
                            iconKey={sub.iconKey}
                            name={sub.name}
                            size="sm"
                          />
                          <div>
                            <div className="text-[13.5px] font-semibold text-[#111827]">
                              {sub.name}
                            </div>
                            <div className="text-[12px] text-[#6B7280]">
                              {sub.accountUsername || "未关联账号"}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[12.5px] font-semibold text-[#065F46] tabular-nums">
                          {formatCny(sub.amountCents, false)}/
                          {BILLING_CYCLE_SHORT[sub.billingCycle] || "月"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
