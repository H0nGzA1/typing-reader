// AI explanations for word lookup. The API keys live in the app's config folder (keys.json,
// readable only by this user), never in the web page's storage, and the HTTP requests go out
// from here so no browser cross-origin rules apply. Two request formats cover most providers:
// Anthropic's Messages API and the OpenAI-compatible chat completions API.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

fn keys_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("keys.json"))
}

fn read_keys(app: &AppHandle) -> HashMap<String, String> {
    keys_path(app)
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

/// Saves (or, with an empty key, removes) the key for one AI service.
#[tauri::command]
pub fn set_api_key(app: AppHandle, id: String, key: String) -> Result<(), String> {
    let mut keys = read_keys(&app);
    if key.is_empty() {
        keys.remove(&id);
    } else {
        keys.insert(id, key);
    }
    let path = keys_path(&app)?;
    let text = serde_json::to_string_pretty(&keys).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn has_api_key(app: AppHandle, id: String) -> bool {
    read_keys(&app).get(&id).is_some_and(|k| !k.is_empty())
}

/// One short explanation. `format` is "anthropic" or "openai"; returns the reply text.
#[tauri::command]
pub async fn ai_explain(
    app: AppHandle,
    format: String,
    base_url: String,
    model: String,
    key_id: String,
    system: String,
    user: String,
) -> Result<String, String> {
    let key = read_keys(&app).get(&key_id).cloned().unwrap_or_default();
    explain(&format, &base_url, &model, &key, &system, &user).await
}

/// The request and the reply parsing, apart from key storage so tests can run it.
async fn explain(format: &str, base_url: &str, model: &str, key: &str, system: &str, user: &str) -> Result<String, String> {
    if base_url.is_empty() || model.is_empty() {
        return Err("请先在 设置 → 查词 里填好接口地址和模型".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| e.to_string())?;

    let request = if format == "anthropic" {
        if key.is_empty() {
            return Err("还没有填 API key：设置 → 查词 → API key".into());
        }
        client
            .post(format!("{base_url}/v1/messages"))
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .json(&json!({
                "model": model,
                "max_tokens": 4000,
                "system": system,
                "messages": [{ "role": "user", "content": user }],
                "output_config": { "effort": "low" }, // a short explanation needs little thinking
            }))
    } else {
        let req = client.post(format!("{base_url}/chat/completions")).json(&json!({
            "model": model,
            "max_tokens": 600,
            "messages": [
                { "role": "system", "content": system },
                { "role": "user", "content": user },
            ],
        }));
        if key.is_empty() { req } else { req.bearer_auth(key) }
    };

    let response = request.send().await.map_err(|e| format!("连接失败：{e}"))?;
    let status = response.status();
    let body: Value = response.json().await.map_err(|e| format!("返回内容无法解析（{status}）：{e}"))?;
    if !status.is_success() {
        let message = body["error"]["message"].as_str().unwrap_or("未知错误");
        return Err(format!("{status}：{message}"));
    }

    let text = if format == "anthropic" {
        if body["stop_reason"] == "refusal" {
            return Err("模型拒绝回答这一句，可以换一个模型试试".into());
        }
        body["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|b| b["type"] == "text")
            .filter_map(|b| b["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n")
    } else {
        body["choices"][0]["message"]["content"].as_str().unwrap_or_default().to_string()
    };
    if text.trim().is_empty() {
        return Err("模型没有返回内容".into());
    }
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::explain;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;

    /// A one-shot HTTP server: returns the raw request it got, answers with `body`.
    fn serve(status: &str, body: &'static str) -> (String, thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let status = status.to_string();
        let handle = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = vec![0u8; 65536];
            let mut request = String::new();
            loop {
                let n = stream.read(&mut buf).unwrap();
                request.push_str(&String::from_utf8_lossy(&buf[..n]));
                let head_end = request.find("\r\n\r\n");
                let length = request
                    .lines()
                    .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length: ").map(|v| v.trim().parse::<usize>().unwrap()))
                    .unwrap_or(0);
                if let Some(end) = head_end {
                    if request.len() >= end + 4 + length { break; }
                }
            }
            let reply = format!("HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\n\r\n{body}", body.len());
            stream.write_all(reply.as_bytes()).unwrap();
            request
        });
        (url, handle)
    }

    #[test]
    fn anthropic_request_and_reply() {
        let (url, server) = serve("200 OK", r#"{"content":[{"type":"thinking","thinking":""},{"type":"text","text":"释义：容易受伤的"}],"stop_reason":"end_turn"}"#);
        let text = tauri::async_runtime::block_on(explain("anthropic", &url, "claude-haiku-5-5", "sk-test", "sys", "word")).unwrap();
        let request = server.join().unwrap();
        assert_eq!(text, "释义：容易受伤的");
        assert!(request.starts_with("POST /v1/messages "));
        assert!(request.contains("x-api-key: sk-test"));
        assert!(request.contains("anthropic-version: 2023-06-01"));
        assert!(request.contains(r#""effort":"low""#));
    }

    #[test]
    fn openai_compatible_request_and_reply() {
        let (url, server) = serve("200 OK", r#"{"choices":[{"message":{"role":"assistant","content":"翻译：……"}}]}"#);
        let text = tauri::async_runtime::block_on(explain("openai", &url, "deepseek-chat", "k1", "sys", "word")).unwrap();
        let request = server.join().unwrap();
        assert_eq!(text, "翻译：……");
        assert!(request.starts_with("POST /chat/completions "));
        assert!(request.to_ascii_lowercase().contains("authorization: bearer k1"));
    }

    #[test]
    fn no_key_sends_no_auth_header() {
        let (url, server) = serve("200 OK", r#"{"choices":[{"message":{"content":"ok"}}]}"#);
        tauri::async_runtime::block_on(explain("openai", &url, "qwen2.5:7b", "", "sys", "word")).unwrap();
        assert!(!server.join().unwrap().to_ascii_lowercase().contains("authorization"));
    }

    #[test]
    fn api_error_message_is_shown() {
        let (url, server) = serve("401 Unauthorized", r#"{"error":{"message":"invalid x-api-key"}}"#);
        let err = tauri::async_runtime::block_on(explain("anthropic", &url, "m", "bad", "s", "u")).unwrap_err();
        server.join().unwrap();
        assert!(err.contains("401") && err.contains("invalid x-api-key"), "{err}");
    }

    #[test]
    fn missing_key_is_caught_before_sending() {
        let err = tauri::async_runtime::block_on(explain("anthropic", "http://127.0.0.1:9", "m", "", "s", "u")).unwrap_err();
        assert!(err.contains("API key"));
    }
}
