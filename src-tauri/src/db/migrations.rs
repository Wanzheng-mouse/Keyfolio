use rusqlite::Connection;

use crate::error::AppResult;

pub fn run(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS vault_meta (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            salt BLOB NOT NULL,
            wrapped_dek BLOB NOT NULL,
            dek_nonce BLOB NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS accounts (
            id TEXT PRIMARY KEY,
            service_name TEXT NOT NULL,
            icon_key TEXT NOT NULL DEFAULT 'default',
            login_url TEXT NOT NULL DEFAULT '',
            username TEXT NOT NULL,
            password_enc BLOB NOT NULL,
            password_nonce BLOB NOT NULL,
            has_2fa INTEGER NOT NULL DEFAULT 0,
            notes_enc BLOB,
            notes_nonce BLOB,
            category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
            is_favorite INTEGER NOT NULL DEFAULT 0,
            last_used_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS subscriptions (
            id TEXT PRIMARY KEY,
            account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
            name TEXT NOT NULL,
            plan_name TEXT NOT NULL DEFAULT '',
            icon_key TEXT NOT NULL DEFAULT 'default',
            amount_cents INTEGER NOT NULL DEFAULT 0,
            billing_cycle TEXT NOT NULL DEFAULT 'monthly',
            next_billing_date TEXT NOT NULL,
            auto_renew INTEGER NOT NULL DEFAULT 1,
            remind_days_before INTEGER NOT NULL DEFAULT 3,
            status TEXT NOT NULL DEFAULT 'active',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS payment_records (
            id TEXT PRIMARY KEY,
            subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
            amount_cents INTEGER NOT NULL,
            paid_date TEXT NOT NULL,
            billing_month TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            subscription_id TEXT REFERENCES subscriptions(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            trigger_date TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        "#,
    )?;

    // 预置分类标签（与原型图保持一致）
    let default_categories = [
        ("cat-office", "办公", 1),
        ("cat-dev", "开发", 2),
        ("cat-ai", "AI 订阅", 3),
        ("cat-work", "工作", 4),
        ("cat-note", "笔记", 5),
        ("cat-design", "设计", 6),
        ("cat-fun", "娱乐", 7),
    ];
    for (id, name, sort_order) in default_categories {
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES (?1, ?2, ?3)",
            rusqlite::params![id, name, sort_order],
        )?;
    }

    // 预置默认应用设置（CNY 单币种，月度预算 ¥600）
    let default_settings = [
        ("nickname", "林舟"),
        ("monthly_budget_cents", "60000"),
        ("auto_lock_minutes", "15"),
        ("clipboard_clear_seconds", "30"),
        ("currency", "CNY"),
    ];
    for (key, value) in default_settings {
        conn.execute(
            "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?1, ?2)",
            rusqlite::params![key, value],
        )?;
    }

    Ok(())
}
