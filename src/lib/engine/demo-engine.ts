import type {
  AgentArtifact,
  LineKind,
  MicroAgent,
  OrchestrationMode,
} from "@/lib/engine/types";

export interface SimulationStep {
  delayMs: number;
  kind: LineKind;
  text: string;
  tokensDelta?: number;
}

export interface AgentScriptPlan {
  steps: SimulationStep[];
  summary: string;
  voiceLine: string;
  artifact: AgentArtifact;
  relayPayload: string;
}

export function formatClock(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function shortPrompt(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  return clean.length > 74 ? `${clean.slice(0, 71)}...` : clean;
}

export function buildAgentScript(
  agent: MicroAgent,
  prompt: string,
  mode: OrchestrationMode,
  hop = 1,
  incomingContext?: string
): AgentScriptPlan {
  const brief = shortPrompt(prompt);
  const isGame =
    agent.id.startsWith("gs-") ||
    prompt.toLowerCase().includes("oyun") ||
    prompt.toLowerCase().includes("game");

  if (agent.lane === "PLAN") {
    if (isGame) {
      return {
        steps: [
          { delayMs: 260, kind: "sys", text: `Görev alındı [${mode}] -> "${brief}"`, tokensDelta: 48 },
          { delayMs: 580, kind: "tool", text: `▸ SCAN ./game/design/ · GDD iskeleti ve bölüm akışı çıkarılıyor`, tokensDelta: 96 },
          { delayMs: 920, kind: "info", text: `├─ Core Loop: Keşif -> Zaman Bükme (3.2s) -> Combo -> Relic Yükseltme`, tokensDelta: 120 },
          { delayMs: 1280, kind: "info", text: `├─ 4 Bölge: Galata Tüneli · Sirkeci İskele · Yerebatan Çekirdeği · Kule`, tokensDelta: 134 },
          { delayMs: 1640, kind: "ok", text: `[x] 1. Çekirdek mekanik ve kontrol şeması netleştirildi`, tokensDelta: 88 },
          { delayMs: 1960, kind: "ok", text: `[x] 2. Sistem, kod, sanat ve QA paketleri alt-ajanlara bölündü`, tokensDelta: 92 },
          { delayMs: 2260, kind: "pipe_out", text: `OUT → Sinyal borulandı: Systems Critic, Gameplay Coder, Narrative & Art`, tokensDelta: 44 },
        ],
        summary:
          "4 bölgeli Cyber-Noir İstanbul rogue-lite GDD ve 3.2sn zaman bükme çekirdek döngüsü çıkarıldı.",
        voiceLine:
          "Game Director planı tamamladı. Dört bölgeli yeraltı İstanbul haritası ve üç virgül iki saniyelik zaman bükme döngüsü diğer departmanlara borulandı.",
        relayPayload:
          "CORE_LOOP=TimeWarp(3.2s) | ZONES=4 | BOSS=Chrono-Vezir | TARGET_FPS=60",
        artifact: {
          title: "GDD_v1_CoreLoop.md",
          format: "markdown",
          filePath: "game/design/GDD_v1_CoreLoop.md",
          content: `# GDD // ZAMAN BÜKEN İSTANBUL (v1.0)\n\n## Çekirdek Döngü (Core Loop)\n1. Yeraltı Metro Odası -> Hızlı karşılaşma (45sn)\n2. Zaman Bükme (TimeWarp 3.2sn, 9sn bekleme)\n3. Yankı Parçası (Echo Shard) toplama ve Relic seçimi\n4. Bölüm Sonu Boss -> Kalıcı Atölye Yükseltmesi\n\n## Bölüm Akışı\n- Bölge 01: Galata Tüneli (Öğretici & Parrying)\n- Bölge 02: Sirkeci İskele (Dikey Hareketlilik)\n- Bölge 03: Yerebatan Çekirdeği (Zaman Çatlakları)\n- Bölge 04: Saat Kulesi (Final Boss: Chrono-Vezir)`,
        },
      };
    }

    return {
      steps: [
        { delayMs: 240, kind: "sys", text: `Görev ayrıştırılıyor [${mode}] -> "${brief}"`, tokensDelta: 42 },
        { delayMs: 560, kind: "tool", text: `▸ MAP ${agent.scope} · Kapsam ve bağımlılık ağacı oluşturuluyor`, tokensDelta: 84 },
        { delayMs: 940, kind: "info", text: `├─ Aşama 1: Temel çerçeve, kısıtlar ve başarı metrikleri`, tokensDelta: 102 },
        { delayMs: 1320, kind: "info", text: `├─ Aşama 2: Risk/eleştiri taraması + paralel üretim paketleri`, tokensDelta: 110 },
        { delayMs: 1680, kind: "ok", text: `[x] Görev paketi 3 paralel alt-hedefe bölündü ve kilitlendi`, tokensDelta: 78 },
        { delayMs: 2020, kind: "pipe_out", text: `OUT → Plan paketi bağlı ajanlara ve GENEL ÇIKTI havuzuna aktarıldı`, tokensDelta: 40 },
      ],
      summary: `${agent.title}: "${brief}" için 3 aşamalı uygulama planı ve teslim kriterleri çıkarıldı.`,
      voiceLine: `${agent.title} planlamayı tamamladı. Görev üç paralel aşamaya bölünerek analiz ve üretim ajanlarına aktarıldı.`,
      relayPayload: `PLAN_READY | SCOPE=${agent.scope} | STAGES=3 | TASK=${brief}`,
      artifact: {
        title: `${agent.name}_plan.md`,
        format: "markdown",
        filePath: `${agent.scope.replace("/**", "")}/plan.md`,
        content: `# ${agent.title} — Uygulama Planı\n\n**Hedef:** ${prompt}\n\n## Aşamalar\n- [x] 1. Kapsam, kısıtlar ve kaynak eşlemesi\n- [x] 2. Kritik analiz ve darboğaz denetimi\n- [>] 3. Somut teslimat üretimi ve doğrulama\n- [ ] 4. Sesli özet ve nihai yayın`,
      },
    };
  }

  if (agent.lane === "THINK") {
    const incomingLine = incomingContext
      ? `← IN: ${incomingContext.slice(0, 78)}`
      : `← IN: Ana görev bağlamı alındı (HOP ${hop})`;

    if (isGame) {
      return {
        steps: [
          { delayMs: 320, kind: "pipe_in", text: incomingLine, tokensDelta: 52 },
          { delayMs: 680, kind: "thought", text: `[ANALİZ] 3.2sn TimeWarp + 9sn cooldown oranı oyuncuda sınırsız kilit (stunlock) riski üretiyor.`, tokensDelta: 144 },
          { delayMs: 1080, kind: "warn", text: `! RİSK: Boss faz-2'de zaman bükme %100 yavaşlatma yaparsa zorluk eğrisi kırılır.`, tokensDelta: 128 },
          { delayMs: 1460, kind: "info", text: `ÖNERİ MATRİSİ | Süre: 2.4sn | Boss Direnci: %40 | Cooldown: Enerji Barı`, tokensDelta: 118 },
          { delayMs: 1840, kind: "ok", text: `✓ Ekonomi formülü dengelendi: EchoDrop = Base * (1 + 0.18 * Floor)`, tokensDelta: 96 },
          { delayMs: 2180, kind: "pipe_out", text: `OUT → Revize denge parametreleri Gameplay Coder & QA Lead'e borulandı`, tokensDelta: 46 },
        ],
        summary:
          "Stunlock riski yakalandı: TimeWarp 2.4sn'ye çekildi, Boss'lara %40 zaman direnci eklendi.",
        voiceLine:
          "Systems Critic kritik bir denge açığı buldu. Zaman bükme süresi iki virgül dört saniyeye çekildi ve bölüm sonu düşmanlarına yüzde kırk direnç eklendi.",
        relayPayload:
          "BALANCE_PATCH: TimeWarp=2.4s | BossResist=0.40 | EnergyCost=35 | NoStunlock=true",
        artifact: {
          title: "Balance_Risk_Matrix.md",
          format: "table",
          filePath: "game/balance/Balance_Risk_Matrix.md",
          stats: { score: 94 },
          content: `| Parametre | İlk Değer | Risk | Revize Değer |\n| :--- | :--- | :--- | :--- |\n| TimeWarp Süresi | 3.2sn | Boss Stunlock | 2.4sn |\n| Boss Zaman Direnci | %0 | Kolay istismar | %40 |\n| Cooldown | Sabit 9sn | Pasif bekleme | Saldırıyla dolan Enerji (35) |\n| Echo Drop | Lineer | Geç oyun enflasyonu | Base * (1 + 0.18 * Floor) |`,
        },
      };
    }

    return {
      steps: [
        { delayMs: 300, kind: "pipe_in", text: incomingLine, tokensDelta: 48 },
        { delayMs: 660, kind: "thought", text: `[MUHAKEME] Varsayımlar stres testine sokuluyor: kenar durumlar ve darboğazlar taranıyor...`, tokensDelta: 136 },
        { delayMs: 1080, kind: "warn", text: `! UYARI: Tek nokta hatası ve doğrulanmamış girdi/maliyet sapması tespit edildi.`, tokensDelta: 122 },
        { delayMs: 1480, kind: "info", text: `KARŞILAŞTIRMA | Seçenek A (Hızlı, Orta Risk) vs Seçenek B (İzole, Yüksek Dayanıklılık)`, tokensDelta: 114 },
        { delayMs: 1860, kind: "ok", text: `✓ 3 kritik önlem paketi çıkarıldı ve üretici ajana kısıt olarak eklendi`, tokensDelta: 88 },
        { delayMs: 2180, kind: "pipe_out", text: `OUT → Eleştiri & risk raporu BUILD + VOICE şeritlerine aktarıldı`, tokensDelta: 42 },
      ],
      summary: `${agent.title}: 3 kritik risk ve darboğaz yakalandı; güvenli mimari kısıtları üreticiye gönderildi.`,
      voiceLine: `${agent.title} analizini bitirdi. Üç kritik risk tespit edildi ve koruma önlemleri doğrudan üretim ajanına iletildi.`,
      relayPayload: `CRITIQUE_CONSTRAINTS: Guardrails=3 | StrictValidation=true | Target=${brief}`,
      artifact: {
        title: `${agent.name}_risk_analizi.md`,
        format: "table",
        filePath: `${agent.scope.replace("/**", "")}/risk-matrix.md`,
        stats: { score: 92 },
        content: `| Kontrol Alanı | Bulgu | Şiddet | Çözüm Kısıtı |\n| :--- | :--- | :--- | :--- |\n| Kapsam & Tutarlılık | Belirsiz sınır koşulu | YÜKSEK | Net kabul kriteri eklendi |\n| Maliyet / Performans | Yük altında daralma riski | ORTA | Kademeli tampon ve limit |\n| Kalite & Uyum | Eksik doğrulama kapısı | YÜKSEK | Otomatik kontrol listesi |`,
      },
    };
  }

  if (agent.lane === "BUILD") {
    const incomingLine = incomingContext
      ? `← IN: ${incomingContext.slice(0, 78)}`
      : `← IN: Plan & Eleştiri kısıtları bağlandı`;

    if (agent.id === "gs-code" || agent.laneAlias === "CODE") {
      return {
        steps: [
          { delayMs: 360, kind: "pipe_in", text: incomingLine, tokensDelta: 56 },
          { delayMs: 740, kind: "tool", text: `▸ WORKTREE .worktrees/${agent.name} · İzole dalda düzenleme başlıyor`, tokensDelta: 88 },
          { delayMs: 1120, kind: "diff_hunk", text: `@@ -14,6 +14,19 @@ export class TimeWarpController {`, tokensDelta: 96 },
          { delayMs: 1460, kind: "diff_del", text: `-  readonly durationSec = 3.2; // stunlock riski`, tokensDelta: 64 },
          { delayMs: 1740, kind: "diff_add", text: `+  readonly durationSec = 2.4;`, tokensDelta: 62 },
          { delayMs: 2020, kind: "diff_add", text: `+  readonly bossResistance = 0.40; // Critic yaması`, tokensDelta: 74 },
          { delayMs: 2340, kind: "diff_add", text: `+  consumeEnergy(cost = 35): boolean { return this.energy >= cost; }`, tokensDelta: 86 },
          { delayMs: 2680, kind: "ok", text: `✓ 14/14 birim testi geçti (0.42s) · +28 -6 satır`, tokensDelta: 72 },
          { delayMs: 2940, kind: "pipe_out", text: `OUT → Unified diff VERIFY & GENEL ÇIKTI havuzuna eklendi`, tokensDelta: 40 },
        ],
        summary: `${agent.title}: Kritik kısıtları uygulandı (+28 -6 satır), 14/14 test geçti.`,
        voiceLine: `${agent.title} kodlamayı bitirdi. Eleştiri yaması izole çalışma dalında uygulandı ve on dört testin tamamı geçti.`,
        relayPayload: `BUILD_DIFF: +28/-6 lines | Tests=14/14 PASS | Worktree=.worktrees/${agent.name}`,
        artifact: {
          title: isGame ? "src/gameplay/time-warp.ts" : "src/core/engine.ts",
          format: "diff",
          filePath: isGame ? "src/gameplay/time-warp.ts" : "src/core/engine.ts",
          stats: { added: 28, removed: 6, score: 96 },
          content: `--- a/src/gameplay/time-warp.ts\n+++ b/src/gameplay/time-warp.ts\n@@ -12,9 +12,24 @@ export class TimeWarpController {\n-  readonly durationSec = 3.2;\n-  readonly cooldownSec = 9.0;\n+  readonly durationSec = 2.4;\n+  readonly bossResistance = 0.40;\n+  readonly energyCost = 35;\n+\n+  activate(target: { isBoss: boolean }): number {\n+    if (this.energy < this.energyCost) return 1.0;\n+    this.energy -= this.energyCost;\n+    const slowFactor = target.isBoss ? 0.60 : 0.20;\n+    return slowFactor;\n+  }\n }`,
        },
      };
    }

    if (agent.id === "gs-art") {
      return {
        steps: [
          { delayMs: 380, kind: "pipe_in", text: incomingLine, tokensDelta: 48 },
          { delayMs: 780, kind: "tool", text: `▸ WRITE game/narrative/scene-01.md · Sanat yönü & boss diyalogu`, tokensDelta: 110 },
          { delayMs: 1180, kind: "info", text: `PALET: Islak Bazalt #0D1114 · Kehribar Fener #E5A93C · Boğaz Sisi #58B4D1`, tokensDelta: 102 },
          { delayMs: 1580, kind: "info", text: `BOSS REPLİĞİ: "Zamanı büktüğünü sanıyorsun; oysa saat kulesi hep tersine işler."`, tokensDelta: 118 },
          { delayMs: 1960, kind: "ok", text: `✓ 3 sahne brief'i ve dublaj metni hazır`, tokensDelta: 74 },
          { delayMs: 2260, kind: "pipe_out", text: `OUT → Karakter repliği canlı dublaj için VOICE ajanına borulandı`, tokensDelta: 38 },
        ],
        summary:
          "Cyber-Noir sanat yönü paleti ve Chrono-Vezir açılış repliği dublaj için hazırlandı.",
        voiceLine:
          "Zamanı büktüğünü sanıyorsun, oysa saat kulesi hep tersine işler. Chrono Vezir açılış repliği ve sanat yönü rehberi hazır.",
        relayPayload:
          "ART_NARRATIVE_READY | Palette=Basalt+Amber+Mist | BossLine=Chrono-Vezir",
        artifact: {
          title: "Narrative_Art_Brief.md",
          format: "script",
          filePath: "game/narrative/Narrative_Art_Brief.md",
          stats: { score: 95 },
          content: `# SANAT & HİKÂYE REHBERİ\n\n## Görsel Kimlik\n- Ana Atmosfer: Yağmurlu 1930'lar metro karosu + analog pirinç göstergeler\n- Işık: Sıcak kehribar sokak lambaları + soğuk Boğaz sisi\n\n## Sahne 01 — Chrono-Vezir Açılış Repliği\n[00:00] SFX: Uzaktan derinden vuran sarkaç sesi\n[00:03] CHRONO-VEZİR: "Zamanı büktüğünü sanıyorsun; oysa saat kulesi hep tersine işler."`,
        },
      };
    }

    return {
      steps: [
        { delayMs: 340, kind: "pipe_in", text: incomingLine, tokensDelta: 52 },
        { delayMs: 740, kind: "tool", text: `▸ PRODUCE [${agent.laneAlias ?? "BUILD"}] · Nihai çıktı derleniyor`, tokensDelta: 112 },
        { delayMs: 1160, kind: "info", text: `+ Bölüm 1: Yapılandırılmış ${agent.laneAlias ?? "çıktı"} taslağı ve kritik ölçütler`, tokensDelta: 124 },
        { delayMs: 1580, kind: "info", text: `+ Bölüm 2: Kritik ajanının risk notları doğrudan içeriğe işlendi`, tokensDelta: 118 },
        { delayMs: 1980, kind: "ok", text: `✓ Teslimat paketi hazır · Kalite puanı: 95/100`, tokensDelta: 84 },
        { delayMs: 2280, kind: "pipe_out", text: `OUT → Çıktı ARTIFACT odasına, VOICE ve GENEL ÇIKTI'ya aktarıldı`, tokensDelta: 42 },
      ],
      summary: `${agent.title}: ${agent.laneAlias ?? "Üretim"} çıktısı kritik notları işlenerek tamamlandı.`,
      voiceLine: `${agent.title} üretim aşamasını tamamladı. Nihai taslak genel çıktı havuzuna ve inceleme odasına eklendi.`,
      relayPayload: `ARTIFACT_READY: ${agent.laneAlias ?? "BUILD"} | Quality=95 | Task=${brief}`,
      artifact: {
        title: `${agent.name}_teslimat.md`,
        format: "markdown",
        filePath: `${agent.scope.replace("/**", "")}/teslimat.md`,
        stats: { score: 95 },
        content: `# ${agent.title} — Nihai Teslimat (${agent.laneAlias ?? "BUILD"})\n\n## Görev\n${prompt}\n\n## Üretilen Çıktı\n1. Strateji ve analiz kısıtlarıyla tam uyumlu yapılandırılmış taslak.\n2. Risk & kalite kontrol maddeleri içeriğe gömüldü.\n3. Doğrudan yayına / uygulamaya alınabilir teslim formatı.`,
      },
    };
  }

  if (agent.lane === "VERIFY") {
    return {
      steps: [
        { delayMs: 420, kind: "pipe_in", text: incomingContext ? `← IN: ${incomingContext.slice(0, 74)}` : `← IN: Üretim çıktıları denetime alındı`, tokensDelta: 48 },
        { delayMs: 820, kind: "tool", text: `▸ AUDIT · Kabul kriterleri, tutarlılık ve uç durumlar doğrulanıyor`, tokensDelta: 96 },
        { delayMs: 1220, kind: "ok", text: `[PASS] Fonksiyonel & yapısal bütünlük kontrolü (100%)`, tokensDelta: 74 },
        { delayMs: 1580, kind: "ok", text: `[PASS] Kritik ajanın tüm risk maddeleri kapatıldı`, tokensDelta: 68 },
        { delayMs: 1920, kind: "ok", text: `✓ ÇIKIŞ ONAYI VERİLDİ · Skor: 96/100 · P0 Hata: 0`, tokensDelta: 64 },
        { delayMs: 2200, kind: "pipe_out", text: `OUT → Onay raporu VOICE spikerine ve GENEL ÇIKTI'ya iletildi`, tokensDelta: 36 },
      ],
      summary: `${agent.title}: Tüm doğrulama kapıları geçti (96/100, P0 hata: 0).`,
      voiceLine: `${agent.title} doğrulamayı bitirdi. Sıfır kritik hata ile doksan altı puan alarak çıkış onayı verildi.`,
      relayPayload: `VERIFY_PASS | Score=96/100 | P0=0`,
      artifact: {
        title: `${agent.name}_dogrulama.md`,
        format: "checklist",
        filePath: `${agent.scope.replace("/**", "")}/verify-report.md`,
        stats: { score: 96 },
        content: `# Doğrulama ve Kalite Kapısı\n\n- [x] Kapsam bütünlüğü: GEÇTİ\n- [x] Kritik risklerin kapanması: GEÇTİ\n- [x] Performans / tutarlılık bütçesi: GEÇTİ\n- [x] Yayın / teslim onayı: ONAYLANDI (96/100)`,
      },
    };
  }

  // VOICE lane
  const spoken = incomingContext
    ? `${agent.title} canlı yayında: ${incomingContext.slice(0, 140)}`
    : `${agent.title} özeti: ${brief} görevi tüm paralel ajanlar tarafından başarıyla işlendi ve genel çıktıya eklendi.`;

  return {
    steps: [
      { delayMs: 360, kind: "pipe_in", text: incomingContext ? `← IN: ${incomingContext.slice(0, 74)}` : `← IN: Tüm şeritlerden özet sinyali toplandı`, tokensDelta: 36 },
      { delayMs: 740, kind: "voice", text: `▸ TTS SYNTH [tr-TR] · Ses kanalı açılıyor... ▂▄▆█▇▅▃`, tokensDelta: 48 },
      { delayMs: 1180, kind: "voice", text: `"${spoken}"`, tokensDelta: 84 },
      { delayMs: 1640, kind: "ok", text: `✓ Sesli brifing yayınlandı ve döküm GENEL ÇIKTI'ya işlendi`, tokensDelta: 32 },
    ],
    summary: spoken,
    voiceLine: spoken,
    relayPayload: `VOICE_BROADCAST: ${spoken}`,
    artifact: {
      title: `${agent.name}_ses_dokumu.md`,
      format: "script",
      filePath: "audio/transcript.md",
      content: `# Canlı Ses Dökümü (${agent.title})\n\n> "${spoken}"\n\n- Motor: Web Speech API / Yerel TTS\n- Durum: Yayınlandı`,
    },
  };
}
