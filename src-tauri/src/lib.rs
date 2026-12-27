use tauri::Manager;

pub mod commands;
pub mod crypto;
pub mod db;
pub mod error;

use crypto::VaultState;
use db::DbState;
use commands::reader::ReaderState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let db_path = app_data_dir.join("keyfolio.db");

            let db_state = DbState::init(db_path).expect("failed to initialize SQLite database");
            let vault_state = VaultState::default();
            let reader_state = ReaderState::default();

            app.manage(db_state);
            app.manage(vault_state);
            app.manage(reader_state);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault::get_vault_status,
            commands::vault::setup_vault,
            commands::vault::unlock_vault,
            commands::vault::lock_vault,
            commands::vault::change_master_password,
            commands::accounts::list_categories,
            commands::accounts::create_category,
            commands::accounts::delete_category,
            commands::accounts::list_accounts,
            commands::accounts::create_account,
            commands::accounts::update_account,
            commands::accounts::delete_account,
            commands::accounts::toggle_account_favorite,
            commands::accounts::touch_account_used,
            commands::accounts::reveal_account_password,
            commands::accounts::reveal_account_notes,
            commands::accounts::copy_account_password,
            commands::subscriptions::get_subscription_summary,
            commands::subscriptions::list_subscriptions,
            commands::subscriptions::create_subscription,
            commands::subscriptions::update_subscription,
            commands::subscriptions::delete_subscription,
            commands::subscriptions::confirm_subscription_renewed,
            commands::reader::open_subscription_reader,
            commands::reader::close_subscription_reader,
            commands::reader::is_subscription_reader_open,
            commands::reader::fill_reader_credentials,
            commands::reader::trigger_reader_extract,
            commands::local_apps::scan_installed_apps,
            commands::local_apps::launch_local_app,
            commands::analytics::get_dashboard_data,
            commands::analytics::get_analytics_data,
            commands::analytics::list_notifications,
            commands::analytics::mark_notification_read,
            commands::analytics::mark_all_notifications_read,
            commands::analytics::check_renewal_notifications,
            commands::settings::update_app_settings,
            commands::settings::export_encrypted_backup,
            commands::settings::import_encrypted_backup,
            commands::settings::import_accounts_csv,
            commands::settings::open_data_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running keyfolio application");
}
