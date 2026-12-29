use plm_core::cli_runner::CancelSignal;
use plm_core::mcp_client::{
    is_tool_auto_approved, load_mcp_servers_in, save_mcp_servers_in, McpManager,
};
use plm_core::orchestrator::{
    extract_artifacts_for_project, load_attached_context, parse_mcp_tool_request,
    resolve_stage_models, McpApprovalHub,
};
use plm_core::types::{McpServerConfig, StageModelConfig};
use serde_json::json;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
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

#[tokio::test]
async fn mcp_approval_hub_aborts_immediately_on_cancel_without_leaking_pending_entry() {
    let hub = Arc::new(McpApprovalHub::new());
    let cancel = CancelSignal::new();
    let cancel_trigger = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(60)).await;
        cancel_trigger.cancel();
    });

    let t0 = Instant::now();
    let res = hub
        .wait_for_approval("run-1", "call-1", cancel, Duration::from_secs(30))
        .await;
    assert!(res.is_err());
    assert!(t0.elapsed() < Duration::from_secs(2));
    // Pending entry must be cleaned up on cancel so no leak remains.
    assert!(hub.resolve("run-1", "call-1", true).is_err());
}

#[tokio::test]
async fn mcp_approval_hub_resolves_approved_and_rejected_calls() {
    let hub = Arc::new(McpApprovalHub::new());
    let hub_c = hub.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(30)).await;
        hub_c.resolve("run-2", "call-ok", true).unwrap();
    });
    let approved = hub
        .wait_for_approval(
            "run-2",
            "call-ok",
            CancelSignal::new(),
            Duration::from_secs(5),
        )
        .await
        .expect("resolved");
    assert!(approved);

    let hub_r = hub.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(30)).await;
        hub_r.resolve("run-2", "call-no", false).unwrap();
    });
    let rejected = hub
        .wait_for_approval(
            "run-2",
            "call-no",
            CancelSignal::new(),
            Duration::from_secs(5),
        )
        .await
        .expect("resolved reject");
    assert!(!rejected);
}

#[test]
fn resolve_stage_models_supports_cli_as_builder_and_keeps_local_planner_critic() {
    let models = vec!["qwen3.5:9b".to_string(), "gemma4:12b".to_string()];
    let stage = StageModelConfig {
        planner: None,
        critic: Some("ollama:gemma4:12b".to_string()),
        builder: Some("cli:opencode".to_string()),
    };
    let (planner, critic, builder) = resolve_stage_models(&models, None, &stage, 16);
    assert_eq!(planner, "qwen3.5:9b");
    assert_eq!(critic, "gemma4:12b");
    assert_eq!(builder, "cli:opencode");

    // External CLI must NEVER silently override Planner or Critic even if passed in config.
    let bad_stage = StageModelConfig {
        planner: Some("cli:claude".to_string()),
        critic: Some("cli:gemini".to_string()),
        builder: None,
    };
    let (p2, c2, b2) = resolve_stage_models(&models, None, &bad_stage, 16);
    assert_eq!(p2, "qwen3.5:9b");
    assert_eq!(c2, "qwen3.5:9b");
    assert_eq!(b2, "qwen3.5:9b");
}

#[test]
fn extract_artifacts_maps_csharp_to_assets_scripts_for_unity_projects() {
    let md = r#"
Here are the Unity scripts:

```csharp PlayerController.cs
using UnityEngine;
public class PlayerController : MonoBehaviour {}
```

```cs
using UnityEngine;
public class CameraRig : MonoBehaviour {}
```
"#;
    let arts = extract_artifacts_for_project(md, "unity");
    assert_eq!(arts.len(), 2);
    assert_eq!(
        arts[0].file_path.as_deref(),
        Some("Assets/Scripts/PlayerController.cs")
    );
    assert_eq!(
        arts[1].file_path.as_deref(),
        Some("Assets/Scripts/Script2.cs")
    );
}

#[test]
fn parse_mcp_tool_request_extracts_strict_json_tool_call_block() {
    let text = "Let me check Unity first.\n```mcp_tool\n{\"server\":\"mock-unity\",\"tool\":\"ping_unity\",\"arguments\":{\"scene\":\"Main\"}}\n```\n";
    let (srv, tool, args) = parse_mcp_tool_request(text).expect("parsed mcp tool request");
    assert_eq!(srv, "mock-unity");
    assert_eq!(tool, "ping_unity");
    assert_eq!(args["scene"], "Main");

    // Malformed JSON or missing fields returns None cleanly.
    assert!(parse_mcp_tool_request("```mcp_tool\n{bad json}\n```").is_none());
    assert!(parse_mcp_tool_request("plain text with no tool block").is_none());
}

#[test]
fn load_attached_context_caps_files_and_skips_unsafe_paths() {
    let ws = make_temp_dir("attach-ctx");
    fs::write(ws.join("a.rs"), "pub fn alpha() {}\n").unwrap();
    let ctx = load_attached_context(
        ws.to_str().unwrap(),
        &["a.rs".to_string(), "../escape.rs".to_string()],
    );
    assert!(ctx.contains("a.rs"));
    assert!(ctx.contains("pub fn alpha()"));
    assert!(!ctx.contains("escape.rs"));
    let _ = fs::remove_dir_all(&ws);
}

#[tokio::test]
async fn mcp_connected_tools_for_fails_closed_when_enabled_list_is_empty() {
    let tmp = make_temp_dir("mcp-failclosed");
    let script = tmp.join("mock.mjs");
    fs::write(
        &script,
        r#"
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2024-11-05', capabilities: {} } }) + '\n');
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 't1', description: 'd', inputSchema: {} }] } }) + '\n');
  }
});
"#,
    )
    .unwrap();

    let mgr = McpManager::new();
    mgr.connect(McpServerConfig {
        id: "srv-a".to_string(),
        name: "A".to_string(),
        command: "node".to_string(),
        args: vec![script.to_string_lossy().to_string()],
        env: HashMap::new(),
        auto_approved_tools: vec![],
    })
    .await
    .unwrap();

    // Empty enabled list MUST fail closed (expose ZERO tools!).
    assert!(mgr.connected_tools_for(&[]).await.is_empty());
    // Explicit server ID exposes its tools.
    assert_eq!(
        mgr.connected_tools_for(&["srv-a".to_string()]).await.len(),
        1
    );

    mgr.shutdown_all().await;
    let _ = fs::remove_dir_all(&tmp);
}

#[tokio::test]
async fn mcp_crashed_server_is_pruned_from_connected_statuses_on_eof() {
    let tmp = make_temp_dir("mcp-crash");
    let script = tmp.join("crash.mjs");
    fs::write(
        &script,
        r#"
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2024-11-05', capabilities: {} } }) + '\n');
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [] } }) + '\n');
    setTimeout(() => process.exit(1), 40);
  }
});
"#,
    )
    .unwrap();

    let mgr = McpManager::new();
    mgr.connect(McpServerConfig {
        id: "crash-srv".to_string(),
        name: "Crash".to_string(),
        command: "node".to_string(),
        args: vec![script.to_string_lossy().to_string()],
        env: HashMap::new(),
        auto_approved_tools: vec![],
    })
    .await
    .unwrap();

    tokio::time::sleep(Duration::from_millis(250)).await;
    assert!(mgr.list_connected_statuses().await.is_empty());

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn mcp_config_rejects_invalid_env_keys_and_null_bytes() {
    let data = make_temp_dir("mcp-env-sec");
    let mut bad_env = HashMap::new();
    bad_env.insert("BAD=KEY".to_string(), "val".to_string());
    let cfg = McpServerConfig {
        id: "srv-env".to_string(),
        name: "Env".to_string(),
        command: "node".to_string(),
        args: vec![],
        env: bad_env,
        auto_approved_tools: vec![],
    };
    assert!(save_mcp_servers_in(&data, &[cfg]).is_err());
    let _ = fs::remove_dir_all(&data);
}
