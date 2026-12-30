use plm_core::checkpoint::{list_workspace_files, preview_workspace_diff};
use plm_core::desktop_bridge::detect_git_status;
use plm_core::discovery::discover_system_cached;
use plm_core::memory::{load_recent_workspaces_in, record_recent_workspace_in};
use plm_core::ollama::{
    build_chat_request_json, clamp_context_window, compute_tokens_per_sec, parse_stream_chunk_line,
    OllamaMessage, OllamaOutput, OllamaTelemetryAccum,
};
use plm_core::orchestrator::{
    build_compact_workspace_map, format_project_rules_for_system, load_attached_context,
    load_project_rules,
};
use std::fs;
use std::os::unix::fs::symlink;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use uuid::Uuid;

fn make_temp_dir(label: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("plm-v4-{label}-{}", Uuid::new_v4()));
    fs::create_dir_all(&dir).expect("create temp dir");
    dir
}

#[test]
fn recent_workspaces_persists_deduped_canonical_paths_and_caps_at_10() {
    let data = make_temp_dir("recents-data");
    let mut created = Vec::new();
    for i in 0..12 {
        let ws = make_temp_dir(&format!("recents-ws-{i}"));
        record_recent_workspace_in(&data, ws.to_str().unwrap()).expect("record ws");
        created.push(ws);
    }

    // Re-recording an older workspace moves it to front without duplicating.
    let again = created[5].clone();
    record_recent_workspace_in(&data, again.to_str().unwrap()).expect("re-record");

    let list = load_recent_workspaces_in(&data);
    assert_eq!(list.len(), 10);
    assert_eq!(PathBuf::from(&list[0]), fs::canonicalize(&again).unwrap());
    // Forbidden system roots must be rejected.
    assert!(record_recent_workspace_in(&data, "/System").is_err());

    let _ = fs::remove_dir_all(&data);
    for d in created {
        let _ = fs::remove_dir_all(d);
    }
}

#[test]
fn recent_workspaces_handles_concurrent_writes_dedupes_manual_edits_and_caps_file_size() {
    let data = Arc::new(make_temp_dir("recents-race"));
    let dirs: Vec<PathBuf> = (0..6)
        .map(|i| make_temp_dir(&format!("recents-par-{i}")))
        .collect();

    let mut handles = Vec::new();
    for d in &dirs {
        let data_c = Arc::clone(&data);
        let p = d.to_string_lossy().to_string();
        handles.push(std::thread::spawn(move || {
            record_recent_workspace_in(&data_c, &p).expect("concurrent record");
        }));
    }
    for h in handles {
        h.join().expect("thread join");
    }

    let list = load_recent_workspaces_in(&data);
    assert_eq!(list.len(), 6, "no lost updates under concurrent writes");

    // Manual JSON with duplicate non-canonical entries must be canonicalized & deduped on load.
    let dup_a = dirs[0].to_string_lossy().to_string();
    let dup_b = format!("{}/.", dirs[0].to_string_lossy());
    let raw = serde_json::to_string(&vec![dup_a, dup_b]).unwrap();
    fs::write(data.join("recent_workspaces.json"), raw).unwrap();
    let deduped = load_recent_workspaces_in(&data);
    assert_eq!(deduped.len(), 1);

    // Oversized (> 64 KB) recent_workspaces.json must be rejected cleanly as empty.
    fs::write(data.join("recent_workspaces.json"), vec![b' '; 80 * 1024]).unwrap();
    assert!(load_recent_workspaces_in(&data).is_empty());

    let _ = fs::remove_dir_all(&*data);
    for d in dirs {
        let _ = fs::remove_dir_all(d);
    }
}

#[tokio::test]
async fn detect_git_status_reads_branch_and_dirty_count_cleanly() {
    let ws = make_temp_dir("git-status");
    // Non-git folder returns is_repo = false.
    let plain = detect_git_status(ws.to_str().unwrap())
        .await
        .expect("non-git status");
    assert!(!plain.is_repo);
    assert!(plain.branch.is_none());
    assert_eq!(plain.dirty_count, 0);

    // Initialize real git repo and add 2 untracked files.
    let init = Command::new("git")
        .args(["init", "-b", "main"])
        .current_dir(&ws)
        .output()
        .expect("git init");
    assert!(init.status.success());
    fs::write(ws.join("a.txt"), "hello").unwrap();
    fs::write(ws.join("b.txt"), "world").unwrap();

    let repo = detect_git_status(ws.to_str().unwrap())
        .await
        .expect("git status");
    assert!(repo.is_repo);
    assert_eq!(repo.branch.as_deref(), Some("main"));
    assert!(!repo.detached);
    assert_eq!(repo.dirty_count, 2);

    // Non-git subdirectory inside a parent git repo MUST NOT walk up into parent `.git`.
    let nested = ws.join("nested_non_git");
    fs::create_dir_all(&nested).unwrap();
    let nested_status = detect_git_status(nested.to_str().unwrap())
        .await
        .expect("nested status");
    assert!(
        !nested_status.is_repo,
        "must not escape upward into parent .git repo"
    );

    let _ = fs::remove_dir_all(&ws);
}

#[tokio::test]
async fn detect_git_status_blocks_malicious_git_config_execution_and_handles_detached_head() {
    let ws = make_temp_dir("git-malicious");
    let init = Command::new("git")
        .args(["init", "-b", "develop"])
        .current_dir(&ws)
        .output()
        .expect("git init");
    assert!(init.status.success());

    let pwned_marker = ws.join("pwned.marker");
    // Inject malicious core.fsmonitor & filter.clean into .git/config.
    let bad_cfg = format!(
        "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tfsmonitor = touch {}\n[filter \"evil\"]\n\tclean = touch {}\n",
        pwned_marker.display(),
        pwned_marker.display()
    );
    fs::write(ws.join(".git/config"), bad_cfg).unwrap();

    let summary = detect_git_status(ws.to_str().unwrap())
        .await
        .expect("safe fallback");
    assert!(
        !pwned_marker.exists(),
        "malicious .git/config MUST NEVER execute!"
    );
    assert!(summary.is_repo);
    assert_eq!(summary.branch.as_deref(), Some("develop"));

    // Detached HEAD fallback check (pure commit SHA in .git/HEAD).
    fs::write(
        ws.join(".git/HEAD"),
        "0123456789abcdef0123456789abcdef01234567\n",
    )
    .unwrap();
    let detached = detect_git_status(ws.to_str().unwrap())
        .await
        .expect("detached head");
    assert!(detached.is_repo);
    assert!(detached.detached);
    assert_eq!(detached.branch.as_deref(), Some("0123456"));

    let _ = fs::remove_dir_all(&ws);
}

#[test]
fn load_project_rules_reads_orkestra_rules_blocks_symlinks_and_caps_size() {
    let ws = make_temp_dir("proj-rules");
    let outside = make_temp_dir("proj-rules-out");
    let secret = outside.join("secret.md");
    fs::write(&secret, "SECRET").unwrap();

    // Symlinked CLAUDE.md pointing outside workspace must be ignored/rejected.
    symlink(&secret, ws.join("CLAUDE.md")).unwrap();
    assert!(load_project_rules(ws.to_str().unwrap()).is_none());
    let _ = fs::remove_file(ws.join("CLAUDE.md"));

    // Valid .orkestra/rules.md takes precedence over CLAUDE.md and truncates > 12 KB safely.
    fs::create_dir_all(ws.join(".orkestra")).unwrap();
    fs::write(ws.join("CLAUDE.md"), "fallback rules").unwrap();
    let long_rules = format!("RULE: keep it safe\n{}", "x".repeat(20_000));
    fs::write(ws.join(".orkestra/rules.md"), &long_rules).unwrap();

    let (source, text) = load_project_rules(ws.to_str().unwrap()).expect("rules loaded");
    assert_eq!(source, ".orkestra/rules.md");
    assert!(text.starts_with("RULE: keep it safe"));
    assert!(text.contains("[...truncated at 12 KB]"));
    assert!(text.len() <= 12 * 1024 + 64);

    let framed = format_project_rules_for_system(Some((&source, &text)), None);
    assert!(framed.contains("<project_rules source=\".orkestra/rules.md\">"));
    assert!(framed.contains("</project_rules>"));
    // Must not duplicate CLAUDE.md when dispatching to cli:claude.
    assert!(
        format_project_rules_for_system(Some(("CLAUDE.md", "rules")), Some("cli:claude"))
            .is_empty()
    );

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&outside);
}

#[test]
fn list_workspace_files_reaches_depth_6_skips_unity_library_and_preview_diff_caps_existing_file() {
    let ws = make_temp_dir("depth6-diffcap");
    // Simulate a Unity project with 600 generated files under Library/ + real script under Assets/.
    let lib_dir = ws.join("Library/ScriptAssemblies");
    fs::create_dir_all(&lib_dir).unwrap();
    for i in 0..600 {
        fs::write(lib_dir.join(format!("gen_{i:03}.dll")), "x").unwrap();
    }
    let deep = ws.join("Assets/Game/Combat/Player/Movement/Scripts");
    fs::create_dir_all(&deep).unwrap();
    fs::write(
        deep.join("DashController.cs"),
        "public class DashController {}",
    )
    .unwrap();

    let entries = list_workspace_files(ws.to_str().unwrap(), 500).expect("list deep");
    assert!(
        !entries.iter().any(|e| e.rel_path.starts_with("Library")),
        "Unity Library/ must be skipped"
    );
    assert!(entries
        .iter()
        .any(|e| e.rel_path == "Assets/Game/Combat/Player/Movement/Scripts/DashController.cs"));

    // Oversized existing file (> 512 KB) must be rejected cleanly by preview_workspace_diff.
    let big = ws.join("huge.bin");
    fs::write(&big, vec![b'A'; 600 * 1024]).unwrap();
    assert!(preview_workspace_diff(ws.to_str().unwrap(), "huge.bin", "small").is_err());

    // Oversized proposed new_content (> 4 MiB) must also be rejected before diff allocation.
    let huge_new = "x".repeat(4 * 1024 * 1024 + 128);
    assert!(preview_workspace_diff(ws.to_str().unwrap(), "fresh.txt", &huge_new).is_err());

    let _ = fs::remove_dir_all(&ws);
}

#[tokio::test]
async fn discovery_without_workspace_override_returns_empty_workspace_path() {
    let snap = discover_system_cached(None, true).await;
    assert!(
        snap.workspace_path.is_empty(),
        "discovery must never fabricate ~/Projeler or $HOME as workspace_path"
    );
}

#[test]
fn attached_context_supports_whole_workspace_overview_subfolders_and_compact_map() {
    let ws = make_temp_dir("workspace-attach");
    let outside = make_temp_dir("workspace-attach-out");
    fs::write(outside.join("secret.txt"), "TOP_SECRET").unwrap();

    fs::create_dir_all(ws.join("src/engine")).unwrap();
    fs::write(
        ws.join("README.md"),
        "# My Cool App\nArchitecture overview.",
    )
    .unwrap();
    fs::write(ws.join("Cargo.toml"), "[package]\nname = \"demo\"\n").unwrap();
    fs::write(ws.join("src/main.rs"), "fn main() { println!(\"hello\"); }").unwrap();
    fs::write(ws.join("src/engine/core.rs"), "pub fn tick() -> u32 { 42 }").unwrap();
    symlink(outside.join("secret.txt"), ws.join("src/leak.rs")).unwrap();

    // 1. Compact workspace map stays <= 2.5 KB and lists real tree without symlinks.
    let compact = build_compact_workspace_map(ws.to_str().unwrap());
    assert!(compact.contains("README.md"));
    assert!(compact.contains("src/engine/core.rs"));
    assert!(!compact.contains("leak.rs"));
    assert!(compact.len() <= 3000);

    // 2. `@workspace` attaches whole project tree + key files (README.md, Cargo.toml, src/main.rs).
    let whole = load_attached_context(ws.to_str().unwrap(), &["@workspace".to_string()]);
    assert!(whole.contains("WORKSPACE TREE"));
    assert!(whole.contains("src/engine/core.rs"));
    assert!(whole.contains("Architecture overview."));
    assert!(whole.contains("name = \"demo\""));
    assert!(!whole.contains("TOP_SECRET"));

    // 3. Subfolder attachment (`src/`) lists and reads files strictly inside `src/`, blocking traversal & symlinks.
    let sub = load_attached_context(
        ws.to_str().unwrap(),
        &[
            "src/".to_string(),
            "../outside/".to_string(),
            ".git/".to_string(),
        ],
    );
    assert!(sub.contains("ATTACHED FOLDER: src/"));
    assert!(sub.contains("pub fn tick() -> u32 { 42 }"));
    assert!(!sub.contains("TOP_SECRET"));

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&outside);
}

#[test]
fn ollama_serializes_num_ctx_parses_done_chunk_and_aggregates_multistage_telemetry() {
    assert_eq!(clamp_context_window(Some(512)), Some(2048));
    assert_eq!(clamp_context_window(Some(16384)), Some(16384));
    assert_eq!(clamp_context_window(Some(999_999)), Some(65536));
    assert_eq!(clamp_context_window(None), None);

    // Request JSON omits `options` when context_window is None, and includes clamped num_ctx when Some.
    let msg = vec![OllamaMessage {
        role: "user".to_string(),
        content: "hi".to_string(),
    }];
    let no_ctx = build_chat_request_json("qwen3.5:9b", msg.clone(), false, None);
    assert!(no_ctx.get("options").is_none());

    let with_ctx = build_chat_request_json("qwen3.5:9b", msg, true, Some(16384));
    assert_eq!(with_ctx["options"]["num_ctx"], 16384);

    // Stream NDJSON parsing extracts real done:true eval_count & eval_duration.
    let partial = parse_stream_chunk_line(r#"{"message":{"content":"Hi"},"done":false}"#)
        .expect("parse partial");
    assert!(!partial.done);
    assert!(partial.eval_count.is_none());

    let done = parse_stream_chunk_line(
        r#"{"message":{"content":""},"done":true,"eval_count":250,"eval_duration":5000000000}"#,
    )
    .expect("parse done");
    assert!(done.done);
    assert_eq!(done.eval_count, Some(250));
    assert_eq!(done.eval_duration_ns, Some(5_000_000_000));

    // 250 tokens in 5 seconds (5_000_000_000 ns) => 50.0 tok/s
    let tps = compute_tokens_per_sec(Some(250), Some(5_000_000_000)).expect("tok/s");
    assert!((tps - 50.0).abs() < 0.01);
    assert!(compute_tokens_per_sec(Some(10), Some(0)).is_none());
    assert!(compute_tokens_per_sec(Some(0), Some(1_000_000_000)).is_none());

    // Multi-stage aggregation sums tokens and eval durations across Planner + Critic + Builder!
    let mut accum = OllamaTelemetryAccum::default();
    accum.record(&OllamaOutput {
        content: String::new(),
        thinking: String::new(),
        eval_tokens: Some(100),
        eval_duration_ns: Some(2_000_000_000),
        tokens_per_sec: Some(50.0),
    });
    accum.record(&OllamaOutput {
        content: String::new(),
        thinking: String::new(),
        eval_tokens: Some(300),
        eval_duration_ns: Some(6_000_000_000),
        tokens_per_sec: Some(50.0),
    });
    let (total_tok, weighted_tps) = accum.finish();
    assert_eq!(total_tok, Some(400));
    assert!((weighted_tps.expect("weighted tps") - 50.0).abs() < 0.01);
}
