use crate::cli_runner::CancelSignal;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::Duration;

const MAX_STREAM_LINE_BYTES: usize = 1024 * 1024;
const MIN_CONTEXT_WINDOW: u32 = 2_048;
const MAX_CONTEXT_WINDOW: u32 = 65_536;

static OLLAMA_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

pub fn shared_ollama_client() -> Result<&'static reqwest::Client, String> {
    if let Some(c) = OLLAMA_HTTP_CLIENT.get() {
        return Ok(c);
    }
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .read_timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let _ = OLLAMA_HTTP_CLIENT.set(client);
    OLLAMA_HTTP_CLIENT
        .get()
        .ok_or_else(|| "Failed to initialize shared HTTP client".to_string())
}

pub fn clamp_context_window(ctx: Option<u32>) -> Option<u32> {
    ctx.map(|v| v.clamp(MIN_CONTEXT_WINDOW, MAX_CONTEXT_WINDOW))
}

/// Computes real measured tokens/sec from Ollama's `eval_count` and `eval_duration` (nanoseconds).
pub fn compute_tokens_per_sec(
    eval_count: Option<u64>,
    eval_duration_ns: Option<u64>,
) -> Option<f32> {
    let count = eval_count?;
    let ns = eval_duration_ns?;
    if count == 0 || ns == 0 {
        return None;
    }
    let secs = (ns as f64) / 1_000_000_000.0;
    let rate = (count as f64) / secs;
    if rate.is_finite() && rate > 0.0 {
        Some((rate * 10.0).round() as f32 / 10.0)
    } else {
        None
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct OllamaMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
struct OllamaOptions {
    num_ctx: u32,
}

#[derive(Debug, Serialize)]
struct OllamaChatRequest {
    model: String,
    messages: Vec<OllamaMessage>,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    think: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    options: Option<OllamaOptions>,
}

#[derive(Debug, Deserialize)]
struct OllamaStreamChunk {
    message: Option<OllamaChunkMessage>,
    done: Option<bool>,
    eval_count: Option<u64>,
    eval_duration: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct OllamaChunkMessage {
    content: Option<String>,
    thinking: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ParsedStreamChunk {
    pub content: Option<String>,
    pub thinking: Option<String>,
    pub done: bool,
    pub eval_count: Option<u64>,
    pub eval_duration_ns: Option<u64>,
}

/// Builds the exact serialized JSON payload sent to Ollama `/api/chat`.
pub fn build_chat_request_json(
    model: &str,
    messages: Vec<OllamaMessage>,
    allow_thinking: bool,
    context_window: Option<u32>,
) -> serde_json::Value {
    let options = clamp_context_window(context_window).map(|num_ctx| OllamaOptions { num_ctx });
    let payload = OllamaChatRequest {
        model: model.to_string(),
        messages,
        stream: true,
        think: Some(allow_thinking),
        options,
    };
    serde_json::to_value(&payload).unwrap_or(serde_json::Value::Null)
}

/// Parses one NDJSON line from Ollama's `/api/chat` stream.
pub fn parse_stream_chunk_line(line: &str) -> Option<ParsedStreamChunk> {
    let parsed: OllamaStreamChunk = serde_json::from_str(line).ok()?;
    let (content, thinking) = match parsed.message {
        Some(m) => (m.content, m.thinking),
        None => (None, None),
    };
    Some(ParsedStreamChunk {
        content,
        thinking,
        done: parsed.done.unwrap_or(false),
        eval_count: parsed.eval_count,
        eval_duration_ns: parsed.eval_duration,
    })
}

#[derive(Debug, Clone)]
pub struct OllamaOutput {
    pub content: String,
    pub thinking: String,
    pub eval_tokens: Option<u64>,
    pub eval_duration_ns: Option<u64>,
    pub tokens_per_sec: Option<f32>,
}

/// Aggregates real measured Ollama token counts & evaluation durations across multi-stage runs
/// so `tokens_per_sec` reflects true weighted average throughput rather than only the final stage.
#[derive(Debug, Default, Clone)]
pub struct OllamaTelemetryAccum {
    total_eval_tokens: u64,
    total_eval_duration_ns: u64,
}

impl OllamaTelemetryAccum {
    pub fn record(&mut self, out: &OllamaOutput) {
        if let (Some(tok), Some(ns)) = (out.eval_tokens, out.eval_duration_ns) {
            if tok > 0 && ns > 0 {
                self.total_eval_tokens = self.total_eval_tokens.saturating_add(tok);
                self.total_eval_duration_ns = self.total_eval_duration_ns.saturating_add(ns);
            }
        }
    }

    pub fn finish(&self) -> (Option<u64>, Option<f32>) {
        if self.total_eval_tokens == 0 || self.total_eval_duration_ns == 0 {
            return (None, None);
        }
        (
            Some(self.total_eval_tokens),
            compute_tokens_per_sec(
                Some(self.total_eval_tokens),
                Some(self.total_eval_duration_ns),
            ),
        )
    }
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
    on_content: FContent,
    on_thinking: FThink,
) -> Result<OllamaOutput, String>
where
    FContent: FnMut(&str) + Send,
    FThink: FnMut(&str) + Send,
{
    stream_chat_with_options(
        model,
        messages,
        allow_thinking,
        None,
        cancel,
        on_content,
        on_thinking,
    )
    .await
}

pub async fn stream_chat_with_options<FContent, FThink>(
    model: &str,
    messages: Vec<OllamaMessage>,
    allow_thinking: bool,
    context_window: Option<u32>,
    cancel: CancelSignal,
    mut on_content: FContent,
    mut on_thinking: FThink,
) -> Result<OllamaOutput, String>
where
    FContent: FnMut(&str) + Send,
    FThink: FnMut(&str) + Send,
{
    let client = shared_ollama_client()?;
    let payload = build_chat_request_json(model, messages, allow_thinking, context_window);

    let resp = tokio::select! {
        biased;
        _ = cancel.cancelled() => {
            return Ok(OllamaOutput {
                content: String::new(),
                thinking: String::new(),
                eval_tokens: None,
                eval_duration_ns: None,
                tokens_per_sec: None,
            });
        }
        r = client.post("http://127.0.0.1:11434/api/chat").json(&payload).send() => {
            r.map_err(|e| format!("Ollama connection failed: {e}"))?
        }
    };

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        let snippet: String = body.trim().chars().take(300).collect();
        return if snippet.is_empty() {
            Err(format!("Ollama returned HTTP {status}"))
        } else {
            Err(format!("Ollama returned HTTP {status}: {snippet}"))
        };
    }

    let mut stream = resp.bytes_stream();
    let mut line_buf = ByteLineBuffer::new();
    let mut full_content = String::new();
    let mut full_thinking = String::new();
    let mut eval_tokens: Option<u64> = None;
    let mut eval_duration_ns: Option<u64> = None;
    let mut tokens_per_sec: Option<f32> = None;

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
            if let Some(parsed) = parse_stream_chunk_line(&line) {
                if let Some(th) = parsed.thinking {
                    if !th.is_empty() {
                        full_thinking.push_str(&th);
                        on_thinking(&th);
                    }
                }
                if let Some(ct) = parsed.content {
                    if !ct.is_empty() {
                        full_content.push_str(&ct);
                        on_content(&ct);
                    }
                }
                if parsed.done {
                    eval_tokens = parsed.eval_count;
                    eval_duration_ns = parsed.eval_duration_ns;
                    tokens_per_sec =
                        compute_tokens_per_sec(parsed.eval_count, parsed.eval_duration_ns);
                    return Ok(OllamaOutput {
                        content: full_content,
                        thinking: full_thinking,
                        eval_tokens,
                        eval_duration_ns,
                        tokens_per_sec,
                    });
                }
            }
        }
    }

    if !cancel.is_cancelled() {
        if let Some(tail) = line_buf.flush_remaining() {
            if let Some(parsed) = parse_stream_chunk_line(&tail) {
                if let Some(th) = parsed.thinking {
                    if !th.is_empty() {
                        full_thinking.push_str(&th);
                        on_thinking(&th);
                    }
                }
                if let Some(ct) = parsed.content {
                    if !ct.is_empty() {
                        full_content.push_str(&ct);
                        on_content(&ct);
                    }
                }
                if parsed.done {
                    eval_tokens = parsed.eval_count;
                    eval_duration_ns = parsed.eval_duration_ns;
                    tokens_per_sec =
                        compute_tokens_per_sec(parsed.eval_count, parsed.eval_duration_ns);
                }
            }
        }
    }

    Ok(OllamaOutput {
        content: full_content,
        thinking: full_thinking,
        eval_tokens,
        eval_duration_ns,
        tokens_per_sec,
    })
}
