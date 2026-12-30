# Portfolio Local Orkestra Coder

**Native macOS Desktop Orchestrator (Rust `crates/plm-core` + Tauri v2 + React/Vite) built around five core engineering primitives:**
1. **Workspace-First Hub (`⌘O`), Desktop-Default Finder Picker & Hardened Git Status** with strict **Workspace Trust** (zero silent folder auto-authorization on startup), 1-click recent workspaces, auto-loaded project rules (`.orkestra/rules.md` / `CLAUDE.md`), and deep searchable **`@workspace` (whole folder) / `@folder/` / `@file`** context (depth 6, up to 500 files, skipping Unity `Library/` and build caches).
2. **In-Chat Model, Context (`num_ctx`) & Per-Stage Routing (`Planner → Critic → Builder → Format Check`)** for local Ollama models (`8K / 16K / 32K` context + real measured `tok/s` from Ollama `eval_count`/`eval_duration`) and whitelisted CLI tools, with bounded Critic↔Builder refinement and `< 24 GB` unified-memory swap guards.
3. **Zed-Style Editable Diff Review & Atomic Batch SHA-256 Rollback** with live debounced Rust Unified Diff, symlink/traversal defense, Unix permission preservation, and multi-turn `batch_id` undo.
4. **Universal Pure-Rust Stdio MCP Client (`mcp_client.rs`)** connecting to Unity MCP, Blender MCP, or custom local MCP servers with mid-run pause/resume approval gates (never auto-trusting `readOnlyHint`).
5. **Universal Command Palette (`⌘K`) & Allowlisted macOS Desktop App Bridges (`desktop_bridge.rs`)** opening authorized workspaces/files in **VS Code, Cursor, Unity, and Finder** (plus macOS Dock reopen) with zero shell interpolation.

> Pure Rust async core (`tokio`, `reqwest`, `serde`) paired with macOS's built-in `WKWebView` via Tauri v2 — no bundled Chromium or Node.js runtime inside the macOS `.app` bundle.

---

## Core Capabilities

### 1. Inspectable Sequential Multi-Agent Pipeline (`⌘E`)
- **Fast Path vs. Staged Pipeline:** Short queries run as a single direct local Ollama request; complex tasks run sequential **`Planner` → `Critic` → `Builder` → `Format Check`** stages with shared recent conversation context.
- **Apple Silicon Memory-Aware Routing:** On Macs with `< 24 GB` unified memory, all stages stay pinned to one loaded Ollama model to prevent mid-run model eviction/thrashing. On `>= 24 GB` Macs with 2+ models installed, the Critic stage can use a second model.
- **Process & Stream Safety:** Concurrent bounded `stdout`/`stderr` draining (prevents pipe-buffer deadlocks), non-zero exit-code reporting, instant `tokio::select!` cancellation, timeouts, `kill_on_drop`, and byte-safe UTF-8 line decoding for multi-byte languages (including Turkish).

### 2. Atomic File Apply & SHA-256 Checkpoint Rollback
- **Backend Workspace Authorization:** Every read, write, list, rollback, and verification IPC call must match the canonical workspace explicitly authorized via `set_workspace`.
- **Symlink & Traversal Defense:** Rejects `..`, null bytes, `.git` paths, symlink escapes (verified component-by-component via `symlink_metadata` + `canonicalize`), and sensitive directories (`/`, `/System`, `/etc`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `Library/Keychains`).
- **Crash-Safe Writes & Verified Undo:** Writes go through a same-directory temp file + Unix permission preservation + `sync_all()` + atomic `rename()`. Prior contents are archived with a pure-Rust FIPS 180-4 **SHA-256** digest under `~/Library/Application Support/PortfolioLocalOrkestraCoder/checkpoints/`, and rollback aborts if a backup file is tampered with or corrupted.

### 3. Sandboxed Live Preview & Confirmed Build Check
- **Isolated Preview:** Generated HTML/CSS/JS runs inside `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with an injected `default-src 'none'` meta CSP (blocks network calls and parent DOM access).
- **Honest Verification Separation:**
  - **`Format Check`** runs automatically and explicitly states it only validates non-empty output and balanced markdown code fences (` ``` `).
  - **`Build Check`** runs actual `cargo check --workspace`, `npm run build`, or `dotnet build --nologo` inside the authorized workspace **only after an explicit code-execution confirmation dialog** (and backend `confirmed: true` IPC guard), because build tools execute local scripts (`build.rs`, proc-macros, `package.json` scripts, MSBuild targets) including AI-generated edits.

*(Secondary utilities: bilingual `EN / TR` UI, optional macOS `say --` voice summary, and optional system-prompt Role Presets accessible via `G`.)*

---

## Screenshots & Demo

> *Visual placeholders — place Apple Silicon macOS captures under `docs/screenshots/`.*

- **Sequential Pipeline & Inspect Drawer (`⌘E`):** `<!-- TODO: add docs/screenshots/pipeline-drawer.png -->`
- **Sandboxed Live Preview & SHA-256 Rollback:** `<!-- TODO: add docs/screenshots/vibecoder-rollback.png -->`
- **End-to-End Walkthrough GIF:** `<!-- TODO: add docs/screenshots/demo.gif -->`

---

## macOS Installation & Gatekeeper Notice ("Damaged / Hasar Görmüş" Warning)

> **Important (Apple Silicon macOS):** This open-source release is **ad-hoc sealed (`codesign --verify --deep --strict`)**, **NOT signed with a paid Apple Developer ID certificate or notarized by Apple**.
>
> When you download an un-notarized `.dmg` through a web browser, macOS stamps it with `com.apple.quarantine`. On Apple Silicon Macs, Gatekeeper blocks quarantined ad-hoc apps with the misleading message:
> - *"Portfolio Local Orkestra Coder is damaged and can't be opened. You should move it to the Trash."*
> - *"“Portfolio Local Orkestra Coder” hasar görmüş olduğu için açılamıyor. Onu Çöp Sepeti’ne taşımalısınız."*
>
> **The file is not corrupted.** You have two clean, verifiable ways to run it:

### Option A — Build Locally from Source (Recommended, Zero Quarantine)
Building locally produces an un-quarantined `.app` and `.dmg` directly on your Mac:

```bash
git clone https://github.com/mduhanfindikci/portfolio-local-orkestra-coder.git
cd portfolio-local-orkestra-coder
npm install && npm install --prefix ui
npm run tauri:dmg
```

### Option B — Verify SHA-256 and Clear Browser Quarantine on Downloaded DMG
1. Download both `Portfolio Local Orkestra Coder_2.0.0_aarch64.dmg` and `.sha256` from **[GitHub Releases](https://github.com/mduhanfindikci/portfolio-local-orkestra-coder/releases/latest)**.
2. Verify integrity **before** clearing quarantine:
   ```bash
   shasum -a 256 -c "Portfolio Local Orkestra Coder_2.0.0_aarch64.dmg.sha256"
   ```
3. Mount the `.dmg`, drag **Portfolio Local Orkestra Coder.app** to `/Applications`, then clear the browser quarantine flag:
   ```bash
   xattr -cr "/Applications/Portfolio Local Orkestra Coder.app"
   ```
4. Launch normally from `/Applications`.

---

## Privacy & Data Flow: Local vs. External CLI

| Runtime Label in UI | Execution Path | Network / Data Boundary |
| :--- | :--- | :--- |
| **`[LOCAL]` / `[YEREL]`** (Ollama) | HTTP streaming to `http://127.0.0.1:11434` | Prompts stay on your Mac. Zero external CDNs or telemetry (native Apple system fonts only). |
| **`[EXTERNAL CLI]` / `[HARİCİ/CLI]`** (`opencode`, `claude`, `gemini`, `codex`) | Spawns locally installed CLI binary in the authorized workspace | **May send prompts and workspace files to third-party cloud APIs** via that CLI's own configuration and credentials. Runs with your OS user privileges. |
| **Local Storage** | `~/Library/Application Support/PortfolioLocalOrkestraCoder/` | Atomic `sessions.json` (8 MB cap; corrupt files backed up as `sessions.corrupt.<ts>.bak`) and up to 30 SHA-256 checkpoints. |

See [SECURITY.md](SECURITY.md) for the full threat model and residual risks.

---

## Engineering Decisions & Trade-offs / Kararlarım ve Nedenleri

### 1. Why a UI-Agnostic Rust Core (`crates/plm-core`) + Tauri v2 instead of Electron or SwiftUI?
- **Electron rejected:** Shipping Chromium + Node.js inflated v1 to ~190 MB and duplicated browser memory on a machine already running 7–12 GB local LLMs.
- **Pure SwiftUI deferred:** Rendering streaming markdown, syntax-highlighted code blocks, and an isolated interactive HTML preview is faster to iterate in `WKWebView` while keeping the entire engine (`plm-core`) pure Rust so a future CLI or SwiftUI frontend can link against the exact same crate.
- **Trade-off:** Relying on `WKWebView` requires an explicit, strict Content Security Policy and iframe sandbox rather than native AppKit views.

### 2. Why a Sequential Pipeline + `< 24 GB` Single-Model Routing instead of Parallel Local Agents?
- On 16 GB Apple Silicon Macs, running two 9B–12B quantized models concurrently causes Ollama to evict and reload gigabytes of weights across unified memory, turning "parallelism" into severe swap thrashing.
- Running `Planner → Critic → Builder` **sequentially** lets each stage consume the previous stage's concrete output while keeping memory predictable (`< 24 GB` RAM stays on one loaded model; `>= 24 GB` unlocks a distinct Critic model).

### 3. Why Atomic JSON + SHA-256 File Checkpoints instead of Auto-Committing to Git or Using SQLite?
- **Why not auto-git checkpoints?** Many scratch folders are not Git repositories, and silently mutating a user's Git index, stash, or reflog violates developer trust.
- **Why not SQLite for v2?** Session history and a rolling window of 30 file snapshots fit cleanly in bounded, inspectable JSON written via `temp file → fsync → atomic rename`, avoiding schema migrations while preserving Unix file modes and verifying backup SHA-256 digests before rollback.
- **Trade-off:** Bounded to 8 MB session history and 30 checkpoints; if full-text search across thousands of sessions is ever needed, `memory.rs` is isolated behind a single module boundary.

### 4. Why Separate `Format Check` from a User-Confirmed `Build Check` instead of an LLM "Verifier"?
- An LLM checking another LLM's output is **not verification** — labeling it "Verified" gives false confidence.
- Conversely, automatically running `cargo check` or `npm run build` after an AI edit is a **code-execution hazard**, because `build.rs`, proc-macros, and `package.json` scripts run arbitrary code with the user's permissions.
- Therefore, automatic checks stay strictly passive (`Format Check`), and real compilation (`Build Check`) is opt-in behind both an explicit UI confirmation dialog (`alertdialog`) and a backend `confirmed: bool` IPC check.

### 5. Why Explicit `[LOCAL]` vs. `[EXTERNAL CLI]` Labeling & Zero External CDNs?
- Calling an app "100% private" while letting users trigger cloud-backed CLIs (`claude`, `gemini`, `codex`, `opencode`) or loading Google Fonts on launch is dishonest.
- Removing Google Fonts enforces zero outbound requests from the WebView, and runtime badges make every cloud boundary visible before a prompt is sent.

### Kararlarım ve Nedenleri (Türkçe Özet — Mülakat Özeti)
1. **Electron yerine Saf Rust Çekirdek (`plm-core`) + Tauri v2:** 7–12 GB yerel LLM çalışan bir Mac'te Chromium + Node.js yükü taşımamak ve orkestrasyon/dosya güvenliğini arayüzden bağımsız, test edilebilir saf Rust kütüphanesine almak için seçildi.
2. **Paralel yerine Sıralı Ajan Hattı + `< 24 GB` Tek Model Kuralı:** 16 GB Apple Silicon bellekte aynı anda iki büyük model çalıştırmak Ollama'da sürekli model boşaltıp yüklemeye (thrashing) yol açar; sıralı akış hem bağlamı taşır hem belleği kararlı tutar.
3. **Otomatik Git Commit yerine SHA-256 Atomik Yedekler:** Kullanıcının Git indeksini/stash'ini kirletmemek ve Git olmayan klasörlerde de çalışmak için `geçici dosya → izin koruma → fsync → atomik rename` + SHA-256 bütünlük doğrulaması kuruldu.
4. **Sahte "LLM Verifier" yerine Dürüst `Biçim Kontrolü` + Onaylı `Derleme Kontrolü`:** Bir dil modelinin diğerini onaylaması derleme testi değildir; gerçek `cargo check` / `npm run build` ise yapay zekânın yazdığı betikleri çalıştırabileceği için hem arayüz onay penceresi hem de Rust IPC `confirmed` şartı arkasına alındı.
5. **Yerel / Harici Sınır Şeffaflığı:** WebView'dan tüm harici CDN/font istekleri kaldırıldı; `[YEREL]` (Ollama `127.0.0.1`) ile `[HARİCİ/CLI]` araçları kullanıcıya açıkça ayrıştırıldı.

---

## Development & Verification (Matches CI)

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test --workspace
npm run ui:lint
npm run ui:test
npm run ui:build
```

---

## Architecture

```text
.
├── .github/workflows/ci.yml      # macOS Rust fmt/clippy/test + Ubuntu UI lint/test/build
├── crates/plm-core/              # UI-agnostic Rust core + integration tests
│   ├── src/
│   │   ├── discovery.rs          # 30s-cached Ollama, CLI & macOS hardware probe
│   │   ├── ollama.rs             # Byte-safe UTF-8 line streaming client + instant cancel
│   │   ├── cli_runner.rs         # Concurrent stdout/stderr pipes, timeout, cancel, exit checks
│   │   ├── desktop_bridge.rs     # Unity/Rust/Node project probe & allowlisted app launchers
│   │   ├── mcp_client.rs         # Pure-Rust stdio JSON-RPC 2.0 MCP client & per-tool allowlist
│   │   ├── orchestrator.rs       # Per-stage routing, bounded loop, MCP approval hub & Build Check
│   │   ├── checkpoint.rs         # Workspace auth, symlink defense, unified diff & batch SHA-256
│   │   ├── memory.rs             # Atomic sessions.json store with corruption backup
│   │   └── voice.rs              # macOS `say --` controller with Drop cleanup
│   └── tests/                    # Security, concurrency, deadlock, UTF-8, MCP & batch tests
├── scripts/build-dmg.sh          # Ad-hoc deep codesign + strict verify + UDZO DMG + SHA-256
├── src-tauri/                    # Tauri v2 shell, strict CSP, dialog plugin & Dock Reopen
├── ui/                           # React 19 + TypeScript + Tailwind v4 frontend + tests
└── SECURITY.md                   # Threat model, controls & residual risks
```

---

## License

MIT © [Muhammet Duhan Fındıkcı](https://github.com/mduhanfindikci)
