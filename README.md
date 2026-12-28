# Portfolio Local Orkestra Coder

**Native macOS Desktop App (Rust Core `crates/plm-core` + Tauri v2 + React/Vite) · Local Ollama & CLI Multi-Agent Orchestrator · Vibecoder Workspace with Atomic Checkpoints · English & Turkish (`EN / TR`)**

> Built with a pure Rust async core (`tokio`, `reqwest`, `serde`) and macOS's native `WKWebView` via Tauri v2 — no bundled Chromium or Node.js runtime in the macOS application bundle.

---

## Screenshots & Demo

> *Media placeholders — capture on Apple Silicon macOS after building locally and place assets under `docs/screenshots/`.*

- **Main Chat & Inspect Brain Drawer (`⌘E`):** `<!-- TODO: add docs/screenshots/chat-and-brain.png -->`
- **Vibecoder Live Preview & Checkpoint Rollback:** `<!-- TODO: add docs/screenshots/vibecoder-preview.png -->`
- **End-to-End Walkthrough GIF:** `<!-- TODO: add docs/screenshots/demo.gif -->`

---

## What It Actually Does

1. **Foreground Chat + Inspectable Background Pipeline:**
   - **Fast Path:** Simple/short prompts (or explicit `Fast` mode) make a single streaming request to local Ollama.
   - **Staged Multi-Agent Pipeline (`Deep Swarm` / `Vibecoder` / complex `Auto`):** Runs sequential stages — **`Planner` → `Critic` → `Builder` → `Format Check` → optional `Voice`** — sharing recent conversation context across stages.
   - Stages run **sequentially** (not simultaneously) so each stage consumes the prior stage's output and avoids saturating local unified memory.
   - **Apple Silicon Memory-Aware Routing:** On machines with `< 24 GB` RAM, Planner, Critic, and Builder stay on the same loaded Ollama model to avoid mid-run model swapping. On machines with `>= 24 GB` RAM and 2+ installed models, Critic may use a second model.
   - Open **`Inspect Brain (⌘E)`** to inspect stage timings, summaries, logs, and generated code blocks.

2. **Honest Verification (Format Check vs. Real Build Check):**
   - The automatic **`Format Check`** step at the end of a run only verifies that output is non-empty and markdown code fences (` ``` `) are balanced. **It does not compile, lint, or test code.**
   - For real project verification, click **`Build Check` / `Derleme Kontrolü`** in the Vibecoder drawer. It executes `cargo check --workspace` (when `Cargo.toml` is present) or `npm run build` (when `package.json` is present) inside the authorized workspace with a 90-second timeout and returns the actual exit code and command output.

3. **Vibecoder Preview & Safe File Checkpoints:**
   - **Sandboxed Live Preview:** Generated HTML/CSS/JS blocks can be previewed inside an isolated `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with a strict `default-src 'none'` meta CSP (blocks network fetches inside preview).
   - **Atomic Apply & SHA-256 Rollback:** Applying a file to your authorized workspace writes via a temporary file + `fsync` + atomic rename while preserving Unix file permissions, stores a backup with its SHA-256 digest under `~/Library/Application Support/PortfolioLocalOrkestraCoder/checkpoints/`, and verifies the backup digest before rollback.
   - Symlinks, `.git` edits, path traversal (`..`), and sensitive system/credential directories (`/`, `/System`, `/etc`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `Library/Keychains`) are rejected by the Rust backend.

4. **10 Sectors × 100 Professions (`G`) + Bilingual UI (`EN / TR`) + macOS Voice:**
   - Switch between 100 role presets across 10 sectors and toggle English/Turkish UI.
   - Optional voice briefing uses macOS's built-in `/usr/bin/say` with `--` argument termination.

---

## Privacy & Data Flow: Local vs. External CLI

This application is **local-first**, not blanket "100% offline" under every setting. Data handling depends directly on the runtime you select in the model picker:

| Runtime Label in UI | Execution Path | Network / Data Boundary |
| :--- | :--- | :--- |
| **`[LOCAL]` / `[YEREL]`** (Ollama) | HTTP streaming to `http://127.0.0.1:11434` | Prompts stay on your Mac. No telemetry, no external CDN requests (native Apple system fonts only). |
| **`[EXTERNAL CLI]` / `[HARİCİ/CLI]`** (`opencode`, `claude`, `gemini`, `codex`) | Spawns the locally installed CLI binary in the authorized workspace | **May transmit prompts and workspace files to third-party cloud APIs** according to that CLI's own provider configuration and credentials. |
| **macOS Voice (`say`)** | Local `/usr/bin/say` subprocess | Stays local on your Mac. |
| **Local Storage** | `~/Library/Application Support/PortfolioLocalOrkestraCoder/` | Stores `sessions.json` (max 8 MB, atomic writes, corrupt files backed up) and up to 30 file checkpoints. |

For full threat model and security limitations, see [SECURITY.md](SECURITY.md).

---

## Build & Run from Source (macOS)

### Prerequisites
- macOS 12+ (developed and tested on Apple Silicon `arm64`)
- Rust toolchain (`rustc`, `cargo`, `rustfmt`, `clippy`)
- Node.js 22+ and npm (used only to bundle static UI assets at build time)
- [Ollama](https://ollama.com) running locally (`ollama serve`) with at least one pulled model (e.g. `ollama pull qwen3.5:9b`)

### Development & Verification

```bash
# Install root Tauri CLI and UI dependencies
npm install
npm install --prefix ui

# Run full verification suite (matches GitHub Actions CI)
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test --workspace
npm run lint --prefix ui
npm run test --prefix ui
npm run build --prefix ui

# Launch local development window
npm run tauri:dev

# Build local macOS Apple Silicon .dmg
npm run tauri:dmg
```

Build artifact path: `target/release/bundle/dmg/Portfolio Local Orkestra Coder_2.0.0_aarch64.dmg`.

---

## Architecture

```text
.
├── .github/workflows/ci.yml      # macOS Rust fmt/clippy/test + Ubuntu UI lint/test/build
├── crates/plm-core/              # UI-agnostic Rust engine + integration tests
│   ├── src/
│   │   ├── discovery.rs          # 30s-cached Ollama, CLI & macOS hardware probe
│   │   ├── ollama.rs             # Byte-safe UTF-8 line streaming client + instant cancel
│   │   ├── cli_runner.rs         # Concurrent stdout/stderr pipes, timeout, cancel, exit checks
│   │   ├── orchestrator.rs       # Fast Path, sequential pipeline, Format Check & Build Check
│   │   ├── checkpoint.rs         # Workspace validation, symlink defense, atomic writes, SHA-256
│   │   ├── memory.rs             # Atomic sessions.json store with corruption preservation
│   │   └── voice.rs              # macOS `say` controller with `--` option guard & Drop cleanup
│   └── tests/                    # Security, concurrency, deadlock, UTF-8 & core tests
├── src-tauri/                    # Tauri v2 macOS shell, strict CSP & workspace-guarded IPC
├── ui/                           # React 19 + TypeScript + Tailwind v4 static frontend + tests
├── SECURITY.md                   # Threat model, security controls & known limitations
└── REPO_SPLIT_PLAN.md            # Plan to split this app from personal portfolio commit daa673e
```

---

## Decisions & Rationale / Kararlarım ve Nedenleri

### Engineering Decisions Reflected in Code
- **Rust core (`crates/plm-core`) + Tauri v2 instead of Electron:** Chosen in commit `6024c10` to eliminate the bundled Chromium and Node.js runtime from the macOS `.dmg` while keeping orchestration, streaming, process control, and filesystem safety UI-agnostic and testable in Rust.
- **Sequential pipeline + `< 24 GB` single-model routing:** Chosen over parallel multi-model inference to keep memory pressure predictable on 16 GB Apple Silicon Macs and avoid Ollama model thrashing.
- **Atomic JSON files + SHA-256 checkpoints instead of a database migration layer:** Keeps storage inspectable, dependency-light, and safe against partial writes or silent corruption (`sessions.corrupt.<ts>.bak`).
- **Explicit separation of `Format Check` vs. `Build Check`:** Prevents an LLM self-review or regex fence check from ever being mislabeled as real compiler/test verification.

### Author Notes *(To Be Filled by Project Owner)*
- `[TODO: Bu uygulamayı neden kişisel bir macOS çalışma ortamı olarak geliştirdiğinizi ve hangi günlük iş akışınızı çözmeyi hedeflediğinizi ekleyin.]`
- `[TODO: 100 meslek kataloğunu ve çift dilli (EN/TR) tasarımı ekleme kararınızın arkasındaki motivasyonu paylaşın.]`

---

## Known Issues & Distribution Status

- **Unsigned & Un-notarized macOS Build:** Local `.dmg` builds are currently unsigned (no Apple Developer ID certificate, no Hardened Runtime, no Apple notarization). macOS Gatekeeper will warn on first launch unless signed and notarized with an Apple Developer account.
- **External CLI Privileges:** Whitelisted CLI runtimes (`opencode`, `claude`, `gemini`, `codex`) run as normal user processes inside the authorized workspace without macOS App Sandbox or Seatbelt isolation.
- **No Automated Supply-Chain Attestation Yet:** SBOM generation, SLSA Build Provenance, and automated `cargo-audit` / `cargo-deny` gates are not yet configured in CI.
- **Single-Workspace Verification:** `Build Check` currently supports workspaces with root `Cargo.toml` or `package.json`; nested monorepo projects require opening the specific package folder as the workspace.
- **Runtime Benchmarks Not Measured:** Idle/load RAM and token latency vary by Ollama model quantization and hardware; no synthetic `< 1s` or fixed-RAM guarantees are claimed.

---

## Türkçe Özet

**Portfolio Local Orkestra Coder**, Rust çekirdek (`crates/plm-core`) + Tauri v2 ile geliştirilmiş bir macOS masaüstü yerel yapay zeka ve kodlama arayüzüdür.

- **Sakin Sohbet + İncelenebilir Arka Plan Hattı:** Kısa isteklerde tek yerel Ollama çağrısı yapar; karmaşık isteklerde sıralı `Planlayıcı → Eleştirmen → Üretici → Biçim Kontrolü` adımlarını çalıştırır. **`Beyni İncele (⌘E)`** çekmecesinden tüm adımlar şeffafça izlenebilir.
- **Dürüst Doğrulama:** Otomatik **Biçim Kontrolü** yalnızca kod bloklarının dengeli olduğunu denetler; gerçek derleme testi değildir. Gerçek kontrol için Vibecoder panelindeki **Derleme Kontrolü** (`cargo check --workspace` veya `npm run build`) kullanılır.
- **Yerel ve Harici Ayrımı:** `[YEREL]` etiketli Ollama modelleri veriyi yalnızca `127.0.0.1:11434` üzerinde işler; `[HARİCİ/CLI]` araçları (`OpenCode`, `Claude`, `Gemini`, `Codex`) kendi yapılandırmalarına göre harici bulut API'lerine veri gönderebilir.
- **Güvenli Checkpoint & Geri Alma:** Dosya yazımları atomik olarak ve Unix izinleri korunarak yapılır; symlink kaçışları, `..` yol manipülasyonları ve hassas sistem klasörleri backend tarafından engellenir; geri alma öncesi SHA-256 bütünlüğü doğrulanır.
- **Dağıtım Durumu:** Uygulama şu an imzasız (Apple Developer ID ve notarization olmadan) yerel derleme olarak üretilmektedir. Ayrıntılar için [SECURITY.md](SECURITY.md) dosyasına bakın.

---

## License

MIT © [Muhammet Duhan Fındıkcı](https://github.com/mduhanfindikci)
