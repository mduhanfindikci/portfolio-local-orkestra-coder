use crate::types::{RuntimeInfo, SystemSnapshot};
use serde::Deserialize;
use std::env;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tokio::process::Command;

const DISCOVERY_CACHE_TTL: Duration = Duration::from_secs(30);

static PROBE_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static DISCOVERY_CACHE: OnceLock<Mutex<Option<(Instant, SystemSnapshot)>>> = OnceLock::new();

fn probe_client() -> Option<&'static reqwest::Client> {
    if let Some(c) = PROBE_HTTP_CLIENT.get() {
        return Some(c);
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_millis(1200))
        .build()
        .ok()?;
    let _ = PROBE_HTTP_CLIENT.set(client);
    PROBE_HTTP_CLIENT.get()
}

pub fn enriched_path() -> String {
    let home = env::var("HOME").unwrap_or_else(|_| "/Users".to_string());
    let extras = vec![
        "/opt/homebrew/bin".to_string(),
        "/opt/homebrew/sbin".to_string(),
        "/usr/local/bin".to_string(),
        format!("{home}/.opencode/bin"),
        format!("{home}/.local/bin"),
        format!("{home}/.cargo/bin"),
        format!("{home}/.npm-global/bin"),
        format!("{home}/.bun/bin"),
    ];
    let current = env::var("PATH").unwrap_or_else(|_| "/usr/bin:/bin:/usr/sbin:/sbin".to_string());
    let mut parts: Vec<String> = Vec::new();
    for p in extras
        .into_iter()
        .chain(current.split(':').map(|s| s.to_string()))
    {
        if !p.is_empty() && !parts.contains(&p) {
            parts.push(p);
        }
    }
    parts.join(":")
}

#[derive(Deserialize)]
struct OllamaTagsResponse {
    models: Option<Vec<OllamaModelTag>>,
}

#[derive(Deserialize)]
struct OllamaModelTag {
    name: String,
    size: Option<u64>,
    capabilities: Option<Vec<String>>,
    details: Option<OllamaModelDetails>,
}

#[derive(Deserialize)]
struct OllamaModelDetails {
    runner: Option<String>,
    parameter_size: Option<String>,
}

async fn probe_ollama() -> (bool, Vec<String>, Vec<RuntimeInfo>) {
    let Some(client) = probe_client() else {
        return (false, vec![], vec![]);
    };

    let Ok(resp) = client.get("http://127.0.0.1:11434/api/tags").send().await else {
        return (
            false,
            vec![],
            vec![RuntimeInfo {
                id: "ollama-offline".to_string(),
                name: "Ollama (Local)".to_string(),
                command: "ollama".to_string(),
                category: "ollama".to_string(),
                version: "offline".to_string(),
                status: "OFFLINE".to_string(),
                capabilities: vec![],
                note: "Run 'ollama serve' for local Apple Silicon inference".to_string(),
            }],
        );
    };

    let Ok(parsed) = resp.json::<OllamaTagsResponse>().await else {
        return (false, vec![], vec![]);
    };

    let models = parsed.models.unwrap_or_default();
    let mut names = Vec::new();
    let mut infos = Vec::new();

    for m in models {
        names.push(m.name.clone());
        let runner = m
            .details
            .as_ref()
            .and_then(|d| d.runner.clone())
            .unwrap_or_else(|| "local".to_string());
        let param = m
            .details
            .as_ref()
            .and_then(|d| d.parameter_size.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                let gb = m.size.unwrap_or(0) as f64 / 1_000_000_000.0;
                if gb > 0.1 {
                    format!("{gb:.1} GB")
                } else {
                    "local".to_string()
                }
            });
        let caps = m.capabilities.unwrap_or_default();
        infos.push(RuntimeInfo {
            id: format!("ollama:{}", m.name),
            name: format!("Ollama · {}", m.name),
            command: "ollama".to_string(),
            category: "ollama".to_string(),
            version: format!("{param} · {runner}"),
            status: "READY".to_string(),
            capabilities: caps,
            note: "100% local model on your Mac".to_string(),
        });
    }

    (true, names, infos)
}

async fn probe_cli(
    id: &str,
    name: &str,
    bin: &str,
    note: &str,
    is_cloud: bool,
    path_env: &str,
) -> RuntimeInfo {
    let output = tokio::time::timeout(
        Duration::from_millis(1400),
        Command::new(bin)
            .arg("--version")
            .env("PATH", path_env)
            .output(),
    )
    .await;

    let mut caps = vec!["cli".to_string(), "code".to_string()];
    if is_cloud {
        caps.push("external_api".to_string());
    }

    match output {
        Ok(Ok(out)) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let ver = stdout
                .lines()
                .next()
                .unwrap_or("installed")
                .trim()
                .chars()
                .take(28)
                .collect::<String>();
            RuntimeInfo {
                id: id.to_string(),
                name: name.to_string(),
                command: bin.to_string(),
                category: "cli".to_string(),
                version: if ver.is_empty() {
                    "installed".to_string()
                } else {
                    ver
                },
                status: "READY".to_string(),
                capabilities: caps,
                note: note.to_string(),
            }
        }
        _ => RuntimeInfo {
            id: id.to_string(),
            name: name.to_string(),
            command: bin.to_string(),
            category: "cli".to_string(),
            version: "not installed".to_string(),
            status: "OFFLINE".to_string(),
            capabilities: vec![],
            note: note.to_string(),
        },
    }
}

async fn detect_memory_gb() -> u64 {
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("sysctl")
            .args(["-n", "hw.memsize"])
            .output()
            .await
        {
            if let Ok(bytes) = String::from_utf8_lossy(&out.stdout).trim().parse::<u64>() {
                return bytes / (1024 * 1024 * 1024);
            }
        }
    }
    16
}

pub async fn discover_system_cached(
    workspace_override: Option<String>,
    force_refresh: bool,
) -> SystemSnapshot {
    if !force_refresh {
        let cache = DISCOVERY_CACHE.get_or_init(|| Mutex::new(None));
        if let Some((ts, mut snap)) = cache.lock().unwrap_or_else(|p| p.into_inner()).clone() {
            if ts.elapsed() < DISCOVERY_CACHE_TTL {
                if let Some(ws) = workspace_override {
                    snap.workspace_path = ws;
                }
                return snap;
            }
        }
    }

    let snap = discover_system(workspace_override).await;
    let cache = DISCOVERY_CACHE.get_or_init(|| Mutex::new(None));
    *cache.lock().unwrap_or_else(|p| p.into_inner()) = Some((Instant::now(), snap.clone()));
    snap
}

pub async fn discover_system(workspace_override: Option<String>) -> SystemSnapshot {
    let path_env = enriched_path();

    let (
        (ollama_online, ollama_models, ollama_runtimes),
        opencode,
        claude,
        gemini,
        codex,
        aider,
        memory_gb,
    ) = tokio::join!(
        probe_ollama(),
        probe_cli(
            "cli:opencode",
            "OpenCode (CLI)",
            "opencode",
            "CLI agent (provider-dependent: local or cloud)",
            true,
            &path_env
        ),
        probe_cli(
            "cli:claude",
            "Claude Code (Cloud CLI)",
            "claude",
            "Sends prompts/context to Anthropic API",
            true,
            &path_env
        ),
        probe_cli(
            "cli:gemini",
            "Gemini CLI (Cloud CLI)",
            "gemini",
            "Sends prompts/context to Google API",
            true,
            &path_env
        ),
        probe_cli(
            "cli:codex",
            "OpenAI Codex (Cloud CLI)",
            "codex",
            "Sends prompts/context to OpenAI API",
            true,
            &path_env
        ),
        probe_cli(
            "cli:aider",
            "Aider (CLI)",
            "aider",
            "CLI pair coder (provider-dependent)",
            true,
            &path_env
        ),
        detect_memory_gb()
    );

    let mut runtimes = ollama_runtimes;
    runtimes.extend([opencode, claude, gemini, codex, aider]);

    #[cfg(target_os = "macos")]
    runtimes.push(RuntimeInfo {
        id: "voice:macos".to_string(),
        name: "macOS Native Voice".to_string(),
        command: "say".to_string(),
        category: "voice".to_string(),
        version: "native".to_string(),
        status: "READY".to_string(),
        capabilities: vec!["tts".to_string(), "en".to_string(), "tr".to_string()],
        note: "100% local Apple voice synthesis".to_string(),
    });

    let workspace_path = workspace_override.unwrap_or_else(|| {
        let home = env::var("HOME").unwrap_or_else(|_| ".".to_string());
        let default_proj = PathBuf::from(&home).join("Projeler");
        if default_proj.exists() {
            default_proj.to_string_lossy().to_string()
        } else {
            home
        }
    });

    let cpu_cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(8);

    SystemSnapshot {
        runtimes,
        ollama_models,
        ollama_online,
        workspace_path,
        cpu_cores,
        memory_gb,
        arch: env::consts::ARCH.to_string(),
        os_name: env::consts::OS.to_string(),
    }
}
