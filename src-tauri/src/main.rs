// Typing Reader desktop shell. The app itself is the web page in ../web; this file only
// opens the window, matches the title bar to the page's theme, and adds the macOS menu bar.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod books;

use tauri::window::Color;
use tauri::{Theme, WebviewWindow};

/// Called by the page (platform.js `tellShell`) whenever the theme changes.
#[tauri::command]
fn set_theme(window: WebviewWindow, bg: String, dark: bool) {
    if let Some(color) = parse_hex(&bg) {
        let _ = window.set_background_color(Some(color));
    }
    let _ = window.set_theme(Some(if dark { Theme::Dark } else { Theme::Light }));
}

/// "#rrggbb" -> Color; None for anything else.
fn parse_hex(hex: &str) -> Option<Color> {
    let hex = hex.strip_prefix('#')?;
    if hex.len() != 6 {
        return None;
    }
    let v = u32::from_str_radix(hex, 16).ok()?;
    Some(Color((v >> 16) as u8, (v >> 8) as u8, v as u8, 255))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_theme, ai::set_api_key, ai::has_api_key, ai::ai_explain,
            books::download_book, books::save_book, books::load_book, books::delete_book,
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            mac_menu::install(app)?;
            #[cfg(not(target_os = "macos"))]
            let _ = app; // Windows / Linux: no menu bar; the page handles Ctrl+L / Ctrl+,
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Typing Reader");
}

#[cfg(target_os = "macos")]
mod mac_menu {
    use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
    use tauri::{App, Manager};

    /// Standard Mac menus (so ⌘Q, ⌘V, ⌘W work) plus 书库 ⌘L, 设置 ⌘, 查词 ⌘K and 重新载入 ⌘R.
    pub fn install(app: &mut App) -> tauri::Result<()> {
        let settings = MenuItemBuilder::with_id("settings", "设置…").accelerator("CmdOrCtrl+,").build(app)?;
        let library = MenuItemBuilder::with_id("library", "书库").accelerator("CmdOrCtrl+L").build(app)?;
        let reload = MenuItemBuilder::with_id("reload", "重新载入").accelerator("CmdOrCtrl+R").build(app)?;
        let lookup = MenuItemBuilder::with_id("lookup", "查光标处的词").accelerator("CmdOrCtrl+K").build(app)?;

        let app_menu = SubmenuBuilder::new(app, "Typing Reader")
            .about(None)
            .separator()
            .item(&settings)
            .separator()
            .hide()
            .hide_others()
            .show_all()
            .separator()
            .quit()
            .build()?;
        let edit = SubmenuBuilder::new(app, "编辑")
            .undo()
            .redo()
            .separator()
            .cut()
            .copy()
            .paste()
            .select_all()
            .build()?;
        let view = SubmenuBuilder::new(app, "显示")
            .item(&library)
            .item(&lookup)
            .item(&reload)
            .separator()
            .fullscreen()
            .build()?;
        let window = SubmenuBuilder::new(app, "窗口").minimize().close_window().build()?;

        let menu = MenuBuilder::new(app).items(&[&app_menu, &edit, &view, &window]).build()?;
        app.set_menu(menu)?;

        app.on_menu_event(|app, event| {
            let js = match event.id().as_ref() {
                "library" => "show('library')",
                "settings" => "show('settings')",
                "lookup" => "lookupAtCaret()",
                "reload" => "location.reload()",
                _ => return,
            };
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval(js);
            }
        });
        Ok(())
    }
}
