use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::crypto::{
    decrypt_bytes, derive_kek, encrypt_bytes, generate_salt, VaultState,
};
use crate::db::DbState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettingsInput {
    pub nickname: String,
    pub monthly_budget_cents: i64,
    pub auto_lock_minutes: i64,
    pub clipboard_clear_seconds: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupCategory {
    id: String,
    name: String,
    sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupAccount {
    id: String,
    service_name: String,
    icon_key: String,
    login_url: String,
    username: String,
    login_method: String,
    linked_account_id: Option<String>,
    password: String,
    has_2fa: bool,
    notes: Option<String>,
    category_id: Option<String>,
    is_favorite: bool,
    last_used_at: Option<String>,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupSubscription {
    id: String,
    account_id: Option<String>,
    name: String,
    plan_name: String,
    icon_key: String,
    sub_type: String,
    amount_cents: i64,
    billing_cycle: String,
    next_billing_date: String,
    auto_renew: bool,
    remind_days_before: i64,
    status: String,
    created_at: String,
    updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupPayment {
    id: String,
    subscription_id: String,
    amount_cents: i64,
    paid_date: String,
    billing_month: String,
    created_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupPayload {
    version: u32,
    exported_at: String,
    settings: Vec<(String, String)>,
    categories: Vec<BackupCategory>,
    accounts: Vec<BackupAccount>,
    subscriptions: Vec<BackupSubscription>,
    payments: Vec<BackupPayment>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EncryptedBackupEnvelope {
    format: String,
    version: u32,
    salt: Vec<u8>,
    nonce: Vec<u8>,
    ciphertext: Vec<u8>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvAccountRow {
    pub service_name: String,
    pub login_url: String,
    pub username: String,
    pub password: String,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub imported_count: i64,
    pub skipped_count: i64,
}

fn upsert_setting(conn: &rusqlite::Connection, key: &str, value: &str) -> AppResult<()> {
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

#[tauri::command]
pub fn update_app_settings(
    input: UpdateSettingsInput,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let nickname = input.nickname.trim();
    if nickname.is_empty() {
        return Err(AppError::Validation("显示昵称不能为空".into()));
    }
    if input.monthly_budget_cents < 0 {
        return Err(AppError::Validation("月度预算不能为负数".into()));
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    upsert_setting(&conn, "nickname", nickname)?;
    upsert_setting(&conn, "monthly_budget_cents", &input.monthly_budget_cents.to_string())?;
    upsert_setting(&conn, "auto_lock_minutes", &input.auto_lock_minutes.max(0).to_string())?;
    upsert_setting(
        &conn,
        "clipboard_clear_seconds",
        &input.clipboard_clear_seconds.max(0).to_string(),
    )?;
    Ok(())
}

#[tauri::command]
pub fn export_encrypted_backup(
    backup_password: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    if backup_password.chars().count() < 6 {
        return Err(AppError::Validation("备份密码长度至少需要 6 位".into()));
    }

    let payload = {
        let conn = db.conn.lock().expect("db mutex poisoned");

        let settings: Vec<(String, String)> = conn
            .prepare("SELECT key, value FROM app_settings")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;

        let categories: Vec<BackupCategory> = conn
            .prepare("SELECT id, name, sort_order FROM categories ORDER BY sort_order ASC")?
            .query_map([], |r| {
                Ok(BackupCategory {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    sort_order: r.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let raw_accounts: Vec<(
            String,
            String,
            String,
            String,
            String,
            String,
            Option<String>,
            Vec<u8>,
            Vec<u8>,
            i64,
            Option<Vec<u8>>,
            Option<Vec<u8>>,
            Option<String>,
            i64,
            Option<String>,
            String,
            String,
        )> = conn
            .prepare(
                "SELECT id, service_name, icon_key, login_url, username, login_method, linked_account_id,
                        password_enc, password_nonce, has_2fa, notes_enc, notes_nonce,
                        category_id, is_favorite, last_used_at, created_at, updated_at
                 FROM accounts",
            )?
            .query_map([], |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                    r.get(8)?,
                    r.get(9)?,
                    r.get(10)?,
                    r.get(11)?,
                    r.get(12)?,
                    r.get(13)?,
                    r.get(14)?,
                    r.get(15)?,
                    r.get(16)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let accounts: Vec<BackupAccount> = vault.with_dek(|dek| {
            let mut list = Vec::with_capacity(raw_accounts.len());
            for a in raw_accounts {
                let pw_bytes = decrypt_bytes(dek, &a.7, &a.8).unwrap_or_default();
                let password = String::from_utf8(pw_bytes).unwrap_or_default();
                let notes = match (a.10, a.11) {
                    (Some(ct), Some(nc)) if !ct.is_empty() => {
                        decrypt_bytes(dek, &ct, &nc).ok().and_then(|b| String::from_utf8(b).ok())
                    }
                    _ => None,
                };
                list.push(BackupAccount {
                    id: a.0,
                    service_name: a.1,
                    icon_key: a.2,
                    login_url: a.3,
                    username: a.4,
                    login_method: a.5,
                    linked_account_id: a.6,
                    password,
                    has_2fa: a.9 != 0,
                    notes,
                    category_id: a.12,
                    is_favorite: a.13 != 0,
                    last_used_at: a.14,
                    created_at: a.15,
                    updated_at: a.16,
                });
            }
            Ok(list)
        })?;

        let subscriptions: Vec<BackupSubscription> = conn
            .prepare(
                "SELECT id, account_id, name, plan_name, icon_key, sub_type, amount_cents,
                        billing_cycle, next_billing_date, auto_renew, remind_days_before,
                        status, created_at, updated_at
                 FROM subscriptions",
            )?
            .query_map([], |r| {
                Ok(BackupSubscription {
                    id: r.get(0)?,
                    account_id: r.get(1)?,
                    name: r.get(2)?,
                    plan_name: r.get(3)?,
                    icon_key: r.get(4)?,
                    sub_type: r.get(5)?,
                    amount_cents: r.get(6)?,
                    billing_cycle: r.get(7)?,
                    next_billing_date: r.get(8)?,
                    auto_renew: r.get::<_, i64>(9)? != 0,
                    remind_days_before: r.get(10)?,
                    status: r.get(11)?,
                    created_at: r.get(12)?,
                    updated_at: r.get(13)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let payments: Vec<BackupPayment> = conn
            .prepare(
                "SELECT id, subscription_id, amount_cents, paid_date, billing_month, created_at
                 FROM payment_records",
            )?
            .query_map([], |r| {
                Ok(BackupPayment {
                    id: r.get(0)?,
                    subscription_id: r.get(1)?,
                    amount_cents: r.get(2)?,
                    paid_date: r.get(3)?,
                    billing_month: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        BackupPayload {
            version: 1,
            exported_at: Utc::now().to_rfc3339(),
            settings,
            categories,
            accounts,
            subscriptions,
            payments,
        }
    };

    let json = serde_json::to_vec(&payload)
        .map_err(|e| AppError::Crypto(format!("序列化备份数据失败: {e}")))?;
    let salt = generate_salt();
    let kek = derive_kek(&backup_password, &salt)?;
    let (ciphertext, nonce) = encrypt_bytes(&kek, &json)?;

    let envelope = EncryptedBackupEnvelope {
        format: "keyfolio-backup".into(),
        version: 1,
        salt: salt.to_vec(),
        nonce: nonce.to_vec(),
        ciphertext,
    };

    serde_json::to_string_pretty(&envelope)
        .map_err(|e| AppError::Crypto(format!("封装加密备份失败: {e}")))
}

#[tauri::command]
pub fn import_encrypted_backup(
    backup_json: String,
    backup_password: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<ImportResult> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let envelope: EncryptedBackupEnvelope = serde_json::from_str(&backup_json)
        .map_err(|_| AppError::Validation("备份文件格式无效".into()))?;
    if envelope.format != "keyfolio-backup" {
        return Err(AppError::Validation("不是有效的 .keyfolio 备份文件".into()));
    }

    let kek = derive_kek(&backup_password, &envelope.salt)?;
    let plain = decrypt_bytes(&kek, &envelope.ciphertext, &envelope.nonce)
        .map_err(|_| AppError::InvalidPassword)?;
    let payload: BackupPayload = serde_json::from_slice(&plain)
        .map_err(|e| AppError::Crypto(format!("解析备份内容失败: {e}")))?;

    let mut imported_count = 0i64;
    let mut conn = db.conn.lock().expect("db mutex poisoned");
    let tx = conn.transaction()?;

    for (k, v) in payload.settings {
        tx.execute(
            "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![k, v],
        )?;
    }
    for c in payload.categories {
        tx.execute(
            "INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES (?1, ?2, ?3)",
            params![c.id, c.name, c.sort_order],
        )?;
    }

    // 先插入账号（暂置 linked_account_id 为 NULL 避免外键顺序冲突，随后回填）
    let mut deferred_links: Vec<(String, String)> = Vec::new();
    vault.with_dek(|dek| {
        for a in &payload.accounts {
            let (pw_enc, pw_nonce) = encrypt_bytes(dek, a.password.as_bytes())?;
            let (notes_enc, notes_nonce) = match a.notes.as_deref() {
                Some(n) if !n.is_empty() => {
                    let (ct, nc) = encrypt_bytes(dek, n.as_bytes())?;
                    (Some(ct), Some(nc.to_vec()))
                }
                _ => (None, None),
            };
            let changed = tx.execute(
                "INSERT OR IGNORE INTO accounts (
                    id, service_name, icon_key, login_url, username,
                    login_method, linked_account_id,
                    password_enc, password_nonce, has_2fa, notes_enc, notes_nonce,
                    category_id, is_favorite, last_used_at, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
                params![
                    a.id,
                    a.service_name,
                    a.icon_key,
                    a.login_url,
                    a.username,
                    a.login_method,
                    pw_enc,
                    pw_nonce.as_slice(),
                    if a.has_2fa { 1 } else { 0 },
                    notes_enc,
                    notes_nonce,
                    a.category_id,
                    if a.is_favorite { 1 } else { 0 },
                    a.last_used_at,
                    a.created_at,
                    a.updated_at
                ],
            )?;
            if changed > 0 {
                imported_count += 1;
            }
            if let Some(parent_id) = &a.linked_account_id {
                deferred_links.push((a.id.clone(), parent_id.clone()));
            }
        }
        Ok(())
    })?;

    for (child_id, parent_id) in deferred_links {
        let _ = tx.execute(
            "UPDATE accounts SET linked_account_id = ?1 WHERE id = ?2",
            params![parent_id, child_id],
        );
    }

    for s in payload.subscriptions {
        let _ = tx.execute(
            "INSERT OR IGNORE INTO subscriptions (
                id, account_id, name, plan_name, icon_key, sub_type, amount_cents,
                billing_cycle, next_billing_date, auto_renew, remind_days_before,
                status, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                s.id,
                s.account_id,
                s.name,
                s.plan_name,
                s.icon_key,
                s.sub_type,
                s.amount_cents,
                s.billing_cycle,
                s.next_billing_date,
                if s.auto_renew { 1 } else { 0 },
                s.remind_days_before,
                s.status,
                s.created_at,
                s.updated_at
            ],
        );
    }

    for p in payload.payments {
        let _ = tx.execute(
            "INSERT OR IGNORE INTO payment_records (
                id, subscription_id, amount_cents, paid_date, billing_month, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                p.id,
                p.subscription_id,
                p.amount_cents,
                p.paid_date,
                p.billing_month,
                p.created_at
            ],
        );
    }

    tx.commit()?;
    Ok(ImportResult {
        imported_count,
        skipped_count: (payload.accounts.len() as i64 - imported_count).max(0),
    })
}

#[tauri::command]
pub fn import_accounts_csv(
    rows: Vec<CsvAccountRow>,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<ImportResult> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let mut imported_count = 0i64;
    let mut skipped_count = 0i64;
    let now = Utc::now().to_rfc3339();

    let mut conn = db.conn.lock().expect("db mutex poisoned");
    let tx = conn.transaction()?;

    vault.with_dek(|dek| {
        for r in rows {
            let service = r.service_name.trim();
            let username = r.username.trim();
            if service.is_empty() || username.is_empty() {
                skipped_count += 1;
                continue;
            }
            let exists: bool = tx
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM accounts WHERE LOWER(service_name) = LOWER(?1) AND LOWER(username) = LOWER(?2))",
                    params![service, username],
                    |row| row.get(0),
                )
                .optional()?
                .unwrap_or(false);
            if exists {
                skipped_count += 1;
                continue;
            }
            let (pw_enc, pw_nonce) = encrypt_bytes(dek, r.password.as_bytes())?;
            let (notes_enc, notes_nonce) = match r.notes.as_deref().map(str::trim) {
                Some(n) if !n.is_empty() => {
                    let (ct, nc) = encrypt_bytes(dek, n.as_bytes())?;
                    (Some(ct), Some(nc.to_vec()))
                }
                _ => (None, None),
            };
            tx.execute(
                "INSERT INTO accounts (
                    id, service_name, icon_key, login_url, username,
                    login_method, linked_account_id,
                    password_enc, password_nonce, has_2fa, notes_enc, notes_nonce,
                    category_id, is_favorite, last_used_at, created_at, updated_at
                 ) VALUES (?1, ?2, 'default', ?3, ?4, 'password', NULL, ?5, ?6, 0, ?7, ?8, 'cat-office', 0, NULL, ?9, ?10)",
                params![
                    Uuid::new_v4().to_string(),
                    service,
                    r.login_url.trim(),
                    username,
                    pw_enc,
                    pw_nonce.as_slice(),
                    notes_enc,
                    notes_nonce,
                    now,
                    now
                ],
            )?;
            imported_count += 1;
        }
        Ok(())
    })?;

    tx.commit()?;
    Ok(ImportResult {
        imported_count,
        skipped_count,
    })
}

#[tauri::command]
pub fn open_data_folder(db: State<'_, DbState>) -> AppResult<()> {
    if let Some(parent) = db.db_path.parent() {
        #[cfg(target_os = "windows")]
        {
            std::process::Command::new("explorer")
                .arg(parent)
                .spawn()?;
        }
    }
    Ok(())
}
