# Portfolio Local Manager v2 — Native Rust Local AI & Vibecoder Studio

**4.1 MB Native macOS App (Apple Silicon `.dmg`) · Pure Rust Core (`crates/plm-core`) + Tauri v2 · Calm Foreground Chat + Silent Background Multi-Agent Brain + Optimize Vibecoder · English & Turkish (`EN / TR`)**

> **97.8% smaller than Electron:** Built with a pure compiled Rust async engine (`tokio` + direct Ollama streaming + safe file checkpoints + macOS native voice) and Apple's native `WKWebView` — zero Node.js, zero Chromium, instant startup.

---

## Our Philosophy: *"Calm Surface, Furious Background Brain"*

Most AI tools force you to choose between a basic single-model chat box or a noisy 10-pane developer cockpit. **Portfolio Local Manager v2** gives you both without the chaos:

1. **Calm Foreground Chat:** Open the app and talk naturally — whether you're a software engineer, game designer, lawyer, doctor, architect, YouTuber, or founder.
2. **Silent Background Multi-Agent Brain (Rust `tokio`):**
   - **Adaptive Complexity Router:** Quick questions take the **Fast Path** (`< 1s` direct local reply). Bigger goals automatically wake your background Rust team: **`Planner` → `Critic (Think)` → `Builder` → `Verifier` → `Voice`**.
   - **Zero Clutter, 100% Transparency:** A clean single-line status strip sits above every answer (`✓ Planned · Critic reviewed · Built · Verified`). Click **`Inspect Brain (⌘E)`** anytime to peek into every background agent's live plan, critique, and execution log.
3. **Optimize Vibecoder Studio (Zero-Fear Local Coding):**
   - **Instant Live Preview:** Ask for any UI, calculator, dashboard, or mini-game in **Vibecoder** mode and interact with it live right beside your chat.
   - **Auto-Checkpoint Shield (`Undo Restore`):** Before applying any code to your Mac project folder, the Rust core automatically snapshots the previous file so you can roll back in 1 click.
   - **Apple Silicon Smart Routing:** Automatically pairs your fast local model (e.g., `Ollama qwen3.5:9b` MLX) for planning/chat with your deeper model (e.g., `gemma4:12b` / `deepseek-r1`) for background critique, plus real CLI agents (`OpenCode`, `Claude Code`, `Gemini CLI`, `Codex`, `Aider`).
4. **10 Sectors × 100 Professions (`G`) + Full `EN / TR` Bilingual UI:** Switch roles or languages in 1 click.
5. **100% Local & Private:** Conversations and checkpoints live strictly on your Mac (`~/Library/Application Support/PortfolioLocalManager/`).

---

## Download & Install (macOS Apple Silicon)

1. Download **`Portfolio.Local.Manager_2.0.0_aarch64.dmg`** (~4.1 MB) from **[GitHub Releases](https://github.com/mduhanfindikci/portfolio/releases/latest)**.
2. Open the `.dmg` and drag **Portfolio Local Manager** to **Applications**.
3. On first launch (unsigned local build), right-click → **Open** (or allow in *System Settings → Privacy & Security*).
4. Make sure [Ollama](https://ollama.com) is running locally (`ollama serve`) with any model (e.g., `ollama pull qwen3.5:9b` or `gemma4:12b`) — the Rust engine detects all installed models and CLIs automatically!

---

## Build from Source (Rust + Tauri v2)

Prerequisites: Rust (`rustc` / `cargo`), Node.js (for bundling static UI assets only — never shipped in the `.dmg`), and macOS Command Line Tools.

```bash
git clone https://github.com/mduhanfindikci/portfolio.git
cd portfolio
npm install && npm install --prefix ui
npm run tauri:dmg
```

Output: `target/release/bundle/dmg/Portfolio Local Manager_2.0.0_aarch64.dmg` (~4.1 MB).

---

## Architecture

```text
portfolio/
├── crates/plm-core/          # 100% Pure Rust multi-agent engine (UI-agnostic)
│   ├── discovery.rs          # Live macOS Ollama MLX + CLI + Apple Silicon hardware probe
│   ├── ollama.rs             # Token-by-token async HTTP streaming client
│   ├── cli_runner.rs         # Enriched-PATH async runner for OpenCode / Claude / Gemini / Codex
│   ├── orchestrator.rs       # Adaptive Fast-Path + Silent Background Swarm (Plan→Critic→Build→Verify)
│   ├── checkpoint.rs         # Vibecoder auto-snapshot & 1-click rollback shield
│   ├── memory.rs             # Local Mac persistent session store
│   └── voice.rs              # Native macOS `say` voice controller (EN / TR)
├── src-tauri/                # Tauri v2 native macOS shell (Overlay titlebar, IPC event stream)
└── ui/                       # Lightweight Vite + React 19 + Tailwind v4 static frontend
```

---

## Türkçe Özet

**Portfolio Local Manager v2**, web/Electron ağırlığını (`190 MB`) tamamen bırakıp **saf Rust çekirdek (`crates/plm-core`) + Tauri v2** ile baştan yazılmış **~4.1 MB** boyutunda native macOS masaüstü uygulamasıdır.

- **Ana ekranda sakin sohbet, arka planda güçlü çoklu-ajan beyni:** Sen sadece istediğini yazarsın; Rust motoru arka planda `Plan → Kritik → Üretim → Doğrulama` ajanlarını kendi Mac'indeki yerel modellerle (`Ollama qwen3.5:9b`, `gemma4:12b`, `OpenCode` vb.) koşturur. İstediğin an **`Beyin (⌘E)`** çekmecesini açıp arka planda dönen planı ve eleştirileri izleyebilirsin.
- **Optimize Vibecoder:** Üretilen arayüz/araçları sohbetin yanında **Canlı Önizleme** ile anında çalıştır, projene **otomatik yedekli (Checkpoint)** kaydet ve beğenmezsen tek tıkla geri al.
- **100 Meslek (`G`) + Çift Dil (`EN / TR`) + Yerel Sesli Özet:** Yazılımcıdan oyun stüdyosuna, avukattan doktora kadar 10 sektör ve 100 mesleğin tamamı tek uygulamada.

---

## License

MIT © [Muhammet Duhan Fındıkcı](https://github.com/mduhanfindikci)
