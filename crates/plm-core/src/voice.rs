use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

pub struct VoiceController {
    active: Mutex<Option<Child>>,
}

impl Default for VoiceController {
    fn default() -> Self {
        Self::new()
    }
}

impl Drop for VoiceController {
    fn drop(&mut self) {
        self.stop();
    }
}

pub fn sanitize_speech_text(text: &str) -> String {
    text.replace(['`', '*', '#', '\n', '\r', '\0'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(360)
        .collect()
}

impl VoiceController {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(None),
        }
    }

    pub fn stop(&self) {
        let mut guard = self.active.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    pub fn speak(&self, text: &str, lang: &str, rate: f32) -> Result<(), String> {
        self.stop();
        let clean = sanitize_speech_text(text);
        if clean.is_empty() {
            return Ok(());
        }

        #[cfg(target_os = "macos")]
        {
            let wpm = ((rate.clamp(0.75, 1.6)) * 185.0).round() as u32;
            let voice = if lang == "tr" { "Yelda" } else { "Samantha" };
            // Always terminate options with `--` so text starting with `-` cannot inject flags.
            let child = Command::new("say")
                .args(["-v", voice, "-r", &wpm.to_string(), "--", &clean])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .or_else(|_| {
                    Command::new("say")
                        .args(["-r", &wpm.to_string(), "--", &clean])
                        .stdin(Stdio::null())
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                })
                .map_err(|e| format!("macOS say failed: {e}"))?;

            let mut guard = self.active.lock().unwrap_or_else(|p| p.into_inner());
            *guard = Some(child);
            Ok(())
        }

        #[cfg(not(target_os = "macos"))]
        {
            let _ = (clean, lang, rate);
            Ok(())
        }
    }
}
