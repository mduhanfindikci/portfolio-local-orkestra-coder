import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import path from "node:path";

const uiRoot = process.cwd();

test("index.html makes zero external CDN requests (no Google Fonts)", () => {
  const html = readFileSync(path.join(uiRoot, "index.html"), "utf8");
  assert.doesNotMatch(html, /fonts\.googleapis\.com/i);
  assert.doesNotMatch(html, /fonts\.gstatic\.com/i);
  assert.match(html, /Portfolio Local Orkestra Coder/);
});

test("tauri.conf.json enables restrictive CSP and matches app name", () => {
  const confRaw = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "tauri.conf.json"),
    "utf8"
  );
  const conf = JSON.parse(confRaw);
  assert.equal(conf.productName, "Portfolio Local Orkestra Coder");
  assert.equal(typeof conf.app.security.csp, "string");
  assert.match(conf.app.security.csp, /default-src 'self'/);
  assert.match(conf.app.security.csp, /object-src 'none'/);
});

test("professions catalog contains 10 sectors and 100 unique professions", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "lib", "professions.ts"),
    "utf8"
  );
  const sectorIds = [...src.matchAll(/id:\s*"([a-z_]+)"/g)].map((m) => m[1]);
  assert.equal(sectorIds.length, 10);
  const blockMatches = [...src.matchAll(/professions:\s*\[([\s\S]*?)\]/g)];
  assert.equal(blockMatches.length, 10);
  const items = blockMatches.flatMap((m) =>
    [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])
  );
  assert.equal(items.length, 100);
  assert.equal(new Set(items).size, 100);
});

test("BrainDrawer injects restrictive preview CSP into sandboxed iframe", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  assert.match(src, /default-src 'none'/);
  assert.match(src, /sandbox="allow-scripts"/);
  assert.match(src, /referrerPolicy="no-referrer"/);
});

test("Build Check requires explicit UI confirmation and Rust IPC confirmed flag", () => {
  const drawerSrc = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  assert.match(drawerSrc, /role="alertdialog"/);
  assert.match(drawerSrc, /confirmVerifyOpen/);
  assert.match(drawerSrc, /onVerifyWorkspace\(true\)/);

  const rustSrc = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "src", "lib.rs"),
    "utf8"
  );
  assert.match(rustSrc, /async fn cmd_verify_workspace\([\s\S]*confirmed:\s*bool/);
  assert.match(rustSrc, /if !confirmed \{/);
});

test("capabilities grant only minimal core:default and dialog:allow-open permissions", () => {
  const capRaw = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "capabilities", "default.json"),
    "utf8"
  );
  const cap = JSON.parse(capRaw);
  assert.deepEqual(cap.permissions, ["core:default", "dialog:allow-open"]);
});

test("Rust IPC requires confirmed flag on manual MCP tool execution", () => {
  const rustSrc = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "src", "lib.rs"),
    "utf8"
  );
  assert.match(rustSrc, /async fn cmd_call_mcp_tool\([\s\S]*confirmed:\s*bool/);
});

test("ModelPickerPopover surfaces local vs external CLI tags, RAM warning and CLI side-effect notice", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "components", "ModelPickerPopover.tsx"),
    "utf8"
  );
  assert.match(src, /\[LOCAL\]|\[YEREL\]/);
  assert.match(src, /\[EXTERNAL CLI\]|\[HARİCİ\/CLI\]/);
  assert.match(src, /memoryGb\s*<\s*24/);
  assert.match(src, /workspace_autonomous/);
});

test("BrainDrawer and McpAppsPanel enforce mid-run MCP approval and unified diff preview", () => {
  const drawerSrc = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  assert.match(drawerSrc, /onResolveMcpApproval/);
  assert.match(drawerSrc, /unifiedDiff/);
  assert.match(drawerSrc, /onApplyBatch/);
  assert.match(drawerSrc, /onUndoBatch/);

  const mcpSrc = readFileSync(
    path.join(uiRoot, "src", "components", "McpAppsPanel.tsx"),
    "utf8"
  );
  assert.match(mcpSrc, /onOpenDesktopApp/);
  assert.match(mcpSrc, /autoApprovedTools/);
  assert.match(mcpSrc, /role="alertdialog"/);
});

test("injectPreviewSandboxCsp cannot be bypassed by HTML comments containing <head>", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  // Must strip comments or guard against commented <head> before injecting CSP meta.
  assert.match(src, /<!--\[\\s\\S\]\*\?-->|<!--[\s\S]*?-->/);
});

test("Rust IPC rejects duplicate run_id and masks MCP env secrets over IPC", () => {
  const rustSrc = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "src", "lib.rs"),
    "utf8"
  );
  assert.match(rustSrc, /contains_key\(&run_id\)/);
  assert.match(rustSrc, /"\*\*\*"/);
});

test("Workspace Trust: cmd_discover_system never silently auto-authorizes and v4 IPC commands exist", () => {
  const rustSrc = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "src", "lib.rs"),
    "utf8"
  );
  const discoverBlock = rustSrc.match(
    /async fn cmd_discover_system[\s\S]*?\n\}/
  );
  assert.ok(discoverBlock, "cmd_discover_system must exist");
  assert.doesNotMatch(discoverBlock[0], /authorized_workspace/);
  assert.match(rustSrc, /cmd_get_desktop_dir/);
  assert.match(rustSrc, /cmd_list_recent_workspaces/);
  assert.match(rustSrc, /cmd_get_git_status/);
  assert.match(rustSrc, /cmd_check_project_rules/);

  const appSrc = readFileSync(path.join(uiRoot, "src", "App.tsx"), "utf8");
  assert.doesNotMatch(appSrc, /snap\.workspacePath/);
});

test("WorkspaceHub and bridge support Desktop-default Finder picker and recent workspaces", () => {
  const hubSrc = readFileSync(
    path.join(uiRoot, "src", "components", "WorkspaceHub.tsx"),
    "utf8"
  );
  assert.match(hubSrc, /onPickFolder/);
  assert.match(hubSrc, /recentWorkspaces/);
  assert.match(hubSrc, /onSelectRecent/);
  assert.match(hubSrc, /⌘O/);

  const bridgeSrc = readFileSync(
    path.join(uiRoot, "src", "lib", "bridge.ts"),
    "utf8"
  );
  assert.match(bridgeSrc, /export async function getDesktopDir/);
  assert.match(bridgeSrc, /export async function listRecentWorkspaces/);
  assert.match(bridgeSrc, /export async function getGitStatus/);
  assert.match(bridgeSrc, /export async function checkProjectRules/);
  assert.match(bridgeSrc, /defaultPath/);
});

test("CommandPalette provides keyboard-navigable Cmd+K actions", () => {
  const paletteSrc = readFileSync(
    path.join(uiRoot, "src", "components", "CommandPalette.tsx"),
    "utf8"
  );
  assert.match(paletteSrc, /ArrowDown/);
  assert.match(paletteSrc, /ArrowUp/);
  assert.match(paletteSrc, /Enter/);
  assert.match(paletteSrc, /Escape/);
  assert.match(paletteSrc, /role="dialog"/);
});

test("ModelPickerPopover exposes Ollama num_ctx context window presets", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "components", "ModelPickerPopover.tsx"),
    "utf8"
  );
  assert.match(src, /contextWindow/);
  assert.match(src, /8192/);
  assert.match(src, /16384/);
  assert.match(src, /32768/);
});

test("BrainDrawer supports Zed-style editable diff review with debounced preview and neutral diff headers", () => {
  const src = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  assert.match(src, /"edit"/);
  assert.match(src, /editedContents/);
  assert.match(src, /setTimeout\([\s\S]*250/);
  assert.match(src, /startsWith\("\+\+\+"\)/);
  assert.match(src, /startsWith\("---"\)/);
});

test("App wires Cmd+K palette, Cmd+O workspace switcher, Git badge, Rules pill, searchable @file, and real tok/s telemetry", () => {
  const appSrc = readFileSync(path.join(uiRoot, "src", "App.tsx"), "utf8");
  assert.match(appSrc, /CommandPalette/);
  assert.match(appSrc, /WorkspaceHub/);
  assert.match(appSrc, /getGitStatus/);
  assert.match(appSrc, /checkProjectRules/);
  assert.match(appSrc, /attachSearch/);
  assert.match(appSrc, /contextWindow/);
  assert.match(appSrc, /tokensPerSec/);
  assert.match(appSrc, /eval_tokens/);
  assert.match(appSrc, /e\.key\.toLowerCase\(\)\s*===\s*"k"/);
  assert.match(appSrc, /e\.key\.toLowerCase\(\)\s*===\s*"o"/);
});

test("Review fix invariants: async cmd_get_git_status, zero silent recents[0] auto-auth, race guard, and empty-workspace guards", () => {
  const rustSrc = readFileSync(
    path.join(uiRoot, "..", "src-tauri", "src", "lib.rs"),
    "utf8"
  );
  assert.match(rustSrc, /async fn cmd_get_git_status/);

  const appSrc = readFileSync(path.join(uiRoot, "src", "App.tsx"), "utf8");
  // Never silently re-authorize recents[0] on boot or Rescan!
  assert.doesNotMatch(appSrc, /setWorkspace\(recents\[0\]\)/);
  // Must guard async workspace switching with a monotonic sequence ref and refresh diff key.
  assert.match(appSrc, /switchSeqRef/);
  assert.match(appSrc, /diffRefreshKey/);

  const drawerSrc = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  // Preview iframe must render edited HTML, Apply All & Build Check must guard !workspacePath.
  assert.match(drawerSrc, /resolvePreviewHtml/);
  assert.match(drawerSrc, /diffRefreshKey/);
  assert.match(drawerSrc, /workspacePath\s*\?\s*void onApplyBatch|!workspacePath/);
});

test("v4Helpers behavioral tests: chat code-apply links real artifact id, preserves edits in batch, updates HTML preview, and filters palette commands", async () => {
  const helpers = await import("../src/lib/v4Helpers.ts");
  const artifacts = [
    {
      id: "art-1",
      title: "index.html",
      language: "html",
      filePath: "index.html",
      content: "<h1>Old</h1>",
      previewHtml: "<h1>Old</h1>",
    },
    {
      id: "art-2",
      title: "app.ts",
      language: "ts",
      filePath: "src/app.ts",
      content: "export const x = 1;",
      previewHtml: null,
    },
  ];

  // Clicking Apply on a chat code block must resolve back to the existing artifact id (never orphan edits!).
  const matched = helpers.resolveArtifactForCodeApply(
    artifacts,
    "<h1>Old</h1>",
    "html",
    "index.html",
    () => "synthetic-id"
  );
  assert.equal(matched.id, "art-1");

  // Batch items must apply user-edited drafts under matched artifact id.
  const edits = { "art-1": "<h1>Edited By User</h1>" };
  const batch = helpers.buildBatchApplyItems(artifacts, edits);
  assert.deepEqual(batch, [
    { relPath: "index.html", content: "<h1>Edited By User</h1>" },
    { relPath: "src/app.ts", content: "export const x = 1;" },
  ]);

  // HTML preview must render edited content rather than stale original previewHtml.
  assert.equal(
    helpers.resolvePreviewHtml(artifacts[0], edits["art-1"], true),
    "<h1>Edited By User</h1>"
  );
  assert.equal(
    helpers.resolvePreviewHtml(artifacts[1], "export const x = 2;", true),
    null
  );

  // Command palette filtering must match multi-token queries across label/group/keywords.
  const cmds = [
    { id: "1", group: "Desktop App", label: "Open Workspace in Unity", keywords: "unity" },
    { id: "2", group: "Workspace", label: "Choose Folder from Desktop", keywords: "finder" },
  ];
  assert.equal(helpers.filterPaletteCommands(cmds, "desktop unity").length, 1);
  assert.equal(helpers.filterPaletteCommands(cmds, "desktop unity")[0].id, "1");
});

test("Deferred minors polish: IME composition guards, modal non-stacking, ARIA listbox, Esc popover, detached HEAD, and diffLoading", () => {
  const paletteSrc = readFileSync(
    path.join(uiRoot, "src", "components", "CommandPalette.tsx"),
    "utf8"
  );
  assert.match(paletteSrc, /isComposing/);
  assert.match(paletteSrc, /role="listbox"/);
  assert.match(paletteSrc, /role="option"/);
  assert.match(paletteSrc, /scrollIntoView/);

  const pickerSrc = readFileSync(
    path.join(uiRoot, "src", "components", "ModelPickerPopover.tsx"),
    "utf8"
  );
  assert.match(pickerSrc, /e\.key === "Escape"/);

  const drawerSrc = readFileSync(
    path.join(uiRoot, "src", "components", "BrainDrawer.tsx"),
    "utf8"
  );
  assert.match(drawerSrc, /diffLoading/);

  const appSrc = readFileSync(path.join(uiRoot, "src", "App.tsx"), "utf8");
  assert.match(appSrc, /isComposing/);
  assert.match(appSrc, /gitStatus\.detached/);
  assert.match(appSrc, /!sidebarOpen/);
  assert.match(appSrc, /msg\.evalTokens\s*\|\|/);
});

test("Composer supports attaching whole @workspace folder, subfolders, and one-click folder inspection", () => {
  const appSrc = readFileSync(path.join(uiRoot, "src", "App.tsx"), "utf8");
  assert.match(appSrc, /"@workspace"/);
  assert.match(appSrc, /attachKind/);
  assert.match(appSrc, /handleInspectWorkspace/);
});
