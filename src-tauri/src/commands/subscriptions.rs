use chrono::{Datelike, Duration, Local, Months, NaiveDate, Utc};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::crypto::VaultState;
use crate::db::DbState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubscriptionSummary {
    pub active_count: i64,
    pub paid_this_month_cents: i64,
    pub due_next_7_days_cents: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubscriptionItem {
    pub id: String,
    pub account_id: Option<String>,
    pub account_username: Option<String>,
    pub account_service_name: Option<String>,
    pub name: String,
    pub plan_name: String,
    pub icon_key: String,
    pub sub_type: String,
    pub amount_cents: i64,
    pub billing_cycle: String,
    pub next_billing_date: String,
    pub auto_renew: bool,
    pub remind_days_before: i64,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubscriptionInput {
    pub account_id: Option<String>,
    pub name: String,
    pub plan_name: Option<String>,
    pub icon_key: Option<String>,
    pub sub_type: Option<String>,
    pub amount_cents: i64,
    pub billing_cycle: String,
    pub next_billing_date: String,
    pub auto_renew: bool,
    pub remind_days_before: i64,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubscriptionInput {
    pub id: String,
    pub account_id: Option<String>,
    pub name: String,
    pub plan_name: Option<String>,
    pub icon_key: Option<String>,
    pub sub_type: Option<String>,
    pub amount_cents: i64,
    pub billing_cycle: String,
    pub next_billing_date: String,
    pub auto_renew: bool,
    pub remind_days_before: i64,
    pub status: String,
}

fn normalize_sub_type(raw: Option<&str>) -> String {
    match raw.unwrap_or("ai").trim() {
        "ai" | "entertainment" | "tools" | "dev" | "other" => raw.unwrap_or("ai").trim().to_string(),
        _ => "other".to_string(),
    }
}

fn advance_date(date_str: &str, cycle: &str) -> String {
    let base = NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
        .unwrap_or_else(|_| Local::now().date_naive());
    let next = match cycle {
        "weekly" => base + Duration::days(7),
        "quarterly" => base
            .checked_add_months(Months::new(3))
            .unwrap_or(base + Duration::days(90)),
        "yearly" => base
            .checked_add_months(Months::new(12))
            .unwrap_or(base + Duration::days(365)),
        _ => base
            .checked_add_months(Months::new(1))
            .unwrap_or(base + Duration::days(30)),
    };
    next.format("%Y-%m-%d").to_string()
}

#[tauri::command]
pub fn get_subscription_summary(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<SubscriptionSummary> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    let today = Local::now().date_naive();
    let this_month = format!("{:04}-{:02}", today.year(), today.month());
    let today_str = today.format("%Y-%m-%d").to_string();
    let plus_7_str = (today + Duration::days(7)).format("%Y-%m-%d").to_string();

    let active_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM subscriptions WHERE status = 'active'",
        [],
        |r| r.get(0),
    )?;

    let paid_this_month_cents: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_cents), 0) FROM payment_records WHERE billing_month = ?1",
        params![this_month],
        |r| r.get(0),
    )?;

    let due_next_7_days_cents: i64 = conn.query_row(
        "SELECT COALESCE(SUM(amount_cents), 0) FROM subscriptions
         WHERE status = 'active' AND next_billing_date >= ?1 AND next_billing_date <= ?2",
        params![today_str, plus_7_str],
        |r| r.get(0),
    )?;

    Ok(SubscriptionSummary {
        active_count,
        paid_this_month_cents,
        due_next_7_days_cents,
    })
}

#[tauri::command]
pub fn list_subscriptions(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<Vec<SubscriptionItem>> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    let mut stmt = conn.prepare(
        r#"
        SELECT
            s.id,
            s.account_id,
            a.username,
            a.service_name,
            s.name,
            s.plan_name,
            s.icon_key,
            s.sub_type,
            s.amount_cents,
            s.billing_cycle,
            s.next_billing_date,
            s.auto_renew,
            s.remind_days_before,
            s.status,
            s.created_at,
            s.updated_at
        FROM subscriptions s
        LEFT JOIN accounts a ON a.id = s.account_id
        ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
                 s.next_billing_date ASC,
                 s.name ASC
        "#,
    )?;

    let rows = stmt
        .query_map([], |row| {
            Ok(SubscriptionItem {
                id: row.get(0)?,
                account_id: row.get(1)?,
                account_username: row.get(2)?,
                account_service_name: row.get(3)?,
                name: row.get(4)?,
                plan_name: row.get(5)?,
                icon_key: row.get(6)?,
                sub_type: row.get(7)?,
                amount_cents: row.get(8)?,
                billing_cycle: row.get(9)?,
                next_billing_date: row.get(10)?,
                auto_renew: row.get::<_, i64>(11)? != 0,
                remind_days_before: row.get(12)?,
                status: row.get(13)?,
                created_at: row.get(14)?,
                updated_at: row.get(15)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(rows)
}

#[tauri::command]
pub fn create_subscription(
    input: CreateSubscriptionInput,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation("订阅名称不能为空".into()));
    }
    if input.amount_cents < 0 {
        return Err(AppError::Validation("订阅金额不能为负数".into()));
    }

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let icon_key = input.icon_key.unwrap_or_else(|| "default".into());
    let plan_name = input.plan_name.unwrap_or_default().trim().to_string();
    let sub_type = normalize_sub_type(input.sub_type.as_deref());
    let status = input.status.unwrap_or_else(|| "active".into());

    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        r#"
        INSERT INTO subscriptions (
            id, account_id, name, plan_name, icon_key, sub_type, amount_cents,
            billing_cycle, next_billing_date, auto_renew, remind_days_before,
            status, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
        "#,
        params![
            id,
            input.account_id,
            name,
            plan_name,
            if icon_key.trim().is_empty() { "default" } else { icon_key.trim() },
            sub_type,
            input.amount_cents,
            input.billing_cycle,
            input.next_billing_date,
            if input.auto_renew { 1 } else { 0 },
            input.remind_days_before,
            status,
            now,
            now
        ],
    )?;

    Ok(id)
}

#[tauri::command]
pub fn update_subscription(
    input: UpdateSubscriptionInput,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::Validation("订阅名称不能为空".into()));
    }
    if input.amount_cents < 0 {
        return Err(AppError::Validation("订阅金额不能为负数".into()));
    }

    let now = Utc::now().to_rfc3339();
    let icon_key = input.icon_key.unwrap_or_else(|| "default".into());
    let plan_name = input.plan_name.unwrap_or_default().trim().to_string();
    let sub_type = normalize_sub_type(input.sub_type.as_deref());

    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        r#"
        UPDATE subscriptions
        SET account_id = ?1,
            name = ?2,
            plan_name = ?3,
            icon_key = ?4,
            sub_type = ?5,
            amount_cents = ?6,
            billing_cycle = ?7,
            next_billing_date = ?8,
            auto_renew = ?9,
            remind_days_before = ?10,
            status = ?11,
            updated_at = ?12
        WHERE id = ?13
        "#,
        params![
            input.account_id,
            name,
            plan_name,
            if icon_key.trim().is_empty() { "default" } else { icon_key.trim() },
            sub_type,
            input.amount_cents,
            input.billing_cycle,
            input.next_billing_date,
            if input.auto_renew { 1 } else { 0 },
            input.remind_days_before,
            input.status,
            now,
            input.id
        ],
    )?;

    Ok(())
}

#[tauri::command]
pub fn delete_subscription(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute("DELETE FROM subscriptions WHERE id = ?1", params![id])?;
    Ok(())
}

/// 确认本次已续费：记录一笔实际扣款流水，并按计费周期自动顺延 next_billing_date
#[tauri::command]
pub fn confirm_subscription_renewed(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let mut conn = db.conn.lock().expect("db mutex poisoned");
    let tx = conn.transaction()?;

    let (amount_cents, cycle, next_billing_date): (i64, String, String) = tx
        .query_row(
            "SELECT amount_cents, billing_cycle, next_billing_date FROM subscriptions WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::Validation("订阅不存在".into()))?;

    let today = Local::now().date_naive();
    let paid_date = today.format("%Y-%m-%d").to_string();
    let billing_month = format!("{:04}-{:02}", today.year(), today.month());
    let now = Utc::now().to_rfc3339();
    let payment_id = Uuid::new_v4().to_string();

    tx.execute(
        "INSERT INTO payment_records (id, subscription_id, amount_cents, paid_date, billing_month, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![payment_id, id, amount_cents, paid_date, billing_month, now],
    )?;

    let new_next_date = advance_date(&next_billing_date, &cycle);
    tx.execute(
        "UPDATE subscriptions SET next_billing_date = ?1, status = 'active', updated_at = ?2 WHERE id = ?3",
        params![new_next_date, now, id],
    )?;

    tx.commit()?;
    Ok(new_next_date)
}
