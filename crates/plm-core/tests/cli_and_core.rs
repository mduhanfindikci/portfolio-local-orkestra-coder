use plm_core::cli_runner::{run_command_streaming, sanitize_cli_prompt, CancelSignal};
use plm_core::ollama::ByteLineBuffer;
use plm_core::orchestrator::{extract_artifacts, pick_models};
use plm_core::voice::sanitize_speech_text;
use std::time::{Duration, Instant};

#[cfg(unix)]
#[tokio::test]
async fn stderr_heavy_output_does_not_deadlock() {
    // Emit ~256 KB to stderr (4x macOS 64 KB pipe buffer) + stdout simultaneously.
    let script = r#"
i=0
while [ $i -lt 2560 ]; do
  echo "stderr-padding-line-01234567890123456789012345678901234567890123456789-$i" >&2
  i=$((i + 1))
done
echo "stdout-complete"
"#;
    let args = vec!["-c".to_string(), script.to_string()];
    let out = run_command_streaming(
        "sh",
        &args,
        None,
        Duration::from_secs(10),
        CancelSignal::new(),
        |_, _| {},
    )
    .await
    .expect("must not deadlock");

    assert_eq!(out.exit_code, 0);
    assert!(!out.cancelled);
    assert!(out.stdout.contains("stdout-complete"));
    assert!(out.stderr.len() > 150_000);
}

#[cfg(unix)]
#[tokio::test]
async fn nonzero_exit_code_and_stderr_are_captured() {
    let args = vec![
        "-c".to_string(),
        "echo 'boom error' >&2; exit 42".to_string(),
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
    .expect("command ran");

    assert_eq!(out.exit_code, 42);
    assert!(out.stderr.contains("boom error"));
}

#[cfg(unix)]
#[tokio::test]
async fn instant_cancellation_terminates_silent_process_without_waiting_for_stdout() {
    let cancel = CancelSignal::new();
    let cancel_trigger = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(90)).await;
        cancel_trigger.cancel();
    });

    let t0 = Instant::now();
    let args = vec!["-c".to_string(), "sleep 30".to_string()];
    let out = run_command_streaming(
        "sh",
        &args,
        None,
        Duration::from_secs(10),
        cancel,
        |_, _| {},
    )
    .await
    .expect("cancel returns cleanly");

    assert!(out.cancelled);
    assert!(
        t0.elapsed() < Duration::from_secs(2),
        "cancellation took too long: {:?}",
        t0.elapsed()
    );
}

#[cfg(unix)]
#[tokio::test]
async fn timeout_kills_hung_process() {
    let t0 = Instant::now();
    let args = vec!["-c".to_string(), "sleep 30".to_string()];
    let res = run_command_streaming(
        "sh",
        &args,
        None,
        Duration::from_millis(220),
        CancelSignal::new(),
        |_, _| {},
    )
    .await;

    assert!(res.is_err());
    assert!(res.unwrap_err().contains("timed out"));
    assert!(t0.elapsed() < Duration::from_secs(2));
}

#[test]
fn sanitize_cli_prompt_prevents_option_injection_and_nulls() {
    assert!(sanitize_cli_prompt("bad\0input").is_err());
    assert!(sanitize_cli_prompt("   ").is_err());
    let flag_like = sanitize_cli_prompt("--dangerously-skip-permissions").expect("sanitized");
    assert!(!flag_like.starts_with('-'));
    assert!(flag_like.contains("--dangerously-skip-permissions"));
}

#[test]
fn ollama_byte_line_buffer_preserves_split_multibyte_turkish_utf8() {
    // Turkish characters: ğ (C4 9F), ü (C3 BC), ş (C5 9F), ı (C4 B1), İ (C4 B0), ö (C3 B6), ç (C3 A7)
    let raw = "Merhaba güneş ışığı Öğrenci Çağı\n".as_bytes();
    let mut buf = ByteLineBuffer::new();
    let mut collected = Vec::new();

    // Feed 1 byte at a time to force every multi-byte UTF-8 sequence to split across chunks!
    for byte in raw {
        let lines = buf.push_chunk(&[*byte]).expect("push byte");
        collected.extend(lines);
    }

    assert_eq!(collected.len(), 1);
    assert_eq!(collected[0], "Merhaba güneş ışığı Öğrenci Çağı");
}

#[test]
fn voice_sanitize_removes_markdown_and_nulls() {
    let s = sanitize_speech_text("**Merhaba**\n`kod`\0# başlık");
    assert_eq!(s, "Merhaba kod başlık");
}

#[test]
fn pick_models_avoids_thrashing_under_24gb_ram() {
    let models = vec!["qwen3.5:9b".to_string(), "gemma4:12b".to_string()];

    // 16 GB Mac -> keep single loaded model to avoid swap/thrashing
    let (p16, c16) = pick_models(&models, None, 16);
    assert_eq!(p16, "qwen3.5:9b");
    assert_eq!(c16, "qwen3.5:9b");

    // 24 GB Mac -> split across fast primary and second critic model
    let (p24, c24) = pick_models(&models, None, 24);
    assert_eq!(p24, "qwen3.5:9b");
    assert_eq!(c24, "gemma4:12b");
}

#[test]
fn extract_artifacts_parses_html_and_explicit_paths() {
    let md = "Intro\n```html demo.html\n<!doctype html><html><body>Hi</body></html>\n```\n```ts src/a.ts\nexport const a = 1;\n```\n";
    let arts = extract_artifacts(md);
    assert_eq!(arts.len(), 2);
    assert_eq!(arts[0].file_path.as_deref(), Some("demo.html"));
    assert!(arts[0].preview_html.is_some());
    assert_eq!(arts[1].file_path.as_deref(), Some("src/a.ts"));
    assert!(arts[1].preview_html.is_none());
}
