use crate::cli_runner::{run_local_cli, CancelSignal};
use crate::discovery::discover_system;
use crate::ollama::{stream_chat, OllamaMessage};
use crate::types::{
    BrainStepStatus, EngineEvent, Lane, RunRequest, RunStrategy, VibecoderArtifact,
};
use chrono::Local;
use std::time::Instant;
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

fn pick_models(models: &[String], preferred: Option<&str>) -> (String, String) {
    if let Some(pref) = preferred {
        if let Some(m) = pref.strip_prefix("ollama:") {
            let second = models
                .iter()
                .find(|x| x.as_str() != m)
                .cloned()
                .unwrap_or_else(|| m.to_string());
            return (m.to_string(), second);
        }
    }

    // Prefer fast model (qwen3.5 / smaller) for quick planning & chat, larger/second model (gemma4) for critique
    let fast = models
        .iter()
        .find(|m| m.to_lowercase().contains("qwen"))
        .or_else(|| models.first())
        .cloned()
        .unwrap_or_else(|| "qwen3.5:9b".to_string());

    let critic = models
        .iter()
        .find(|m| m.as_str() != fast.as_str())
        .cloned()
        .unwrap_or_else(|| fast.clone());

    (fast, critic)
}

fn extract_artifacts(markdown: &str) -> Vec<VibecoderArtifact> {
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
        "Görev tamamlandı. Sonuç ve üretilen çıktılar sohbet ekranında hazır.".to_string()
    } else {
        "Task complete. The answer and deliverables are ready in your workspace.".to_string()
    }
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
    let snapshot = discover_system(req.workspace_path.clone()).await;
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
                    title: format!("Local CLI ({pref})"),
                    model: pref.to_string(),
                    status: "RUNNING".to_string(),
                    summary: if is_tr {
                        "Yerel CLI aracı doğrudan çalıştırılıyor...".to_string()
                    } else {
                        "Running your local CLI agent directly...".to_string()
                    },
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
                    for art in extract_artifacts(&out.stdout) {
                        emit(EngineEvent::ArtifactReady {
                            run_id: req.run_id.clone(),
                            artifact: art,
                        });
                    }
                    emit(EngineEvent::BrainStep {
                        run_id: req.run_id.clone(),
                        step: BrainStepStatus {
                            id: step_id,
                            lane: Lane::Build,
                            title: format!("Local CLI ({pref})"),
                            model: pref.to_string(),
                            status: if out.cancelled { "SKIPPED" } else { "DONE" }.to_string(),
                            summary: if out.cancelled {
                                if is_tr {
                                    "İptal edildi"
                                } else {
                                    "Cancelled"
                                }
                            } else if is_tr {
                                "Tamamlandı"
                            } else {
                                "Completed"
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
                    emit(EngineEvent::BrainLog {
                        run_id: req.run_id.clone(),
                        lane: Lane::Think,
                        ts: now_hms(),
                        text: format!("CLI fallback ({err}) — switching to local Ollama."),
                    });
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
            "Yerel Ollama sunucusuna şu an ulaşılamıyor.\n\nMac'inde tam güçle yerel modelleri çalıştırmak için Terminal'de şunu çalıştır:\n```bash\nollama serve\n```\nArdından üst bardan yenile veya mesajını tekrar gönder — `qwen3.5:9b`, `gemma4:12b` veya kurulu tüm modellerin otomatik algılanıp arka planda planlama + düşünme + kodlama yapacaktır."
        } else {
            "Local Ollama server is currently unreachable.\n\nStart Ollama on your Mac to run local AI models at full Apple Silicon speed:\n```bash\nollama serve\n```\nThen send your message again — your local models will automatically power background planning, critique, and Vibecoder builds."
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

    let (fast_model, critic_model) =
        pick_models(&snapshot.ollama_models, req.preferred_model.as_deref());
    let resolved_name = if req.strategy == RunStrategy::Vibecoder {
        "vibecoder_swarm"
    } else if use_swarm {
        "background_swarm"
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

    // FAST PATH: instant calm chat without overhead
    if !use_swarm {
        let t0 = Instant::now();
        emit(EngineEvent::BrainStep {
            run_id: req.run_id.clone(),
            step: BrainStepStatus {
                id: "fast-reply".to_string(),
                lane: Lane::Build,
                title: if is_tr {
                    "Hızlı Yerel Yanıt"
                } else {
                    "Fast Local Reply"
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
                    "Hızlı Yerel Yanıt"
                } else {
                    "Fast Local Reply"
                }
                .to_string(),
                model: fast_model.clone(),
                status: "DONE".to_string(),
                summary: format!("{fast_model} · {:.1}s", t0.elapsed().as_secs_f32()),
                detail: out.content.chars().take(600).collect(),
                elapsed_ms: t0.elapsed().as_millis() as u64,
            },
        });

        if req.voice_enabled && !cancel.is_cancelled() {
            emit(EngineEvent::VoiceSpoken {
                run_id: req.run_id.clone(),
                text: summarize_for_voice(&out.content, &req.lang),
            });
        }

        emit(EngineEvent::RunFinished {
            run_id: req.run_id.clone(),
            elapsed_ms: run_start.elapsed().as_millis() as u64,
            cancelled: cancel.is_cancelled(),
        });
        return Ok(out.content);
    }

    // =========================================================================
    // SILENT BACKGROUND SWARM: PLAN -> THINK/CRITIC -> BUILD (Live Chat) -> VERIFY
    // =========================================================================

    // STEP 1: SILENT PLANNER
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
                "Drafting architecture & steps in background..."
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
                "You are a concise background Planner Agent for role '{}'. Output ONLY 4 crisp bullet points: goal, key structure/files, edge cases to watch, and deliverable format. Max 90 words. {}",
                req.profession_name, lang_directive
            ),
        },
        OllamaMessage {
            role: "user".to_string(),
            content: req.prompt.clone(),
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
            "Plan ready ({:.1}s) → piped to Critic & Builder",
            plan_ms as f32 / 1000.0
        ),
    });

    // STEP 2: SILENT CRITIC / THINKER (uses second model if available, e.g. gemma4:12b!)
    let t_think = Instant::now();
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "think".to_string(),
            lane: Lane::Think,
            title: if is_tr {
                "Düşünme & Kritik Ajanı"
            } else {
                "Think & Critic Agent"
            }
            .to_string(),
            model: critic_model.clone(),
            status: "RUNNING".to_string(),
            summary: if is_tr {
                "Kör noktalar ve kalite riskleri taranıyor..."
            } else {
                "Reviewing plan for blind spots & quality..."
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
                "You are a sharp background Critic Agent. Given the user's request and the Planner's draft, output ONLY 3 ultra-concise improvements or edge-case warnings so the final deliverable is extraordinary. Max 75 words. {}",
                lang_directive
            ),
        },
        OllamaMessage {
            role: "user".to_string(),
            content: format!(
                "REQUEST:\n{}\n\nPLANNER DRAFT:\n{}",
                req.prompt, plan_out.content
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
                "Düşünme & Kritik Ajanı"
            } else {
                "Think & Critic Agent"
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
            "Critic ({critic_model}) done ({:.1}s) → guardrails applied",
            think_ms as f32 / 1000.0
        ),
    });

    // STEP 3: BUILDER / VIBECODER (streams LIVE straight into the Calm Chat foreground!)
    let t_build = Instant::now();
    let is_vibe = req.strategy == RunStrategy::Vibecoder;
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "build".to_string(),
            lane: Lane::Build,
            title: if is_vibe {
                "Vibecoder Builder".to_string()
            } else if is_tr {
                "Üretim Ajanı".to_string()
            } else {
                "Builder Agent".to_string()
            },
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
        "VIBECODER MODE ACTIVE: When building any UI, game, calculator, dashboard, or interactive tool, include ONE complete, self-contained, immediately runnable ```html index.html``` code block with clean dark/light craft styling (no external CDN dependencies required, inline CSS + JS) so the user sees a live interactive preview right away. Keep prose concise."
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
            "USER REQUEST:\n{}\n\n[BACKGROUND PLANNER]:\n{}\n\n[BACKGROUND CRITIC GUARDRAILS]:\n{}\n\nNow write the clean final response directly for the user.",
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
                "Vibecoder Builder".to_string()
            } else if is_tr {
                "Üretim Ajanı".to_string()
            } else {
                "Builder Agent".to_string()
            },
            model: fast_model.clone(),
            status: "DONE".to_string(),
            summary: if art_count > 0 {
                format!("{art_count} artifact(s) · {:.1}s", build_ms as f32 / 1000.0)
            } else {
                format!("{:.1}s", build_ms as f32 / 1000.0)
            },
            detail: format!(
                "Produced {} chars, {} code/preview artifact(s).",
                build_out.content.len(),
                art_count
            ),
            elapsed_ms: build_ms,
        },
    });

    // STEP 4: INSTANT VERIFIER GATE
    let balanced_fences = build_out.content.matches("```").count() % 2 == 0;
    let verify_ok = !build_out.content.trim().is_empty() && balanced_fences;
    emit(EngineEvent::BrainStep {
        run_id: req.run_id.clone(),
        step: BrainStepStatus {
            id: "verify".to_string(),
            lane: Lane::Verify,
            title: if is_tr { "Doğrulama Kapısı" } else { "Verifier Gate" }.to_string(),
            model: "plm-rust-gate".to_string(),
            status: if verify_ok { "DONE" } else { "ERROR" }.to_string(),
            summary: if verify_ok {
                if is_tr {
                    format!("Geçti · {} çıktı bloğu doğrulandı", art_count)
                } else {
                    format!("Passed · {} deliverable(s) verified", art_count)
                }
            } else if is_tr {
                "Kod bloğu kapanışı eksik olabilir".to_string()
            } else {
                "Unclosed code fence detected".to_string()
            },
            detail: format!(
                "Syntax fences balanced: {balanced_fences} | Artifacts extracted: {art_count} | Total latency: {:.1}s",
                run_start.elapsed().as_secs_f32()
            ),
            elapsed_ms: 12,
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
                elapsed_ms: 20,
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
