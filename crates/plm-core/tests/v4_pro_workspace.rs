use plm_core::checkpoint::{list_workspace_files, preview_workspace_diff};
use plm_core::desktop_bridge::detect_git_status;
use plm_core::memory::{load_recent_workspaces_in, record_recent_workspace_in};
use plm_core::orchestrator::load_project_rules;
use std::fs;
use std::os::unix::fs::symlink;
use std::path::PathBuf;
use std::process::Command;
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
fn detect_git_status_reads_branch_and_dirty_count_cleanly() {
    let ws = make_temp_dir("git-status");
    // Non-git folder returns is_repo = false.
    let plain = detect_git_status(ws.to_str().unwrap()).expect("non-git status");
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

    let repo = detect_git_status(ws.to_str().unwrap()).expect("git status");
    assert!(repo.is_repo);
    assert_eq!(repo.branch.as_deref(), Some("main"));
    assert_eq!(repo.dirty_count, 2);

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
    assert!(text.len() <= 12 * 1024 + 64);

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&outside);
}

#[test]
fn list_workspace_files_reaches_depth_6_and_preview_diff_caps_oversized_existing_file() {
    let ws = make_temp_dir("depth6-diffcap");
    let deep = ws.join("Assets/Game/Combat/Player/Movement/Scripts");
    fs::create_dir_all(&deep).unwrap();
    fs::write(
        deep.join("DashController.cs"),
        "public class DashController {}",
    )
    .unwrap();

    let entries = list_workspace_files(ws.to_str().unwrap(), 500).expect("list deep");
    assert!(entries
        .iter()
        .any(|e| e.rel_path == "Assets/Game/Combat/Player/Movement/Scripts/DashController.cs"));

    // Oversized existing file (> 512 KB) must be rejected cleanly by preview_workspace_diff.
    let big = ws.join("huge.bin");
    fs::write(&big, vec![b'A'; 600 * 1024]).unwrap();
    assert!(preview_workspace_diff(ws.to_str().unwrap(), "huge.bin", "small").is_err());

    let _ = fs::remove_dir_all(&ws);
}

#[test]
fn ollama_clamp_context_window_and_compute_real_tok_per_sec() {
    use plm_core::ollama::{clamp_context_window, compute_tokens_per_sec};

    assert_eq!(clamp_context_window(Some(512)), Some(2048));
    assert_eq!(clamp_context_window(Some(16384)), Some(16384));
    assert_eq!(clamp_context_window(Some(999_999)), Some(65536));
    assert_eq!(clamp_context_window(None), None);

    // 250 tokens in 5 seconds (5_000_000_000 ns) => 50.0 tok/s
    let tps = compute_tokens_per_sec(Some(250), Some(5_000_000_000)).expect("tok/s");
    assert!((tps - 50.0).abs() < 0.01);
    // Zero duration or zero tokens returns None (never NaN/Inf).
    assert!(compute_tokens_per_sec(Some(10), Some(0)).is_none());
    assert!(compute_tokens_per_sec(Some(0), Some(1_000_000_000)).is_none());
}
