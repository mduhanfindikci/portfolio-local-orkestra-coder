# Security Policy — Portfolio Local Orkestra Coder

## Supported Versions

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `2.0.x` | Yes | Current Rust (`crates/plm-core`) + Tauri v2 architecture |
| `1.x` | No | Legacy Electron prototype (unmaintained) |

---

## Threat Model & Implemented Defenses

### 1. Workspace Authorization & Filesystem Safety (`crates/plm-core/src/checkpoint.rs`, `src-tauri/src/lib.rs`)
- **Zero Silent Boot Auto-Authorization (Workspace Trust):** Neither `cmd_discover_system` nor the UI silently authorizes any folder on startup (or on Rescan) — including previously used workspaces. Every session starts with no authorized workspace until you explicitly choose a folder via Finder (`⌘O`) or click a recent workspace, which invokes `cmd_set_workspace`.
- **Backend Workspace Binding:** Every workspace read, write, list, Git status, project rules, rollback, and verification IPC command requires the requested path to match the canonicalized workspace explicitly authorized via `cmd_set_workspace` (and `cmd_set_workspace` serializes recent-workspace persistence under `RECENT_LOCK` with a 64 KB read cap).
- **Forbidden Roots:** System and credential paths (`/`, `/System`, `/etc`, `/private/etc`, `/usr`, `/bin`, `/sbin`, `/var`, `/Library`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `~/Library/Keychains`) are rejected as workspaces (and never stored in `recent_workspaces.json`).
- **Symlink & Path Traversal Defense:** `safe_join_canonical` validates every path component individually, rejects `..`, absolute paths, null bytes, case-insensitive `.git` entries, and any existing symlink component, and verifies that the canonicalized target remains strictly inside the canonical workspace root. Directory listings use `symlink_metadata()` and skip symlinks. Auto-loaded project rules (`.orkestra/rules.md` / `CLAUDE.md`) pass through `safe_join_canonical`, are capped at 12 KB inside an explicit `<project_rules>` system boundary, and diff previews open existing files with `O_NOFOLLOW` + bounded 512 KB streaming reads while capping proposed content at 4 MiB.
- **Atomic Writes & Integrity-Checked Rollback:** Writes go through a same-directory temporary file, preserve existing Unix file permissions, call `sync_all()`, and atomically rename into place. Checkpoints record the SHA-256 digest of each backup file and abort rollback if the backup digest does not match. Concurrent checkpoint mutations are serialized by a mutex, and evicted backup files are cleaned up from disk.

### 2. Subprocess Execution & Confirmed Build Check (`crates/plm-core/src/cli_runner.rs`, `src-tauri/src/lib.rs`, `ui/src/components/BrainDrawer.tsx`)
- **No Shell Execution & Hardened Read-Only Git Probe:** External binaries are spawned directly via `tokio::process::Command` / `std::process::Command` without `sh -c`. Only whitelisted binaries (`opencode`, `claude`, `gemini`, `codex`, `cargo`, `npm`, `dotnet`, `git`, and macOS `say`) are invoked. `detect_git_status` runs asynchronously off the UI thread with `kill_on_drop(true)`, a 2s timeout, bounded 256 KB stdout, `--no-optional-locks` / `GIT_OPTIONAL_LOCKS=0`, `GIT_CEILING_DIRECTORIES` (never walks into parent repos), `-c core.fsmonitor=false -c core.hooksPath=/dev/null`, and pre-inspects `.git/config` for executable keys (`fsmonitor`, `filter.*`, `textconv`, `include*`, etc.), falling back to pure-Rust `.git/HEAD` parsing if any unsafe directive is present.
- **Explicit Confirmation Gate for Build Check & MCP Tool Execution:**
  - Because `cargo check` (`build.rs`/proc-macros), `npm run build` (`package.json` scripts), and `dotnet build` execute project code, **Build Check** requires an explicit UI confirmation dialog (`role="alertdialog"`) and a mandatory `confirmed: bool` IPC flag in `cmd_verify_workspace`.
  - **MCP Stdio Client (`mcp_client.rs`):** External MCP servers never auto-connect on startup and run without a shell (`Command::new`) with bounded 128 KB stderr rings, 30s RPC timeouts, and `kill_on_drop(true)`. We **never** trust untrusted `annotations.readOnlyHint` metadata: every mid-run MCP tool call pauses for explicit user Approve/Reject (`McpApprovalHub`, capped at 6 calls/run) unless that exact tool name was explicitly added by the user to `auto_approved_tools`. Manual tool execution also enforces `confirmed: bool` in `cmd_call_mcp_tool`.
  - **Desktop App Bridges (`desktop_bridge.rs`):** Strictly allowlists `"vscode" | "cursor" | "unity" | "finder"`, validates workspace + target paths via `safe_join_canonical`, and spawns binaries directly with zero shell interpolation.
  - **Tauri Capabilities:** Restricted strictly to `core:default` and `dialog:allow-open` (native Finder folder selection only).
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

1. **No Apple Developer ID Signing / Hardened Runtime / Notarization:** macOS builds are deep ad-hoc sealed (`codesign --force --deep --sign -` + `codesign --verify --deep --strict`) so the bundle resources and `Info.plist` are internally consistent, but they are **not** signed with a paid Apple Developer ID certificate or notarized by Apple. Browser-downloaded DMGs receive `com.apple.quarantine`, causing Apple Silicon Gatekeeper to report the app as "damaged" until quarantine is cleared (`xattr -cr`) or the app is built locally from source.
2. **No OS-Level Sandbox Around Spawned CLI / Build Tools:** When running `opencode`, `claude`, `gemini`, `codex`, `cargo check`, or `npm run build`, those child processes execute with the logged-in macOS user's normal filesystem and network permissions. Only run Build Check or CLI tools on trusted workspaces after reviewing diffs.
3. **TOCTOU Window Between Path Check and Kernel Open:** Component-by-component symlink verification and canonicalization block standard symlink attacks, while POSIX path-based file operations retain a narrow microsecond TOCTOU race if a local malicious process concurrently swaps directory entries inside the workspace.
4. **Inline Styles in Main CSP:** `style-src 'self' 'unsafe-inline'` is allowed in the main Tauri window to support dynamic inline styling; script execution remains restricted to `'self'`.
5. **Supply-Chain Tooling:** Automated `cargo-audit`, `cargo-deny`, SBOM generation, and SLSA provenance attestations are not yet enabled in CI.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

1. Use **GitHub Private Vulnerability Reporting** (Security Advisories) on the repository if enabled, or contact the maintainer privately via the email listed in Git commit history.
2. Include reproduction steps, affected file paths/line numbers, and expected vs. observed behavior.
3. Maintainer target: acknowledge reports within 7 days and coordinate a fix before public disclosure.
