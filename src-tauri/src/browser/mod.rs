use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl};

#[derive(Serialize, Deserialize, Clone)]
pub struct CreateWebviewOptions {
    pub label: String,
    pub url: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct WebviewBounds {
    pub label: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Serialize, Clone)]
struct NavigationEvent {
    label: String,
    url: String,
}

#[tauri::command]
pub async fn browser_create(app: AppHandle, options: CreateWebviewOptions) -> Result<(), String> {
    // If a webview with this label already exists, do nothing (idempotent).
    if app.get_webview(&options.label).is_some() {
        return Ok(());
    }

    // In Tauri v2 with unstable, try get_window first, then fall back to
    // getting the window from the webview_window
    let window = app.get_window("main").or_else(|| {
        // If get_window doesn't work, try to get via webview_windows
        app.webview_windows()
            .into_values()
            .next()
            .map(|ww| ww.as_ref().window().clone())
    });

    let window = window.ok_or_else(|| {
        format!(
            "No window found. Available webview_windows: {:?}",
            app.webview_windows().keys().collect::<Vec<_>>()
        )
    })?;

    let label_for_nav = options.label.clone();
    let app_for_nav = app.clone();

    let parsed_url: url::Url = options
        .url
        .parse()
        .map_err(|e: url::ParseError| format!("invalid url `{}`: {}", options.url, e))?;

    let builder = tauri::webview::WebviewBuilder::new(
        &options.label,
        WebviewUrl::External(parsed_url),
    )
    .on_navigation(move |url| {
        let _ = app_for_nav.emit(
            "browser-navigated",
            NavigationEvent {
                label: label_for_nav.clone(),
                url: url.to_string(),
            },
        );
        true
    });

    window
        .add_child(
            builder,
            tauri::LogicalPosition::new(options.x, options.y),
            tauri::LogicalSize::new(options.width.max(1.0), options.height.max(1.0)),
        )
        .map_err(|e| format!("add_child failed: {}", e))?;

    Ok(())
}

#[tauri::command]
pub fn browser_navigate(app: AppHandle, label: String, url: String) -> Result<(), String> {
    let webview = app.get_webview(&label).ok_or("Webview not found")?;
    webview
        .navigate(url.parse().map_err(|e: url::ParseError| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn browser_go_back(app: AppHandle, label: String) -> Result<(), String> {
    let webview = app.get_webview(&label).ok_or("Webview not found")?;
    webview.eval("window.history.back()").map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn browser_go_forward(app: AppHandle, label: String) -> Result<(), String> {
    let webview = app.get_webview(&label).ok_or("Webview not found")?;
    webview.eval("window.history.forward()").map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn browser_reload(app: AppHandle, label: String) -> Result<(), String> {
    let webview = app.get_webview(&label).ok_or("Webview not found")?;
    webview.eval("window.location.reload()").map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn browser_set_bounds(app: AppHandle, options: WebviewBounds) -> Result<(), String> {
    let webview = app.get_webview(&options.label).ok_or("Webview not found")?;
    webview
        .set_position(tauri::LogicalPosition::new(options.x, options.y))
        .map_err(|e| e.to_string())?;
    webview
        .set_size(tauri::LogicalSize::new(options.width, options.height))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn browser_close(app: AppHandle, label: String) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn browser_show(app: AppHandle, label: String) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label) {
        webview.show().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn browser_hide(app: AppHandle, label: String) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label) {
        webview.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn browser_bring_to_front(app: AppHandle, label: String) -> Result<(), String> {
    let webview = app.get_webview(&label).ok_or("Webview not found")?;
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::UI::WindowsAndMessaging::*;
        webview
            .with_webview(|wv| unsafe {
                let controller = wv.controller();
                let mut parent_hwnd = windows::Win32::Foundation::HWND::default();
                let _ = controller.ParentWindow(&mut parent_hwnd);
                if !parent_hwnd.is_invalid() {
                    let _ = SetWindowPos(
                        parent_hwnd,
                        Some(HWND_TOP),
                        0,
                        0,
                        0,
                        0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                    );
                }
            })
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = webview.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn browser_set_zoom(app: AppHandle, label: String, zoom: f64) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&label) {
        webview.set_zoom(zoom).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn browser_list(app: AppHandle) -> Result<Vec<String>, String> {
    Ok(app.webviews().keys().cloned().collect())
}

/// Closes every child webview whose label starts with `browser-`. Useful to
/// clear orphans from previous dev sessions on app startup.
#[tauri::command]
pub fn browser_cleanup_orphans(app: AppHandle) -> Result<Vec<String>, String> {
    let labels: Vec<String> = app
        .webviews()
        .keys()
        .filter(|k| k.starts_with("browser-"))
        .cloned()
        .collect();
    let mut closed = Vec::new();
    for label in labels {
        if let Some(webview) = app.get_webview(&label) {
            if webview.close().is_ok() {
                closed.push(label);
            }
        }
    }
    Ok(closed)
}
