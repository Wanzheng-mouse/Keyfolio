import { CheckCircle2, AlertCircle } from "lucide-react";
import { useVaultStore } from "@/stores/vaultStore";

export function ToastHost() {
  const toast = useVaultStore((s) => s.toast);
  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[100] -translate-x-1/2">
      <div
        className={
          toast.type === "error"
            ? "flex items-center gap-2 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-[13px] font-medium text-[#B91C1C] shadow-md"
            : "flex items-center gap-2 rounded-[10px] bg-[#065F46] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg"
        }
      >
        {toast.type === "error" ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#A7F3D0]" />
        )}
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
