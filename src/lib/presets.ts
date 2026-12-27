export type SubscriptionType = "ai" | "entertainment" | "tools" | "dev" | "other";

export const SUBSCRIPTION_TYPES: {
  key: SubscriptionType;
  label: string;
  badgeClass: string;
}[] = [
  { key: "ai", label: "AI 订阅", badgeClass: "bg-[#D6F3E4] text-[#065F46]" },
  { key: "entertainment", label: "影音娱乐", badgeClass: "bg-[#FCE7F3] text-[#BE185D]" },
  { key: "tools", label: "效率办公", badgeClass: "bg-[#DBEAFE] text-[#1D4ED8]" },
  { key: "dev", label: "开发云服", badgeClass: "bg-[#E0E7FF] text-[#4338CA]" },
  { key: "other", label: "其他订阅", badgeClass: "bg-[#F3F4F6] text-[#4B5563]" },
];

export function getSubscriptionTypeMeta(type?: string) {
  return (
    SUBSCRIPTION_TYPES.find((t) => t.key === type) ||
    SUBSCRIPTION_TYPES[SUBSCRIPTION_TYPES.length - 1]
  );
}

export interface ServicePreset {
  key: string;
  name: string;
  url: string;
  billingUrl?: string;
  defaultCategoryId: string;
  subType: SubscriptionType;
  plans?: string[];
  defaultPriceYuan?: number;
}

export const SERVICE_PRESETS: ServicePreset[] = [
  {
    key: "chatgpt",
    name: "ChatGPT",
    url: "chatgpt.com",
    billingUrl: "https://chatgpt.com/#settings/Subscription",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Free", "Plus", "Pro", "Team"],
    defaultPriceYuan: 145,
  },
  {
    key: "claude",
    name: "Claude",
    url: "claude.ai",
    billingUrl: "https://claude.ai/settings/billing",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Free", "Pro", "Max", "Team"],
    defaultPriceYuan: 145,
  },
  {
    key: "cursor",
    name: "Cursor",
    url: "cursor.com",
    billingUrl: "https://www.cursor.com/settings",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Hobby", "Pro", "Business"],
    defaultPriceYuan: 138,
  },
  {
    key: "gemini",
    name: "Gemini",
    url: "gemini.google.com",
    billingUrl: "https://one.google.com/settings",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Free", "Advanced", "Ultra"],
    defaultPriceYuan: 148,
  },
  {
    key: "midjourney",
    name: "Midjourney",
    url: "midjourney.com",
    billingUrl: "https://www.midjourney.com/account",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Basic", "Standard", "Pro", "Mega"],
    defaultPriceYuan: 72,
  },
  {
    key: "perplexity",
    name: "Perplexity",
    url: "perplexity.ai",
    billingUrl: "https://www.perplexity.ai/settings/account",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Free", "Pro", "Max"],
    defaultPriceYuan: 145,
  },
  {
    key: "netease",
    name: "网易云音乐",
    url: "music.163.com",
    billingUrl: "https://music.163.com/#/member",
    defaultCategoryId: "cat-fun",
    subType: "entertainment",
    plans: ["黑胶VIP", "黑胶SVIP", "音乐包"],
    defaultPriceYuan: 15,
  },
  {
    key: "bilibili",
    name: "Bilibili",
    url: "bilibili.com",
    billingUrl: "https://account.bilibili.com/big",
    defaultCategoryId: "cat-fun",
    subType: "entertainment",
    plans: ["大会员", "年度大会员"],
    defaultPriceYuan: 25,
  },
  {
    key: "deepseek",
    name: "DeepSeek",
    url: "chat.deepseek.com",
    billingUrl: "https://platform.deepseek.com/usage",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["API 按量", "Pro"],
    defaultPriceYuan: 50,
  },
  {
    key: "copilot",
    name: "GitHub Copilot",
    url: "github.com/features/copilot",
    billingUrl: "https://github.com/settings/copilot",
    defaultCategoryId: "cat-ai",
    subType: "ai",
    plans: ["Pro", "Pro+", "Business"],
    defaultPriceYuan: 72,
  },
  {
    key: "google",
    name: "Google",
    url: "accounts.google.com",
    billingUrl: "https://one.google.com/settings",
    defaultCategoryId: "cat-office",
    subType: "tools",
  },
  {
    key: "github",
    name: "GitHub",
    url: "github.com",
    billingUrl: "https://github.com/settings/billing/summary",
    defaultCategoryId: "cat-dev",
    subType: "dev",
  },
  {
    key: "notion",
    name: "Notion",
    url: "notion.so",
    billingUrl: "https://www.notion.so/my-account",
    defaultCategoryId: "cat-note",
    subType: "tools",
    plans: ["Free", "Plus", "Business", "AI"],
  },
  {
    key: "figma",
    name: "Figma",
    url: "figma.com",
    billingUrl: "https://www.figma.com/settings",
    defaultCategoryId: "cat-design",
    subType: "tools",
    plans: ["Starter", "Professional", "Organization"],
  },
];

export const PLAN_SUGGESTIONS = ["Plus", "Pro", "Advanced", "Basic", "Standard", "Max", "Team", "Ultra", "Enterprise"];

export const BILLING_CYCLE_LABELS: Record<string, string> = {
  monthly: "月付",
  quarterly: "季付",
  yearly: "年付",
  weekly: "周付",
};

export const BILLING_CYCLE_SHORT: Record<string, string> = {
  monthly: "月",
  quarterly: "季",
  yearly: "年",
  weekly: "周",
};

export const REMIND_OPTIONS = [
  { value: 0, label: "当天提醒" },
  { value: 1, label: "提前 1 天" },
  { value: 3, label: "提前 3 天" },
  { value: 7, label: "提前 7 天" },
  { value: -1, label: "不提醒" },
];

export function matchPreset(serviceName: string): ServicePreset | undefined {
  const q = serviceName.trim().toLowerCase();
  if (!q) return undefined;
  const aliases: Record<string, string> = {
    谷歌: "google",
    googe: "google",
    gmail: "google",
    网易云: "netease",
    b站: "bilibili",
    哔哩: "bilibili",
    openai: "chatgpt",
    anthropic: "claude",
  };
  for (const [alias, key] of Object.entries(aliases)) {
    if (q.includes(alias)) {
      return SERVICE_PRESETS.find((p) => p.key === key);
    }
  }
  return SERVICE_PRESETS.find(
    (p) => q === p.key || q.includes(p.key) || q.includes(p.name.toLowerCase())
  );
}

export function generateStrongPassword(length = 16): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*-_=+?";
  const all = upper + lower + digits + symbols;

  const pick = (charset: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return charset[arr[0] % charset.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  // Fisher-Yates 洗牌
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function getPasswordStrength(pw: string): { label: string; score: number; color: string } {
  if (!pw) return { label: "", score: 0, color: "#E5E7EB" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 2) return { label: "弱", score: 1, color: "#EF4444" };
  if (score <= 3) return { label: "中", score: 2, color: "#F59E0B" };
  return { label: "强", score: 3, color: "#065F46" };
}
