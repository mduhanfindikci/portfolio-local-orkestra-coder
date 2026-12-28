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

impl VoiceController {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(None),
        }
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.active.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }

    pub fn speak(&self, text: &str, lang: &str, rate: f32) -> Result<(), String> {
        self.stop();
        let clean: String = text
            .replace(['`', '*', '#', '\n', '\r'], " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(360)
            .collect();

        if clean.is_empty() {
            return Ok(());
        }

        #[cfg(target_os = "macos")]
        {
            let wpm = ((rate.clamp(0.75, 1.6)) * 185.0).round() as u32;
            let voice = if lang == "tr" { "Yelda" } else { "Samantha" };
            let child = Command::new("say")
                .args(["-v", voice, "-r", &wpm.to_string(), &clean])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .or_else(|_| {
                    Command::new("say")
                        .args(["-r", &wpm.to_string(), &clean])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                })
                .map_err(|e| format!("macOS say failed: {e}"))?;

            if let Ok(mut guard) = self.active.lock() {
                *guard = Some(child);
            }
            Ok(())
        }

        #[cfg(not(target_os = "macos"))]
        {
            let _ = (clean, lang, rate);
            Ok(())
        }
    }
}
