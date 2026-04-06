mod browser;
mod files;
mod pty;
mod sessions;

use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let pty_manager = Arc::new(pty::PtyManager::new());

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(pty_manager)
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app_data_dir");
            std::fs::create_dir_all(&app_data_dir).ok();
            let registry_path = sessions::registry::ensure_registry_path(&app_data_dir);
            let registry = sessions::RegistryState::load(registry_path)
                .expect("failed to load session registry");
            app.manage(registry);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            pty::pty_create,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            browser::browser_create,
            browser::browser_navigate,
            browser::browser_go_back,
            browser::browser_go_forward,
            browser::browser_reload,
            browser::browser_set_bounds,
            browser::browser_close,
            browser::browser_bring_to_front,
            browser::browser_show,
            browser::browser_hide,
            browser::browser_set_zoom,
            browser::browser_list,
            browser::browser_cleanup_orphans,
            sessions::sessions_list,
            sessions::sessions_create,
            sessions::sessions_load,
            sessions::sessions_import,
            sessions::sessions_delete,
            sessions::sessions_update_meta,
            sessions::sessions_save_canvas,
            sessions::sessions_save_tile,
            sessions::sessions_delete_tile,
            sessions::sessions_save_bookmark,
            sessions::sessions_delete_bookmark,
            files::files_read,
            files::files_write,
            files::files_list,
            files::files_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
