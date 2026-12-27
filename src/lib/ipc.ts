import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  nickname: string;
  monthlyBudgetCents: number;
  autoLockMinutes: number;
  clipboardClearSeconds: number;
  accountCount: number;
  activeSubscriptionCount: number;
  dbPath: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  sortOrder: number;
}

export interface LinkedSubscriptionSummary {
  id: string;
  name: string;
  planName: string;
  iconKey: string;
  amountCents: number;
  billingCycle: string;
  nextBillingDate: string;
  status: string;
}

export interface AccountItem {
  id: string;
  serviceName: string;
  alias: string;
  iconKey: string;
  loginUrl: string;
  username: string;
  loginMethod: "password" | "linked" | string;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  linkedAccountAlias: string | null;
  linkedAccountUsername: string | null;
  linkedAccountIconKey: string | null;
  has2fa: boolean;
  hasNotes: boolean;
  categoryId: string | null;
  categoryName: string | null;
  isFavorite: boolean;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
  linkedSubscription: LinkedSubscriptionSummary | null;
}

export interface CreateAccountInput {
  serviceName: string;
  alias?: string;
  iconKey?: string;
  loginUrl?: string;
  username: string;
  loginMethod?: "password" | "linked";
  linkedAccountId?: string | null;
  password: string;
  has2fa?: boolean;
  notes?: string;
  categoryId?: string | null;
  isFavorite?: boolean;
}

export interface UpdateAccountInput {
  id: string;
  serviceName: string;
  alias?: string;
  iconKey?: string;
  loginUrl?: string;
  username: string;
  loginMethod?: "password" | "linked";
  linkedAccountId?: string | null;
  password?: string;
  has2fa: boolean;
  notes?: string;
  categoryId?: string | null;
  isFavorite: boolean;
}

export interface SubscriptionSummary {
  activeCount: number;
  paidThisMonthCents: number;
  dueNext7DaysCents: number;
}

export interface SubscriptionItem {
  id: string;
  accountId: string | null;
  accountUsername: string | null;
  accountServiceName: string | null;
  name: string;
  planName: string;
  iconKey: string;
  subType: "ai" | "entertainment" | "tools" | "dev" | "other" | string;
  amountCents: number;
  billingCycle: "monthly" | "quarterly" | "yearly" | "weekly" | string;
  nextBillingDate: string;
  autoRenew: boolean;
  remindDaysBefore: number;
  status: "active" | "paused" | "cancelled" | string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSubscriptionInput {
  accountId?: string | null;
  name: string;
  planName?: string;
  iconKey?: string;
  subType?: string;
  amountCents: number;
  billingCycle: string;
  nextBillingDate: string;
  autoRenew: boolean;
  remindDaysBefore: number;
  status?: string;
}

export interface UpdateSubscriptionInput {
  id: string;
  accountId?: string | null;
  name: string;
  planName?: string;
  iconKey?: string;
  subType?: string;
  amountCents: number;
  billingCycle: string;
  nextBillingDate: string;
  autoRenew: boolean;
  remindDaysBefore: number;
  status: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openExternalUrl(url: string): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed) return;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (isTauriRuntime()) {
    await openUrl(normalized);
  } else {
    window.open(normalized, "_blank", "noopener,noreferrer");
  }
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

// ── Vault API ────────────────────────────────────────────────────────────────

export async function getVaultStatus(): Promise<VaultStatus> {
  if (isTauriRuntime()) return invoke<VaultStatus>("get_vault_status");
  return {
    initialized: true,
    unlocked: true,
    nickname: "林舟",
    monthlyBudgetCents: 60000,
    autoLockMinutes: 15,
    clipboardClearSeconds: 30,
    accountCount: 0,
    activeSubscriptionCount: 0,
    dbPath: "浏览器预览模式",
  };
}

export async function setupVault(
  masterPassword: string,
  nickname?: string
): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("setup_vault", {
      masterPassword,
      nickname: nickname?.trim() || null,
    });
  }
  throw new Error("请在桌面端初始化保险库");
}

export async function unlockVault(masterPassword: string): Promise<VaultStatus> {
  if (isTauriRuntime()) {
    return invoke<VaultStatus>("unlock_vault", { masterPassword });
  }
  throw new Error("请在桌面端解锁保险库");
}

export async function lockVault(): Promise<VaultStatus> {
  if (isTauriRuntime()) return invoke<VaultStatus>("lock_vault");
  return getVaultStatus();
}

export async function changeMasterPassword(
  oldPassword: string,
  newPassword: string
): Promise<void> {
  if (isTauriRuntime()) {
    return invoke<void>("change_master_password", { oldPassword, newPassword });
  }
}

// ── Accounts API ─────────────────────────────────────────────────────────────

export async function listCategories(): Promise<CategoryItem[]> {
  if (isTauriRuntime()) return invoke<CategoryItem[]>("list_categories");
  return [
    { id: "cat-office", name: "办公", sortOrder: 1 },
    { id: "cat-dev", name: "开发", sortOrder: 2 },
    { id: "cat-ai", name: "AI 订阅", sortOrder: 3 },
    { id: "cat-work", name: "工作", sortOrder: 4 },
    { id: "cat-note", name: "笔记", sortOrder: 5 },
    { id: "cat-design", name: "设计", sortOrder: 6 },
    { id: "cat-fun", name: "娱乐", sortOrder: 7 },
  ];
}

export async function createCategory(name: string): Promise<CategoryItem> {
  return invoke<CategoryItem>("create_category", { name });
}

export async function deleteCategory(id: string): Promise<void> {
  return invoke<void>("delete_category", { id });
}

export async function listAccounts(): Promise<AccountItem[]> {
  if (isTauriRuntime()) return invoke<AccountItem[]>("list_accounts");
  return [];
}

export async function createAccount(input: CreateAccountInput): Promise<string> {
  return invoke<string>("create_account", { input });
}

export async function updateAccount(input: UpdateAccountInput): Promise<void> {
  return invoke<void>("update_account", { input });
}

export async function deleteAccount(id: string): Promise<void> {
  return invoke<void>("delete_account", { id });
}

export async function toggleAccountFavorite(id: string): Promise<boolean> {
  return invoke<boolean>("toggle_account_favorite", { id });
}

export async function touchAccountUsed(id: string): Promise<void> {
  if (isTauriRuntime()) return invoke<void>("touch_account_used", { id });
}

export async function revealAccountPassword(id: string): Promise<string> {
  return invoke<string>("reveal_account_password", { id });
}

export async function revealAccountNotes(id: string): Promise<string> {
  return invoke<string>("reveal_account_notes", { id });
}

export async function copyAccountPassword(id: string): Promise<number> {
  return invoke<number>("copy_account_password", { id });
}

// ── Subscriptions API ────────────────────────────────────────────────────────

export async function getSubscriptionSummary(): Promise<SubscriptionSummary> {
  if (isTauriRuntime()) {
    return invoke<SubscriptionSummary>("get_subscription_summary");
  }
  return { activeCount: 0, paidThisMonthCents: 0, dueNext7DaysCents: 0 };
}

export async function listSubscriptions(): Promise<SubscriptionItem[]> {
  if (isTauriRuntime()) return invoke<SubscriptionItem[]>("list_subscriptions");
  return [];
}

export async function createSubscription(
  input: CreateSubscriptionInput
): Promise<string> {
  return invoke<string>("create_subscription", { input });
}

export async function updateSubscription(
  input: UpdateSubscriptionInput
): Promise<void> {
  return invoke<void>("update_subscription", { input });
}

export async function deleteSubscription(id: string): Promise<void> {
  return invoke<void>("delete_subscription", { id });
}

export async function confirmSubscriptionRenewed(id: string): Promise<string> {
  return invoke<string>("confirm_subscription_renewed", { id });
}

// ── Built-in WebView2 Subscription Reader API ────────────────────────────────

export interface ExtractedSubscription {
  rawTitle: string;
  url: string;
  memberStatus?: "active" | "inactive" | "unknown";
  planName: string | null;
  amountYuan: number | null;
  currencyHint: "CNY" | "USD" | string | null;
  billingCycle: "monthly" | "quarterly" | "yearly" | "weekly" | string | null;
  nextBillingDate: string | null;
  autoRenew: boolean | null;
  matchedSnippet: string | null;
}

export async function openSubscriptionReader(url: string, title?: string): Promise<void> {
  return invoke<void>("open_subscription_reader", { url, title: title ?? null });
}

export async function closeSubscriptionReader(): Promise<void> {
  return invoke<void>("close_subscription_reader");
}

export async function isSubscriptionReaderOpen(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("is_subscription_reader_open");
}

export async function fillReaderCredentials(accountId: string): Promise<void> {
  return invoke<void>("fill_reader_credentials", { accountId });
}

export async function triggerReaderExtract(): Promise<void> {
  return invoke<void>("trigger_reader_extract");
}

// ── Local Installed Apps Scanner API ─────────────────────────────────────────

export interface InstalledApp {
  name: string;
  exePath: string;
  iconDataUrl: string | null;
}

export async function scanInstalledApps(): Promise<InstalledApp[]> {
  if (!isTauriRuntime()) return [];
  return invoke<InstalledApp[]>("scan_installed_apps");
}

export async function launchLocalApp(exePath: string): Promise<void> {
  return invoke<void>("launch_local_app", { exePath });
}

// ── Dashboard, Analytics & Notifications API ─────────────────────────────────

export interface MonthPoint {
  month: string;
  label: string;
  amountCents: number;
}

export interface UpcomingRenewal {
  id: string;
  name: string;
  iconKey: string;
  subType: string;
  amountCents: number;
  billingCycle: string;
  nextBillingDate: string;
  daysLeft: number;
  autoRenew: boolean;
}

export interface FrequentAccount {
  id: string;
  serviceName: string;
  iconKey: string;
  username: string;
  loginMethod: string;
  linkedAccountName: string | null;
}

export interface DashboardData {
  monthSpendCents: number;
  budgetCents: number;
  accountCount: number;
  activeSubscriptionCount: number;
  trend6Months: MonthPoint[];
  upcomingRenewals: UpcomingRenewal[];
  frequentAccounts: FrequentAccount[];
}

export interface TypeBreakdown {
  subType: string;
  monthlyCents: number;
  count: number;
}

export interface PaymentRecordItem {
  id: string;
  subscriptionId: string;
  subscriptionName: string;
  iconKey: string;
  amountCents: number;
  paidDate: string;
  billingMonth: string;
}

export interface AnalyticsData {
  monthlyAmortizedCents: number;
  yearlyProjectedCents: number;
  budgetCents: number;
  highestName: string | null;
  highestMonthlyCents: number;
  autoMonthlyCents: number;
  manualMonthlyCents: number;
  byType: TypeBreakdown[];
  byMonth12: MonthPoint[];
  paymentRecords: PaymentRecordItem[];
}

export interface NotificationItem {
  id: string;
  subscriptionId: string | null;
  title: string;
  body: string;
  triggerDate: string;
  isRead: boolean;
  createdAt: string;
}

export async function getDashboardData(): Promise<DashboardData> {
  if (isTauriRuntime()) return invoke<DashboardData>("get_dashboard_data");
  return {
    monthSpendCents: 0,
    budgetCents: 60000,
    accountCount: 0,
    activeSubscriptionCount: 0,
    trend6Months: [],
    upcomingRenewals: [],
    frequentAccounts: [],
  };
}

export async function getAnalyticsData(): Promise<AnalyticsData> {
  if (isTauriRuntime()) return invoke<AnalyticsData>("get_analytics_data");
  return {
    monthlyAmortizedCents: 0,
    yearlyProjectedCents: 0,
    budgetCents: 60000,
    highestName: null,
    highestMonthlyCents: 0,
    autoMonthlyCents: 0,
    manualMonthlyCents: 0,
    byType: [],
    byMonth12: [],
    paymentRecords: [],
  };
}

export async function listNotifications(): Promise<NotificationItem[]> {
  if (isTauriRuntime()) return invoke<NotificationItem[]>("list_notifications");
  return [];
}

export async function markNotificationRead(id: string): Promise<void> {
  return invoke<void>("mark_notification_read", { id });
}

export async function markAllNotificationsRead(): Promise<void> {
  return invoke<void>("mark_all_notifications_read");
}

export async function checkRenewalNotifications(): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("check_renewal_notifications");
}

// ── Settings, Encrypted Backup & CSV Import API ──────────────────────────────

export interface UpdateSettingsInput {
  nickname: string;
  monthlyBudgetCents: number;
  autoLockMinutes: number;
  clipboardClearSeconds: number;
}

export interface CsvAccountRow {
  serviceName: string;
  loginUrl: string;
  username: string;
  password: string;
  notes?: string;
}

export interface ImportResult {
  importedCount: number;
  skippedCount: number;
}

export async function updateAppSettings(input: UpdateSettingsInput): Promise<void> {
  return invoke<void>("update_app_settings", { input });
}

export async function exportEncryptedBackup(backupPassword: string): Promise<string> {
  return invoke<string>("export_encrypted_backup", { backupPassword });
}

export async function importEncryptedBackup(
  backupJson: string,
  backupPassword: string
): Promise<ImportResult> {
  return invoke<ImportResult>("import_encrypted_backup", {
    backupJson,
    backupPassword,
  });
}

export async function importAccountsCsv(rows: CsvAccountRow[]): Promise<ImportResult> {
  return invoke<ImportResult>("import_accounts_csv", { rows });
}

export async function openDataFolder(): Promise<void> {
  return invoke<void>("open_data_folder");
}
