use plm_core::desktop_bridge::{detect_project_environment, validate_desktop_launch};
use std::fs;
use std::os::unix::fs::symlink;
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
