use crate::checkpoint::validate_workspace_root;
use crate::cli_runner::{run_command_streaming, run_local_cli, CancelSignal};
use crate::discovery::discover_system_cached;
use crate::ollama::{stream_chat, OllamaMessage};
use crate::types::{
    BrainStepStatus, ChatHistoryItem, EngineEvent, Lane, ProjectVerificationResult, RunRequest,
    RunStrategy, VibecoderArtifact,
};
use chrono::Local;
use std::time::{Duration, Instant};
use uuid::Uuid;

fn now_hms() -> String {
    Local::now().format("%H:%M:%S").to_string()
}

fn should_use_swarm(req: &RunRequest) -> bool {
    match req.strategy {
        RunStrategy::Fast => false,
        RunStrategy::DeepSwarm | RunStrategy::Vibecoder => true,
        RunStrategy::Auto => {
            let p = req.prompt.to_lowercase();
            let complex_keywords = [
                "build",
                "create",
                "design",
                "plan",
                "code",
                "game",
                "app",
                "website",
                "api",
                "refactor",
                "architecture",
                "analyze",
                "contract",
                "strategy",
                "dashboard",
                "oyun",
                "yap",
                "tasarla",
                "planla",
                "kod",
                "uygulama",
                "site",
                "analiz",
                "sözleşme",
                "strateji",
                "mimari",
                "senaryo",
                "hesapla",
                "oluştur",
            ];
            req.prompt.chars().count() > 55 || complex_keywords.iter().any(|k| p.contains(k))
        }
    }
}

/// Selects models thoughtfully for Apple Silicon Unified Memory:
/// - On machines with < 24 GB RAM, keeps Planner/Critic/Builder on the SAME loaded model
///   to avoid expensive mid-run model swap/thrashing in Ollama.
/// - On machines with >= 24 GB RAM and 2+ models, allows a distinct Critic model.
pub fn pick_models(models: &[String], preferred: Option<&str>, memory_gb: u64) -> (String, String) {
    let primary = if let Some(m) = preferred.and_then(|p| p.strip_prefix("ollama:")) {
        m.to_string()
    } else {
        models
            .iter()
            .find(|m| m.to_lowercase().contains("qwen"))
            .or_else(|| models.first())
            .cloned()
            .unwrap_or_else(|| "qwen3.5:9b".to_string())
    };

    let critic = if memory_gb >= 24 {
        models
            .iter()
            .find(|m| m.as_str() != primary.as_str())
            .cloned()
            .unwrap_or_else(|| primary.clone())
    } else {
        primary.clone()
    };

    (primary, critic)
}

fn format_recent_context(history: &[ChatHistoryItem]) -> String {
    if history.is_empty() {
        return String::new();
    }
    let recent: Vec<String> = history
        .iter()
        .rev()
        .take(4)
        .rev()
        .map(|h| {
            let snippet: String = h.content.chars().take(260).collect();
            format!("{}: {}", h.role.to_uppercase(), snippet)
        })
        .collect();
    format!("\n\nRECENT CONVERSATION CONTEXT:\n{}\n", recent.join("\n"))
}

pub fn extract_artifacts(markdown: &str) -> Vec<VibecoderArtifact> {
    let mut artifacts = Vec::new();
    let mut rest = markdown;
    let mut idx = 0usize;

    while let Some(start) = rest.find("```") {
        let after = &rest[start + 3..];
        let Some(nl) = after.find('\n') else {
            break;
        };
        let header = after[..nl].trim();
        let body_start = &after[nl + 1..];
        let Some(end) = body_start.find("```") else {
            break;
        };
        let code = body_start[..end].trim();
        rest = &body_start[end + 3..];

        if code.is_empty() {
            continue;
        }
        idx += 1;

        let mut parts = header.split_whitespace();
        let lang = parts.next().unwrap_or("text").to_lowercase();
        let explicit_path = parts
            .next()
            .map(|p| p.trim_matches([':', '"', '\'']).to_string());

        let is_html = lang == "html"
            || code.contains("<!DOCTYPE html")
            || (code.contains("<html") && code.contains("</html>"));

        let default_file = match lang.as_str() {
            "html" => Some(format!("vibecode-preview-{idx}.html")),
            "tsx" | "jsx" => Some(format!("src/Component{idx}.{lang}")),
            "ts" | "typescript" => Some(format!("src/module{idx}.ts")),
            "rs" | "rust" => Some(format!("src/module{idx}.rs")),
            "py" | "python" => Some(format!("script_{idx}.py")),
            "css" => Some(format!("styles_{idx}.css")),
            "sql" => Some(format!("query_{idx}.sql")),
            _ => None,
        };

        artifacts.push(VibecoderArtifact {
            id: format!("art-{}", &Uuid::new_v4().to_string()[..8]),
            title: explicit_path
                .clone()
                .or_else(|| default_file.clone())
                .unwrap_or_else(|| format!("Artifact #{idx} ({lang})")),
            language: lang,
            file_path: explicit_path.or(default_file),
            content: code.to_string(),
            preview_html: if is_html {
                Some(code.to_string())
            } else {
                None
            },
        });
    }

    artifacts
}

fn summarize_for_voice(answer: &str, lang: &str) -> String {
    let first_plain = answer
        .lines()
        .map(|l| l.trim())
        .filter(|l| {
            !l.is_empty()
                && !l.starts_with("```")
                && !l.starts_with('#')
                && !l.starts_with('|')
                && !l.starts_with('<')
        })
        .take(2)
        .collect::<Vec<_>>()
        .join(" ");

    if first_plain.chars().count() > 20 {
        first_plain.chars().take(210).collect()
    } else if lang == "tr" {
        "Görev tamamlandı. Sonuç sohbet ekranında hazır.".to_string()
    } else {
        "Task complete. The answer is ready in your workspace.".to_string()
    }
}

/// Real opt-in project verification: detects Cargo.toml or package.json in the authorized
/// workspace and runs a real compiler/build check (`cargo check` or `npm run build`),
/// returning the real exit code and output (never LLM self-approval).
pub async fn verify_workspace_project(
    workspace: &str,
    cancel: CancelSignal,
) -> Result<ProjectVerificationResult, String> {
    let root = validate_workspace_root(workspace)?;
    let t0 = Instant::now();

    let (bin, args, display): (&str, Vec<String>, String) = if root.join("Cargo.toml").exists() {
        (
            "cargo",
            vec!["check".to_string(), "--workspace".to_string()],
            "cargo check --workspace".to_string(),
        )
    } else if root.join("package.json").exists() {
        (
            "npm",
            vec!["run".to_string(), "build".to_string()],
            "npm run build".to_string(),
        )
    } else {
        return Err(
            "No Cargo.toml or package.json found in the active workspace to verify.".to_string(),
        );
    };

    let res = run_command_streaming(
        bin,
        &args,
        Some(&root.to_string_lossy()),
        Duration::from_secs(90),
        cancel,
        |_, _| {},
    )
    .await?;

    let combined = if res.stderr.trim().is_empty() {
        res.stdout
    } else if res.stdout.trim().is_empty() {
        res.stderr
    } else {
        format!("{}\n--- stderr ---\n{}", res.stdout, res.stderr)
    };

    let tail: String = combined
        .lines()
        .rev()
        .take(40)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect::<Vec<_>>()
        .join("\n");

    Ok(ProjectVerificationResult {
        command_display: display,
        exit_code: res.exit_code,
        passed: !res.cancelled && res.exit_code == 0,
        elapsed_ms: t0.elapsed().as_millis() as u64,
        output: tail,
    })
}

pub async fn execute_run<FEmit>(
    req: RunRequest,
    cancel: CancelSignal,
    emit: FEmit,
) -> Result<String, String>
where
    FEmit: Fn(EngineEvent) + Send + Sync + Clone + 'static,
{
    let run_start = Instant::now();
    let snapshot = discover_system_cached(req.workspace_path.clone(), false).await;
    let use_swarm = should_use_swarm(&req);
    let is_tr = req.lang == "tr";

    // Handle direct CLI agent override (e.g. cli:opencode / cli:claude)
    if let Some(pref) = req.preferred_model.as_deref() {
        if pref.starts_with("cli:") {
            emit(EngineEvent::RunStarted {
                run_id: req.run_id.clone(),
                resolved_strategy: "local_cli".to_string(),
                primary_model: pref.to_string(),
            });
            let step_id = "step-cli".to_string();
            emit(EngineEvent::BrainStep {
                run_id: req.run_id.clone(),
                step: BrainStepStatus {
                    id: step_id.clone(),
                    lane: Lane::Build,
                    title: format!("CLI Agent ({pref})"),
                    model: pref.to_string(),
                    status: "RUNNING".to_string(),
                    summary: if is_tr {
                        "Harici CLI aracı çalıştırılıyor (bulut API kullanabilir)..."
                    } else {
                        "Running CLI agent (may send context to external API)..."
                    }
                    .to_string(),
                    detail: String::new(),
                    elapsed_ms: 0,
                },
            });

            let emit_clone = emit.clone();
            let run_id_clone = req.run_id.clone();
            let res = run_local_cli(
                pref,
                &req.prompt,
                req.workspace_path.as_deref(),
                cancel.clone(),
                move |line, is_stderr| {
                    if is_stderr {
                        emit_clone(EngineEvent::BrainLog {
                            run_id: run_id_clone.clone(),
                            lane: Lane::Build,
                            ts: now_hms(),
                            text: format!("[stderr] {line}"),
                        });
                    } else {
                        emit_clone(EngineEvent::ChatDelta {
                            run_id: run_id_clone.clone(),
                            delta: format!("{line}\n"),
                        });
                    }
                },
            )
            .await;

            match res {
                Ok(out) => {
                    if !out.cancelled {
                        for art in extract_artifacts(&out.stdout) {
                            emit(EngineEvent::ArtifactReady {
                                run_id: req.run_id.clone(),
                                artifact: art,
                            });
                        }
                    }
                    emit(EngineEvent::BrainStep {
                        run_id: req.run_id.clone(),
                        step: BrainStepStatus {
                            id: step_id,
                            lane: Lane::Build,
                            title: format!("CLI Agent ({pref})"),
                            model: pref.to_string(),
                            status: if out.cancelled { "SKIPPED" } else { "DONE" }.to_string(),
                            summary: if out.cancelled {
                                if is_tr {
                                    "İptal edildi"
                                } else {
                                    "Cancelled"
                                }
                            } else if is_tr {
                                "Tamamlandı (exit 0)"
                            } else {
                                "Completed (exit 0)"
                            }
                            .to_string(),
                            detail: out.stdout.chars().take(1200).collect(),
                            elapsed_ms: run_start.elapsed().as_millis() as u64,
                        },
                    });
                    emit(EngineEvent::RunFinished {
                        run_id: req.run_id.clone(),
                        elapsed_ms: run_start.elapsed().as_millis() as u64,
                        cancelled: out.cancelled || cancel.is_cancelled(),
                    });
                    return Ok(out.stdout);
                }
                Err(err) => {
                    emit(EngineEvent::BrainStep {
                        run_id: req.run_id.clone(),
                        step: BrainStepStatus {
                            id: step_id,
                            lane: Lane::Build,
                            title: format!("CLI Agent ({pref})"),
                            model: pref.to_string(),
                            status: "ERROR".to_string(),
                            summary: err.clone(),
                            detail: err.clone(),
                            elapsed_ms: run_start.elapsed().as_millis() as u64,
                        },
                    });
                    return Err(err);
                }
            }
        }
    }

    // If Ollama is offline, return clear friendly guidance without crashing
    if !snapshot.ollama_online || snapshot.ollama_models.is_empty() {
        emit(EngineEvent::RunStarted {
            run_id: req.run_id.clone(),
            resolved_strategy: "offline_guide".to_string(),
            primary_model: "local-offline".to_string(),
        });
        let msg = if is_tr {
            "Yerel Ollama sunucusuna şu an ulaşılamıyor.\n\nYerel modelleri çalıştırmak için Terminal'de şunu başlat:\n```bash\nollama serve\n```\nArdından Yenile'ye basıp mesajını tekrar gönder."
        } else {
            "Local Ollama server is currently unreachable.\n\nStart Ollama locally in Terminal:\n```bash\nollama serve\n```\nThen click Rescan and send your message again."
        };
        emit(EngineEvent::ChatDelta {
            run_id: req.run_id.clone(),
            delta: msg.to_string(),
        });
        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: false,
        });
        return Ok(msg.to_string());
    }

    let (fast_model, critic_model) = pick_models(
        &snapshot.ollama_models,
        req.preferred_model.as_deref(),
        snapshot.memory_gb,
    );
    let resolved_name = if req.strategy == RunStrategy::Vibecoder {
        "vibecoder_pipeline"
    } else if use_swarm {
        "staged_pipeline"
    } else {
        "fast_path"
    };

    emit(EngineEvent::RunStarted {
        run_id: req.run_id.clone(),
        resolved_strategy: resolved_name.to_string(),
        primary_model: fast_model.clone(),
    });

    let lang_directive = if is_tr {
        "Yanıtını doğal, net ve akıcı Türkçe ver."
    } else {
        "Respond clearly and concisely in English."
    };

    // FAST PATH: single direct local model call
    if !use_swarm {
        let t0 = Instant::now();
        emit(EngineEvent::BrainStep {
            run_id: req.run_id.clone(),
            step: BrainStepStatus {
                id: "fast-reply".to_string(),
                lane: Lane::Build,
                title: if is_tr {
                    "Doğrudan Yerel Yanıt"
                } else {
                    "Direct Local Reply"
                }
                .to_string(),
                model: fast_model.clone(),
                status: "RUNNING".to_string(),
                summary: fast_model.clone(),
                detail: String::new(),
                elapsed_ms: 0,
            },
        });

        let mut msgs = vec![OllamaMessage {
            role: "system".to_string(),
            content: format!(
                "{} Active role: {}. {}",
                req.profession_role_prompt, req.profession_name, lang_directive
            ),
        }];
        for h in req.history.iter().rev().take(6).rev() {
            msgs.push(OllamaMessage {
                role: h.role.clone(),
                content: h.content.clone(),
            });
        }
        msgs.push(OllamaMessage {
            role: "user".to_string(),
            content: req.prompt.clone(),
        });

        let emit_c = emit.clone();
        let run_id_c = req.run_id.clone();
        let out = stream_chat(
            &fast_model,
            msgs,
            false,
            cancel.clone(),
            move |delta| {
                emit_c(EngineEvent::ChatDelta {
                    run_id: run_id_c.clone(),
                    delta: delta.to_string(),
                });
            },
            |_think| {},
        )
        .await?;

        if cancel.is_cancelled() {
            emit(EngineEvent::RunFinished {
                run_id: req.run_id.clone(),
                elapsed_ms: run_start.elapsed().as_millis() as u64,
                cancelled: true,
            });
            return Ok(out.content);
        }

        for art in extract_artifacts(&out.content) {
            emit(EngineEvent::ArtifactReady {
                run_id: req.run_id.clone(),
                artifact: art,
            });
        }

        emit(EngineEvent::BrainStep {
            run_id: req.run_id.clone(),
            step: BrainStepStatus {
                id: "fast-reply".to_string(),
                lane: Lane::Build,
                title: if is_tr {
                    "Doğrudan Yerel Yanıt"
                } else {
                    "Direct Local Reply"
                }
                .to_string(),
                model: fast_model.clone(),
                status: "DONE".to_string(),
                summary: format!("{fast_model} · {:.1}s", t0.elapsed().as_secs_f32()),
                detail: out.content.chars().take(600).collect(),
                elapsed_ms: t0.elapsed().as_millis() as u64,
            },
        });

        if req.voice_enabled {
            emit(EngineEvent::VoiceSpoken {
                run_id: req.run_id.clone(),
                text: summarize_for_voice(&out.content, &req.lang),
            });
        }

        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: false,
        });
        return Ok(out.content);
    }

    // =========================================================================
    // STAGED BACKGROUND PIPELINE: PLAN -> CRITIC -> BUILD -> FORMAT CHECK
    // =========================================================================
    let recent_ctx = format_recent_context(&req.history);

    // STEP 1: BACKGROUND PLANNER
    let t_plan = Instant::now();
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "plan".to_string(),
            lane: Lane::Plan,
            title: if is_tr {
                "Planlama Ajanı"
            } else {
                "Planner Agent"
            }
            .to_string(),
            model: fast_model.clone(),
            status: "RUNNING".to_string(),
            summary: if is_tr {
                "Arka planda strateji ve adımlar çıkarılıyor..."
            } else {
                "Drafting structure & steps in background..."
            }
            .to_string(),
            detail: String::new(),
            elapsed_ms: 0,
        },
    });
    emit(EngineEvent::BrainLog {
        run_id: req.run_id.clone(),
        lane: Lane::Plan,
        ts: now_hms(),
        text: format!(
            "Planner ({fast_model}) started for [{}]",
            req.profession_name
        ),
    });

    let plan_msgs = vec![
        OllamaMessage {
            role: "system".to_string(),
            content: format!(
                "You are a concise background Planner Agent for role '{}'. Output ONLY 4 crisp bullet points: goal, structure/files, key risks, and output format. Max 90 words. {}",
                req.profession_name, lang_directive
            ),
        },
        OllamaMessage {
            role: "user".to_string(),
            content: format!("{}{}", req.prompt, recent_ctx),
        },
    ];

    let plan_out = stream_chat(
        &fast_model,
        plan_msgs,
        false,
        cancel.clone(),
        |_| {},
        |_| {},
    )
    .await?;

    if cancel.is_cancelled() {
        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: true,
        });
        return Ok(String::new());
    }

    let plan_ms = t_plan.elapsed().as_millis() as u64;
    let plan_first = plan_out
        .content
        .lines()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("Plan ready")
        .trim()
        .chars()
        .take(92)
        .collect::<String>();

    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "plan".to_string(),
            lane: Lane::Plan,
            title: if is_tr {
                "Planlama Ajanı"
            } else {
                "Planner Agent"
            }
            .to_string(),
            model: fast_model.clone(),
            status: "DONE".to_string(),
            summary: plan_first,
            detail: plan_out.content.clone(),
            elapsed_ms: plan_ms,
        },
    });
    emit(EngineEvent::BrainLog {
        run_id: req.run_id.clone(),
        lane: Lane::Plan,
        ts: now_hms(),
        text: format!(
            "Plan done ({:.1}s) → forwarded to Critic",
            plan_ms as f32 / 1000.0
        ),
    });

    // STEP 2: BACKGROUND CRITIC
    let t_think = Instant::now();
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "think".to_string(),
            lane: Lane::Think,
            title: if is_tr {
                "Kritik Ajanı"
            } else {
                "Critic Agent"
            }
            .to_string(),
            model: critic_model.clone(),
            status: "RUNNING".to_string(),
            summary: if is_tr {
                "Kör noktalar ve riskler taranıyor..."
            } else {
                "Reviewing plan for blind spots & risks..."
            }
            .to_string(),
            detail: String::new(),
            elapsed_ms: 0,
        },
    });

    let critic_msgs = vec![
        OllamaMessage {
            role: "system".to_string(),
            content: format!(
                "You are a concise background Critic Agent. Given the request and Planner draft, output ONLY 3 concrete edge-case warnings or improvements. Max 75 words. {}",
                lang_directive
            ),
        },
        OllamaMessage {
            role: "user".to_string(),
            content: format!(
                "REQUEST:\n{}{}\n\nPLANNER DRAFT:\n{}",
                req.prompt, recent_ctx, plan_out.content
            ),
        },
    ];

    let critic_out = stream_chat(
        &critic_model,
        critic_msgs,
        false,
        cancel.clone(),
        |_| {},
        |_| {},
    )
    .await?;

    if cancel.is_cancelled() {
        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: true,
        });
        return Ok(String::new());
    }

    let think_ms = t_think.elapsed().as_millis() as u64;
    let critic_first = critic_out
        .content
        .lines()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("Review complete")
        .trim()
        .chars()
        .take(92)
        .collect::<String>();

    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "think".to_string(),
            lane: Lane::Think,
            title: if is_tr {
                "Kritik Ajanı"
            } else {
                "Critic Agent"
            }
            .to_string(),
            model: critic_model.clone(),
            status: "DONE".to_string(),
            summary: critic_first,
            detail: critic_out.content.clone(),
            elapsed_ms: think_ms,
        },
    });
    emit(EngineEvent::BrainLog {
        run_id: req.run_id.clone(),
        lane: Lane::Think,
        ts: now_hms(),
        text: format!(
            "Critic ({critic_model}) done ({:.1}s) → forwarded to Builder",
            think_ms as f32 / 1000.0
        ),
    });

    // STEP 3: BUILDER / VIBECODER (streams LIVE straight into the Calm Chat foreground)
    let t_build = Instant::now();
    let is_vibe = req.strategy == RunStrategy::Vibecoder;
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "build".to_string(),
            lane: Lane::Build,
            title: if is_vibe {
                "Vibecoder Builder"
            } else if is_tr {
                "Üretim Ajanı"
            } else {
                "Builder Agent"
            }
            .to_string(),
            model: fast_model.clone(),
            status: "RUNNING".to_string(),
            summary: if is_tr {
                "Nihai çözüm canlı üretiliyor..."
            } else {
                "Streaming final solution to chat..."
            }
            .to_string(),
            detail: String::new(),
            elapsed_ms: 0,
        },
    });

    let vibecoder_extra = if is_vibe {
        "VIBECODER MODE ACTIVE: When building any UI, game, calculator, dashboard, or interactive tool, include ONE complete, self-contained, immediately runnable ```html index.html``` code block with inline CSS + JS and ZERO external CDN links so the sandboxed offline preview renders cleanly. Keep prose concise."
    } else {
        "Deliver a crisp, structured, immediately usable final answer incorporating the Planner's structure and Critic's safeguards. Avoid filler."
    };

    let mut build_msgs = vec![OllamaMessage {
        role: "system".to_string(),
        content: format!(
            "{} Role: {}. {} {}",
            req.profession_role_prompt, req.profession_name, vibecoder_extra, lang_directive
        ),
    }];
    for h in req.history.iter().rev().take(4).rev() {
        build_msgs.push(OllamaMessage {
            role: h.role.clone(),
            content: h.content.clone(),
        });
    }
    build_msgs.push(OllamaMessage {
        role: "user".to_string(),
        content: format!(
            "USER REQUEST:\n{}\n\n[BACKGROUND PLANNER]:\n{}\n\n[BACKGROUND CRITIC NOTES]:\n{}\n\nWrite the clean final response directly for the user.",
            req.prompt, plan_out.content, critic_out.content
        ),
    });

    let emit_b = emit.clone();
    let run_id_b = req.run_id.clone();
    let build_out = stream_chat(
        &fast_model,
        build_msgs,
        false,
        cancel.clone(),
        move |delta| {
            emit_b(EngineEvent::ChatDelta {
                run_id: run_id_b.clone(),
                delta: delta.to_string(),
            });
        },
        |_| {},
    )
    .await?;

    if cancel.is_cancelled() {
        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: true,
        });
        return Ok(build_out.content);
    }

    let build_ms = t_build.elapsed().as_millis() as u64;
    let artifacts = extract_artifacts(&build_out.content);
    let art_count = artifacts.len();
    for art in artifacts {
        emit(EngineEvent::ArtifactReady {
            run_id: req.run_id.clone(),
            artifact: art,
        });
    }

    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "build".to_string(),
            lane: Lane::Build,
            title: if is_vibe {
                "Vibecoder Builder"
            } else if is_tr {
                "Üretim Ajanı"
            } else {
                "Builder Agent"
            }
            .to_string(),
            model: fast_model.clone(),
            status: "DONE".to_string(),
            summary: if art_count > 0 {
                format!("{art_count} block(s) · {:.1}s", build_ms as f32 / 1000.0)
            } else {
                format!("{:.1}s", build_ms as f32 / 1000.0)
            },
            detail: format!(
                "Produced {} chars, {} code block(s).",
                build_out.content.len(),
                art_count
            ),
            elapsed_ms: build_ms,
        },
    });

    // STEP 4: HONEST FORMAT CHECK (Explicitly NOT a compiler/test verification!)
    let balanced_fences = build_out.content.matches("```").count().is_multiple_of(2);
    let format_ok = !build_out.content.trim().is_empty() && balanced_fences;
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "format-check".to_string(),
            lane: Lane::Verify,
            title: if is_tr {
                "Biçim Kontrolü"
            } else {
                "Format Check"
            }
            .to_string(),
            model: "local-parser".to_string(),
            status: if format_ok { "DONE" } else { "ERROR" }.to_string(),
            summary: if format_ok {
                if is_tr {
                    format!("Kod blokları dengeli ({art_count} blok) · Derleme testi değil")
                } else {
                    format!("Markdown fences balanced ({art_count} block(s)) · Not a build check")
                }
            } else if is_tr {
                "Kapanmamış kod bloğu (```) tespit edildi".to_string()
            } else {
                "Unclosed markdown code fence (```) detected".to_string()
            },
            detail: format!(
                "Balanced fences: {balanced_fences} | Code blocks extracted: {art_count} | For real compile/build verification, use 'Run Project Check' in Vibecoder."
            ),
            elapsed_ms: 1,
        },
    });

    // STEP 5: OPTIONAL VOICE BRIEFING
    if req.voice_enabled && !cancel.is_cancelled() {
        let spoken = summarize_for_voice(&build_out.content, &req.lang);
        emit(EngineEvent::BrainStep {
            run_id: req.run_id.clone(),
            step: BrainStepStatus {
                id: "voice".to_string(),
                lane: Lane::Voice,
                title: if is_tr {
                    "Sesli Özet"
                } else {
                    "Voice Briefing"
                }
                .to_string(),
                model: "macos-say".to_string(),
                status: "DONE".to_string(),
                summary: spoken.chars().take(72).collect(),
                detail: spoken.clone(),
                elapsed_ms: 15,
            },
        });
        emit(EngineEvent::VoiceSpoken {
            run_id: req.run_id.clone(),
            text: spoken,
        });
    }

    emit(EngineEvent::RunFinished {
        run_id: req.run_id.clone(),
        elapsed_ms: run_start.elapsed().as_millis() as u64,
        cancelled: cancel.is_cancelled(),
    });

    Ok(build_out.content)
}
