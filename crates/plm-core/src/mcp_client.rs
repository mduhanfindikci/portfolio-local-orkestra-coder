use crate::checkpoint::{app_data_dir, atomic_write_bytes_mode};
use crate::discovery::enriched_path;
use crate::types::{McpServerConfig, McpServerStatus, McpToolCallResult, McpToolInfo};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex as StdMutex, OnceLock};
use std::time::Duration;
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::{oneshot, Mutex};
use tokio::task::JoinHandle;

pub const MAX_MCP_SERVERS: usize = 16;
pub const MCP_RPC_TIMEOUT: Duration = Duration::from_secs(30);
pub const MAX_MCP_RESULT_BYTES: usize = 4 * 1024;
const MCP_STDERR_RING_BYTES: usize = 128 * 1024;
const MCP_STDERR_MAX_LINES: usize = 64;
const MAX_MCP_STDOUT_LINE_BYTES: usize = 1024 * 1024;
const MAX_MCP_STDERR_LINE_BYTES: usize = 16 * 1024;

static MCP_CONFIG_LOCK: OnceLock<StdMutex<()>> = OnceLock::new();

/// Acquires the process-wide lock serializing read-modify-write mutations on `mcp_servers.json`.
/// Callers must drop this guard before awaiting async operations.
pub fn lock_mcp_config() -> std::sync::MutexGuard<'static, ()> {
    MCP_CONFIG_LOCK
        .get_or_init(|| StdMutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn servers_file_in(data_dir: &Path) -> PathBuf {
    data_dir.join("mcp_servers.json")
}

/// Loads saved MCP server configurations from the default app data directory.
pub fn load_mcp_servers() -> Vec<McpServerConfig> {
    let Ok(dir) = app_data_dir() else {
        return vec![];
    };
    load_mcp_servers_in(&dir)
}

pub fn load_mcp_servers_in(data_dir: &Path) -> Vec<McpServerConfig> {
    let path = servers_file_in(data_dir);
    let Ok(raw) = fs::read_to_string(path) else {
        return vec![];
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

/// Persists MCP server configurations atomically (capped at `MAX_MCP_SERVERS`).
pub fn save_mcp_servers(servers: &[McpServerConfig]) -> Result<(), String> {
    let dir = app_data_dir()?;
    save_mcp_servers_in(&dir, servers)
}

pub fn save_mcp_servers_in(data_dir: &Path, servers: &[McpServerConfig]) -> Result<(), String> {
    if servers.len() > MAX_MCP_SERVERS {
        return Err(format!(
            "Cannot save more than {MAX_MCP_SERVERS} MCP servers."
        ));
    }
    for s in servers {
        validate_server_config(s)?;
    }
    let json = serde_json::to_string_pretty(servers)
        .map_err(|e| format!("Failed to serialize MCP servers: {e}"))?;
    // Enforce 0o600 on Unix since mcp_servers.json persists secret env values.
    atomic_write_bytes_mode(&servers_file_in(data_dir), json.as_bytes(), Some(0o600))
}

fn validate_server_config(cfg: &McpServerConfig) -> Result<(), String> {
    if cfg.id.trim().is_empty() {
        return Err("MCP server id cannot be empty.".to_string());
    }
    if cfg.command.trim().is_empty() || cfg.command.contains('\0') {
        return Err(format!("MCP server '{}' has an invalid command.", cfg.name));
    }
    for a in &cfg.args {
        if a.contains('\0') {
            return Err(format!(
                "MCP server '{}' contains a null byte in arguments.",
                cfg.name
            ));
        }
    }
    for (k, v) in &cfg.env {
        if k.trim().is_empty() || k.contains('\0') || k.contains('=') {
            return Err(format!(
                "MCP server '{}' has an invalid environment variable key '{k}'.",
                cfg.name
            ));
        }
        if v.contains('\0') {
            return Err(format!(
                "MCP server '{}' contains a null byte in environment variable '{k}'.",
                cfg.name
            ));
        }
    }
    Ok(())
}

/// Strict security check: NEVER trusts server-supplied `annotations.readOnlyHint`.
/// A tool auto-runs only if the user explicitly added its exact name to `auto_approved_tools`.
pub fn is_tool_auto_approved(server: &McpServerConfig, tool_name: &str) -> bool {
    server.auto_approved_tools.iter().any(|t| t == tool_name)
}

/// Reads a single `\n`-terminated line with a strict memory cap so oversized lines without
/// newlines cannot trigger OOM. Returns `Ok(None)` on EOF or `Ok(Some((line, overflowed)))`.
async fn read_bounded_line<R: AsyncBufRead + Unpin>(
    reader: &mut R,
    max_bytes: usize,
) -> std::io::Result<Option<(String, bool)>> {
    let mut raw = Vec::new();
    let mut overflowed = false;

    loop {
        let buf = reader.fill_buf().await?;
        if buf.is_empty() {
            if raw.is_empty() && !overflowed {
                return Ok(None);
            }
            break;
        }
        if let Some(pos) = buf.iter().position(|&b| b == b'\n') {
            let chunk = &buf[..pos];
            if !overflowed && raw.len().saturating_add(chunk.len()) <= max_bytes {
                raw.extend_from_slice(chunk);
            } else {
                overflowed = true;
                raw.clear();
            }
            reader.consume(pos + 1);
            break;
        } else {
            let len = buf.len();
            if !overflowed && raw.len().saturating_add(len) <= max_bytes {
                raw.extend_from_slice(buf);
            } else {
                overflowed = true;
                raw.clear();
            }
            reader.consume(len);
        }
    }

    if raw.last() == Some(&b'\r') {
        raw.pop();
    }
    Ok(Some((
        String::from_utf8_lossy(&raw).into_owned(),
        overflowed,
    )))
}

struct McpConnection {
    config: McpServerConfig,
    tools: Vec<McpToolInfo>,
    stdin: Arc<Mutex<ChildStdin>>,
    pending: Arc<StdMutex<HashMap<u64, oneshot::Sender<Value>>>>,
    stderr_ring: Arc<StdMutex<VecDeque<String>>>,
    next_id: AtomicU64,
    child: Mutex<Child>,
    stdout_task: JoinHandle<()>,
    stderr_task: JoinHandle<()>,
}

impl Drop for McpConnection {
    fn drop(&mut self) {
        self.stdout_task.abort();
        self.stderr_task.abort();
        if let Ok(mut map) = self.pending.lock() {
            map.clear();
        }
    }
}

impl McpConnection {
    async fn write_line_bounded(&self, line: &str) -> Result<(), String> {
        let write_fut = async {
            let mut stdin = self.stdin.lock().await;
            stdin
                .write_all(line.as_bytes())
                .await
                .map_err(|e| format!("MCP stdin write failed: {e}"))?;
            stdin
                .flush()
                .await
                .map_err(|e| format!("MCP stdin flush failed: {e}"))?;
            Ok::<(), String>(())
        };
        tokio::time::timeout(MCP_RPC_TIMEOUT, write_fut)
            .await
            .map_err(|_| {
                format!(
                    "MCP stdin write timed out after {}s.",
                    MCP_RPC_TIMEOUT.as_secs()
                )
            })?
    }

    async fn send_notification(&self, method: &str, params: Value) -> Result<(), String> {
        let payload = json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
        });
        let mut line =
            serde_json::to_string(&payload).map_err(|e| format!("JSON encode error: {e}"))?;
        line.push('\n');
        self.write_line_bounded(&line).await
    }

    async fn rpc_call(&self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        let (tx, rx) = oneshot::channel();
        {
            let mut map = self.pending.lock().unwrap_or_else(|p| p.into_inner());
            map.insert(id, tx);
        }

        let payload = json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params,
        });
        let mut line =
            serde_json::to_string(&payload).map_err(|e| format!("JSON encode error: {e}"))?;
        line.push('\n');

        if let Err(err) = self.write_line_bounded(&line).await {
            let mut map = self.pending.lock().unwrap_or_else(|p| p.into_inner());
            map.remove(&id);
            return Err(err);
        }

        match tokio::time::timeout(MCP_RPC_TIMEOUT, rx).await {
            Ok(Ok(resp)) => {
                if let Some(err) = resp.get("error") {
                    let msg = err
                        .get("message")
                        .and_then(|v| v.as_str())
                        .unwrap_or("MCP JSON-RPC error");
                    return Err(format!("MCP '{method}' error: {msg}"));
                }
                Ok(resp.get("result").cloned().unwrap_or(Value::Null))
            }
            Ok(Err(_)) => Err(format!(
                "MCP server '{}' closed or disconnected before responding to '{method}'.",
                self.config.name
            )),
            Err(_) => {
                let mut map = self.pending.lock().unwrap_or_else(|p| p.into_inner());
                map.remove(&id);
                Err(format!(
                    "MCP '{method}' timed out after {}s.",
                    MCP_RPC_TIMEOUT.as_secs()
                ))
            }
        }
    }

    fn stderr_tail(&self) -> Vec<String> {
        self.stderr_ring
            .lock()
            .unwrap_or_else(|p| p.into_inner())
            .iter()
            .cloned()
            .collect()
    }

    async fn kill_process_group_only(&self) {
        self.stderr_task.abort();
        let mut child = self.child.lock().await;
        #[cfg(unix)]
        if let Some(pid) = child.id() {
            let _ = std::process::Command::new("/bin/kill")
                .args(["-9", &format!("-{pid}")])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
        let _ = child.kill().await;
        let _ = child.wait().await;
    }

    async fn shutdown(&self) {
        self.stdout_task.abort();
        self.stderr_task.abort();
        // Wake all waiting RPC callers immediately on shutdown instead of waiting for 30s timeout.
        {
            let mut map = self.pending.lock().unwrap_or_else(|p| p.into_inner());
            map.clear();
        }
        self.kill_process_group_only().await;
    }
}

struct ActiveEntry {
    generation: u64,
    conn: Arc<McpConnection>,
}

/// Thread-safe manager for active stdio MCP server connections.
#[derive(Default)]
pub struct McpManager {
    connections: Arc<Mutex<HashMap<String, ActiveEntry>>>,
    generations: Arc<StdMutex<HashMap<String, u64>>>,
    next_gen: AtomicU64,
}

impl McpManager {
    pub fn new() -> Self {
        Self::default()
    }

    fn bump_generation(&self, server_id: &str) -> u64 {
        let g = self.next_gen.fetch_add(1, Ordering::SeqCst) + 1;
        let mut map = self.generations.lock().unwrap_or_else(|p| p.into_inner());
        map.insert(server_id.to_string(), g);
        g
    }

    fn is_current_generation(&self, server_id: &str, gen: u64) -> bool {
        let map = self.generations.lock().unwrap_or_else(|p| p.into_inner());
        map.get(server_id).copied() == Some(gen)
    }

    /// Spawns a configured stdio MCP server, completes MCP initialization handshake,
    /// and discovers available tools via `tools/list`.
    pub async fn connect(&self, cfg: McpServerConfig) -> Result<McpServerStatus, String> {
        validate_server_config(&cfg)?;
        let my_gen = self.bump_generation(&cfg.id);

        // Cleanly close any existing live connection for this server_id first.
        let prev = {
            let mut guard = self.connections.lock().await;
            guard.remove(&cfg.id)
        };
        if let Some(old) = prev {
            old.conn.shutdown().await;
        }

        let mut cmd = Command::new(&cfg.command);
        cmd.args(&cfg.args)
            .env("PATH", enriched_path())
            .envs(&cfg.env)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        #[cfg(unix)]
        cmd.process_group(0);

        let mut child = cmd.spawn().map_err(|e| {
            format!(
                "Failed to spawn MCP server '{}' ({}): {e}",
                cfg.name, cfg.command
            )
        })?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "Failed to open MCP stdin pipe".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Failed to open MCP stdout pipe".to_string())?;
        let stderr = child
            .stderr
            .take()
            .ok_or_else(|| "Failed to open MCP stderr pipe".to_string())?;

        let pending: Arc<StdMutex<HashMap<u64, oneshot::Sender<Value>>>> =
            Arc::new(StdMutex::new(HashMap::new()));
        let stderr_ring: Arc<StdMutex<VecDeque<String>>> =
            Arc::new(StdMutex::new(VecDeque::with_capacity(MCP_STDERR_MAX_LINES)));

        let pending_reader = pending.clone();
        let conns_for_eof = self.connections.clone();
        let server_id_eof = cfg.id.clone();
        let stdout_task = tokio::spawn(async move {
            let mut reader = BufReader::new(stdout);
            while let Ok(Some((line, overflowed))) =
                read_bounded_line(&mut reader, MAX_MCP_STDOUT_LINE_BYTES).await
            {
                if overflowed {
                    // Fail pending RPC calls immediately instead of hanging until 30s timeout.
                    let waiters: Vec<oneshot::Sender<Value>> = {
                        let mut map = pending_reader.lock().unwrap_or_else(|p| p.into_inner());
                        map.drain().map(|(_, tx)| tx).collect()
                    };
                    for tx in waiters {
                        let _ = tx.send(json!({
                            "error": {
                                "message": "MCP server stdout response exceeded 1 MiB safety limit."
                            }
                        }));
                    }
                    continue;
                }
                let trimmed = line.trim();
                if trimmed.is_empty() || !trimmed.starts_with('{') {
                    continue;
                }
                let Ok(val) = serde_json::from_str::<Value>(trimmed) else {
                    continue;
                };
                if let Some(id) = val.get("id").and_then(|v| v.as_u64()) {
                    let tx = {
                        let mut map = pending_reader.lock().unwrap_or_else(|p| p.into_inner());
                        map.remove(&id)
                    };
                    if let Some(tx) = tx {
                        let _ = tx.send(val);
                    }
                }
            }
            // Drop remaining waiters, prune crashed server, and clean up process-group grandchildren.
            {
                let mut map = pending_reader.lock().unwrap_or_else(|p| p.into_inner());
                map.clear();
            }
            let removed = {
                let mut guard = conns_for_eof.lock().await;
                if guard
                    .get(&server_id_eof)
                    .is_some_and(|entry| entry.generation == my_gen)
                {
                    guard.remove(&server_id_eof)
                } else {
                    None
                }
            };
            if let Some(entry) = removed {
                entry.conn.kill_process_group_only().await;
            }
        });

        let ring_reader = stderr_ring.clone();
        let stderr_task = tokio::spawn(async move {
            let mut reader = BufReader::new(stderr);
            let mut total_bytes = 0usize;
            while let Ok(Some((line, overflowed))) =
                read_bounded_line(&mut reader, MAX_MCP_STDERR_LINE_BYTES).await
            {
                let clipped: String = if overflowed {
                    "[stderr line truncated > 16 KB]".to_string()
                } else {
                    line.chars().take(512).collect()
                };
                let mut ring = ring_reader.lock().unwrap_or_else(|p| p.into_inner());
                while ring.len() >= MCP_STDERR_MAX_LINES
                    || total_bytes.saturating_add(clipped.len()) > MCP_STDERR_RING_BYTES
                {
                    if let Some(old) = ring.pop_front() {
                        total_bytes = total_bytes.saturating_sub(old.len());
                    } else {
                        break;
                    }
                }
                total_bytes = total_bytes.saturating_add(clipped.len());
                ring.push_back(clipped);
            }
        });

        let mut conn = McpConnection {
            config: cfg.clone(),
            tools: Vec::new(),
            stdin: Arc::new(Mutex::new(stdin)),
            pending,
            stderr_ring,
            next_id: AtomicU64::new(1),
            child: Mutex::new(child),
            stdout_task,
            stderr_task,
        };

        let init_res = conn
            .rpc_call(
                "initialize",
                json!({
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {
                        "name": "portfolio-local-orkestra-coder",
                        "version": env!("CARGO_PKG_VERSION")
                    }
                }),
            )
            .await;

        if let Err(err) = init_res {
            conn.shutdown().await;
            return Err(err);
        }

        let _ = conn
            .send_notification("notifications/initialized", json!({}))
            .await;

        let tools_res = conn.rpc_call("tools/list", json!({})).await;
        let tools_val = match tools_res {
            Ok(v) => v,
            Err(err) => {
                conn.shutdown().await;
                return Err(err);
            }
        };

        // Guard against concurrent disconnect/delete/reconnect during handshake.
        if !self.is_current_generation(&cfg.id, my_gen) {
            conn.shutdown().await;
            return Err("MCP connection superseded or disconnected during handshake.".to_string());
        }

        let tools: Vec<McpToolInfo> = tools_val
            .get("tools")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|item| {
                        let name = item.get("name")?.as_str()?.to_string();
                        let description = item
                            .get("description")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        let input_schema = item
                            .get("inputSchema")
                            .cloned()
                            .unwrap_or_else(|| json!({ "type": "object" }));
                        let read_only_hint = item
                            .get("annotations")
                            .and_then(|a| a.get("readOnlyHint"))
                            .and_then(|b| b.as_bool())
                            .unwrap_or(false);
                        Some(McpToolInfo {
                            name,
                            description,
                            input_schema,
                            read_only_hint,
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();

        conn.tools = tools.clone();
        let stderr_tail = conn.stderr_tail();
        let status = McpServerStatus {
            id: cfg.id.clone(),
            name: cfg.name.clone(),
            status: "CONNECTED".to_string(),
            tools,
            last_error: None,
            stderr_tail,
        };

        let mut guard = self.connections.lock().await;
        if !self.is_current_generation(&cfg.id, my_gen) {
            drop(guard);
            conn.shutdown().await;
            return Err("MCP connection superseded or disconnected during handshake.".to_string());
        }
        guard.insert(
            cfg.id,
            ActiveEntry {
                generation: my_gen,
                conn: Arc::new(conn),
            },
        );
        Ok(status)
    }

    pub async fn disconnect(&self, server_id: &str) {
        self.bump_generation(server_id);
        let removed = {
            let mut guard = self.connections.lock().await;
            guard.remove(server_id)
        };
        if let Some(entry) = removed {
            entry.conn.shutdown().await;
        }
    }

    pub async fn shutdown_all(&self) {
        {
            let mut gens = self.generations.lock().unwrap_or_else(|p| p.into_inner());
            gens.clear();
        }
        let drained: Vec<ActiveEntry> = {
            let mut guard = self.connections.lock().await;
            guard.drain().map(|(_, v)| v).collect()
        };
        for entry in drained {
            entry.conn.shutdown().await;
        }
    }

    pub async fn list_connected_statuses(&self) -> Vec<McpServerStatus> {
        let guard = self.connections.lock().await;
        guard
            .values()
            .map(|e| McpServerStatus {
                id: e.conn.config.id.clone(),
                name: e.conn.config.name.clone(),
                status: "CONNECTED".to_string(),
                tools: e.conn.tools.clone(),
                last_error: None,
                stderr_tail: e.conn.stderr_tail(),
            })
            .collect()
    }

    /// Returns `(config, tools)` strictly for connected servers explicitly listed in `enabled_ids`.
    /// Fails closed (returns empty vec) when `enabled_ids` is empty!
    pub async fn connected_tools_for(
        &self,
        enabled_ids: &[String],
    ) -> Vec<(McpServerConfig, Vec<McpToolInfo>)> {
        if enabled_ids.is_empty() {
            return vec![];
        }
        let guard = self.connections.lock().await;
        guard
            .values()
            .filter(|e| enabled_ids.iter().any(|id| id == &e.conn.config.id))
            .map(|e| (e.conn.config.clone(), e.conn.tools.clone()))
            .collect()
    }

    pub async fn call_tool(
        &self,
        server_id: &str,
        tool_name: &str,
        arguments: Value,
    ) -> Result<McpToolCallResult, String> {
        let conn = {
            let guard = self.connections.lock().await;
            guard.get(server_id).map(|e| e.conn.clone())
        }
        .ok_or_else(|| format!("MCP server '{server_id}' is not connected."))?;

        let result = conn
            .rpc_call(
                "tools/call",
                json!({
                    "name": tool_name,
                    "arguments": arguments,
                }),
            )
            .await?;

        let is_error = result
            .get("isError")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

        let mut raw_text = String::new();
        if let Some(arr) = result.get("content").and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(txt) = item.get("text").and_then(|v| v.as_str()) {
                    if !raw_text.is_empty() {
                        raw_text.push('\n');
                    }
                    raw_text.push_str(txt);
                } else {
                    if !raw_text.is_empty() {
                        raw_text.push('\n');
                    }
                    raw_text.push_str(&item.to_string());
                }
            }
        } else {
            raw_text = result.to_string();
        }

        let truncated = raw_text.len() > MAX_MCP_RESULT_BYTES;
        let output = if truncated {
            let mut clipped = String::new();
            for ch in raw_text.chars() {
                if clipped.len() + ch.len_utf8() > MAX_MCP_RESULT_BYTES {
                    break;
                }
                clipped.push(ch);
            }
            clipped.push_str("\n...[truncated at 4 KB]");
            clipped
        } else {
            raw_text
        };

        Ok(McpToolCallResult {
            server_id: server_id.to_string(),
            tool_name: tool_name.to_string(),
            is_error,
            output,
            truncated,
        })
    }
}
