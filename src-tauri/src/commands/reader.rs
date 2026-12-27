use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::crypto::{decrypt_bytes, VaultState};
use crate::db::DbState;
use crate::error::{AppError, AppResult};

pub const READER_WINDOW_LABEL: &str = "sub-reader";
const TITLE_PAYLOAD_PREFIX: &str = "__KF_SUB_DATA__:";

#[derive(Debug, Default)]
pub struct ReaderState {
    pub last_payload: Arc<Mutex<Option<String>>>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedSubscription {
    pub raw_title: String,
    pub url: String,
    pub member_status: Option<String>,
    pub plan_name: Option<String>,
    pub amount_yuan: Option<f64>,
    pub currency_hint: Option<String>,
    pub billing_cycle: Option<String>,
    pub next_billing_date: Option<String>,
    pub auto_renew: Option<bool>,
    pub matched_snippet: Option<String>,
}

fn normalize_url(raw: &str) -> AppResult<url::Url> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("请输入要打开的会员或账单网址".into()));
    }
    let with_scheme = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    };
    let parsed = url::Url::parse(&with_scheme)
        .map_err(|e| AppError::Validation(format!("网址格式无效: {e}")))?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(AppError::Validation("仅支持 http / https 网址".into()));
    }
    Ok(parsed)
}

#[tauri::command]
pub async fn open_subscription_reader(
    url: String,
    title: Option<String>,
    app: AppHandle,
    reader_state: State<'_, ReaderState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }

    let target_url = normalize_url(&url)?;

    if let Some(existing) = app.get_webview_window(READER_WINDOW_LABEL) {
        let _ = existing.navigate(target_url);
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }

    if let Ok(mut guard) = reader_state.last_payload.lock() {
        *guard = None;
    }

    let win_title = title.unwrap_or_else(|| "钥册读取助手 - 登录并进入会员/账单页".into());
    let payload_slot = Arc::clone(&reader_state.last_payload);
    let app_for_title = app.clone();
    let app_for_event = app.clone();

    let win = WebviewWindowBuilder::new(&app, READER_WINDOW_LABEL, WebviewUrl::External(target_url))
        .title(win_title)
        .inner_size(1020.0, 720.0)
        .center()
        .resizable(true)
        .on_document_title_changed(move |window, new_title| {
            if let Some(encoded) = new_title.strip_prefix(TITLE_PAYLOAD_PREFIX) {
                if let Ok(mut guard) = payload_slot.lock() {
                    *guard = Some(encoded.to_string());
                }
                let _ = app_for_title.emit("reader-extracted", encoded.to_string());
                let _ = window.eval("document.title = '钥册读取助手 - 已完成读取'");
            }
        })
        .build()
        .map_err(|e| AppError::Crypto(format!("打开内置浏览器失败: {e}")))?;

    win.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            let _ = app_for_event.emit("reader-closed", ());
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn close_subscription_reader(app: AppHandle) -> AppResult<()> {
    if let Some(win) = app.get_webview_window(READER_WINDOW_LABEL) {
        let _ = win.close();
    }
    Ok(())
}

#[tauri::command]
pub fn is_subscription_reader_open(app: AppHandle) -> bool {
    app.get_webview_window(READER_WINDOW_LABEL).is_some()
}

#[tauri::command]
pub async fn fill_reader_credentials(
    account_id: String,
    app: AppHandle,
    db: State<'_, DbState>,
    vault: State<'_, VaultState>,
) -> AppResult<()> {
    let win = app
        .get_webview_window(READER_WINDOW_LABEL)
        .ok_or_else(|| AppError::Validation("读取窗口未打开".into()))?;

    let (username, ct, nonce): (String, Vec<u8>, Vec<u8>) = {
        let conn = db.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT username, password_enc, password_nonce FROM accounts WHERE id = ?1",
            params![account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::Validation("关联账号不存在".into()))?
    };

    let password = vault.with_dek(|dek| {
        let raw = decrypt_bytes(dek, &ct, &nonce)?;
        String::from_utf8(raw).map_err(|e| AppError::Crypto(format!("密码解码失败: {e}")))
    })?;

    let user_json = serde_json::to_string(&username).unwrap_or_else(|_| "\"\"".into());
    let pass_json = serde_json::to_string(&password).unwrap_or_else(|_| "\"\"".into());

    let script = format!(
        r#"
        (function() {{
            const userVal = {user_json};
            const passVal = {pass_json};
            function setNativeValue(el, val) {{
                const proto = Object.getPrototypeOf(el);
                const desc = Object.getOwnPropertyDescriptor(proto, 'value')
                    || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
                if (desc && desc.set) desc.set.call(el, val);
                else el.value = val;
                el.dispatchEvent(new Event('input', {{ bubbles: true }}));
                el.dispatchEvent(new Event('change', {{ bubbles: true }}));
            }}
            const isVisible = (el) => {{
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
            }};
            const docs = [document];
            document.querySelectorAll('iframe').forEach((f) => {{
                try {{ if (f.contentDocument) docs.push(f.contentDocument); }} catch {{}}
            }});
            for (const doc of docs) {{
                const userSelectors = [
                    'input[type="email"]',
                    'input[autocomplete="username"]',
                    'input[autocomplete="email"]',
                    'input[name*="user" i]',
                    'input[name*="email" i]',
                    'input[name*="phone" i]',
                    'input[name*="account" i]',
                    'input[placeholder*="邮箱"]',
                    'input[placeholder*="账号"]',
                    'input[placeholder*="手机"]',
                    'input[type="text"]'
                ];
                for (const sel of userSelectors) {{
                    const el = Array.from(doc.querySelectorAll(sel)).find(isVisible);
                    if (el) {{ setNativeValue(el, userVal); break; }}
                }}
                const passEl = Array.from(doc.querySelectorAll('input[type="password"]')).find(isVisible);
                if (passEl) {{ setNativeValue(passEl, passVal); break; }}
            }}
        }})();
        "#
    );

    win.eval(&script)
        .map_err(|e| AppError::Crypto(format!("自动填入失败: {e}")))?;
    Ok(())
}

/// 优先直接请求同源官方 JSON 账单/会员接口（精准、毫秒级、无 DOM/iframe 误判），无专属接口时回退到含 iframe 的文本解析
#[tauri::command]
pub async fn trigger_reader_extract(
    app: AppHandle,
    reader_state: State<'_, ReaderState>,
) -> AppResult<()> {
    let win = app
        .get_webview_window(READER_WINDOW_LABEL)
        .ok_or_else(|| AppError::Validation("读取窗口未打开，请先点击「打开读取」".into()))?;

    if let Ok(mut guard) = reader_state.last_payload.lock() {
        *guard = None;
    }

    let script = r#"
    (async function() {
        const host = window.location.hostname || '';
        const url = window.location.href || '';
        const pad = (n) => String(n).padStart(2, '0');
        const fmtDate = (ms) => {
            if (!ms || ms <= 0) return null;
            const d = new Date(ms);
            if (isNaN(d.getTime())) return null;
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        };
        const emit = (payload) => {
            document.title = '__KF_SUB_DATA__:' + JSON.stringify({
                rawTitle: document.title || '',
                url,
                memberStatus: payload.memberStatus || 'unknown',
                planName: payload.planName ?? null,
                amountYuan: payload.amountYuan ?? null,
                currencyHint: payload.currencyHint ?? 'CNY',
                billingCycle: payload.billingCycle ?? null,
                nextBillingDate: payload.nextBillingDate ?? null,
                autoRenew: payload.autoRenew ?? null,
                matchedSnippet: payload.matchedSnippet ?? null
            });
        };

        // ── 1. 网易云音乐：直接读取同源会员信息 JSON 接口 ──
        if (host.includes('music.163.com')) {
            try {
                const resp = await fetch('https://music.163.com/api/music-vip-membership/client/vip/info', {
                    credentials: 'include'
                });
                if (resp.ok) {
                    const json = await resp.json();
                    const d = json && json.data ? json.data : null;
                    if (d) {
                        const now = Date.now();
                        const redplusExp = d.redplus && d.redplus.expireTime ? d.redplus.expireTime : 0;
                        const assocExp = d.associator && d.associator.expireTime ? d.associator.expireTime : 0;
                        const pkgExp = d.musicPackage && d.musicPackage.expireTime ? d.musicPackage.expireTime : 0;

                        if (redplusExp > now) {
                            emit({ memberStatus: 'active', planName: '黑胶SVIP', nextBillingDate: fmtDate(redplusExp), matchedSnippet: '接口读取：黑胶SVIP 有效至 ' + fmtDate(redplusExp) });
                            return;
                        }
                        if (assocExp > now) {
                            emit({ memberStatus: 'active', planName: '黑胶VIP', nextBillingDate: fmtDate(assocExp), matchedSnippet: '接口读取：黑胶VIP 有效至 ' + fmtDate(assocExp) });
                            return;
                        }
                        if (pkgExp > now) {
                            emit({ memberStatus: 'active', planName: '音乐包', nextBillingDate: fmtDate(pkgExp), matchedSnippet: '接口读取：音乐包 有效至 ' + fmtDate(pkgExp) });
                            return;
                        }

                        const latestExp = Math.max(redplusExp, assocExp, pkgExp);
                        emit({
                            memberStatus: 'inactive',
                            planName: '未开通 / 已过期',
                            nextBillingDate: latestExp > 0 ? fmtDate(latestExp) : null,
                            autoRenew: false,
                            matchedSnippet: latestExp > 0
                                ? ('接口读取：会员已于 ' + fmtDate(latestExp) + ' 过期')
                                : '接口读取：当前未开通网易云会员'
                        });
                        return;
                    }
                }
            } catch (e) {}
        }

        // ── 2. Bilibili：直接读取同源 nav 会员信息 JSON 接口 ──
        if (host.includes('bilibili.com')) {
            try {
                const resp = await fetch('https://api.bilibili.com/x/web-interface/nav', {
                    credentials: 'include'
                });
                if (resp.ok) {
                    const json = await resp.json();
                    const d = json && json.data ? json.data : null;
                    if (d && d.isLogin) {
                        const dueDate = d.vipDueDate ? fmtDate(d.vipDueDate) : null;
                        if (d.vipStatus === 1) {
                            const plan = d.vipType === 2 ? '年度大会员' : '大会员';
                            emit({
                                memberStatus: 'active',
                                planName: plan,
                                nextBillingDate: dueDate,
                                billingCycle: d.vipType === 2 ? 'yearly' : 'monthly',
                                matchedSnippet: '接口读取：' + plan + (dueDate ? ' 有效至 ' + dueDate : '')
                            });
                            return;
                        } else {
                            emit({
                                memberStatus: 'inactive',
                                planName: '未开通 / 已过期',
                                nextBillingDate: dueDate,
                                autoRenew: false,
                                matchedSnippet: dueDate ? ('接口读取：大会员已于 ' + dueDate + ' 过期') : '接口读取：当前未开通大会员'
                            });
                            return;
                        }
                    }
                }
            } catch (e) {}
        }

        // ── 3. ChatGPT：直接读取同源 session & account 套餐 JSON 接口 ──
        if (host.includes('chatgpt.com')) {
            try {
                const sResp = await fetch('/api/auth/session', { credentials: 'include' });
                if (sResp.ok) {
                    const sJson = await sResp.json();
                    const token = sJson && sJson.accessToken;
                    if (token) {
                        const aResp = await fetch('/backend-api/accounts/check/v4-2023-04-27', {
                            headers: { Authorization: 'Bearer ' + token },
                            credentials: 'include'
                        });
                        if (aResp.ok) {
                            const aJson = await aResp.json();
                            const accts = aJson && aJson.accounts ? Object.values(aJson.accounts) : [];
                            const first = accts.find(a => a && a.account && a.account.plan_type && a.account.plan_type !== 'free') || accts[0];
                            if (first && first.account) {
                                const pt = String(first.account.plan_type || 'free').toLowerCase();
                                const ent = first.entitlement || {};
                                const expIso = ent.expires_at ? String(ent.expires_at).slice(0, 10) : null;
                                if (pt === 'free') {
                                    emit({ memberStatus: 'inactive', planName: 'Free', autoRenew: false, matchedSnippet: '接口读取：当前为免费版 (Free)' });
                                    return;
                                }
                                const label = pt.charAt(0).toUpperCase() + pt.slice(1);
                                emit({
                                    memberStatus: 'active',
                                    planName: label,
                                    nextBillingDate: expIso,
                                    matchedSnippet: '接口读取：ChatGPT ' + label + (expIso ? ' 到期/续费 ' + expIso : '')
                                });
                                return;
                            }
                        }
                    }
                }
            } catch (e) {}
        }

        // ── 4. 通用兜底：汇总主页面 + 所有同源 iframe 文本进行解析 ──
        let text = (document.body && document.body.innerText) ? document.body.innerText : '';
        document.querySelectorAll('iframe').forEach((f) => {
            try {
                if (f.contentDocument && f.contentDocument.body) {
                    text += '\n' + (f.contentDocument.body.innerText || '');
                }
            } catch {}
        });

        const monthMap = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,
                           january:1,february:2,march:3,april:4,june:6,july:7,august:8,september:9,october:10,november:11,december:12 };
        function parseDateFromStr(s) {
            let m = s.match(/(20\d{2})\s*[年\-\/\.]\s*(\d{1,2})\s*[月\-\/\.]\s*(\d{1,2})\s*日?/);
            if (m) {
                const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
                if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
            }
            m = s.match(/(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})/i);
            if (m) {
                const mo = monthMap[m[1].toLowerCase()];
                const d = Number(m[2]), y = Number(m[3]);
                if (mo && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
            }
            return null;
        }

        let nextBillingDate = null;
        let matchedSnippet = null;
        const dateAnchor = text.match(/(?:下次续费|自动续费|到期时间|有效期至|将于|扣款日期|会员至|黑胶\s*(?:S?VIP)?\s*至|Next\s+billing|Renews?\s+(?:on|automatically)|Expires?\s+on|Billing\s+date|Valid\s+until)[^\n]{0,40}/ig) || [];
        for (const seg of dateAnchor) {
            const d = parseDateFromStr(seg);
            if (d) { nextBillingDate = d; matchedSnippet = seg.trim().slice(0, 60); break; }
        }

        const inactiveMatch = text.match(/(开通黑胶\s*S?VIP[，,\s]*享[^\n]{0,20}|立即开通会员|开通大会员|您还不是大会员|已过期|已失效|未开通|当前为免费版|Current\s+plan[:：\s]*Free)/i);
        if (inactiveMatch && !nextBillingDate) {
            emit({ memberStatus: 'inactive', planName: '未开通 / 已过期', autoRenew: false, matchedSnippet: inactiveMatch[1].trim() });
            return;
        }

        let planName = null;
        const anchorMatch = text.match(/(?:当前套餐|我的套餐|当前会员|会员类型|Current\s+plan|Your\s+plan)[:：\s]*([^\n]{1,32})/i);
        if (anchorMatch) {
            const m = anchorMatch[1].match(/(黑胶\s*SVIP|黑胶\s*VIP|音乐包|年度大会员|超级会员|大会员|ChatGPT\s*(?:Plus|Pro|Team|Enterprise)|Plus|Pro|Max|Team|Ultra|Advanced|Business|Standard|Basic|Hobby|Free)/i);
            if (m) planName = m[1].trim();
        }

        const today = new Date();
        const todayStr = `${today.getFullYear()}-${pad(today.getMonth()+1)}-${pad(today.getDate())}`;
        const memberStatus = nextBillingDate ? (nextBillingDate < todayStr ? 'inactive' : 'active') : 'unknown';

        emit({ memberStatus, planName, nextBillingDate, matchedSnippet });
    })();
    "#;

    win.eval(script)
        .map_err(|e| AppError::Crypto(format!("读取页面失败: {e}")))?;
    Ok(())
}
