use plm_core::checkpoint::{
    apply_batch_with_checkpoints_in, compute_unified_diff, preview_workspace_diff,
    undo_batch_checkpoints_in,
};
use plm_core::desktop_bridge::{detect_project_environment, validate_desktop_launch};
use plm_core::types::BatchApplyItem;
use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::PathBuf;
use uuid::Uuid;

fn make_temp_dir(label: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("plm-v3-{label}-{}", Uuid::new_v4()));
    fs::create_dir_all(&dir).expect("create temp dir");
    dir
}

#[test]
fn detects_unity_project_and_extracts_editor_version() {
    let ws = make_temp_dir("unity-detect");
    fs::create_dir_all(ws.join("Assets/Scripts")).expect("create Assets");
    fs::create_dir_all(ws.join("ProjectSettings")).expect("create ProjectSettings");
    fs::write(
        ws.join("ProjectSettings/ProjectVersion.txt"),
        "m_EditorVersion: 6000.0.32f1\nm_EditorVersionWithRevision: 6000.0.32f1 (abc)\n",
    )
    .expect("write ProjectVersion");

    let env = detect_project_environment(ws.to_str().unwrap()).expect("detect env");
    assert_eq!(env.kind, "unity");
    assert_eq!(env.unity_version.as_deref(), Some("6000.0.32f1"));

    let _ = fs::remove_dir_all(&ws);
}

#[test]
fn detects_rust_and_node_project_kinds() {
    let rust_ws = make_temp_dir("rust-detect");
    fs::write(rust_ws.join("Cargo.toml"), "[package]\nname = \"demo\"\n").unwrap();
    let rust_env = detect_project_environment(rust_ws.to_str().unwrap()).unwrap();
    assert_eq!(rust_env.kind, "rust");
    assert!(rust_env.unity_version.is_none());

    let node_ws = make_temp_dir("node-detect");
    fs::write(node_ws.join("package.json"), "{\"name\":\"demo\"}").unwrap();
    let node_env = detect_project_environment(node_ws.to_str().unwrap()).unwrap();
    assert_eq!(node_env.kind, "node");

    let _ = fs::remove_dir_all(&rust_ws);
    let _ = fs::remove_dir_all(&node_ws);
}

#[test]
fn desktop_bridge_rejects_disallowed_app_and_symlink_escape() {
    let ws = make_temp_dir("bridge-sec");
    let outside = make_temp_dir("bridge-outside");
    let secret = outside.join("secret.txt");
    fs::write(&secret, "top-secret").unwrap();
    fs::write(ws.join("main.rs"), "fn main() {}\n").unwrap();
    symlink(&secret, ws.join("escape.txt")).unwrap();

    // Disallowed app id rejected before spawning anything.
    assert!(validate_desktop_launch(ws.to_str().unwrap(), "terminal", None, None).is_err());
    assert!(validate_desktop_launch(ws.to_str().unwrap(), "osascript", None, None).is_err());

    // Traversal rejected.
    assert!(validate_desktop_launch(
        ws.to_str().unwrap(),
        "vscode",
        Some("../../.ssh/id_rsa"),
        Some(10)
    )
    .is_err());

    // Symlink escape rejected.
    assert!(
        validate_desktop_launch(ws.to_str().unwrap(), "vscode", Some("escape.txt"), Some(1))
            .is_err()
    );

    // Valid finder reveal returns shell-free ("open", ["-R", canonical_path]).
    let (bin, args) =
        validate_desktop_launch(ws.to_str().unwrap(), "finder", Some("main.rs"), None)
            .expect("valid finder launch");
    assert_eq!(bin, "open");
    assert_eq!(args.len(), 2);
    assert_eq!(args[0], "-R");
    assert!(args[1].ends_with("main.rs"));

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&outside);
}

#[test]
fn compute_unified_diff_counts_additions_removals_and_enforces_line_cap() {
    let diff = compute_unified_diff("a\nb\nc\n", "a\nx\nc\nd\n", "src/lib.rs", true);
    assert_eq!(diff.rel_path, "src/lib.rs");
    assert!(diff.existed_before);
    assert_eq!(diff.added_lines, 2);
    assert_eq!(diff.removed_lines, 1);
    assert!(!diff.truncated);
    assert!(diff.unified_diff.contains("-b"));
    assert!(diff.unified_diff.contains("+x"));
    assert!(diff.unified_diff.contains("+d"));

    // Large input beyond 5000-line cap must truncate cleanly without panic.
    let huge_old = "line\n".repeat(5500);
    let huge_new = "other\n".repeat(5500);
    let capped = compute_unified_diff(&huge_old, &huge_new, "big.txt", true);
    assert!(capped.truncated);
}

#[test]
fn batch_apply_prevalidates_all_targets_before_mutating_disk() {
    let ws = make_temp_dir("batch-preval");
    let data = make_temp_dir("batch-preval-data");

    let items = vec![
        BatchApplyItem {
            rel_path: "src/ok.txt".to_string(),
            content: "should not be written".to_string(),
        },
        BatchApplyItem {
            rel_path: "../escape.txt".to_string(),
            content: "bad".to_string(),
        },
    ];

    let res =
        apply_batch_with_checkpoints_in(&data, ws.to_str().unwrap(), &items, "invalid batch", None);
    assert!(res.is_err());
    // Entry #1 MUST NOT have been created on disk!
    assert!(!ws.join("src/ok.txt").exists());

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&data);
}

#[test]
fn multi_turn_same_file_batch_rollback_restores_exact_pre_run_state() {
    let ws = make_temp_dir("batch-multi");
    let data = make_temp_dir("batch-multi-data");

    let existing = ws.join("a.sh");
    fs::write(&existing, "#!/bin/sh\necho orig\n").unwrap();
    fs::set_permissions(&existing, fs::Permissions::from_mode(0o755)).unwrap();

    // Preview diff on existing file
    let preview = preview_workspace_diff(ws.to_str().unwrap(), "a.sh", "#!/bin/sh\necho turn1\n")
        .expect("preview diff");
    assert!(preview.existed_before);
    assert_eq!(preview.added_lines, 1);
    assert_eq!(preview.removed_lines, 1);

    // Turn 1: update existing a.sh + create brand-new b.txt under a fresh batch_id.
    let (batch_id, turn1_recs) = apply_batch_with_checkpoints_in(
        &data,
        ws.to_str().unwrap(),
        &[
            BatchApplyItem {
                rel_path: "a.sh".to_string(),
                content: "#!/bin/sh\necho turn1\n".to_string(),
            },
            BatchApplyItem {
                rel_path: "b.txt".to_string(),
                content: "turn1 new file".to_string(),
            },
        ],
        "turn 1",
        None,
    )
    .expect("turn 1 apply");
    assert_eq!(turn1_recs.len(), 2);

    // Turn 2: overwrite newly created b.txt again under the SAME batch_id!
    let (batch_id_2, turn2_recs) = apply_batch_with_checkpoints_in(
        &data,
        ws.to_str().unwrap(),
        &[BatchApplyItem {
            rel_path: "b.txt".to_string(),
            content: "turn2 refined file".to_string(),
        }],
        "turn 2",
        Some(&batch_id),
    )
    .expect("turn 2 apply");
    assert_eq!(batch_id_2, batch_id);
    assert_eq!(turn2_recs.len(), 1);
    assert_eq!(
        fs::read_to_string(ws.join("b.txt")).unwrap(),
        "turn2 refined file"
    );

    // Reverse-order batch rollback must restore a.sh (with 0o755!) AND cleanly delete b.txt!
    let restored = undo_batch_checkpoints_in(&data, &batch_id).expect("undo batch");
    assert_eq!(restored.len(), 3);
    assert_eq!(
        fs::read_to_string(&existing).unwrap(),
        "#!/bin/sh\necho orig\n"
    );
    assert_eq!(
        fs::symlink_metadata(&existing)
            .unwrap()
            .permissions()
            .mode()
            & 0o777,
        0o755
    );
    assert!(!ws.join("b.txt").exists());

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&data);
}

#[test]
fn unity_editor_version_rejects_path_traversal_and_absolute_paths() {
    let ws = make_temp_dir("unity-evil-ver");
    fs::create_dir_all(ws.join("Assets")).unwrap();
    fs::create_dir_all(ws.join("ProjectSettings")).unwrap();
    fs::write(
        ws.join("ProjectSettings/ProjectVersion.txt"),
        "m_EditorVersion: /tmp/evil-unity\n",
    )
    .unwrap();

    let env = detect_project_environment(ws.to_str().unwrap()).unwrap();
    // Malicious path-like m_EditorVersion must be rejected (None), never trusted.
    assert_eq!(env.unity_version, None);

    fs::write(
        ws.join("ProjectSettings/ProjectVersion.txt"),
        "m_EditorVersion: ../../tmp/evil\n",
    )
    .unwrap();
    let env2 = detect_project_environment(ws.to_str().unwrap()).unwrap();
    assert_eq!(env2.unity_version, None);

    let _ = fs::remove_dir_all(&ws);
}

#[test]
fn case_insensitive_git_directory_is_blocked() {
    let ws = make_temp_dir("case-git");
    let data = make_temp_dir("case-git-data");

    let res = apply_batch_with_checkpoints_in(
        &data,
        ws.to_str().unwrap(),
        &[BatchApplyItem {
            rel_path: ".GIT/hooks/pre-commit".to_string(),
            content: "#!/bin/sh\necho pwn\n".to_string(),
        }],
        "case git test",
        None,
    );
    assert!(res.is_err());
    assert!(!ws.join(".GIT").exists());

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&data);
}

#[test]
fn batch_apply_rejects_duplicate_normalized_paths_and_never_splits_active_batch_on_eviction() {
    let ws = make_temp_dir("batch-dup-evict");
    let data = make_temp_dir("batch-dup-evict-data");

    // Duplicate normalized target within a single batch must be rejected before writing.
    let dup_res = apply_batch_with_checkpoints_in(
        &data,
        ws.to_str().unwrap(),
        &[
            BatchApplyItem {
                rel_path: "foo.txt".to_string(),
                content: "one".to_string(),
            },
            BatchApplyItem {
                rel_path: "./foo.txt".to_string(),
                content: "two".to_string(),
            },
        ],
        "dup test",
        None,
    );
    assert!(dup_res.is_err());
    assert!(!ws.join("foo.txt").exists());

    // Fill 25 single-file checkpoints first, then run a 2-turn batch of 10 files (total 35 > 30).
    // Eviction must drop OLD unrelated checkpoints, NEVER split the active batch!
    for i in 0..25 {
        apply_batch_with_checkpoints_in(
            &data,
            ws.to_str().unwrap(),
            &[BatchApplyItem {
                rel_path: format!("old_{i}.txt"),
                content: format!("old {i}"),
            }],
            "old",
            None,
        )
        .unwrap();
    }

    let turn1_items: Vec<BatchApplyItem> = (0..6)
        .map(|i| BatchApplyItem {
            rel_path: format!("active_{i}.txt"),
            content: "t1".to_string(),
        })
        .collect();
    let (bid, _) =
        apply_batch_with_checkpoints_in(&data, ws.to_str().unwrap(), &turn1_items, "t1", None)
            .unwrap();

    let turn2_items: Vec<BatchApplyItem> = (0..6)
        .map(|i| BatchApplyItem {
            rel_path: format!("active_{i}.txt"),
            content: "t2".to_string(),
        })
        .collect();
    apply_batch_with_checkpoints_in(&data, ws.to_str().unwrap(), &turn2_items, "t2", Some(&bid))
        .unwrap();

    // Rolling back the active batch MUST cleanly delete ALL 6 newly created files!
    undo_batch_checkpoints_in(&data, &bid).expect("undo active batch intact");
    for i in 0..6 {
        assert!(!ws.join(format!("active_{i}.txt")).exists());
    }

    let _ = fs::remove_dir_all(&ws);
    let _ = fs::remove_dir_all(&data);
}
