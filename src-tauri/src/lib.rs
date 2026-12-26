use tauri::Manager;

pub mod commands;
pub mod crypto;
pub mod db;
pub mod error;

use crypto::VaultState;
use db::DbState;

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

            app.manage(db_state);
            app.manage(vault_state);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault::get_vault_status,
            commands::vault::setup_vault,
            commands::vault::unlock_vault,
            commands::vault::lock_vault,
            commands::vault::change_master_password,
        ])
        .run(tauri::generate_context!())
        .expect("error while running keyfolio application");
}
