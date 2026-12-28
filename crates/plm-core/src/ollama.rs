use crate::cli_runner::CancelSignal;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
pub struct OllamaMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
struct OllamaChatRequest {
    model: String,
    messages: Vec<OllamaMessage>,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    think: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct OllamaStreamChunk {
    message: Option<OllamaChunkMessage>,
    done: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct OllamaChunkMessage {
    content: Option<String>,
    thinking: Option<String>,
}

#[derive(Debug, Clone)]
pub struct OllamaOutput {
    pub content: String,
    pub thinking: String,
}

pub async fn stream_chat<FContent, FThink>(
    model: &str,
    messages: Vec<OllamaMessage>,
    allow_thinking: bool,
    cancel: CancelSignal,
    mut on_content: FContent,
    mut on_thinking: FThink,
) -> Result<OllamaOutput, String>
where
    FContent: FnMut(&str) + Send,
    FThink: FnMut(&str) + Send,
{
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let payload = OllamaChatRequest {
        model: model.to_string(),
        messages,
        stream: true,
        think: Some(allow_thinking),
    };

    let resp = client
        .post("http://127.0.0.1:11434/api/chat")
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Ollama connection failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Ollama returned HTTP {}", resp.status()));
    }

    let mut stream = resp.bytes_stream();
    let mut buf = String::new();
    let mut full_content = String::new();
    let mut full_thinking = String::new();

    while let Some(item) = tokio::select! {
        biased;
        _ = cancel.cancelled() => None,
        next = stream.next() => next,
    } {
        if cancel.is_cancelled() {
            break;
        }
        let chunk = item.map_err(|e| format!("Stream read error: {e}"))?;
        let text = String::from_utf8_lossy(&chunk);
        buf.push_str(&text);

        while let Some(pos) = buf.find('\n') {
            let line = buf[..pos].trim().to_string();
            buf = buf[pos + 1..].to_string();
            if line.is_empty() {
                continue;
            }
            if let Ok(parsed) = serde_json::from_str::<OllamaStreamChunk>(&line) {
                if let Some(msg) = parsed.message {
                    if let Some(th) = msg.thinking {
                        if !th.is_empty() {
                            full_thinking.push_str(&th);
                            on_thinking(&th);
                        }
                    }
                    if let Some(ct) = msg.content {
                        if !ct.is_empty() {
                            full_content.push_str(&ct);
                            on_content(&ct);
                        }
                    }
                }
                if parsed.done.unwrap_or(false) {
                    return Ok(OllamaOutput {
                        content: full_content,
                        thinking: full_thinking,
                    });
                }
            }
        }
    }

    Ok(OllamaOutput {
        content: full_content,
        thinking: full_thinking,
    })
}
