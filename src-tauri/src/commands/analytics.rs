use chrono::{Datelike, Local, Months, NaiveDate, Utc};
use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_notification::NotificationExt;
use uuid::Uuid;

use crate::crypto::VaultState;
use crate::db::DbState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthPoint {
    pub month: String,
    pub label: String,
    pub amount_cents: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpcomingRenewal {
    pub id: String,
    pub name: String,
    pub icon_key: String,
    pub sub_type: String,
    pub amount_cents: i64,
    pub billing_cycle: String,
    pub next_billing_date: String,
    pub days_left: i64,
    pub auto_renew: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FrequentAccount {
    pub id: String,
    pub service_name: String,
    pub icon_key: String,
    pub username: String,
    pub login_method: String,
    pub linked_account_name: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardData {
    pub month_spend_cents: i64,
    pub budget_cents: i64,
    pub account_count: i64,
    pub active_subscription_count: i64,
    pub trend_6_months: Vec<MonthPoint>,
    pub upcoming_renewals: Vec<UpcomingRenewal>,
    pub frequent_accounts: Vec<FrequentAccount>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TypeBreakdown {
    pub sub_type: String,
    pub monthly_cents: i64,
    pub count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentRecordItem {
    pub id: String,
    pub subscription_id: String,
    pub subscription_name: String,
    pub icon_key: String,
    pub amount_cents: i64,
    pub paid_date: String,
    pub billing_month: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsData {
    pub monthly_amortized_cents: i64,
    pub yearly_projected_cents: i64,
    pub budget_cents: i64,
    pub highest_name: Option<String>,
    pub highest_monthly_cents: i64,
    pub auto_monthly_cents: i64,
    pub manual_monthly_cents: i64,
    pub by_type: Vec<TypeBreakdown>,
    pub by_month_12: Vec<MonthPoint>,
    pub payment_records: Vec<PaymentRecordItem>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationItem {
    pub id: String,
    pub subscription_id: Option<String>,
    pub title: String,
    pub body: String,
    pub trigger_date: String,
    pub is_read: bool,
    pub created_at: String,
}

fn monthly_equivalent(amount_cents: i64, cycle: &str) -> i64 {
    match cycle {
        "yearly" => amount_cents / 12,
        "quarterly" => amount_cents / 3,
        "weekly" => (amount_cents as f64 * 4.33).round() as i64,
        _ => amount_cents,
    }
}

fn read_budget(conn: &rusqlite::Connection) -> i64 {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = 'monthly_budget_cents'",
        [],
        |r| r.get::<_, String>(0),
    )
    .optional()
    .ok()
    .flatten()
    .and_then(|s| s.parse::<i64>().ok())
    .unwrap_or(60000)
}

#[tauri::command]
pub fn get_dashboard_data(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<DashboardData> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }

    let conn = db.conn.lock().expect("db mutex poisoned");
    let today = Local::now().date_naive();
    let this_month = format!("{:04}-{:02}", today.year(), today.month());
    let budget_cents = read_budget(&conn);

    let account_count: i64 = conn.query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0))?;
    let active_subscription_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM subscriptions WHERE status = 'active'",
        [],
        |r| r.get(0),
    )?;

    // 本月已付
    let paid_this_month: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_cents), 0) FROM payment_records WHERE billing_month = ?1",
        params![this_month],
        |r| r.get(0),
    )?;

    // 活跃订阅月均折算合计（作为当月预估与无流水月份的展示）
    let mut active_rows = Vec::new();
    {
        let mut stmt = conn.prepare(
            "SELECT id, name, icon_key, sub_type, amount_cents, billing_cycle, next_billing_date, auto_renew
             FROM subscriptions
             WHERE status = 'active'
             ORDER BY next_billing_date ASC",
        )?;
        let mapped = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, i64>(4)?,
                r.get::<_, String>(5)?,
                r.get::<_, String>(6)?,
                r.get::<_, i64>(7)? != 0,
            ))
        })?;
        for row in mapped {
            active_rows.push(row?);
        }
    }

    let monthly_active_cents: i64 = active_rows
        .iter()
        .map(|r| monthly_equivalent(r.4, &r.5))
        .sum();

    let month_spend_cents = if paid_this_month > monthly_active_cents {
        paid_this_month
    } else {
        monthly_active_cents
    };

    // 近半年支出趋势（优先读取真实 payment_records；当前月取 max(实付, 活跃预估)）
    let mut trend_6_months = Vec::with_capacity(6);
    for i in (0..6).rev() {
        let dt = today
            .checked_sub_months(Months::new(i))
            .unwrap_or(today);
        let key = format!("{:04}-{:02}", dt.year(), dt.month());
        let label = format!("{}月", dt.month());
        let paid: i64 = conn.query_row(
            "SELECT COALESCE(SUM(amount_cents), 0) FROM payment_records WHERE billing_month = ?1",
            params![key],
            |r| r.get(0),
        )?;
        let amount_cents = if i == 0 {
            month_spend_cents
        } else {
            paid
        };
        trend_6_months.push(MonthPoint {
            month: key,
            label,
            amount_cents,
        });
    }

    // 即将续费（最多 5 条）
    let upcoming_renewals: Vec<UpcomingRenewal> = active_rows
        .into_iter()
        .map(|(id, name, icon_key, sub_type, amount_cents, billing_cycle, next_billing_date, auto_renew)| {
            let days_left = NaiveDate::parse_from_str(&next_billing_date, "%Y-%m-%d")
                .map(|d| (d - today).num_days())
                .unwrap_or(999);
            UpcomingRenewal {
                id,
                name,
                icon_key,
                sub_type,
                amount_cents,
                billing_cycle,
                next_billing_date,
                days_left,
                auto_renew,
            }
        })
        .take(5)
        .collect();

    // 常用账号（最多 4 条）
    let mut stmt = conn.prepare(
        r#"
        SELECT a.id, a.service_name, a.icon_key, a.username, a.login_method, pa.service_name
        FROM accounts a
        LEFT JOIN accounts pa ON pa.id = a.linked_account_id
        ORDER BY a.is_favorite DESC, COALESCE(a.last_used_at, '') DESC, a.updated_at DESC
        LIMIT 4
        "#,
    )?;
    let frequent_accounts = stmt
        .query_map([], |r| {
            Ok(FrequentAccount {
                id: r.get(0)?,
                service_name: r.get(1)?,
                icon_key: r.get(2)?,
                username: r.get(3)?,
                login_method: r.get(4)?,
                linked_account_name: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(DashboardData {
        month_spend_cents,
        budget_cents,
        account_count,
        active_subscription_count,
        trend_6_months,
        upcoming_renewals,
        frequent_accounts,
    })
}

#[tauri::command]
pub fn get_analytics_data(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<AnalyticsData> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }

    let conn = db.conn.lock().expect("db mutex poisoned");
    let today = Local::now().date_naive();
    let budget_cents = read_budget(&conn);

    let mut stmt = conn.prepare(
        "SELECT name, sub_type, amount_cents, billing_cycle, auto_renew
         FROM subscriptions
         WHERE status = 'active'",
    )?;

    let mut monthly_amortized_cents = 0i64;
    let mut highest_name: Option<String> = None;
    let mut highest_monthly_cents = 0i64;
    let mut auto_monthly_cents = 0i64;
    let mut manual_monthly_cents = 0i64;
    let mut type_map: std::collections::HashMap<String, (i64, i64)> =
        std::collections::HashMap::new();

    let rows = stmt.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, i64>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, i64>(4)? != 0,
        ))
    })?;

    for row in rows {
        let (name, sub_type, amount_cents, cycle, auto_renew) = row?;
        let eq = monthly_equivalent(amount_cents, &cycle);
        monthly_amortized_cents += eq;
        if auto_renew {
            auto_monthly_cents += eq;
        } else {
            manual_monthly_cents += eq;
        }
        if eq > highest_monthly_cents {
            highest_monthly_cents = eq;
            highest_name = Some(name);
        }
        let entry = type_map.entry(sub_type).or_insert((0, 0));
        entry.0 += eq;
        entry.1 += 1;
    }

    let mut by_type: Vec<TypeBreakdown> = type_map
        .into_iter()
        .map(|(sub_type, (monthly_cents, count))| TypeBreakdown {
            sub_type,
            monthly_cents,
            count,
        })
        .collect();
    by_type.sort_by(|a, b| b.monthly_cents.cmp(&a.monthly_cents));

    let mut by_month_12 = Vec::with_capacity(12);
    for i in (0..12).rev() {
        let dt = today.checked_sub_months(Months::new(i)).unwrap_or(today);
        let key = format!("{:04}-{:02}", dt.year(), dt.month());
        let label = format!("{}月", dt.month());
        let paid: i64 = conn.query_row(
            "SELECT COALESCE(SUM(amount_cents), 0) FROM payment_records WHERE billing_month = ?1",
            params![key],
            |r| r.get(0),
        )?;
        let amount_cents = if i == 0 && paid < monthly_amortized_cents {
            monthly_amortized_cents
        } else {
            paid
        };
        by_month_12.push(MonthPoint {
            month: key,
            label,
            amount_cents,
        });
    }

    let mut pr_stmt = conn.prepare(
        r#"
        SELECT p.id, p.subscription_id, COALESCE(s.name, '已删除订阅'), COALESCE(s.icon_key, 'default'),
               p.amount_cents, p.paid_date, p.billing_month
        FROM payment_records p
        LEFT JOIN subscriptions s ON s.id = p.subscription_id
        ORDER BY p.paid_date DESC, p.created_at DESC
        LIMIT 100
        "#,
    )?;
    let payment_records = pr_stmt
        .query_map([], |r| {
            Ok(PaymentRecordItem {
                id: r.get(0)?,
                subscription_id: r.get(1)?,
                subscription_name: r.get(2)?,
                icon_key: r.get(3)?,
                amount_cents: r.get(4)?,
                paid_date: r.get(5)?,
                billing_month: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(AnalyticsData {
        monthly_amortized_cents,
        yearly_projected_cents: monthly_amortized_cents * 12,
        budget_cents,
        highest_name,
        highest_monthly_cents,
        auto_monthly_cents,
        manual_monthly_cents,
        by_type,
        by_month_12,
        payment_records,
    })
}

#[tauri::command]
pub fn list_notifications(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<Vec<NotificationItem>> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    let mut stmt = conn.prepare(
        "SELECT id, subscription_id, title, body, trigger_date, is_read, created_at
         FROM notifications
         ORDER BY is_read ASC, created_at DESC
         LIMIT 30",
    )?;
    let items = stmt
        .query_map([], |r| {
            Ok(NotificationItem {
                id: r.get(0)?,
                subscription_id: r.get(1)?,
                title: r.get(2)?,
                body: r.get(3)?,
                trigger_date: r.get(4)?,
                is_read: r.get::<_, i64>(5)? != 0,
                created_at: r.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(items)
}

#[tauri::command]
pub fn mark_notification_read(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?1", params![id])?;
    Ok(())
}

#[tauri::command]
pub fn mark_all_notifications_read(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute("UPDATE notifications SET is_read = 1", [])?;
    Ok(())
}

/// 巡检即将到期订阅，写入站内通知并触发 Windows 原生 Toast 通知
#[tauri::command]
pub fn check_renewal_notifications(
    app: AppHandle,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<i64> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let today = Local::now().date_naive();
    let today_str = today.format("%Y-%m-%d").to_string();
    let now = Utc::now().to_rfc3339();

    let mut created_count = 0i64;
    let mut to_notify: Vec<(String, String)> = Vec::new();

    {
        let conn = db.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, name, amount_cents, next_billing_date, remind_days_before, auto_renew
             FROM subscriptions
             WHERE status = 'active' AND remind_days_before >= 0",
        )?;
        let subs: Vec<(String, String, i64, String, i64, bool)> = stmt
            .query_map([], |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get::<_, i64>(5)? != 0,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        for (id, name, amount_cents, next_date, remind_days, auto_renew) in subs {
            let Ok(due) = NaiveDate::parse_from_str(&next_date, "%Y-%m-%d") else {
                continue;
            };
            let days_left = (due - today).num_days();
            if days_left > remind_days || days_left < -30 {
                continue;
            }
            let exists: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM notifications WHERE subscription_id = ?1 AND trigger_date = ?2)",
                params![id, today_str],
                |r| r.get(0),
            )?;
            if exists {
                continue;
            }

            let when_text = if days_left < 0 {
                format!("已逾期 {} 天", -days_left)
            } else if days_left == 0 {
                "今天到期".to_string()
            } else if days_left == 1 {
                "明天到期".to_string()
            } else {
                format!("{} 天后到期", days_left)
            };
            let title = format!("续费提醒：{}", name);
            let yuan = amount_cents as f64 / 100.0;
            let body = format!(
                "{}（{}），预计金额 ¥{:.2}（{}）",
                when_text,
                next_date,
                yuan,
                if auto_renew { "自动续费" } else { "手动续费" }
            );

            conn.execute(
                "INSERT INTO notifications (id, subscription_id, title, body, trigger_date, is_read, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
                params![Uuid::new_v4().to_string(), id, title, body, today_str, now],
            )?;
            created_count += 1;
            to_notify.push((title, body));
        }
    }

    for (title, body) in to_notify {
        let _ = app.notification().builder().title(title).body(body).show();
    }

    Ok(created_count)
}
