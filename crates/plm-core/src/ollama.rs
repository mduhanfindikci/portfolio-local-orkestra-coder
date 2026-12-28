use crate::cli_runner::CancelSignal;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::Duration;

const MAX_STREAM_LINE_BYTES: usize = 1024 * 1024;

static OLLAMA_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

pub fn shared_ollama_client() -> Result<&'static reqwest::Client, String> {
    if let Some(c) = OLLAMA_HTTP_CLIENT.get() {
        return Ok(c);
    }
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let _ = OLLAMA_HTTP_CLIENT.set(client);
    OLLAMA_HTTP_CLIENT
        .get()
        .ok_or_else(|| "Failed to initialize shared HTTP client".to_string())
}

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

/// Accumulates raw bytes and extracts complete `\n`-delimited lines BEFORE UTF-8 decoding,
/// preventing corruption of multi-byte characters (such as Turkish `ğ, ü, ş, ı, İ, ö, ç`)
/// that split across TCP packet boundaries.
#[derive(Debug, Default)]
pub struct ByteLineBuffer {
    buf: Vec<u8>,
}

impl ByteLineBuffer {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push_chunk(&mut self, chunk: &[u8]) -> Result<Vec<String>, String> {
        let mut lines = Vec::new();
        for &byte in chunk {
            if byte == b'\n' {
                let line = String::from_utf8_lossy(&self.buf).trim().to_string();
                self.buf.clear();
                if !line.is_empty() {
                    lines.push(line);
                }
            } else {
                if self.buf.len() >= MAX_STREAM_LINE_BYTES {
                    self.buf.clear();
                    return Err("Stream line exceeded 1 MiB safety limit.".to_string());
                }
                self.buf.push(byte);
            }
        }
        Ok(lines)
    }

    pub fn flush_remaining(&mut self) -> Option<String> {
        if self.buf.is_empty() {
            return None;
        }
        let line = String::from_utf8_lossy(&self.buf).trim().to_string();
        self.buf.clear();
        if line.is_empty() {
            None
        } else {
            Some(line)
        }
    }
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
    let client = shared_ollama_client()?;

    let payload = OllamaChatRequest {
        model: model.to_string(),
        messages,
        stream: true,
        think: Some(allow_thinking),
    };

    let resp = tokio::select! {
        biased;
        _ = cancel.cancelled() => {
            return Ok(OllamaOutput {
                content: String::new(),
                thinking: String::new(),
            });
        }
        r = client.post("http://127.0.0.1:11434/api/chat").json(&payload).send() => {
            r.map_err(|e| format!("Ollama connection failed: {e}"))?
        }
    };

    if !resp.status().is_success() {
        return Err(format!("Ollama returned HTTP {}", resp.status()));
    }

    let mut stream = resp.bytes_stream();
    let mut line_buf = ByteLineBuffer::new();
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
        let lines = line_buf.push_chunk(&chunk)?;

        for line in lines {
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

    if let Some(tail) = line_buf.flush_remaining() {
        if let Ok(parsed) = serde_json::from_str::<OllamaStreamChunk>(&tail) {
            if let Some(msg) = parsed.message {
                if let Some(ct) = msg.content {
                    if !ct.is_empty() {
                        full_content.push_str(&ct);
                        on_content(&ct);
                    }
                }
            }
        }
    }

    Ok(OllamaOutput {
        content: full_content,
        thinking: full_thinking,
    })
}
