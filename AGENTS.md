# Engineering Rules — Portfolio Local Orkestra Coder

## Architecture Boundaries
1. **`crates/plm-core/` (Pure Rust Core):** Keep orchestration, Ollama streaming, CLI process execution, workspace/checkpoint security, memory persistence, and macOS voice completely UI-agnostic and unit/integration-testable without Tauri.
2. **`src-tauri/` (Tauri v2 macOS Shell):** Thin IPC layer only. Enforce `require_authorized_workspace` on every workspace-touching command and keep `tauri.conf.json` CSP and `capabilities/default.json` minimal.
3. **`ui/` (Static React + Vite + Tailwind Frontend):** Zero external CDN requests (no Google Fonts or third-party scripts). All live HTML previews must remain inside a sandboxed iframe (`sandbox="allow-scripts"`, `referrerPolicy="no-referrer"`, restrictive `default-src 'none'` preview CSP).

## Mandatory Verification Before Any Commit
Run all checks cleanly and verify zero warnings/errors:

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test --workspace
npm run lint --prefix ui
npm run test --prefix ui
npm run build --prefix ui
```

## Non-Negotiable Security & Honesty Standards
- Never weaken or disable `tauri.conf.json` CSP, `safe_join_canonical`, `validate_workspace_root`, or SHA-256 rollback verification.
- Never spawn shell commands (`sh -c`) for user prompts or external CLIs; always drain `stdout` and `stderr` concurrently with timeouts and cancellation.
- Never suppress Clippy or compiler warnings to pass CI, never silence tests, and never swallow errors silently when user files could be lost.
- Never make unmeasured performance claims, never label a markdown/LLM check as a compiler or test pass, and never present unsigned/un-notarized macOS builds as signed.
- Always keep Git commits atomic and never run `git push`, destructive Git operations, or GitHub Releases without explicit user approval.
