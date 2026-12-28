export type Lang = "en" | "tr";

export const UI_TEXT = {
  en: {
    appName: "Portfolio Local Orkestra Coder",
    rustBadge: "Rust + Tauri v2",
    newChat: "New Chat",
    chats: "Conversations",
    noChats: "Start your first local session.",
    professionsBtn: "Role Presets",
    localEngine: "Local Mac Engine",
    rescan: "Rescan",
    vibecoderBtn: "Vibecoder",
    brainBtn: "Pipeline",
    voiceOn: "Voice On",
    voiceOff: "Voice Off",
    emptyTitle: "Inspectable local multi-agent pipeline with SHA-256 rollback.",
    emptySubtitle:
      "Run sequential Planner → Critic → Builder → Format Check stages on local Ollama or CLI tools, preview output in a sandboxed iframe, and apply files atomically with one-click SHA-256 rollback.",
    starters: [
      {
        tag: "Vibecoder + Rollback",
        strategy: "vibecoder" as const,
        professionId: "software:web-gelistirici",
        title: "Build & preview an interactive Focus Timer",
        prompt:
          "Build a dark-mode interactive Pomodoro & Focus Timer web app with start/pause/reset, session counter, and keyboard shortcuts. Output a single self-contained HTML file with no external CDNs.",
      },
      {
        tag: "Plan → Critic → Build",
        strategy: "deep_swarm" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Design a token-bucket rate limiter with edge-case critique",
        prompt:
          "Plan and implement a thread-safe token-bucket rate limiter in Rust or TypeScript: outline concurrency edge cases, critique burst behavior, and provide clean modular code.",
      },
      {
        tag: "Security Critique",
        strategy: "deep_swarm" as const,
        professionId: "software:siber-guvenlik-uzmani",
        title: "Audit a file-upload & path-resolution flow",
        prompt:
          "Design a hardened local file-write endpoint: identify symlink escape, path traversal, and partial-write risks, then propose an atomic write + SHA-256 rollback checklist.",
      },
      {
        tag: "Fast Local Query",
        strategy: "fast" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Compare Rust + Tauri v2 vs Electron trade-offs",
        prompt:
          "Compare Rust + Tauri v2 vs Electron for local macOS developer tools in 5 concrete engineering bullet points covering memory, CSP, IPC, and packaging.",
      },
    ],
    strategies: {
      auto: {
        label: "Auto",
        hint: "Fast for short queries, sequential pipeline for complex tasks",
      },
      fast: { label: "Fast", hint: "Single direct local model call" },
      deep_swarm: {
        label: "Pipeline",
        hint: "Sequential Plan → Critic → Build → Format Check",
      },
      vibecoder: {
        label: "Vibecoder",
        hint: "Pipeline + sandboxed preview & SHA-256 file rollback",
      },
    },
    modelAuto: "Auto-Route (Local Ollama)",
    composerPlaceholder:
      "Describe a feature to plan & build, inspect an architecture trade-off, or generate a previewable artifact...",
    send: "Send",
    stop: "Stop",
    inspectBrain: "Inspect Pipeline",
    hideBrain: "Hide",
    brainRunning: "Running sequential pipeline stages...",
    brainDone: "Pipeline completed",
    speak: "Speak",
    copy: "Copy",
    copied: "Copied",
    openPreview: "Live Preview",
    saveToDisk: "Apply to Folder",
    drawerTabs: {
      brain: "Agent Pipeline",
      vibecoder: "Vibecoder",
    },
    brainEmpty:
      "Send a prompt to inspect each stage (Plan, Critic, Build, Format Check), model routing, timings, and logs in real time.",
    flowTitle: "Sequential Agent Pipeline",
    activityLog: "Execution Log",
    vibeTabs: {
      preview: "Live Preview",
      code: "Code & Apply",
      files: "Workspace & Check",
      checkpoints: "Rollback",
    },
    workspaceFolder: "Authorized Workspace",
    applyBtn: "Apply Atomically (SHA-256 Backup)",
    appliedToast: "Saved atomically with SHA-256 rollback checkpoint",
    noPreview:
      "Use Vibecoder mode to generate a self-contained HTML artifact — it renders inside a network-blocked sandboxed iframe here.",
    noCheckpoints:
      "Every file applied to your workspace creates an atomic SHA-256 verified backup here for 1-click rollback.",
    undoBtn: "Rollback",
    profModalTitle: "Optional Role Presets",
    profModalSub:
      "Secondary system-prompt profiles to tune Planner and Critic vocabulary for a specific domain.",
    profSearch:
      "Filter role presets (e.g. Software Developer, Security, DevOps, Architect)...",
    allSectors: "All Domains",
    useProfession: "Use Preset",
    lanes: {
      PLAN: "Plan",
      THINK: "Critic",
      BUILD: "Build",
      VERIFY: "Format",
      VOICE: "Voice",
    },
  },
  tr: {
    appName: "Portfolio Local Orkestra Coder",
    rustBadge: "Rust + Tauri v2",
    newChat: "Yeni Sohbet",
    chats: "Oturumlar",
    noChats: "İlk yerel oturumunu başlat.",
    professionsBtn: "Rol Profilleri",
    localEngine: "Yerel Mac Motoru",
    rescan: "Yenile",
    vibecoderBtn: "Vibecoder",
    brainBtn: "Akış",
    voiceOn: "Ses Açık",
    voiceOff: "Ses Kapalı",
    emptyTitle: "İzlenebilir yerel çoklu-ajan akışı ve SHA-256 geri alma sistemi.",
    emptySubtitle:
      "Yerel Ollama veya CLI ajanlarıyla sıralı Planlayıcı → Eleştirmen → Üretici → Biçim Kontrolü hattını çalıştır, çıktıyı izole önizlemede test et ve dosyaları tek tıkla geri alınabilir SHA-256 yedekleriyle uygula.",
    starters: [
      {
        tag: "Vibecoder + Geri Alma",
        strategy: "vibecoder" as const,
        professionId: "software:web-gelistirici",
        title: "Canlı önizlemeli Odak Zamanlayıcı oluştur",
        prompt:
          "Koyu temalı, başlat/duraklat/sıfırla butonlu, oturum sayaçlı ve klavye kısayollu Pomodoro Odak Zamanlayıcı web uygulaması yap. Harici CDN içermeyen tek dosya HTML çıktısı ver.",
      },
      {
        tag: "Plan → Kritik → Üretim",
        strategy: "deep_swarm" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Kenar durum kritiğiyle rate limiter tasarla",
        prompt:
          "Rust veya TypeScript ile iş parçacığı güvenli bir token-bucket rate limiter tasarla: eşzamanlılık risklerini eleştir, burst davranışını doğrula ve modüler kod üret.",
      },
      {
        tag: "Güvenlik Kritiği",
        strategy: "deep_swarm" as const,
        professionId: "software:siber-guvenlik-uzmani",
        title: "Dosya yazma ve yol doğrulama akışını denetle",
        prompt:
          "Güvenli bir yerel dosya yazma modülü tasarla: symlink kaçışı, path traversal ve yarım yazma risklerini analiz edip atomik yazma + SHA-256 geri alma kontrol listesi çıkar.",
      },
      {
        tag: "Hızlı Yerel Sorgu",
        strategy: "fast" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Rust + Tauri v2 vs Electron mühendislik kıyası",
        prompt:
          "Yerel macOS geliştirici araçları için Rust + Tauri v2 ile Electron mimarisini bellek, CSP, IPC ve paketleme açısından 5 somut maddede kıyasla.",
      },
    ],
    strategies: {
      auto: {
        label: "Otomatik",
        hint: "Kısa sorguda tek çağrı, karmaşık görevde sıralı ajan hattı",
      },
      fast: { label: "Hızlı", hint: "Tek doğrudan yerel model çağrısı" },
      deep_swarm: {
        label: "Ajan Hattı",
        hint: "Sıralı Plan → Kritik → Üretim → Biçim Kontrolü",
      },
      vibecoder: {
        label: "Vibecoder",
        hint: "Ajan hattı + izole önizleme ve SHA-256 dosya geri alma",
      },
    },
    modelAuto: "Otomatik (Yerel Ollama)",
    composerPlaceholder:
      "Planlanacak ve üretilecek bir özellik yaz, mimari risk analizi iste veya canlı önizlenebilir kod üret...",
    send: "Gönder",
    stop: "Durdur",
    inspectBrain: "Akışı İncele",
    hideBrain: "Gizle",
    brainRunning: "Sıralı ajan aşamaları çalışıyor...",
    brainDone: "Ajan akışı tamamlandı",
    speak: "Seslendir",
    copy: "Kopyala",
    copied: "Kopyalandı",
    openPreview: "Canlı Önizle",
    saveToDisk: "Klasöre Uygula",
    drawerTabs: {
      brain: "Ajan Akışı",
      vibecoder: "Vibecoder",
    },
    brainEmpty:
      "Mesaj gönderdiğinde Plan, Kritik, Üretim ve Biçim Kontrolü aşamaları, model yönlendirmesi, süreler ve kayıtlar burada görünür.",
    flowTitle: "Sıralı Ajan Akışı",
    activityLog: "Çalışma Kaydı",
    vibeTabs: {
      preview: "Canlı Önizleme",
      code: "Kod & Uygula",
      files: "Proje & Kontrol",
      checkpoints: "Geri Alma",
    },
    workspaceFolder: "Yetkili Çalışma Klasörü",
    applyBtn: "Atomik Uygula (SHA-256 Yedek)",
    appliedToast: "SHA-256 geri alma yedeğiyle atomik olarak kaydedildi",
    noPreview:
      "Vibecoder modunda tek dosya HTML ürettiğinde ağ erişimi kapalı izole önizleme burada açılır.",
    noCheckpoints:
      "Çalışma klasörüne uygulanan her dosya değişikliği burada SHA-256 doğrulamalı atomik yedek oluşturur; tek tıkla geri alabilirsin.",
    undoBtn: "Geri Al",
    profModalTitle: "İsteğe Bağlı Rol Profilleri",
    profModalSub:
      "Planlayıcı ve Eleştirmen sistem istemlerini belirli bir alan terminolojisine uyarlayan ikincil profiller.",
    profSearch:
      "Rol profili ara (örn. Yazılım geliştirici, Siber güvenlik, DevOps, Mimar)...",
    allSectors: "Tüm Alanlar",
    useProfession: "Profili Seç",
    lanes: {
      PLAN: "Plan",
      THINK: "Kritik",
      BUILD: "Üretim",
      VERIFY: "Biçim",
      VOICE: "Ses",
    },
  },
} as const;
