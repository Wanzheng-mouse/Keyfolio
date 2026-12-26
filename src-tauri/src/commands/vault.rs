use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use tauri::State;

use crate::crypto::{derive_kek, generate_salt, unwrap_dek, wrap_dek, SecretKey, VaultState};
use crate::db::DbState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
    pub nickname: String,
    pub monthly_budget_cents: i64,
    pub auto_lock_minutes: i64,
    pub clipboard_clear_seconds: i64,
    pub account_count: i64,
    pub active_subscription_count: i64,
    pub db_path: String,
}

fn read_setting(conn: &rusqlite::Connection, key: &str, default: &str) -> String {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
    .ok()
    .flatten()
    .unwrap_or_else(|| default.to_string())
}

fn build_status(db: &DbState, vault: &VaultState) -> AppResult<VaultStatus> {
    let conn = db.conn.lock().expect("db mutex poisoned");
    let initialized: bool = conn
        .query_row("SELECT EXISTS(SELECT 1 FROM vault_meta WHERE id = 1)", [], |r| {
            r.get(0)
        })
        .unwrap_or(false);

    let nickname = read_setting(&conn, "nickname", "林舟");
    let monthly_budget_cents = read_setting(&conn, "monthly_budget_cents", "60000")
        .parse::<i64>()
        .unwrap_or(60000);
    let auto_lock_minutes = read_setting(&conn, "auto_lock_minutes", "15")
        .parse::<i64>()
        .unwrap_or(15);
    let clipboard_clear_seconds = read_setting(&conn, "clipboard_clear_seconds", "30")
        .parse::<i64>()
        .unwrap_or(30);

    let account_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM accounts", [], |r| r.get(0))
        .unwrap_or(0);
    let active_subscription_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM subscriptions WHERE status = 'active'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    Ok(VaultStatus {
        initialized,
        unlocked: vault.is_unlocked(),
        nickname,
        monthly_budget_cents,
        auto_lock_minutes,
        clipboard_clear_seconds,
        account_count,
        active_subscription_count,
        db_path: db.db_path.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn get_vault_status(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<VaultStatus> {
    build_status(&db, &vault)
}

#[tauri::command]
pub fn setup_vault(
    master_password: String,
    nickname: Option<String>,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<VaultStatus> {
    if master_password.chars().count() < 6 {
        return Err(AppError::Validation("主密码长度至少需要 6 位".into()));
    }

    {
        let conn = db.conn.lock().expect("db mutex poisoned");
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM vault_meta WHERE id = 1)",
            [],
            |r| r.get(0),
        )?;
        if exists {
            return Err(AppError::VaultAlreadyInitialized);
        }

        let salt = generate_salt();
        let kek = derive_kek(&master_password, &salt)?;
        let dek = SecretKey::generate();
        let (wrapped_dek, dek_nonce) = wrap_dek(&kek, &dek)?;
        let now = Utc::now().to_rfc3339();

        conn.execute(
            "INSERT INTO vault_meta (id, salt, wrapped_dek, dek_nonce, created_at, updated_at)
             VALUES (1, ?1, ?2, ?3, ?4, ?5)",
            params![salt.as_slice(), wrapped_dek, dek_nonce.as_slice(), now, now],
        )?;

        if let Some(name) = nickname {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                conn.execute(
                    "INSERT INTO app_settings (key, value) VALUES ('nickname', ?1)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    params![trimmed],
                )?;
            }
        }

        vault.set_unlocked(dek);
    }

    build_status(&db, &vault)
}

#[tauri::command]
pub fn unlock_vault(
    master_password: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<VaultStatus> {
    let (salt, wrapped_dek, dek_nonce): (Vec<u8>, Vec<u8>, Vec<u8>) = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT salt, wrapped_dek, dek_nonce FROM vault_meta WHERE id = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?
        .ok_or(AppError::VaultNotInitialized)?
    };

    let kek = derive_kek(&master_password, &salt)?;
    let dek = unwrap_dek(&kek, &wrapped_dek, &dek_nonce)?;
    vault.set_unlocked(dek);

    build_status(&db, &vault)
}

#[tauri::command]
pub fn lock_vault(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<VaultStatus> {
    vault.lock();
    build_status(&db, &vault)
}

#[tauri::command]
pub fn change_master_password(
    old_password: String,
    new_password: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if new_password.chars().count() < 6 {
        return Err(AppError::Validation("新主密码长度至少需要 6 位".into()));
    }

    let (salt, wrapped_dek, dek_nonce): (Vec<u8>, Vec<u8>, Vec<u8>) = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT salt, wrapped_dek, dek_nonce FROM vault_meta WHERE id = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?
        .ok_or(AppError::VaultNotInitialized)?
    };

    // 验证旧主密码并解包原有 DEK（无需重加密所有业务表）
    let old_kek = derive_kek(&old_password, &salt)?;
    let dek = unwrap_dek(&old_kek, &wrapped_dek, &dek_nonce)?;

    let new_salt = generate_salt();
    let new_kek = derive_kek(&new_password, &new_salt)?;
    let (new_wrapped_dek, new_dek_nonce) = wrap_dek(&new_kek, &dek)?;
    let now = Utc::now().to_rfc3339();

    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        "UPDATE vault_meta
         SET salt = ?1, wrapped_dek = ?2, dek_nonce = ?3, updated_at = ?4
         WHERE id = 1",
        params![
            new_salt.as_slice(),
            new_wrapped_dek,
            new_dek_nonce.as_slice(),
            now
        ],
    )?;

    vault.set_unlocked(dek);
    Ok(())
}
