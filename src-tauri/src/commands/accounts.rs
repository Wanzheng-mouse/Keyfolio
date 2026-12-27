use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use tauri_plugin_clipboard_manager::ClipboardExt;
use uuid::Uuid;

use crate::crypto::{decrypt_bytes, encrypt_bytes, VaultState};
use crate::db::DbState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryItem {
    pub id: String,
    pub name: String,
    pub sort_order: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedSubscriptionSummary {
    pub id: String,
    pub name: String,
    pub plan_name: String,
    pub icon_key: String,
    pub amount_cents: i64,
    pub billing_cycle: String,
    pub next_billing_date: String,
    pub status: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountItem {
    pub id: String,
    pub service_name: String,
    pub alias: String,
    pub icon_key: String,
    pub login_url: String,
    pub username: String,
    pub login_method: String,
    pub linked_account_id: Option<String>,
    pub linked_account_name: Option<String>,
    pub linked_account_alias: Option<String>,
    pub linked_account_username: Option<String>,
    pub linked_account_icon_key: Option<String>,
    pub has_2fa: bool,
    pub has_notes: bool,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub is_favorite: bool,
    pub last_used_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub linked_subscription: Option<LinkedSubscriptionSummary>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateAccountInput {
    pub service_name: String,
    pub alias: Option<String>,
    pub icon_key: Option<String>,
    pub login_url: Option<String>,
    pub username: String,
    pub login_method: Option<String>,
    pub linked_account_id: Option<String>,
    pub password: String,
    pub has_2fa: Option<bool>,
    pub notes: Option<String>,
    pub category_id: Option<String>,
    pub is_favorite: Option<bool>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountInput {
    pub id: String,
    pub service_name: String,
    pub alias: Option<String>,
    pub icon_key: Option<String>,
    pub login_url: Option<String>,
    pub username: String,
    pub login_method: Option<String>,
    pub linked_account_id: Option<String>,
    /// 为 None 或空字符串时不修改原密码
    pub password: Option<String>,
    pub has_2fa: bool,
    /// Some(text) 更新备注，Some("") 清空备注，None 不修改
    pub notes: Option<String>,
    pub category_id: Option<String>,
    pub is_favorite: bool,
}

#[tauri::command]
pub fn list_categories(db: State<'_, DbState>) -> AppResult<Vec<CategoryItem>> {
    let conn = db.conn.lock().expect("db mutex poisoned");
    let mut stmt = conn.prepare(
        "SELECT id, name, sort_order FROM categories ORDER BY sort_order ASC, name ASC",
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok(CategoryItem {
                id: row.get(0)?,
                name: row.get(1)?,
                sort_order: row.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

#[tauri::command]
pub fn create_category(
    name: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<CategoryItem> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("分类名称不能为空".into()));
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    let max_order: i64 = conn
        .query_row("SELECT COALESCE(MAX(sort_order), 0) FROM categories", [], |r| r.get(0))
        .unwrap_or(0);
    let id = format!("cat-{}", Uuid::new_v4().simple());
    conn.execute(
        "INSERT INTO categories (id, name, sort_order) VALUES (?1, ?2, ?3)",
        params![id, trimmed, max_order + 1],
    )?;
    Ok(CategoryItem {
        id,
        name: trimmed.to_string(),
        sort_order: max_order + 1,
    })
}

#[tauri::command]
pub fn delete_category(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute("DELETE FROM categories WHERE id = ?1", params![id])?;
    Ok(())
}

#[tauri::command]
pub fn list_accounts(
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<Vec<AccountItem>> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }

    let conn = db.conn.lock().expect("db mutex poisoned");
    let mut stmt = conn.prepare(
        r#"
        SELECT
            a.id,
            a.service_name,
            a.alias,
            a.icon_key,
            a.login_url,
            a.username,
            a.login_method,
            a.linked_account_id,
            pa.service_name AS parent_name,
            pa.alias AS parent_alias,
            pa.username AS parent_username,
            pa.icon_key AS parent_icon_key,
            a.has_2fa,
            CASE WHEN a.notes_enc IS NOT NULL AND length(a.notes_enc) > 0 THEN 1 ELSE 0 END AS has_notes,
            a.category_id,
            c.name AS category_name,
            a.is_favorite,
            a.last_used_at,
            a.created_at,
            a.updated_at,
            s.id,
            s.name,
            s.plan_name,
            s.icon_key,
            s.amount_cents,
            s.billing_cycle,
            s.next_billing_date,
            s.status
        FROM accounts a
        LEFT JOIN accounts pa ON pa.id = a.linked_account_id
        LEFT JOIN categories c ON c.id = a.category_id
        LEFT JOIN subscriptions s ON s.id = (
            SELECT s2.id
            FROM subscriptions s2
            WHERE s2.account_id = a.id
            ORDER BY CASE s2.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
                     s2.next_billing_date ASC
            LIMIT 1
        )
        ORDER BY a.is_favorite DESC, a.updated_at DESC
        "#,
    )?;

    let items = stmt
        .query_map([], |row| {
            let sub_id: Option<String> = row.get(20)?;
            let linked_subscription = match sub_id {
                Some(id) => Some(LinkedSubscriptionSummary {
                    id,
                    name: row.get(21)?,
                    plan_name: row.get(22)?,
                    icon_key: row.get(23)?,
                    amount_cents: row.get(24)?,
                    billing_cycle: row.get(25)?,
                    next_billing_date: row.get(26)?,
                    status: row.get(27)?,
                }),
                None => None,
            };

            Ok(AccountItem {
                id: row.get(0)?,
                service_name: row.get(1)?,
                alias: row.get(2)?,
                icon_key: row.get(3)?,
                login_url: row.get(4)?,
                username: row.get(5)?,
                login_method: row.get(6)?,
                linked_account_id: row.get(7)?,
                linked_account_name: row.get(8)?,
                linked_account_alias: row.get(9)?,
                linked_account_username: row.get(10)?,
                linked_account_icon_key: row.get(11)?,
                has_2fa: row.get::<_, i64>(12)? != 0,
                has_notes: row.get::<_, i64>(13)? != 0,
                category_id: row.get(14)?,
                category_name: row.get(15)?,
                is_favorite: row.get::<_, i64>(16)? != 0,
                last_used_at: row.get(17)?,
                created_at: row.get(18)?,
                updated_at: row.get(19)?,
                linked_subscription,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(items)
}

#[tauri::command]
pub fn create_account(
    input: CreateAccountInput,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    let service_name = input.service_name.trim().to_string();
    let username = input.username.trim().to_string();
    let login_method = if input.login_method.as_deref() == Some("linked") {
        "linked"
    } else {
        "password"
    };
    let linked_account_id = if login_method == "linked" {
        input.linked_account_id.filter(|s| !s.trim().is_empty())
    } else {
        None
    };

    if service_name.is_empty() {
        return Err(AppError::Validation("服务名称不能为空".into()));
    }
    if login_method == "password" && username.is_empty() {
        return Err(AppError::Validation("登录账号不能为空".into()));
    }
    if login_method == "linked" && linked_account_id.is_none() {
        return Err(AppError::Validation("请选择要关联的第三方账号".into()));
    }

    let (pw_enc, pw_nonce, notes_enc, notes_nonce) = vault.with_dek(|dek| {
        let (pw_enc, pw_nonce) = encrypt_bytes(dek, input.password.as_bytes())?;
        let (notes_enc, notes_nonce) = match input.notes.as_deref().map(str::trim) {
            Some(n) if !n.is_empty() => {
                let (ct, nc) = encrypt_bytes(dek, n.as_bytes())?;
                (Some(ct), Some(nc.to_vec()))
            }
            _ => (None, None),
        };
        Ok((pw_enc, pw_nonce, notes_enc, notes_nonce))
    })?;

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let alias = input.alias.unwrap_or_default().trim().to_string();
    let icon_key = input
        .icon_key
        .unwrap_or_else(|| "default".into())
        .trim()
        .to_string();
    let login_url = input.login_url.unwrap_or_default().trim().to_string();

    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        r#"
        INSERT INTO accounts (
            id, service_name, alias, icon_key, login_url, username,
            login_method, linked_account_id,
            password_enc, password_nonce, has_2fa, notes_enc, notes_nonce,
            category_id, is_favorite, last_used_at, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, NULL, ?16, ?17)
        "#,
        params![
            id,
            service_name,
            alias,
            if icon_key.is_empty() { "default" } else { &icon_key },
            login_url,
            username,
            login_method,
            linked_account_id,
            pw_enc,
            pw_nonce.as_slice(),
            if input.has_2fa.unwrap_or(false) { 1 } else { 0 },
            notes_enc,
            notes_nonce,
            input.category_id,
            if input.is_favorite.unwrap_or(false) { 1 } else { 0 },
            now,
            now
        ],
    )?;

    Ok(id)
}

#[tauri::command]
pub fn update_account(
    input: UpdateAccountInput,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    let service_name = input.service_name.trim().to_string();
    let username = input.username.trim().to_string();
    let login_method = if input.login_method.as_deref() == Some("linked") {
        "linked"
    } else {
        "password"
    };
    let linked_account_id = if login_method == "linked" {
        input
            .linked_account_id
            .filter(|s| !s.trim().is_empty() && s != &input.id)
    } else {
        None
    };

    if service_name.is_empty() {
        return Err(AppError::Validation("服务名称不能为空".into()));
    }
    if login_method == "password" && username.is_empty() {
        return Err(AppError::Validation("登录账号不能为空".into()));
    }
    if login_method == "linked" && linked_account_id.is_none() {
        return Err(AppError::Validation("请选择要关联的第三方账号".into()));
    }

    let now = Utc::now().to_rfc3339();
    let alias = input.alias.unwrap_or_default().trim().to_string();
    let icon_key = input
        .icon_key
        .unwrap_or_else(|| "default".into())
        .trim()
        .to_string();
    let login_url = input.login_url.unwrap_or_default().trim().to_string();

    let new_pw = match input.password.as_deref() {
        Some(p) if !p.is_empty() => Some(vault.with_dek(|dek| encrypt_bytes(dek, p.as_bytes()))?),
        _ => None,
    };

    let new_notes = match input.notes.as_deref() {
        Some(n) => {
            let trimmed = n.trim();
            if trimmed.is_empty() {
                Some((None, None))
            } else {
                let (ct, nc) = vault.with_dek(|dek| encrypt_bytes(dek, trimmed.as_bytes()))?;
                Some((Some(ct), Some(nc.to_vec())))
            }
        }
        None => None,
    };

    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        r#"
        UPDATE accounts
        SET service_name = ?1,
            alias = ?2,
            icon_key = ?3,
            login_url = ?4,
            username = ?5,
            login_method = ?6,
            linked_account_id = ?7,
            has_2fa = ?8,
            category_id = ?9,
            is_favorite = ?10,
            updated_at = ?11
        WHERE id = ?12
        "#,
        params![
            service_name,
            alias,
            if icon_key.is_empty() { "default" } else { &icon_key },
            login_url,
            username,
            login_method,
            linked_account_id,
            if input.has_2fa { 1 } else { 0 },
            input.category_id,
            if input.is_favorite { 1 } else { 0 },
            now,
            input.id
        ],
    )?;

    if let Some((ct, nc)) = new_pw {
        conn.execute(
            "UPDATE accounts SET password_enc = ?1, password_nonce = ?2 WHERE id = ?3",
            params![ct, nc.as_slice(), input.id],
        )?;
    }

    if let Some((ct, nc)) = new_notes {
        conn.execute(
            "UPDATE accounts SET notes_enc = ?1, notes_nonce = ?2 WHERE id = ?3",
            params![ct, nc, input.id],
        )?;
    }

    Ok(())
}

#[tauri::command]
pub fn delete_account(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute("DELETE FROM accounts WHERE id = ?1", params![id])?;
    Ok(())
}

#[tauri::command]
pub fn toggle_account_favorite(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<bool> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    let current: i64 = conn
        .query_row(
            "SELECT is_favorite FROM accounts WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::Validation("账号不存在".into()))?;
    let next = if current == 0 { 1 } else { 0 };
    conn.execute(
        "UPDATE accounts SET is_favorite = ?1, updated_at = ?2 WHERE id = ?3",
        params![next, Utc::now().to_rfc3339(), id],
    )?;
    Ok(next == 1)
}

#[tauri::command]
pub fn touch_account_used(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let conn = db.conn.lock().expect("db mutex poisoned");
    conn.execute(
        "UPDATE accounts SET last_used_at = ?1 WHERE id = ?2",
        params![Utc::now().to_rfc3339(), id],
    )?;
    Ok(())
}

/// 若账号为关联登录（如通过 QQ/微信 登录），自动追溯到主账号解密其密码
fn decrypt_account_password(id: &str, db: &DbState, vault: &VaultState) -> AppResult<String> {
    let (ct, nonce): (Vec<u8>, Vec<u8>) = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        let mut target_id = id.to_string();
        for _ in 0..3 {
            let row: Option<(String, Option<String>)> = conn
                .query_row(
                    "SELECT login_method, linked_account_id FROM accounts WHERE id = ?1",
                    params![target_id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()?;
            match row {
                Some((method, Some(parent))) if method == "linked" && !parent.is_empty() => {
                    target_id = parent;
                }
                _ => break,
            }
        }
        conn.query_row(
            "SELECT password_enc, password_nonce FROM accounts WHERE id = ?1",
            params![target_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::Validation("账号不存在".into()))?
    };

    vault.with_dek(|dek| {
        let raw = decrypt_bytes(dek, &ct, &nonce)?;
        String::from_utf8(raw).map_err(|e| AppError::Crypto(format!("密码解码失败: {e}")))
    })
}

#[tauri::command]
pub fn reveal_account_password(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    decrypt_account_password(&id, &db, &vault)
}

#[tauri::command]
pub fn reveal_account_notes(
    id: String,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<String> {
    let (ct, nonce): (Option<Vec<u8>>, Option<Vec<u8>>) = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT notes_enc, notes_nonce FROM accounts WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::Validation("账号不存在".into()))?
    };

    match (ct, nonce) {
        (Some(c), Some(n)) if !c.is_empty() => vault.with_dek(|dek| {
            let raw = decrypt_bytes(dek, &c, &n)?;
            String::from_utf8(raw).map_err(|e| AppError::Crypto(format!("备注解码失败: {e}")))
        }),
        _ => Ok(String::new()),
    }
}

#[tauri::command]
pub fn copy_account_password(
    id: String,
    app: tauri::AppHandle,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<u64> {
    let secret = decrypt_account_password(&id, &db, &vault)?;
    app.clipboard()
        .write_text(secret.clone())
        .map_err(|e| AppError::Crypto(format!("写入剪贴板失败: {e}")))?;

    let clear_secs: u64 = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT value FROM app_settings WHERE key = 'clipboard_clear_seconds'",
            [],
            |r| r.get::<_, String>(0),
        )
        .optional()?
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(30)
    };

    if clear_secs > 0 {
        let app_handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(clear_secs));
            if let Ok(current) = app_handle.clipboard().read_text() {
                if current == secret {
                    let _ = app_handle.clipboard().clear();
                }
            }
        });
    }

    Ok(clear_secs)
}
