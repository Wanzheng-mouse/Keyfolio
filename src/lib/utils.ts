import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCny(cents: number, showDecimals = true): string {
  const yuan = cents / 100;
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(yuan);
}

export function maskEmail(value: string): string {
  const parts = value.split("@");
  if (parts.length !== 2) return value;
  const [name, domain] = parts;
  if (name.length <= 3) return `${name[0] ?? ""}***@${domain}`;
  return `${name.slice(0, 3)}***@${domain}`;
}
