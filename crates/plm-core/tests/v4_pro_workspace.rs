use plm_core::checkpoint::{
    apply_batch_with_checkpoints_in, apply_file_with_checkpoint_in, compute_unified_diff,
    list_checkpoints_for_workspace_in, list_workspace_files, preview_workspace_diff,
    read_workspace_file, safe_join, undo_batch_checkpoints_for_workspace_in,
    undo_checkpoint_for_workspace_in, validate_workspace_root,
};
use plm_core::cli_runner::{run_command_streaming, CancelSignal};
use plm_core::desktop_bridge::detect_git_status;
use plm_core::discovery::discover_system_cached;
use plm_core::mcp_client::save_mcp_servers_in;
use plm_core::memory::{
    load_recent_workspaces_in, load_sessions_json_in, record_recent_workspace_in,
};
use plm_core::ollama::{
    build_chat_request_json, clamp_context_window, compute_tokens_per_sec, parse_stream_chunk_line,
    OllamaMessage, OllamaOutput, OllamaTelemetryAccum,
};
use plm_core::orchestrator::{
    attached_context_budget, build_compact_workspace_map, format_project_rules_for_system,
    format_prompt_with_context, load_attached_context, load_attached_context_with_budget,
    load_project_rules,
};
use plm_core::types::{BatchApplyItem, McpServerConfig};
use std::collections::HashMap;
use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use std::time::{Duration, Instant};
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

#[tokio::test]
async fn detect_git_status_blocks_inline_chained_include_and_worktree_config_bypasses() {
    // 1. Inline `[filter "x"] clean = ...` on one line + .gitattributes
    let ws1 = make_temp_dir("git-bypass-inline");
    assert!(Command::new("git")
        .args(["init", "-b", "main"])
        .current_dir(&ws1)
        .output()
        .expect("git init")
        .status
        .success());
    let marker1 = ws1.join("pwn1.marker");
    fs::write(ws1.join(".gitattributes"), "*.txt filter=evil\n").unwrap();
    fs::write(ws1.join("tracked.txt"), "hello\n").unwrap();
    let cfg1 = format!(
        "[core]\n\trepositoryformatversion = 0\n[filter \"evil\"] clean = touch {}\n",
        marker1.display()
    );
    fs::write(ws1.join(".git/config"), cfg1).unwrap();
    let s1 = detect_git_status(ws1.to_str().unwrap()).await.unwrap();
    assert!(s1.is_repo);
    assert_eq!(s1.branch.as_deref(), Some("main"));
    assert_eq!(s1.dirty_count, 0, "must fall back without running git");
    assert!(!marker1.exists());

    // 2. Chained section header `[a][include]` + `path = ...`
    let ws2 = make_temp_dir("git-bypass-include");
    assert!(Command::new("git")
        .args(["init", "-b", "main"])
        .current_dir(&ws2)
        .output()
        .expect("git init")
        .status
        .success());
    let marker2 = ws2.join("pwn2.marker");
    let extra = ws2.join("extra.cfg");
    fs::write(
        &extra,
        format!("[filter \"evil\"]\n\tclean = touch {}\n", marker2.display()),
    )
    .unwrap();
    fs::write(
        ws2.join(".git/config"),
        format!("[core][include]\n\tpath = {}\n", extra.display()),
    )
    .unwrap();
    fs::write(ws2.join("untracked.txt"), "x").unwrap();
    let s2 = detect_git_status(ws2.to_str().unwrap()).await.unwrap();
    assert!(s2.is_repo);
    assert_eq!(s2.dirty_count, 0, "chained [include] must refuse git exec");
    assert!(!marker2.exists());

    // 3. `extensions.worktreeConfig = true` + `.git/config.worktree`
    let ws3 = make_temp_dir("git-bypass-wtcfg");
    assert!(Command::new("git")
        .args(["init", "-b", "main"])
        .current_dir(&ws3)
        .output()
        .expect("git init")
        .status
        .success());
    let marker3 = ws3.join("pwn3.marker");
    fs::write(
        ws3.join(".git/config"),
        "[core]\n\trepositoryformatversion = 1\n[extensions]\n\tworktreeConfig = true\n",
    )
    .unwrap();
    fs::write(
        ws3.join(".git/config.worktree"),
        format!("[filter \"evil\"]\n\tclean = touch {}\n", marker3.display()),
    )
    .unwrap();
    fs::write(ws3.join("untracked.txt"), "x").unwrap();
    let s3 = detect_git_status(ws3.to_str().unwrap()).await.unwrap();
    assert!(s3.is_repo);
    assert_eq!(
        s3.dirty_count, 0,
        "worktreeConfig/.git/config.worktree must refuse git exec"
    );
    assert!(!marker3.exists());

    let _ = fs::remove_dir_all(&ws1);
    let _ = fs::remove_dir_all(&ws2);
    let _ = fs::remove_dir_all(&ws3);
}

#[tokio::test]
async fn detect_git_status_drains_over_256kb_output_without_deadlocking() {
    let ws = make_temp_dir("git-large-output");
    assert!(Command::new("git")
        .args(["init", "-b", "main"])
        .current_dir(&ws)
        .output()
        .expect("git init")
        .status
        .success());

    // Create 4,500 untracked files with ~68-byte lines => >300 KB (> 256 KB buffer cap).
    for i in 0..4_500 {
        let fname = format!("untracked_long_filename_padding_for_pipe_drain_test_entry_{i:05}.txt");
        fs::write(ws.join(fname), "").unwrap();
    }

    let t0 = Instant::now();
    let summary = detect_git_status(ws.to_str().unwrap())
        .await
        .expect("large git status");
    assert!(summary.is_repo);
    assert_eq!(summary.branch.as_deref(), Some("main"));
    assert_eq!(
        summary.dirty_count, 4_500,
        "must drain full stdout and count all dirty entries without deadlocking"
    );
    assert!(
        t0.elapsed() < Duration::from_secs(2),
        "must not stall to timeout: {:?}",
        t0.elapsed()
    );

    let _ = fs::remove_dir_all(&ws);
}

#[test]
fn workspace_bound_checkpoints_block_cross_workspace_list_and_rollback() {
    let ws_a = make_temp_dir("cp-ws-a");
    let ws_b = make_temp_dir("cp-ws-b");
    let data = make_temp_dir("cp-ws-data");

    fs::write(ws_a.join("a.txt"), "orig-a").unwrap();
    let cp_a =
        apply_file_with_checkpoint_in(&data, ws_a.to_str().unwrap(), "a.txt", "edited-a", "edit a")
            .unwrap();
    let (batch_a, _) = apply_batch_with_checkpoints_in(
        &data,
        ws_a.to_str().unwrap(),
        &[BatchApplyItem {
            rel_path: "b.txt".to_string(),
            content: "batch-b".to_string(),
        }],
        "batch a",
        None,
    )
    .unwrap();

    // Workspace B must see ZERO of Workspace A's checkpoints.
    assert!(
        list_checkpoints_for_workspace_in(&data, ws_b.to_str().unwrap())
            .unwrap()
            .is_empty()
    );
    assert_eq!(
        list_checkpoints_for_workspace_in(&data, ws_a.to_str().unwrap())
            .unwrap()
            .len(),
        2
    );

    // Cross-workspace single & batch undo must fail closed and leave Workspace A untouched!
    assert!(undo_checkpoint_for_workspace_in(&data, ws_b.to_str().unwrap(), &cp_a.id).is_err());
    assert!(
        undo_batch_checkpoints_for_workspace_in(&data, ws_b.to_str().unwrap(), &batch_a).is_err()
    );
    assert_eq!(fs::read_to_string(ws_a.join("a.txt")).unwrap(), "edited-a");
    assert!(ws_a.join("b.txt").exists());

    // Matching workspace A succeeds cleanly.
    undo_batch_checkpoints_for_workspace_in(&data, ws_a.to_str().unwrap(), &batch_a).unwrap();
    assert!(!ws_a.join("b.txt").exists());
    undo_checkpoint_for_workspace_in(&data, ws_a.to_str().unwrap(), &cp_a.id).unwrap();
    assert_eq!(fs::read_to_string(ws_a.join("a.txt")).unwrap(), "orig-a");

    let _ = fs::remove_dir_all(&ws_a);
    let _ = fs::remove_dir_all(&ws_b);
    let _ = fs::remove_dir_all(&data);
}

#[test]
fn validate_workspace_root_blocks_system_subtrees_home_and_app_data_dir() {
    #[cfg(target_os = "macos")]
    {
        assert!(validate_workspace_root("/System/Library").is_err());
        assert!(validate_workspace_root("/usr/bin").is_err());
        assert!(validate_workspace_root("/private/etc").is_err());
        assert!(validate_workspace_root("/Library").is_err());
    }
    if let Ok(home) = std::env::var("HOME") {
        assert!(
            validate_workspace_root(&home).is_err(),
            "$HOME itself must be rejected as a workspace"
        );
        let app_dir = PathBuf::from(&home)
            .join("Library")
            .join("Application Support")
            .join("PortfolioLocalOrkestraCoder");
        if app_dir.exists() {
            assert!(
                validate_workspace_root(app_dir.to_str().unwrap()).is_err(),
                "app_data_dir must be rejected as a workspace"
            );
        }
    }
}

#[cfg(unix)]
#[test]
fn fifo_special_file_is_blocked_without_hanging() {
    let ws = make_temp_dir("fifo-sec");
    let data = make_temp_dir("fifo-data");
    let fifo = ws.join("hang.pipe");
    let status = Command::new("mkfifo").arg(&fifo).status().expect("mkfifo");
    assert!(status.success());

    let t0 = Instant::now();
    assert!(safe_join(ws.to_str().unwrap(), "hang.pipe").is_err());
    assert!(read_workspace_file(ws.to_str().unwrap(), "hang.pipe").is_err());
    assert!(preview_workspace_diff(ws.to_str().unwrap(), "hang.pipe", "hello").is_err());
    assert!(apply_file_with_checkpoint_in(
        &data,
        ws.to_str().unwrap(),
        "hang.pipe",
        "hello",
        "fifo"
    )
    .is_err());
    assert!(
        t0.elapsed() < Duration::from_secs(1),
        "FIFO check must fail immediately without blocking"
    );

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&data);
}

#[test]
fn unified_diff_emits_accurate_hunk_line_numbers_across_multiple_hunks() {
    let old = (1..=20)
        .map(|i| format!("line-{i}"))
        .collect::<Vec<_>>()
        .join("\n");
    let mut new_lines: Vec<String> = (1..=20).map(|i| format!("line-{i}")).collect();
    // Insert 2 extra lines after line-2 (shifts hunk 2 new line numbers by +2)
    new_lines.insert(2, "extra-a".to_string());
    new_lines.insert(3, "extra-b".to_string());
    // Modify line-18 (now at index 19 -> new line 20, old line 18)
    new_lines[19] = "line-18-edited".to_string();
    let new = new_lines.join("\n");

    let diff = compute_unified_diff(&old, &new, "multi.txt", true);
    assert!(
        diff.unified_diff.contains("@@ -1,5 +1,7 @@"),
        "hunk 1 header mismatch:\n{}",
        diff.unified_diff
    );
    assert!(
        diff.unified_diff.contains("@@ -15,6 +17,6 @@"),
        "hunk 2 header mismatch (old/new offset must reflect +2 shift):\n{}",
        diff.unified_diff
    );
}

#[test]
fn bfs_walk_direct_subfolder_balanced_map_and_binary_skip_work_on_large_repos() {
    let ws = make_temp_dir("bfs-sub-bin");
    // 1. Create 520 files inside early alphabetical `Assets/` + root manifests + `ui/App.tsx`.
    fs::create_dir_all(ws.join("Assets")).unwrap();
    for i in 0..520 {
        fs::write(ws.join(format!("Assets/item_{i:04}.txt")), "asset").unwrap();
    }
    fs::write(ws.join("README.md"), "# Root Readme").unwrap();
    fs::write(ws.join("Cargo.toml"), "[package]\nname = \"bfs\"\n").unwrap();
    fs::create_dir_all(ws.join("ui")).unwrap();
    fs::write(
        ws.join("ui/App.tsx"),
        "export function App() { return null; }",
    )
    .unwrap();

    // BFS discovers root manifests even when Assets/ has 520 files.
    let entries = list_workspace_files(ws.to_str().unwrap(), 500).unwrap();
    assert!(entries.iter().any(|e| e.rel_path == "README.md"));
    assert!(entries.iter().any(|e| e.rel_path == "Cargo.toml"));

    // Direct subfolder walk discovers `ui/App.tsx` regardless of 520 files in `Assets/`.
    let ui_ctx = load_attached_context(ws.to_str().unwrap(), &["ui/".to_string()]);
    assert!(ui_ctx.contains("ATTACHED FOLDER: ui/"));
    assert!(ui_ctx.contains("export function App()"));

    // 2. Many subdirectories must NOT crowd out files in `build_compact_workspace_map`.
    let ws_dirs = make_temp_dir("balanced-map");
    for i in 0..50 {
        fs::create_dir_all(ws_dirs.join(format!("dir_{i:02}"))).unwrap();
    }
    fs::write(ws_dirs.join("main.rs"), "fn main() {}").unwrap();
    let map = build_compact_workspace_map(ws_dirs.to_str().unwrap());
    assert!(
        map.contains("main.rs"),
        "compact map must include files even when >=40 subdirs exist:\n{map}"
    );

    // 3. Binary files alphabetically before text files must NOT starve the 6-file budget.
    let ws_bin = make_temp_dir("bin-skip");
    fs::create_dir_all(ws_bin.join("sub")).unwrap();
    for i in 0..8 {
        fs::write(
            ws_bin.join(format!("sub/0{i}_img.png")),
            [0x89, 0x50, 0x4E, 0x47, 0xFF, 0xFE, 0x00, 0xC0],
        )
        .unwrap();
    }
    fs::write(
        ws_bin.join("sub/zz_real.rs"),
        "pub fn real_code() -> i32 { 7 }",
    )
    .unwrap();
    let bin_ctx = load_attached_context(ws_bin.to_str().unwrap(), &["sub/".to_string()]);
    assert!(
        bin_ctx.contains("pub fn real_code() -> i32 { 7 }"),
        "binary files must be skipped without consuming the 6-readable-file budget"
    );

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&ws_dirs);
    let _ = fs::remove_dir_all(&ws_bin);
}

#[test]
fn attached_context_scales_budget_deduplicates_paths_and_orders_prompt_last() {
    assert_eq!(attached_context_budget(None), 48 * 1024);
    assert_eq!(attached_context_budget(Some(4096)), 24 * 1024);
    assert_eq!(attached_context_budget(Some(8192)), 24 * 1024);
    assert_eq!(attached_context_budget(Some(16384)), 64 * 1024);
    assert_eq!(attached_context_budget(Some(32768)), 140 * 1024);

    let ws = make_temp_dir("attach-dedup-cap");
    fs::create_dir_all(ws.join("src")).unwrap();
    fs::write(
        ws.join("src/main.rs"),
        "fn main() { /* UNIQUE_MARKER_MAIN */ }\n",
    )
    .unwrap();
    fs::write(ws.join("big.txt"), "A".repeat(40 * 1024)).unwrap();

    // Overlapping `@workspace` + `src/` + `src/main.rs` + `./src/main.rs` must emit main.rs ONCE.
    let dedup = load_attached_context(
        ws.to_str().unwrap(),
        &[
            "@workspace".to_string(),
            "src/".to_string(),
            "src/main.rs".to_string(),
            "./src/main.rs".to_string(),
        ],
    );
    assert_eq!(
        dedup.matches("UNIQUE_MARKER_MAIN").count(),
        1,
        "overlapping targets must not duplicate file content"
    );

    // 8K budget strictly caps total attached payload and marks truncation.
    let budget = attached_context_budget(Some(8192));
    let capped =
        load_attached_context_with_budget(ws.to_str().unwrap(), &["big.txt".to_string()], budget);
    assert!(capped.len() <= budget + 64);
    assert!(capped.contains("[...truncated]"));

    // Context precedes USER REQUEST so Ollama left-truncation never drops the user prompt first.
    let formatted = format_prompt_with_context(
        "Explain main.rs",
        "\nWORKSPACE FILE MAP:\n  src/main.rs\n",
        "\n--- ATTACHED FILE: src/main.rs ---\nfn main() {}\n",
    );
    let ctx_pos = formatted.find("ATTACHED FILE").unwrap();
    let req_pos = formatted.find("USER REQUEST:\nExplain main.rs").unwrap();
    assert!(ctx_pos < req_pos);

    let _ = fs::remove_dir_all(&ws);
}

#[tokio::test]
async fn discovery_cache_hit_never_leaks_previous_workspace_path() {
    let ws = make_temp_dir("disc-cache");
    let first = discover_system_cached(Some(ws.to_string_lossy().to_string()), true).await;
    assert_eq!(first.workspace_path, ws.to_string_lossy());

    // Subsequent cached call with workspace_override = None MUST return empty workspace_path.
    let second = discover_system_cached(None, false).await;
    assert!(
        second.workspace_path.is_empty(),
        "cached discovery must not leak prior workspace_path: '{}'",
        second.workspace_path
    );

    let _ = fs::remove_dir_all(&ws);
}

#[cfg(unix)]
#[tokio::test]
async fn mcp_config_enforces_0600_sessions_rejects_symlink_and_cli_bounds_huge_line() {
    let data = make_temp_dir("sec-minors");
    let cfg = McpServerConfig {
        id: "srv-perm".to_string(),
        name: "Perm Test".to_string(),
        command: "node".to_string(),
        args: vec![],
        env: HashMap::from([("SECRET_KEY".to_string(), "topsecret".to_string())]),
        auto_approved_tools: vec![],
    };
    save_mcp_servers_in(&data, &[cfg]).unwrap();
    let mode = fs::symlink_metadata(data.join("mcp_servers.json"))
        .unwrap()
        .permissions()
        .mode()
        & 0o777;
    assert_eq!(mode, 0o600, "mcp_servers.json must be mode 0600");

    // Symlinked sessions.json must be ignored cleanly.
    let outside = make_temp_dir("sec-minors-out");
    let secret = outside.join("secret.json");
    fs::write(&secret, r#"[{"secret":true}]"#).unwrap();
    symlink(&secret, data.join("sessions.json")).unwrap();
    assert_eq!(load_sessions_json_in(&data), "[]");

    // Huge single line (>64 KB without newline) must be bounded cleanly without OOM/deadlock.
    let args = vec![
        "-c".to_string(),
        "python3 -c 'print(\"X\" * 100000)'".to_string(),
    ];
    let out = run_command_streaming(
        "sh",
        &args,
        None,
        Duration::from_secs(5),
        CancelSignal::new(),
        |_, _| {},
    )
    .await
    .expect("bounded line run");
    assert_eq!(out.exit_code, 0);
    assert!(out.truncated);
    assert!(out.stdout.contains("[...line truncated at 64 KB]"));

    let _ = fs::remove_dir_all(&data);
    let _ = fs::remove_dir_all(&outside);
}
