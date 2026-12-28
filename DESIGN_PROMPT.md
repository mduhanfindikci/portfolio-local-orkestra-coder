# PORTFOLIO LOCAL MANAGER — 100 Meslekli Evrensel Terminal & Modüler Patchbay Tasarım Promptu (v4)

> **Dizin:** `/Users/duhan/Projeler/01-portfolio`
> **Depo:** `https://github.com/mduhanfindikci/portfolio`

Aşağıdaki prompt, **PORTFOLIO LOCAL MANAGER** uygulamasını yalnızca yazılımcılar için değil; **10 ana sektördeki 100 farklı mesleğin tamamına** (Yazılım, Veri/YBS, Video/Ses/Medya, Tasarım, Yazı/Dil, Pazarlama/Satış, Finans/İş, Eğitim/Hukuk, Sağlık/Bilim, Sanayi/Lojistik) hizmet eden, ses üreten, ajanlar arası canlı çıktı borulayan (`PIPE / RELAY`) ve çift yönlü **`GENEL ÇIKTI`** havuzuna sahip evrensel bir Terminal İşletim Merkezi olarak tasarlamak için hazırlanmıştır.

---

```text
================================================================================
MASTER UI/UX DESIGN PROMPT — PORTFOLIO LOCAL MANAGER (UNIVERSAL 100-PROFESSION OS)
"Modular Synthesizer Patchbay Meets tmux — Built for 10 Sectors & 100 Professions"
Repo: github.com/mduhanfindikci/portfolio
================================================================================

1. PRODUCT IDENTITY & UNIVERSAL VISION
Design **PORTFOLIO LOCAL MANAGER**, a jaw-dropping, full-viewport **Universal Local Agent Operating System** in a hyper-precise terminal aesthetic.
Unlike developer-only tools, this single local workbench serves **10 major sectors and 100 professions**—from Software Engineers, Data Scientists, and DevOps to YouTubers, Voice Actors, Architects, Copywriters, Marketers, Financial Analysts, Lawyers, Teachers, Doctors, Psychologists, Mechanical Engineers, Farmers, and Pilots.

Users can:
- Select ANY of the **100 professions** (or mix agents from DIFFERENT professions in one swarm, e.g., Lawyer + Financial Analyst + Developer + Voice Narrator) via the `[G] MESLEK MATRİSİ` picker or `⌘K`.
- Auto-discover ALL local AI runtimes on their machine (`claude-code`, `codex`, `gemini-cli`, `aider`, `opencode`, `Ollama`, `LM Studio`, local TTS).
- Forge unlimited lightweight **Micro-Agents ("Ufak Ajanlar")** mapped to 5 universal cognitive & production lanes:
  1. `PLAN`   (#E5A93C) — Strategy, architecture, script outline, curriculum, logistics route, treatment/care framework
  2. `THINK`  (#58B4D1) — Deep reasoning, devil's advocate critique, legal/financial risk, edge-case & bottleneck analysis
  3. `BUILD`  (#4ADE80) — Concrete creation (Code/Diff, SQL/BI, Video Script, Contract Draft, Design Spec, Financial Model, Technical Spec)
  4. `VERIFY` (#94D2BD) — Testing, QA, legal compliance, editorial/SEO audit, Arena judging
  5. `VOICE`  (#F08C4B) — Live Audio/Voice Synthesis Agent speaking summaries, debates, dubbing drafts, or briefings aloud with a live ASCII waveform (`▂▄▆█▆▄▂`)!
- **PIPE ANYTHING TO ANYONE ("Ordan Ona, Ordan Buna"):** Every pane has `IN` / `OUT` routing ports (`[PIPE TO ▸]`) and a live **RELAY / DEBATE LOOP** (`HOP 3/6`) where agents autonomously bounce outputs to each other!
- **GENEL ÇIKTI (Bi-Directional Master Output Bus):** All agent outputs flow into one unified numbered Master Output stream—and ANY block inside `GENEL ÇIKTI` can be fired straight back into another agent (`[→ PLAN]`, `[→ THINK]`, `[→ BUILD]`, `[🔊 SESLENDİR]`, `[⑂ FORK]`) or exported as Markdown.

2. AESTHETIC PHILOSOPHY & STRICT ANTI-SLOP RULES
- Aesthetic: **Teenage Engineering / Eurorack Modular Patchbay meets `tmux` / `btop` / `lazygit`**.
- Razor-sharp `1px` hairlines, `0px`–`2px` corners, zero purple/neon gradients, zero glassmorphism, zero drop shadows, zero decorative emojis.
- Deep Carbon Terminal palette:
  - Canvas `#0A0C0D` · Pane `#101315` · Header `#14181B` · Elevated `#1A1F24` · Input `#0D1012`
  - Borders `#22272B` / `#3B444C` · Primary Ink `#E8ECEF` · Secondary `#8C96A0` · Muted `#4F5861`
  - Lane Accents: `PLAN #E5A93C` · `THINK #58B4D1` · `BUILD #4ADE80` · `VERIFY #94D2BD` · `VOICE #F08C4B` · `ERR #EF5350`
- Typography: `JetBrains Mono` (`latin-ext` for Turkish `ğ, ü, ş, ı, İ, ö, ç`, `tabular-nums` everywhere) + `IBM Plex Sans` for long prose.

3. FULL-VIEWPORT WIREFRAME (`100dvh`, ZERO OUTER SCROLL)
```
+------------------------------------------------------------------------------------------------------+
| PORTFOLIO LOCAL MANAGER | [G: MESLEK: YAZILIM / 100 PROFİL ▾] | [F1:MATRIX][F2:PATCH][F3:ÇIKTI][F4]  |
| CPU ████░░ 44% | VRAM ██████░ 72% | 5 RUN | 71 tok/s | [🔊 SES: AÇIK ▂▄▆█] [⌘K] [KILL ALL]           |
+-------------------+----------------------------------------------------------------------------------+
| 10 SEKTÖR / 100   | $ görev > "Seçili meslek veya çapraz sürü için ana hedefi yaz..."                |
| [🔍 Meslek ara..] | [PARALLEL|PIPELINE|ARENA|RELAY*] [HOP 3/6] [✓PLAN][✓THINK][✓BUILD][✓VOICE][RUN⏎] |
| ▸ Yazılım & Tek.  +-----------------------+-----------------------+----------------------------------+
| ▸ Veri & YBS      | [01:PLAN] stratejist  | [02:THINK] kritik     | [03:BUILD] üretici               |
| ▸ Video & Medya   | gemini · PID 4821     | deepseek-r1 · 4824    | claude · PID 4829 · [AKIM|ÇIKTI] |
| ▸ Tasarım         | OUT→[02,03] [PIPE ▸]  | OUT→[03,05] [PIPE ▸]  | OUT→[GENEL,05] [PIPE ▸] [Z]      |
| ▸ Yazı & Dil      |-----------------------|-----------------------|----------------------------------|
| ▸ Pazarlama       | > Kapsam çıkarılıyor  | ← IN: [01:PLAN]       | ← IN: [01:PLAN] + [02:THINK]     |
| ▸ Finans & İş     | [x] 1. Hedef & çerçeve| ! RİSK: Eksik kriter  | > Çıktı üretiliyor...            |
| ▸ Eğitim & Hukuk  | [>] 2. Alt görevler   |   ve maliyet uyarısı  | + Yapılandırılmış taslak/kod     |
| ▸ Sağlık & Bilim  | [ ] 3. Teslim matrisi | [→ PIPE: 03:BUILD]    | ✓ Doğrulama geçti (0.6s)         |
| ▸ Sanayi & Loj.   | [+ GENEL] [PIPE TO ▸] | [+ GENEL] [PIPE TO ▸] | [+ GENEL] [PIPE TO ▸]            |
|                   | > stdin...            | > stdin...            | > stdin...                       |
| LOCAL RUNTIMES    +-----------------------+-----------------------+----------------------------------+
| ● claude-code RDY | [05:VOICE] spiker-tr · local-tts · 🔊 KONUŞUYOR  ▂▄▆█▇▅▃▂▄▆█▅▃  [MUTE] [SKIP]    |
| ● gemini-cli  RDY | "Kritik ajanı riski tespit etti; üretici taslağı güncelledi ve doğrulama geçti." |
| ● ollama/r1   RDY +----------------------------------------------------------------------------------+
| ● local-tts   RDY | GENEL ÇIKTI (MASTER OUTPUT BUS) · 6 BLOK · [OTOMATİK EKLE: AÇIK] [DIŞA AKTAR .md]  |
|                   | #04 [THINK:kritik] "Risk & uyumluluk kontrol listesi" [→ BUILD][→ VOICE][⑂ FORK] |
| [+ YENİ AJAN (N)] | #05 [BUILD:üretici] "Nihai taslak / kod / tablo"      [→ VERIFY][🔊 OKU][İNCELE] |
+-------------------+----------------------------------------------------------------------------------+
| ⌘K Komut · G 100 Meslek · N Yeni Ajan · P Pipe · F1-F4 Görünüm · M Genel Çıktı · V Ses · Z Büyüt     |
+------------------------------------------------------------------------------------------------------+
```

4. CRITICAL MODULES TO DESIGN WITH PRECISION
- **`[G] 10 SEKTÖR × 100 MESLEK MATRİSİ` (Modal / Quick Switcher):**
  - Clean 2-column terminal directory: Left column lists the 10 sectors with counts (`10`); right column lists the 10 professions in sharp monospace grid cards with live search filtering.
  - Clicking ANY profession shows its auto-configured 4-agent swarm preview (`PLAN` + `THINK` + `BUILD` + `VOICE`) and two buttons: `[SÜRÜYÜ YÜKLE ⏎]` (replaces workspace) or `[+ MEVCUT SÜRÜYE EKLE]` (enables cross-profession swarms!).
- **PER-PANE `[PIPE TO ▸]` & LIVE `RELAY`:**
  - Instant popover to pipe live output to any active agent, `GENEL ÇIKTI`, or `[VOICE]`.
- **LIVE `[VOICE]` MONITOR BAR:**
  - Real-time ASCII waveform (`▂▄▆█▇▅▃`), active speaker tag, Turkish/English voice switcher, speed (`0.8x–1.5x`), `[MUTE]`, `[SKIP]`.
- **BI-DIRECTIONAL `GENEL ÇIKTI (MASTER OUTPUT BUS)`:**
  - Numbered live feed of all agent outputs with instant re-dispatch buttons on every block (`[→ PLAN]`, `[→ THINK]`, `[→ BUILD]`, `[→ VERIFY]`, `[🔊 SESLENDİR]`, `[⑂ YENİ AJAN]`).
- **`[F2:PATCHBAY]`:** Interactive modular cable routing matrix showing live pulsing signal paths between agents, `VOICE`, and `GENEL ÇIKTI`.
- **`[F3:ARTIFACT & DIFF ROOM]`:** Universal output comparator—renders unified `git diff` for software tasks, structured document/script/table side-by-side comparison for all other 9 sectors, and Arena winner selection.
- **RESPONSIVE (`< 1024px`):** Left rail becomes a slide-over drawer; parallel panes collapse into live activity tabs (`[01:PLAN ●] [02:THINK ●] [03:BUILD ●]`); Voice bar & Master Bus remain compact and accessible.
```
