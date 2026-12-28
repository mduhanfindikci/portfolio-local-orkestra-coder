use crate::discovery::enriched_path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

pub async fn run_local_cli<FLine>(
    cli_id: &str,
    prompt: &str,
    workspace: Option<&str>,
    cancel: Arc<AtomicBool>,
    mut on_line: FLine,
) -> Result<String, String>
where
    FLine: FnMut(&str) + Send,
{
    let (bin, args): (&str, Vec<&str>) = match cli_id {
        "cli:opencode" => ("opencode", vec!["run", prompt]),
        "cli:claude" => ("claude", vec!["-p", prompt]),
        "cli:gemini" => ("gemini", vec!["-p", prompt]),
        "cli:codex" => ("codex", vec!["exec", prompt]),
        _ => return Err(format!("Unsupported CLI runtime: {cli_id}")),
    };

    let mut cmd = Command::new(bin);
    cmd.args(args)
        .env("PATH", enriched_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if let Some(dir) = workspace {
        if std::path::Path::new(dir).exists() {
            cmd.current_dir(dir);
        }
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start {bin}: {e}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture stdout".to_string())?;
    let mut reader = BufReader::new(stdout).lines();
    let mut collected = String::new();

    while let Ok(Some(line)) = reader.next_line().await {
        if cancel.load(Ordering::Relaxed) {
            let _ = child.kill().await;
            break;
        }
        on_line(&line);
        collected.push_str(&line);
        collected.push('\n');
    }

    let _ = child.wait().await;
    Ok(collected)
}
