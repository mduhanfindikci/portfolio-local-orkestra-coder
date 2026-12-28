# Repository Split & Portfolio Restore Plan

> **Status:** Plan Only — **NOT EXECUTED.** No remote repository was created, nothing was pushed, and no history was rewritten. Execute only after explicit user approval.

## Objective

1. Move **Portfolio Local Orkestra Coder** (with its full Git commit history) into its own dedicated repository: `https://github.com/mduhanfindikci/portfolio-local-orkestra-coder`.
2. Restore the original personal YBS & AI Automation portfolio site from commit `daa673e` (`feat: kisisel YBS ve AI otomasyon portfoy sitesi`, 21 files) on `https://github.com/mduhanfindikci/portfolio` **without rewriting or force-pushing Git history**.
3. Add **Portfolio Local Orkestra Coder** as a featured case study inside the restored portfolio site (`src/data/portfolio.ts`).

---

## Pre-Flight Safety Check

Before running any command below, confirm:
- Local working tree is clean (`git status` shows no uncommitted changes).
- You are authenticated to GitHub (`gh auth status` → `mduhanfindikci`).
- You want a **non-destructive restore commit** on `portfolio` (recommended) rather than `git reset --hard` + `force push`.

---

## Step 1 — Create & Push Dedicated App Repository (`portfolio-local-orkestra-coder`)

Preserves all commits (`daa673e` → `85c5a0c` → `6024c10` → hardening commits) so full provenance stays intact:

```bash
cd /Users/duhan/Projeler/01-portfolio

# 1. Create the new GitHub repository (public or private as you prefer)
gh repo create mduhanfindikci/portfolio-local-orkestra-coder \
  --public \
  --description "Native macOS Rust + Tauri v2 local multi-agent AI & Vibecoder studio (Ollama + CLI)"

# 2. Add the new remote and push current master branch cleanly
git remote add orkestra https://github.com/mduhanfindikci/portfolio-local-orkestra-coder.git
git push -u orkestra master:main

# 3. Verify remote branch & CI trigger on the new repo
gh repo view mduhanfindikci/portfolio-local-orkestra-coder
```

*(Optional local folder separation: after Step 1 succeeds, clone `portfolio-local-orkestra-coder` into `/Users/duhan/Projeler/portfolio-local-orkestra-coder` so the two repositories live in separate local directories.)*

---

## Step 2 — Non-Destructively Restore Personal Portfolio (`daa673e`) on `mduhanfindikci/portfolio`

Do this in a separate clone or branch so your local app directory stays untouched:

```bash
# 1. Create a clean local clone of the portfolio repository
git clone https://github.com/mduhanfindikci/portfolio.git /Users/duhan/Projeler/portfolio-site
cd /Users/duhan/Projeler/portfolio-site

# 2. Create a dedicated restore branch
git checkout -b restore/personal-portfolio

# 3. Remove tracked app files from index/working tree (history stays 100% preserved!)
git rm -rf .

# 4. Restore the exact 21 files from initial portfolio commit daa673e
git checkout daa673e -- .

# 5. Verify exact match against daa673e
git diff --stat daa673e
# Expected output: empty (0 differences)

# 6. Install dependencies and verify Next.js builds cleanly
npm ci
npm run lint
npm run build

# 7. Commit the restoration cleanly (no force push needed)
git commit -m "chore: restore personal portfolio site from daa673e after moving desktop app to dedicated repo"
```

---

## Step 3 — Add "Portfolio Local Orkestra Coder" to the Restored Portfolio Site

In `/Users/duhan/Projeler/portfolio-site/src/data/portfolio.ts`:

1. Add a new project entry referencing:
   - **Title:** `Portfolio Local Orkestra Coder`
   - **Stack:** `Rust`, `Tauri v2`, `Tokio`, `React 19`, `TypeScript`, `Ollama`
   - **Repository Link:** `https://github.com/mduhanfindikci/portfolio-local-orkestra-coder`
   - **Summary:** Native macOS local AI & Vibecoder studio with inspectable background multi-agent pipeline, atomic SHA-256 file checkpoints, strict WebView CSP, and bilingual (`EN / TR`) interface.
2. Re-run `npm run lint && npm run build` and verify in browser.
3. Commit and merge/push to `mduhanfindikci/portfolio`:

```bash
git add src/data/portfolio.ts
git commit -m "feat(portfolio): add Portfolio Local Orkestra Coder project entry"
git checkout master
git merge --ff-only restore/personal-portfolio
git push origin master
```

---

## Step 4 — Releases & Cleanup Notes

- Existing GitHub Releases (`v1.0.0`, `v2.0.0`) on `mduhanfindikci/portfolio` can be noted as moved to `mduhanfindikci/portfolio-local-orkestra-coder` (or recreated on the new repo with newly built `.dmg` + `.sha256` checksum after user approval).
- On `mduhanfindikci/portfolio`, update the GitHub repository description/homepage URL back to your personal portfolio site.
