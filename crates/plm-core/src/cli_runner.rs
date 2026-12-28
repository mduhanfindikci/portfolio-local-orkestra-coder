use crate::checkpoint::validate_workspace_root;
use crate::discovery::enriched_path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Notify;

const MAX_CAPTURE_BYTES: usize = 2 * 1024 * 1024;
const MAX_PROMPT_BYTES: usize = 256 * 1024;
pub const DEFAULT_CLI_TIMEOUT: Duration = Duration::from_secs(120);

/// Cooperative cancellation signal supporting instant async wakeup via `tokio::select!`.
#[derive(Debug, Clone, Default)]
pub struct CancelSignal {
    flag: Arc<AtomicBool>,
    notify: Arc<Notify>,
}

impl CancelSignal {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn cancel(&self) {
        self.flag.store(true, Ordering::SeqCst);
        self.notify.notify_waiters();
    }

    pub fn is_cancelled(&self) -> bool {
        self.flag.load(Ordering::SeqCst)
    }

    pub async fn cancelled(&self) {
        // Register notification BEFORE re-checking flag to avoid lost-wakeup races.
        let notified = self.notify.notified();
        if self.is_cancelled() {
            return;
        }
        notified.await;
    }
}

#[derive(Debug, Clone)]
pub struct CommandRunOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub cancelled: bool,
    pub truncated: bool,
}

fn push_bounded(buf: &mut String, line: &str, truncated: &mut bool) {
    if buf.len() + line.len() < MAX_CAPTURE_BYTES {
        buf.push_str(line);
        buf.push('\n');
    } else {
        *truncated = true;
    }
}

/// Runs a whitelisted binary without invoking a shell, draining stdout and stderr concurrently
/// to prevent pipe-buffer deadlocks, enforcing timeout, instant cancellation, and exit-code checks.
pub async fn run_command_streaming<FLine>(
    bin: &str,
    args: &[String],
    workspace: Option<&str>,
    timeout: Duration,
    cancel: CancelSignal,
    on_line: FLine,
) -> Result<CommandRunOutput, String>
where
    FLine: Fn(&str, bool) + Send + Sync + 'static,
{
    let mut cmd = Command::new(bin);
    cmd.args(args)
        .env("PATH", enriched_path())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);

    if let Some(dir) = workspace {
        let valid = validate_workspace_root(dir)?;
        cmd.current_dir(valid);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start '{bin}': {e}"))?;

    let stdout_pipe = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture stdout pipe".to_string())?;
    let stderr_pipe = child
        .stderr
        .take()
        .ok_or_else(|| "Failed to capture stderr pipe".to_string())?;

    let on_line = Arc::new(on_line);
    let cb_out = on_line.clone();
    let cb_err = on_line;

    // Drain stdout and stderr concurrently on separate tasks so neither pipe buffer can deadlock.
    let stdout_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stdout_pipe).lines();
        let mut collected = String::new();
        let mut truncated = false;
        while let Ok(Some(line)) = reader.next_line().await {
            cb_out(&line, false);
            push_bounded(&mut collected, &line, &mut truncated);
        }
        (collected, truncated)
    });

    let stderr_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stderr_pipe).lines();
        let mut collected = String::new();
        let mut truncated = false;
        while let Ok(Some(line)) = reader.next_line().await {
            cb_err(&line, true);
            push_bounded(&mut collected, &line, &mut truncated);
        }
        (collected, truncated)
    });

    enum WaitOutcome {
        Exited(std::io::Result<std::process::ExitStatus>),
        Cancelled,
        TimedOut,
    }

    let outcome = tokio::select! {
        biased;
        _ = cancel.cancelled() => WaitOutcome::Cancelled,
        res = child.wait() => WaitOutcome::Exited(res),
        _ = tokio::time::sleep(timeout) => WaitOutcome::TimedOut,
    };

    match outcome {
        WaitOutcome::Cancelled => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            stdout_task.abort();
            stderr_task.abort();
            Ok(CommandRunOutput {
                stdout: String::new(),
                stderr: String::new(),
                exit_code: -1,
                cancelled: true,
                truncated: false,
            })
        }
        WaitOutcome::TimedOut => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            stdout_task.abort();
            stderr_task.abort();
            Err(format!(
                "Command '{bin}' timed out after {}s and was terminated.",
                timeout.as_secs()
            ))
        }
        WaitOutcome::Exited(wait_res) => {
            let status = wait_res.map_err(|e| format!("Failed waiting for '{bin}': {e}"))?;
            let (stdout, trunc_out) = stdout_task.await.unwrap_or_default();
            let (stderr, trunc_err) = stderr_task.await.unwrap_or_default();
            let code = status.code().unwrap_or(-1);

            Ok(CommandRunOutput {
                stdout,
                stderr,
                exit_code: code,
                cancelled: false,
                truncated: trunc_out || trunc_err,
            })
        }
    }
}

/// Sanitizes a user prompt passed as a CLI positional/option value so leading `-`
/// cannot be parsed as an unintended command-line flag.
pub fn sanitize_cli_prompt(prompt: &str) -> Result<String, String> {
    if prompt.contains('\0') {
        return Err("Prompt contains null byte.".to_string());
    }
    if prompt.len() > MAX_PROMPT_BYTES {
        return Err(format!(
            "Prompt exceeds maximum CLI size ({} KB).",
            MAX_PROMPT_BYTES / 1024
        ));
    }
    let trimmed = prompt.trim();
    if trimmed.is_empty() {
        return Err("Prompt cannot be empty.".to_string());
    }
    if trimmed.starts_with('-') {
        Ok(format!(" {trimmed}"))
    } else {
        Ok(trimmed.to_string())
    }
}

pub async fn run_local_cli<FLine>(
    cli_id: &str,
    prompt: &str,
    workspace: Option<&str>,
    cancel: CancelSignal,
    on_line: FLine,
) -> Result<CommandRunOutput, String>
where
    FLine: Fn(&str, bool) + Send + Sync + 'static,
{
    let safe_prompt = sanitize_cli_prompt(prompt)?;

    let (bin, args): (&str, Vec<String>) = match cli_id {
        "cli:opencode" => ("opencode", vec!["run".to_string(), safe_prompt]),
        "cli:claude" => ("claude", vec!["-p".to_string(), safe_prompt]),
        "cli:gemini" => ("gemini", vec!["-p".to_string(), safe_prompt]),
        "cli:codex" => ("codex", vec!["exec".to_string(), safe_prompt]),
        _ => return Err(format!("Unsupported CLI runtime: {cli_id}")),
    };

    let output =
        run_command_streaming(bin, &args, workspace, DEFAULT_CLI_TIMEOUT, cancel, on_line).await?;

    if output.cancelled {
        return Ok(output);
    }

    if output.exit_code != 0 {
        let err_snippet: String = output
            .stderr
            .lines()
            .rev()
            .take(4)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join(" | ");
        return Err(format!(
            "CLI '{bin}' exited with status {}{}",
            output.exit_code,
            if err_snippet.is_empty() {
                String::new()
            } else {
                format!(": {err_snippet}")
            }
        ));
    }

    Ok(output)
}
