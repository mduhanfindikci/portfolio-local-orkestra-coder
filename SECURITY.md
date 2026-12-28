# Security Policy — Portfolio Local Orkestra Coder

## Supported Versions

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `2.0.x` | Yes | Current Rust (`crates/plm-core`) + Tauri v2 architecture |
| `1.x` | No | Legacy Electron prototype (unmaintained) |

---

## Threat Model & Implemented Defenses

### 1. Workspace Authorization & Filesystem Safety (`crates/plm-core/src/checkpoint.rs`, `src-tauri/src/lib.rs`)
- **Backend Workspace Binding:** Every workspace read, write, list, rollback, and verification IPC command requires the requested path to match the canonicalized workspace explicitly authorized via `cmd_set_workspace`.
- **Forbidden Roots:** System and credential paths (`/`, `/System`, `/etc`, `/private/etc`, `/usr`, `/bin`, `/sbin`, `/var`, `/Library`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `~/Library/Keychains`) are rejected as workspaces.
- **Symlink & Path Traversal Defense:** `safe_join_canonical` validates every path component individually, rejects `..`, absolute paths, null bytes, `.git` entries, and any existing symlink component, and verifies that the canonicalized target remains strictly inside the canonical workspace root. Directory listings use `symlink_metadata()` and skip symlinks.
- **Atomic Writes & Integrity-Checked Rollback:** Writes go through a same-directory temporary file, preserve existing Unix file permissions, call `sync_all()`, and atomically rename into place. Checkpoints record the SHA-256 digest of each backup file and abort rollback if the backup digest does not match. Concurrent checkpoint mutations are serialized by a mutex, and evicted backup files are cleaned up from disk.

### 2. Subprocess & CLI Execution (`crates/plm-core/src/cli_runner.rs`, `crates/plm-core/src/voice.rs`)
- **No Shell Execution:** External binaries are spawned directly via `tokio::process::Command` / `std::process::Command` without `sh -c`. Only whitelisted binaries (`opencode`, `claude`, `gemini`, `codex`, `cargo`, `npm`, and macOS `say`) are invoked.
- **Option-Injection Mitigation:** CLI prompts reject null bytes, enforce a 256 KB ceiling, and neutralize leading `-`. macOS `say` always terminates flags with `--` before passing user/model text.
- **Deadlock, Timeout & Cancellation Safety:** Both `stdout` and `stderr` are drained concurrently into bounded 2 MiB buffers to prevent pipe-buffer deadlocks. Processes run with `kill_on_drop(true)`, enforce timeouts (120s for CLI agents, 90s for Build Check), support instant cancellation via `tokio::select!`, check non-zero exit codes, and reap terminated child processes.

### 3. WebView & Live Preview Isolation (`src-tauri/tauri.conf.json`, `ui/src/components/BrainDrawer.tsx`)
- **Strict Tauri CSP:** Main window enforces `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; frame-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'`.
- **Zero External UI Assets:** The frontend uses native Apple system fonts and loads no third-party CDNs (no Google Fonts).
- **Sandboxed Live Preview:** Model-generated HTML previews render inside `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with an injected `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;">` policy, blocking preview scripts from accessing the parent DOM or making network requests.

### 4. Local Data & Privacy Boundaries
- **Local Mode (`[LOCAL]`):** Ollama traffic stays on `http://127.0.0.1:11434`. Session data (`sessions.json`, capped at 8 MB) and checkpoints live under `~/Library/Application Support/PortfolioLocalOrkestraCoder/`. Corrupted `sessions.json` files are preserved as `sessions.corrupt.<timestamp>.bak` rather than silently overwritten.
- **External CLI Mode (`[EXTERNAL CLI]`):** Explicitly labeled in the UI. When selected by the user, the invoked CLI may transmit prompts and workspace contents to external cloud APIs using that tool's own configuration and API keys. This app does not store or proxy cloud API keys itself.

---

## Known Limitations & Residual Risks

We explicitly disclose controls that are **not yet implemented**:

1. **No Apple Developer ID Signing / Hardened Runtime / Notarization:** macOS builds are currently unsigned. Users building or downloading unsigned `.dmg` files do not have cryptographic publisher verification or Apple notarization.
2. **No OS-Level Sandbox Around Spawned CLI Agents:** When running `opencode`, `claude`, `gemini`, `codex`, `cargo check`, or `npm run build`, those child processes execute with the logged-in macOS user's normal filesystem and network permissions. Only invoke trusted workspaces and CLIs.
3. **TOCTOU Window Between Path Check and Kernel Open:** While component-by-component symlink verification and canonicalization block standard symlink attacks, standard POSIX path-based file operations retain a narrow microsecond TOCTOU race if a local malicious process concurrently swaps directory entries inside the workspace.
4. **Inline Styles in Main CSP:** `style-src 'self' 'unsafe-inline'` is currently allowed in the main Tauri window to support dynamic layout styles; script execution remains restricted to `'self'`.
5. **Supply-Chain Tooling:** Automated `cargo-audit`, `cargo-deny`, SBOM generation, and SLSA provenance attestations are not yet enabled in CI.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

1. Use **GitHub Private Vulnerability Reporting** (Security Advisories) on the repository if enabled, or contact the maintainer privately via the email listed in Git commit history.
2. Include reproduction steps, affected file paths/line numbers, and expected vs. observed behavior.
3. Maintainer target: acknowledge reports within 7 days and coordinate a fix before public disclosure.
