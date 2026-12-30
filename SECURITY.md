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
- **Backend Workspace Binding:** Every workspace read, write, list, diff, Git status, project rules, checkpoint list/rollback (`cmd_list_checkpoints`, `cmd_undo_checkpoint`, `cmd_undo_batch`), desktop-bridge, and verification IPC command is strictly bound to the canonicalized workspace explicitly authorized via `cmd_set_workspace`. `cmd_list_checkpoints` returns only checkpoints belonging to the active authorized workspace (empty when unauthorized), and `cmd_undo_checkpoint` / `cmd_undo_batch` verify every target checkpoint matches the active authorized workspace before touching disk. `cmd_set_workspace` serializes recent-workspace persistence under `RECENT_LOCK` with a 64 KB read cap.
- **Forbidden Roots (`validate_workspace_root`):** Rejects OS system subtrees via prefix checks (`/System`, `/etc`, `/private/etc`, `/usr`, `/bin`, `/sbin`, `/Library`), exact roots (`/`, `/private`, `/var`, `/private/var`), `$HOME` itself, the app's own `app_data_dir()` (`~/Library/Application Support/PortfolioLocalOrkestraCoder`), and sensitive credential subtrees (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`, `~/Library/Keychains`) — never storing rejected paths in `recent_workspaces.json`.
- **Symlink, FIFO & Path Traversal Defense:** `safe_join_canonical` validates every path component individually, rejects `..`, absolute paths, null bytes, case-insensitive `.git` entries, symlinks, and existing non-regular files (FIFOs, sockets, device nodes), and verifies that the canonicalized target remains strictly inside the canonical workspace root. Directory listings use `symlink_metadata()` and skip symlinks. Auto-loaded project rules (`.orkestra/rules.md` / `CLAUDE.md`) pass through `safe_join_canonical` and are capped at 12 KB inside an explicit `<project_rules>` system boundary. Workspace file reads, diff previews, and checkpoint backup reads open existing files with `O_NOFOLLOW | O_NONBLOCK`, `fstat` regular-file checks, and bounded reads (512 KB for workspace reads/diffs, 4 MiB cap for proposed content and checkpoint backups).
- **Atomic Writes & Integrity-Checked Rollback:** Writes go through a same-directory temporary file, preserve existing Unix file permissions, call `sync_all()`, and atomically rename into place. Checkpoints record the SHA-256 digest of each backup file and abort rollback if the backup digest does not match. Concurrent checkpoint mutations are serialized by a mutex, and evicted backup files are cleaned up from disk.

### 2. Subprocess Execution, Workspace Autonomous Mode & Confirmation Gates (`crates/plm-core/src/cli_runner.rs`, `desktop_bridge.rs`, `mcp_client.rs`, `orchestrator.rs`, `src-tauri/src/lib.rs`, `ui/src/components/BrainDrawer.tsx`)
- **No Shell Execution — Subsystem-Scoped Subprocess Boundaries:** External binaries are spawned directly via `tokio::process::Command` / `std::process::Command` without `sh -c`, scoped by subsystem:
  - **CLI Agents, Build Check, Git & System Probes:** Strictly allowlisted to `opencode`, `claude`, `gemini`, `codex` (external CLI runtimes; run in `std::env::temp_dir()` when no workspace is authorized), `cargo`, `npm`, `dotnet` (confirmed Build Check), `git` (hardened read-only probe), macOS `say` (voice synthesis), and macOS `sysctl` (hardware RAM probe).
  - **Desktop App Bridges (`desktop_bridge.rs`):** Strictly allowlisted to `"vscode" | "cursor" | "unity" | "finder"`, launching `code`, `cursor`, `Unity`, or macOS `open` without a shell, validating workspace and target paths via `safe_join_canonical`, and reaping spawned child handles.
  - **User-Configured Stdio MCP Servers (`mcp_client.rs`):** Spawns the exact user-configured executable via `Command::new(&cfg.command)` (arbitrary local binary chosen by the user, zero shell interpolation) inside an isolated Unix process group (`process_group(0)`), using `/bin/kill -9 -<pid>` on disconnect, crash/EOF, or app exit so `npx`/`uvx` grandchildren are terminated cleanly.
- **Hardened Read-Only Git Probe (`detect_git_status`):** Runs asynchronously off the UI thread inside an isolated process group with `kill_on_drop(true)`, a 2s timeout (killing `-pid` on timeout), non-deadlocking EOF stdout draining (retaining 256 KB for parsing), `--no-optional-locks` / `GIT_OPTIONAL_LOCKS=0`, `--ignore-submodules=all`, `--no-renames`, `GIT_CEILING_DIRECTORIES` (never walks into parent repos), `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_ATTR_NOSYSTEM=1`, `LC_ALL=C`, and `-c core.fsmonitor=false -c core.hooksPath=/dev/null`. Before spawning `git`, `.git/config` is opened with `O_NOFOLLOW | O_NONBLOCK` + regular-file verification and checked by a strict allowlist parser (rejecting trailing non-comment tokens after `]`, sections starting with `include`/`filter`/`diff`/`extensions`/`credential`/`alias`, executable keys, and `.git/config.worktree`), falling back to pure-Rust `.git/HEAD` parsing if any unsafe directive is present.
- **Explicit Confirmation Gates for Build Check, Workspace Autonomous Mode & MCP Tools:**
  - **Manual Build Check (`cmd_verify_workspace`):** Because `cargo check` (`build.rs`/proc-macros), `npm run build` (`package.json` scripts), and `dotnet build` execute project code, Build Check requires an explicit UI confirmation dialog (`role="alertdialog"`) and a mandatory `confirmed: bool` IPC flag in `cmd_verify_workspace` (registered under `active_runs` so `cmd_cancel_run` cancels it immediately).
  - **Opt-In Workspace Autonomous Mode (`ExecutionMode::WorkspaceAutonomous` in `cmd_start_run`):** Default mode is **Approved** (no files written until the user applies reviewed diffs). When the user explicitly selects **Workspace Auto**, the orchestrator may automatically write generated artifacts to the authorized workspace under a single run-level `batch_id` across up to 3 refinement turns (all protected by `safe_join_canonical` and SHA-256 checkpoints for 1-click batch rollback). Optional in-loop Build Check inside `cmd_start_run` requires an additional explicit `role="alertdialog"` opt-in (`auto_build_check_confirmed: true`), and switching workspaces resets both `executionMode` back to **Approved** and `auto_build_check_confirmed` to `false`.
  - **MCP Stdio Client (`mcp_client.rs`):** External MCP servers never auto-connect on startup and run without a shell with bounded 128 KB stderr rings, 30s RPC timeouts, and `kill_on_drop(true)`. We **never** trust untrusted `annotations.readOnlyHint` metadata: every mid-run MCP tool call pauses for explicit user Approve/Reject (`McpApprovalHub`, capped at 6 calls/run) unless that exact tool name was explicitly added by the user to `auto_approved_tools` (which is cleared automatically if command/args/env change). Manual tool execution also enforces `confirmed: bool` in `cmd_call_mcp_tool`.
  - **Tauri Capabilities (`src-tauri/capabilities/default.json`):** Restricted strictly to `core:default`, `core:window:allow-start-dragging` (macOS Overlay titlebar dragging), and `dialog:allow-open` (native Finder folder selection).
- **Option-Injection Mitigation:** CLI prompts reject null bytes, enforce a 256 KB ceiling, and neutralize leading `-`. macOS `say` always terminates flags with `--` before passing user/model text.
- **Deadlock, Timeout & Cancellation Safety:** Both `stdout` and `stderr` are drained concurrently via bounded line readers (64 KB/line) into bounded 2 MiB buffers to prevent pipe-buffer deadlocks and unbounded line memory growth. Processes run in isolated process groups with `kill_on_drop(true)`, enforce timeouts (120s for CLI agents, 90s for Build Check), support instant cancellation via `tokio::select!` with process-group termination, check non-zero exit codes, and reap terminated child processes.

### 3. WebView & Live Preview Isolation (`src-tauri/tauri.conf.json`, `ui/src/lib/v4Helpers.ts`, `ui/src/components/BrainDrawer.tsx`)
- **Strict Tauri CSP:** Main window enforces `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'`.
- **Zero External UI Assets:** The frontend uses native Apple system fonts and loads no third-party CDNs (no Google Fonts).
- **Sandboxed Live Preview:** Model-generated HTML previews render inside `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none';">` prepended into `doc.head` via an inert `DOMParser` (preventing `<header>` tag-boundary and bogus comment `--!>` bypasses), blocking preview scripts from accessing the parent DOM, submitting forms, or making network requests.

### 4. Local Data & Privacy Boundaries
- **Local Mode (`[LOCAL]`):** Ollama traffic stays on `http://127.0.0.1:11434`. Local state lives under `~/Library/Application Support/PortfolioLocalOrkestraCoder/`:
  - `sessions.json` (serialized lock, symlink check, 8 MB cap; corrupted files preserved as `sessions.corrupt.<timestamp>.bak`),
  - `checkpoints/` (up to 30 SHA-256 verified atomic backups),
  - `recent_workspaces.json` (`RECENT_LOCK`, 64 KB read cap, validated against forbidden roots), and
  - `mcp_servers.json` (serialized lock, written with `0o600` Unix permissions on disk; `env` values masked as `***` over IPC).
- **External CLI Mode (`[EXTERNAL CLI]`):** Explicitly labeled in the UI. When selected by the user, the invoked CLI may transmit prompts and workspace contents to external cloud APIs using that tool's own configuration and API keys. This app does not store or proxy cloud CLI API keys itself.

---

## Known Limitations & Residual Risks

We explicitly disclose controls that are **not yet implemented**:

1. **No Apple Developer ID Signing / Hardened Runtime / Notarization:** macOS builds are deep ad-hoc sealed (`codesign --force --deep --sign -` + `codesign --verify --deep --strict`) so the bundle resources and `Info.plist` are internally consistent, but they are **not** signed with a paid Apple Developer ID certificate or notarized by Apple. Browser-downloaded DMGs receive `com.apple.quarantine`, causing Apple Silicon Gatekeeper to report the app as "damaged" until quarantine is cleared (`xattr -cr`) or the app is built locally from source.
2. **No OS-Level Sandbox Around Spawned CLI / Build / MCP Processes:** When running `opencode`, `claude`, `gemini`, `codex`, `cargo check`, `npm run build`, `dotnet build`, or user-configured stdio MCP servers, those child processes execute with the logged-in macOS user's normal filesystem and network permissions. Only enable Build Check, Workspace Auto, CLI agents, or MCP servers on trusted workspaces and reviewed configurations.
3. **TOCTOU Window Between Path Check and Kernel Open:** Component-by-component symlink verification and canonicalization block standard symlink attacks, while POSIX path-based file operations retain a narrow microsecond TOCTOU race if a local malicious process concurrently swaps directory entries inside the workspace.
4. **Inline Styles in Main CSP:** `style-src 'self' 'unsafe-inline'` is allowed in the main Tauri window to support dynamic inline styling; script execution remains restricted to `'self'`.
5. **Supply-Chain Tooling:** Automated `cargo-audit`, `cargo-deny`, SBOM generation, and SLSA provenance attestations are not yet enabled in CI.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

1. Use **GitHub Private Vulnerability Reporting** (Security Advisories) on the repository if enabled, or contact the maintainer privately via the email listed in Git commit history.
2. Include reproduction steps, affected file paths/line numbers, and expected vs. observed behavior.
3. Maintainer target: acknowledge reports within 7 days and coordinate a fix before public disclosure.
