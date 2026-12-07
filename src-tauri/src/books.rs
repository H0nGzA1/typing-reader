// Books you add from the catalog: the text is downloaded from Project Gutenberg here (the
// page can't, Gutenberg sends no CORS headers), parsed by the page (web/gutenberg.js) and
// saved back as JSON in the app's data folder, one file per book.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use tauri::{AppHandle, Manager};

/// gutenberg.org itself refuses some networks (it answered 503 through a proxy we tested), so
/// the PGLAF mirrors come first.
const MIRRORS: [&str; 3] = [
    "https://gutenberg.pglaf.org/cache/epub/{id}/pg{id}.txt",
    "https://aleph.pglaf.org/cache/epub/{id}/pg{id}.txt",
    "https://www.gutenberg.org/cache/epub/{id}/pg{id}.txt",
];

/// The plain text of Gutenberg book `id`, from the first mirror that has it.
#[tauri::command]
pub async fn download_book(id: u32) -> Result<String, String> {
    let urls: Vec<String> = MIRRORS.iter().map(|m| m.replace("{id}", &id.to_string())).collect();
    fetch_first(&urls).await
}

async fn fetch_first(urls: &[String]) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .user_agent("typing-reader (personal reading app)")
        .build()
        .map_err(|e| e.to_string())?;
    let mut last = String::from("没有可用的下载地址");
    for url in urls {
        match client.get(url).send().await {
            Ok(r) if r.status().is_success() => {
                let bytes = r.bytes().await.map_err(|e| e.to_string())?;
                let text = String::from_utf8_lossy(&bytes).into_owned();
                if text.contains("*** START OF") {
                    return Ok(text);
                }
                last = format!("{url} 返回的不是 Gutenberg 的书");
            }
            Ok(r) => last = format!("{url}：{}", r.status()),
            Err(e) => last = format!("{url}：{e}"),
        }
    }
    Err(format!("下载失败（{last}）"))
}

fn books_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("books");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// The file for a book id; ids are like "pg1661", anything else is refused (no paths).
fn book_file(dir: &Path, id: &str) -> Result<PathBuf, String> {
    let ok = !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if ok { Ok(dir.join(format!("{id}.json"))) } else { Err(format!("无效的书号：{id}")) }
}

#[tauri::command]
pub fn save_book(app: AppHandle, id: String, data: String) -> Result<(), String> {
    fs::write(book_file(&books_dir(&app)?, &id)?, data).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_book(app: AppHandle, id: String) -> Result<String, String> {
    fs::read_to_string(book_file(&books_dir(&app)?, &id)?).map_err(|e| format!("读取失败：{e}"))
}

#[tauri::command]
pub fn delete_book(app: AppHandle, id: String) -> Result<(), String> {
    let path = book_file(&books_dir(&app)?, &id)?;
    if path.exists() { fs::remove_file(path).map_err(|e| e.to_string()) } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::{book_file, fetch_first};
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::path::Path;
    use std::thread;

    #[test]
    fn book_ids_cannot_escape_the_folder() {
        let dir = Path::new("/books");
        assert_eq!(book_file(dir, "pg1661").unwrap(), Path::new("/books/pg1661.json"));
        for bad in ["../keys", "a/b", "", "pg1661.json", "..", "x\\y"] {
            assert!(book_file(dir, bad).is_err(), "{bad} should be refused");
        }
    }

    /// Serves `count` requests: the first answers 503, the rest answer `body`.
    fn serve(count: usize, body: &'static str) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        thread::spawn(move || {
            for i in 0..count {
                let (mut s, _) = listener.accept().unwrap();
                let mut buf = [0u8; 4096];
                let _ = s.read(&mut buf);
                let reply = if i == 0 {
                    "HTTP/1.1 503 Service Unavailable\r\ncontent-length: 0\r\n\r\n".to_string()
                } else {
                    format!("HTTP/1.1 200 OK\r\ncontent-length: {}\r\n\r\n{body}", body.len())
                };
                s.write_all(reply.as_bytes()).unwrap();
            }
        });
        url
    }

    #[test]
    fn falls_back_to_the_next_mirror() {
        let url = serve(2, "Title: X\n*** START OF THE BOOK ***\ntext");
        let urls = vec![format!("{url}/first"), format!("{url}/second")];
        let text = tauri::async_runtime::block_on(fetch_first(&urls)).unwrap();
        assert!(text.contains("*** START OF"));
    }

    #[test]
    fn a_page_that_is_not_a_book_is_an_error() {
        let url = serve(2, "<html>blocked</html>");
        let urls = vec![format!("{url}/a"), format!("{url}/b")];
        let err = tauri::async_runtime::block_on(fetch_first(&urls)).unwrap_err();
        assert!(err.contains("不是 Gutenberg"), "{err}");
    }
}
