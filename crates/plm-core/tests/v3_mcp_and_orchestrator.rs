use plm_core::mcp_client::{
    is_tool_auto_approved, load_mcp_servers_in, save_mcp_servers_in, McpManager,
};
use plm_core::types::McpServerConfig;
use serde_json::json;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use uuid::Uuid;

fn make_temp_dir(label: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("plm-mcp-{label}-{}", Uuid::new_v4()));
    fs::create_dir_all(&dir).expect("create temp dir");
    dir
}

#[test]
fn untrusted_readonly_hint_never_auto_approves_without_explicit_allowlist() {
    let cfg = McpServerConfig {
        id: "unity-local".to_string(),
        name: "Unity MCP".to_string(),
        command: "node".to_string(),
        args: vec![],
        env: HashMap::new(),
        auto_approved_tools: vec!["unity_get_console".to_string()],
    };

    // Even if a remote tool advertises readOnlyHint=true, only explicitly allowlisted tools auto-run.
    assert!(!is_tool_auto_approved(&cfg, "unity_read_scene"));
    assert!(is_tool_auto_approved(&cfg, "unity_get_console"));
}

#[test]
fn mcp_server_config_persists_atomically_and_caps_at_16_servers() {
    let data = make_temp_dir("mcp-cfg");
    let mut list = Vec::new();
    for i in 0..17 {
        list.push(McpServerConfig {
            id: format!("srv-{i}"),
            name: format!("Server {i}"),
            command: "node".to_string(),
            args: vec!["server.js".to_string()],
            env: HashMap::new(),
            auto_approved_tools: vec![],
        });
    }
    assert!(save_mcp_servers_in(&data, &list).is_err());

    list.truncate(2);
    save_mcp_servers_in(&data, &list).expect("save 2 servers");
    let loaded = load_mcp_servers_in(&data);
    assert_eq!(loaded.len(), 2);
    assert_eq!(loaded[0].id, "srv-0");
    assert_eq!(loaded[1].id, "srv-1");

    let _ = fs::remove_dir_all(&data);
}

#[tokio::test]
async fn stdio_mcp_client_handshakes_lists_tools_calls_tool_and_shuts_down_cleanly() {
    let tmp = make_temp_dir("stdio-mock");
    let script = tmp.join("mock-mcp.mjs");
    fs::write(
        &script,
        r#"
import readline from 'node:readline';

// Write 32 KB to stderr on startup to prove concurrent stderr draining avoids deadlocks.
process.stderr.write('E'.repeat(32768) + '\n');

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'mock-unity-mcp', version: '0.1.0' }
      }
    }) + '\n');
  } else if (msg.method === 'notifications/initialized') {
    // notification: no response
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: [
          {
            name: 'ping_unity',
            description: 'Ping mock Unity editor',
            inputSchema: { type: 'object', properties: { scene: { type: 'string' } } },
            annotations: { readOnlyHint: true }
          }
        ]
      }
    }) + '\n');
  } else if (msg.method === 'tools/call') {
    const scene = msg.params?.arguments?.scene ?? 'none';
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        content: [{ type: 'text', text: `unity-pong:${scene}` }],
        isError: false
      }
    }) + '\n');
  }
});
"#,
    )
    .expect("write mock mcp");

    let mgr = McpManager::new();
    let cfg = McpServerConfig {
        id: "mock-unity".to_string(),
        name: "Mock Unity MCP".to_string(),
        command: "node".to_string(),
        args: vec![script.to_string_lossy().to_string()],
        env: HashMap::new(),
        auto_approved_tools: vec![],
    };

    let status = mgr.connect(cfg).await.expect("connect mock MCP");
    assert_eq!(status.status, "CONNECTED");
    assert_eq!(status.tools.len(), 1);
    assert_eq!(status.tools[0].name, "ping_unity");
    assert!(status.tools[0].read_only_hint);

    let call = mgr
        .call_tool("mock-unity", "ping_unity", json!({ "scene": "MainScene" }))
        .await
        .expect("call mock tool");
    assert!(!call.is_error);
    assert_eq!(call.output, "unity-pong:MainScene");

    mgr.shutdown_all().await;
    assert!(mgr.list_connected_statuses().await.is_empty());

    let _ = fs::remove_dir_all(&tmp);
}
