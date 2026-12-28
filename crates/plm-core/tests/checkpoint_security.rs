use plm_core::checkpoint::{
    apply_file_with_checkpoint_in, list_checkpoints_in, list_workspace_files, read_workspace_file,
    safe_join, sha256_hex, undo_checkpoint_in, validate_workspace_root,
};
use plm_core::memory::{load_sessions_json_in, save_sessions_json_in};
use std::fs;
use std::path::PathBuf;
use std::thread;
use uuid::Uuid;

struct TempSandbox {
    root: PathBuf,
    workspace: PathBuf,
    outside: PathBuf,
    data_dir: PathBuf,
}

impl TempSandbox {
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!("plm-test-{name}-{}", Uuid::new_v4()));
        let workspace = root.join("workspace");
        let outside = root.join("outside");
        let data_dir = root.join("app-data");
        fs::create_dir_all(&workspace).expect("create workspace");
        fs::create_dir_all(&outside).expect("create outside");
        fs::create_dir_all(&data_dir).expect("create data_dir");
        Self {
            root,
            workspace,
            outside,
            data_dir,
        }
    }

    fn ws_str(&self) -> String {
        self.workspace.to_string_lossy().to_string()
    }
}

impl Drop for TempSandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[test]
fn rejects_parent_path_traversal_and_special_paths() {
    let sb = TempSandbox::new("traversal");
    assert!(safe_join(&sb.ws_str(), "../outside/secret.txt").is_err());
    assert!(safe_join(&sb.ws_str(), "sub/../../outside/secret.txt").is_err());
    assert!(safe_join(&sb.ws_str(), "/etc/passwd").is_err());
    assert!(safe_join(&sb.ws_str(), "bad\\path.txt").is_err());
    assert!(safe_join(&sb.ws_str(), "bad\0name.txt").is_err());
    assert!(safe_join(&sb.ws_str(), ".git/config").is_err());
    assert!(safe_join(&sb.ws_str(), "").is_err());
}

#[test]
fn allows_legitimate_double_dot_filename() {
    let sb = TempSandbox::new("double-dot");
    let resolved = safe_join(&sb.ws_str(), "notes..v2.md").expect("valid filename");
    assert!(resolved.ends_with("notes..v2.md"));
}

#[test]
fn blocks_forbidden_system_workspaces() {
    assert!(validate_workspace_root("/").is_err());
    assert!(validate_workspace_root("/etc").is_err());
    assert!(validate_workspace_root("").is_err());
}

#[cfg(unix)]
#[test]
fn blocks_symlink_file_and_directory_escape() {
    use std::os::unix::fs::symlink;

    let sb = TempSandbox::new("symlinks");
    let secret = sb.outside.join("secret.txt");
    fs::write(&secret, "TOP_SECRET").expect("write secret");

    // 1. Direct file symlink pointing outside workspace
    let link_file = sb.workspace.join("leak.txt");
    symlink(&secret, &link_file).expect("create file symlink");
    assert!(read_workspace_file(&sb.ws_str(), "leak.txt").is_err());
    assert!(apply_file_with_checkpoint_in(
        &sb.data_dir,
        &sb.ws_str(),
        "leak.txt",
        "HACKED",
        "test"
    )
    .is_err());
    assert_eq!(fs::read_to_string(&secret).unwrap(), "TOP_SECRET");

    // 2. Directory symlink pointing outside workspace
    let link_dir = sb.workspace.join("escape_dir");
    symlink(&sb.outside, &link_dir).expect("create dir symlink");
    assert!(apply_file_with_checkpoint_in(
        &sb.data_dir,
        &sb.ws_str(),
        "escape_dir/pwned.txt",
        "BAD",
        "test"
    )
    .is_err());
    assert!(!sb.outside.join("pwned.txt").exists());

    // 3. walk_dir skips symlinks
    fs::write(sb.workspace.join("real.txt"), "ok").expect("write real");
    let listed = list_workspace_files(&sb.ws_str(), 50).expect("list files");
    assert!(listed.iter().any(|e| e.rel_path == "real.txt"));
    assert!(!listed.iter().any(|e| e.rel_path.contains("leak.txt")));
    assert!(!listed.iter().any(|e| e.rel_path.contains("escape_dir")));
}

#[cfg(unix)]
#[test]
fn atomic_write_preserves_unix_permissions_on_apply_and_undo() {
    use std::os::unix::fs::PermissionsExt;

    let sb = TempSandbox::new("perms");
    let script = sb.workspace.join("run.sh");
    fs::write(&script, "#!/bin/sh\necho old\n").expect("write script");
    fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).expect("chmod 755");

    let cp = apply_file_with_checkpoint_in(
        &sb.data_dir,
        &sb.ws_str(),
        "run.sh",
        "#!/bin/sh\necho new\n",
        "update",
    )
    .expect("apply");

    let mode_after_apply = fs::metadata(&script).unwrap().permissions().mode() & 0o777;
    assert_eq!(mode_after_apply, 0o755);
    assert_eq!(
        fs::read_to_string(&script).unwrap(),
        "#!/bin/sh\necho new\n"
    );

    undo_checkpoint_in(&sb.data_dir, &cp.id).expect("undo");
    let mode_after_undo = fs::metadata(&script).unwrap().permissions().mode() & 0o777;
    assert_eq!(mode_after_undo, 0o755);
    assert_eq!(
        fs::read_to_string(&script).unwrap(),
        "#!/bin/sh\necho old\n"
    );
}

#[test]
fn rollback_removes_newly_created_file_and_detects_corrupted_backup() {
    let sb = TempSandbox::new("rollback-integrity");

    // 1. Newly created file removed on undo
    let cp_new = apply_file_with_checkpoint_in(
        &sb.data_dir,
        &sb.ws_str(),
        "nested/fresh.ts",
        "export const x = 1;\n",
        "create",
    )
    .expect("create new");
    assert!(sb.workspace.join("nested/fresh.ts").exists());
    undo_checkpoint_in(&sb.data_dir, &cp_new.id).expect("undo new");
    assert!(!sb.workspace.join("nested/fresh.ts").exists());

    // 2. Existing file with tampered backup aborts rollback cleanly
    let existing = sb.workspace.join("keep.txt");
    fs::write(&existing, "v1").expect("write v1");
    let cp_upd =
        apply_file_with_checkpoint_in(&sb.data_dir, &sb.ws_str(), "keep.txt", "v2", "update")
            .expect("apply v2");
    assert_eq!(cp_upd.backup_sha256, Some(sha256_hex(b"v1")));

    // Corrupt backup file
    let bak = sb
        .data_dir
        .join("checkpoints")
        .join(format!("{}.bak", cp_upd.id));
    fs::write(&bak, "CORRUPTED").expect("tamper backup");

    let undo_err = undo_checkpoint_in(&sb.data_dir, &cp_upd.id);
    assert!(undo_err.is_err());
    // Workspace file must remain intact ("v2"), not overwritten with "CORRUPTED"
    assert_eq!(fs::read_to_string(&existing).unwrap(), "v2");
}

#[test]
fn concurrent_checkpoints_and_orphan_bak_eviction() {
    let sb = TempSandbox::new("concurrency");
    let mut handles = Vec::new();

    for i in 0..8 {
        let data_dir = sb.data_dir.clone();
        let ws = sb.ws_str();
        handles.push(thread::spawn(move || {
            let rel = format!("file_{i}.txt");
            apply_file_with_checkpoint_in(&data_dir, &ws, &rel, &format!("v1-{i}"), "init")
                .expect("init");
            apply_file_with_checkpoint_in(&data_dir, &ws, &rel, &format!("v2-{i}"), "upd")
                .expect("upd");
        }));
    }
    for h in handles {
        h.join().expect("thread join");
    }

    let records = list_checkpoints_in(&sb.data_dir);
    assert_eq!(records.len(), 16);

    // Push past 30 to verify eviction removes orphan .bak files
    let shared = sb.workspace.join("evict.txt");
    fs::write(&shared, "base").expect("base");
    let mut all_ids = Vec::new();
    for i in 0..35 {
        let cp = apply_file_with_checkpoint_in(
            &sb.data_dir,
            &sb.ws_str(),
            "evict.txt",
            &format!("iter-{i}"),
            "evict",
        )
        .expect("evict iter");
        all_ids.push(cp.id);
    }

    let kept = list_checkpoints_in(&sb.data_dir);
    assert_eq!(kept.len(), 30);
    // Earliest evicted backup must no longer exist on disk
    let oldest_bak = sb
        .data_dir
        .join("checkpoints")
        .join(format!("{}.bak", all_ids[0]));
    assert!(!oldest_bak.exists());
}

#[test]
fn memory_saves_atomically_and_preserves_corrupt_sessions_backup() {
    let sb = TempSandbox::new("memory");
    save_sessions_json_in(&sb.data_dir, r#"[{"id":"s1"}]"#).expect("save valid");
    assert_eq!(load_sessions_json_in(&sb.data_dir), r#"[{"id":"s1"}]"#);
    assert!(save_sessions_json_in(&sb.data_dir, "{invalid json").is_err());

    // Simulate corruption on disk
    fs::write(sb.data_dir.join("sessions.json"), "not-json").expect("corrupt");
    assert_eq!(load_sessions_json_in(&sb.data_dir), "[]");

    // Ensure corrupt backup file was created instead of silent data loss
    let has_corrupt_bak = fs::read_dir(&sb.data_dir).unwrap().flatten().any(|e| {
        e.file_name()
            .to_string_lossy()
            .contains("sessions.corrupt.")
    });
    assert!(has_corrupt_bak);
}

#[test]
fn sha256_matches_nist_standard_vector() {
    assert_eq!(
        sha256_hex(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
}
