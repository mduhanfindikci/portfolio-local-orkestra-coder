# Portfolio Local Manager

**Universal Local AI Agent Studio for macOS (Apple Silicon `.dmg` + Local Web)**

Run your local AI agents (`Ollama`, `OpenCode`, `Claude Code`, `Gemini CLI`, `OpenAI Codex`, `Aider`, and native macOS Voice) together in one clean, fast desktop studio. Split any task into **Plan · Think · Create · Verify · Voice** lanes, run micro-agents in parallel, route outputs between agents with a live **Flow Map (Patchbay)**, hear real-time spoken narration, and manage everything from a bi-directional **Master Output** bus.

Built for **everyone** — not just engineers. Includes **13 One-Click Studio Recipes** (including a 6-department **Game Studio Swarm**) and a searchable directory of **10 Sectors × 100 Professions**, with full **English (`EN`)** and **Turkish (`TR`)** interface support.

---

## Highlights

- **Native macOS Desktop App (`.dmg`):** Runs locally at full Apple Silicon speed — zero cloud hosting needed. Uses an embedded standalone server inside Electron with full access to your installed local AI tools.
- **Full Bilingual Support (`EN` / `TR`):** Instant 1-click language switcher in the top bar for English and Turkish.
- **Auto-Discovery of Local AI Runtimes:** Detects `Ollama` (with direct streaming `/api/generate`), `OpenCode`, `Claude Code`, `Gemini CLI`, `OpenAI Codex`, `Aider`, and native macOS voice synthesis (`say` + Web Speech API).
- **10 Sectors × 100 Professions Directory (`G`):** Instant 4-agent starter teams for Software, Data & MIS, Video/Audio/Media, Design, Writing & Language, Marketing & Sales, Finance & Business, Education & Law, Health & Science, and Industry & Logistics — or mix roles across sectors in one workspace.
- **13 Flagship Studio Recipes:** One-click multi-department teams including **Game Studio Swarm** (`Game Director`, `Systems Critic`, `Gameplay Coder`, `Narrative & Art`, `QA Lead`, `Voice Director`) and **Solo Giant Company** (cross-sector founder team).
- **4 Orchestration Modes:**
  - **Parallel:** All micro-agents run simultaneously.
  - **Step-by-Step (`Pipeline`):** `Plan → Think → Create → Verify → Voice`.
  - **Debate Loop (`Relay`):** Agents pass outputs back and forth to critique and refine (with a configurable round circuit-breaker).
  - **Compare (`Arena`):** Agents solve independently for side-by-side comparison.
- **Visual Signal Flow Map (`Patchbay`):** Wire any agent's `OUT` port to any other agent's `IN` port with animated signal cables and 1-click live firing.
- **Live Voice Engine (`Zero API Key`):** Priority voice queue with real-time waveform bars, speed control, tactile terminal sound cues, and native Turkish/English narration.
- **Bi-Directional Master Output (`Genel Çıktı`):** Every agent's key deliverables gather in one unified feed. Send any block straight back into another agent, narrate it aloud, fork a new micro-agent from it, or export the whole session to Markdown (`.md`).

---

## Quick Start (macOS)

### Option 1 — Build & Install Native `.dmg` on Your Mac (Apple Silicon)

```bash
git clone https://github.com/mduhanfindikci/portfolio.git
cd portfolio
npm install
npm run desktop:dmg
```

This creates `dist/Portfolio Local Manager-1.0.0-arm64.dmg`. Open the `.dmg`, drag **Portfolio Local Manager** to **Applications**, and launch it natively on your Mac.

### Option 2 — Run Locally in Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (or launch the native Electron shell alongside it with `npm run desktop:dev`).

---

## Connecting Your Local AI Tools

Portfolio Local Manager automatically enriches `PATH` for macOS Homebrew, `/usr/local/bin`, and `~/.opencode/bin`:

- **Ollama:** Start `ollama serve` (and pull e.g. `ollama pull deepseek-r1:14b` or `qwen2.5-coder`) — models appear automatically under **Local AI** and stream directly via `http://127.0.0.1:11434/api/generate`.
- **CLI Agents:** Install any of `claude`, `gemini`, `codex`, `opencode`, or `aider` — switch **Engine: Real Local Mac AI** in the command bar to run live local processes.
- **Voice Narration:** Works out of the box with zero API keys using macOS native voices and the Web Speech API.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Open Search & Command Palette |
| `G` | Open 10 Sectors × 100 Professions Directory |
| `N` | Create Custom Micro-Agent |
| `F1` – `F4` | Switch Views (`Workspace`, `Flow Map`, `Outputs`, `Timeline`) |
| `Z` | Expand / Restore Focused Agent Card |
| `M` | Expand / Compact Master Output |
| `V` | Mute / Unmute Live Voice |
| `Esc` | Close Open Modal / Restore Zoom |

---

## Türkçe Özet

**Portfolio Local Manager**, bilgisayarındaki yerel AI araçlarını (`Ollama`, `OpenCode`, `Claude Code`, `Gemini CLI`, `Codex`, `Aider`) ve canlı ses sentezini tek bir yerel macOS masaüstü uygulamasında (`.dmg`) birleştiren evrensel çoklu-ajan stüdyosudur.

- **Herkes için anlaşılır arayüz:** Üst bardan tek tıkla **`EN / TR`** dil değişimi; yalnızca yazılımcılar için değil, **10 sektördeki 100 mesleğin tamamı** için hazır ekipler ve **13 Tek Kalem Stüdyo Reçetesi** (Oyun Stüdyosu Sürüsü dahil).
- **Canlı çıktı yönlendirme (`Akış Haritası`):** Herhangi bir ajanın çıktısını tek tıkla başka bir ajana gönderebilir, tartışma döngüsü (`Tartışma Döngüsü`) kurabilir veya çift yönlü **Genel Çıktı** havuzundan herhangi bir bloğu başka bir ajana tekrar fırlatabilirsin.
- **Sıfır API Key ile canlı ses:** Ajan özetleri ve dublaj provaları doğrudan Mac'inde sesli okunur.
- **Kurulum:** `npm install && npm run desktop:dmg` komutuyla doğrudan Apple Silicon Mac için `.dmg` kurulum dosyası üretilir.

---

## Tech Stack

- **UI & Runtime:** Next.js 16 (App Router, Standalone), React 19, TypeScript 6 (`strict`), Tailwind CSS v4
- **Desktop Packaging:** Electron 35 + `electron-builder` (macOS `arm64` `.dmg`)
- **Typography:** `Plus Jakarta Sans` + `IBM Plex Mono` (`latin` & `latin-ext`)
- **Audio:** Web Speech API + Web Audio API + macOS `say`

## License

MIT © [Muhammet Duhan Fındıkcı](https://github.com/mduhanfindikci)
