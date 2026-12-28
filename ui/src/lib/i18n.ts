export type Lang = "en" | "tr";

export const UI_TEXT = {
  en: {
    appName: "Portfolio Local Orkestra Coder",
    rustBadge: "Rust Native",
    newChat: "New Chat",
    chats: "Conversations",
    noChats: "Start your first local conversation.",
    professionsBtn: "100 Professions",
    localEngine: "Local Mac Engine",
    rescan: "Rescan",
    vibecoderBtn: "Vibecoder",
    brainBtn: "Brain",
    voiceOn: "Voice On",
    voiceOff: "Voice Off",
    emptyTitle: "What should your local team build or solve today?",
    emptySubtitle:
      "Write naturally. Your Rust engine silently plans, critiques, and builds in the background — inspect the Brain anytime or stay in pure focus.",
    starters: [
      {
        tag: "Vibecoder",
        strategy: "vibecoder" as const,
        professionId: "software:web-gelistirici",
        title: "Build an interactive Focus Timer app",
        prompt:
          "Build a sleek dark-mode interactive Pomodoro & Focus Timer web app with start/pause/reset, session counter, and keyboard shortcuts. Output a complete runnable HTML file.",
      },
      {
        tag: "Game Studio",
        strategy: "deep_swarm" as const,
        professionId: "software:oyun-gelistirici",
        title: "Plan a Cyber-Noir Istanbul rogue-lite game",
        prompt:
          "Design a Cyber-Noir underground Istanbul rogue-lite action game with a time-warp mechanic: give me the core loop, boss economy balance, and a clean TypeScript TimeWarp controller.",
      },
      {
        tag: "Deep Analysis",
        strategy: "deep_swarm" as const,
        professionId: "finance:girisimci",
        title: "Launch strategy with legal & financial critique",
        prompt:
          "Plan a 30-day launch strategy for a local AI productivity app, critique the top pricing and legal risks, and give me a crisp action table.",
      },
      {
        tag: "Fast Ask",
        strategy: "fast" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Rust vs Swift for native Apple Silicon apps",
        prompt:
          "Compare Rust + Tauri v2 vs SwiftUI for building fast native macOS AI tools in 5 crisp bullet points.",
      },
    ],
    strategies: {
      auto: { label: "Auto", hint: "Fast for quick questions, Swarm for big goals" },
      fast: { label: "Fast", hint: "Instant direct local answer" },
      deep_swarm: { label: "Deep Swarm", hint: "Background Plan → Critic → Build → Verify" },
      vibecoder: { label: "Vibecoder", hint: "Swarm + live preview & safe file checkpoints" },
    },
    modelAuto: "Auto-Route (Best Local)",
    composerPlaceholder:
      "Ask anything, describe an app to vibecode, or give your studio a goal...",
    send: "Send",
    stop: "Stop",
    inspectBrain: "Inspect Brain",
    hideBrain: "Hide",
    brainRunning: "Thinking & planning in background...",
    brainDone: "Background brain finished",
    speak: "Speak",
    copy: "Copy",
    copied: "Copied",
    openPreview: "Live Preview",
    saveToDisk: "Apply to Folder",
    drawerTabs: {
      brain: "Background Brain",
      vibecoder: "Vibecoder",
    },
    brainEmpty:
      "Send a message to watch your background Rust agents plan, critique, build, and verify in real time.",
    flowTitle: "Live Agent Flow",
    activityLog: "Background Activity Log",
    vibeTabs: {
      preview: "Live Preview",
      code: "Code & Apply",
      files: "Project Files",
      checkpoints: "Checkpoints",
    },
    workspaceFolder: "Project Folder",
    applyBtn: "Apply Safely (Auto-Checkpoint)",
    appliedToast: "Saved with rollback checkpoint",
    noPreview:
      "Switch to Vibecoder mode and ask for any UI, tool, or mini-game — its live interactive preview renders right here.",
    noCheckpoints:
      "Every file edit creates an automatic safety checkpoint here so you can undo in 1 click.",
    undoBtn: "Undo Restore",
    profModalTitle: "10 Sectors × 100 Professions",
    profModalSub:
      "Pick any profession to tailor the chat tone, background planner, critic, and deliverables.",
    profSearch: "Search 100 professions (e.g. Game Developer, Lawyer, Doctor, YouTuber, Architect)...",
    allSectors: "All Sectors",
    useProfession: "Activate Role",
    lanes: {
      PLAN: "Plan",
      THINK: "Critic",
      BUILD: "Build",
      VERIFY: "Verify",
      VOICE: "Voice",
    },
  },
  tr: {
    appName: "Portfolio Local Orkestra Coder",
    rustBadge: "Rust Native",
    newChat: "Yeni Sohbet",
    chats: "Sohbetler",
    noChats: "İlk yerel sohbetini başlat.",
    professionsBtn: "100 Meslek",
    localEngine: "Yerel Mac Motoru",
    rescan: "Tara",
    vibecoderBtn: "Vibecoder",
    brainBtn: "Beyin",
    voiceOn: "Ses Açık",
    voiceOff: "Ses Kapalı",
    emptyTitle: "Yerel ekibin bugün ne düşünsün, planlasın veya inşa etsin?",
    emptySubtitle:
      "Doğal dilde yaz. Rust motorun arka planda sessizce planlar, eleştirir ve üretir — istersen tek tıkla Beyin çekmecesini aç, istersen sade sohbette kal.",
    starters: [
      {
        tag: "Vibecoder",
        strategy: "vibecoder" as const,
        professionId: "software:web-gelistirici",
        title: "Canlı önizlemeli Odak Zamanlayıcı yap",
        prompt:
          "Koyu temalı, başlat/duraklat/sıfırla butonlu, oturum sayaçlı ve klavye kısayollu şık bir Pomodoro Odak Zamanlayıcı web uygulaması yap. Tek dosya çalışır HTML kodu ver.",
      },
      {
        tag: "Oyun Stüdyosu",
        strategy: "deep_swarm" as const,
        professionId: "software:oyun-gelistirici",
        title: "Cyber-Noir İstanbul rogue-lite oyunu planla",
        prompt:
          "Yeraltı İstanbul'unda geçen zaman bükme mekanikli cyber-noir rogue-lite aksiyon oyunu tasarla: çekirdek döngü, boss ekonomi dengesi ve temiz TypeScript TimeWarp kodu çıkar.",
      },
      {
        tag: "Derin Analiz",
        strategy: "deep_swarm" as const,
        professionId: "finance:girisimci",
        title: "Hukuk & finans kritiğiyle lansman stratejisi",
        prompt:
          "Yerel AI verimlilik uygulaması için 30 günlük lansman stratejisi planla, fiyatlandırma ve hukuki riskleri eleştir, net bir aksiyon tablosu oluştur.",
      },
      {
        tag: "Hızlı Soru",
        strategy: "fast" as const,
        professionId: "software:yazilim-gelistirici",
        title: "Apple Silicon için Rust + Tauri vs SwiftUI",
        prompt:
          "macOS'ta hızlı yerel AI araçları geliştirmek için Rust + Tauri v2 ile SwiftUI farklarını 5 net maddede özetle.",
      },
    ],
    strategies: {
      auto: { label: "Otomatik", hint: "Basit soruda hızlı, büyük görevde çoklu-ajan" },
      fast: { label: "Hızlı", hint: "Anında doğrudan yerel yanıt" },
      deep_swarm: { label: "Derin Sürü", hint: "Arka planda Plan → Kritik → Üretim → Doğrulama" },
      vibecoder: { label: "Vibecoder", hint: "Sürü + canlı önizleme & güvenli dosya kaydı" },
    },
    modelAuto: "Otomatik (En İyi Yerel)",
    composerPlaceholder:
      "İstediğini sor, vibecode yapmak istediğin uygulamayı anlat veya ekibine görev ver...",
    send: "Gönder",
    stop: "Durdur",
    inspectBrain: "Beyni İncele",
    hideBrain: "Gizle",
    brainRunning: "Arka planda düşünülüyor ve planlanıyor...",
    brainDone: "Arka plan beyni tamamladı",
    speak: "Seslendir",
    copy: "Kopyala",
    copied: "Kopyalandı",
    openPreview: "Canlı Önizle",
    saveToDisk: "Klasöre Uygula",
    drawerTabs: {
      brain: "Arka Plan Beyni",
      vibecoder: "Vibecoder",
    },
    brainEmpty:
      "Mesaj gönderdiğinde Rust arka plan ajanlarının canlı planlama, eleştiri, üretim ve doğrulama adımları burada görünür.",
    flowTitle: "Canlı Ajan Akışı",
    activityLog: "Arka Plan İşlem Kaydı",
    vibeTabs: {
      preview: "Canlı Önizleme",
      code: "Kod & Uygula",
      files: "Proje Dosyaları",
      checkpoints: "Kayıt Noktaları",
    },
    workspaceFolder: "Proje Klasörü",
    applyBtn: "Güvenle Uygula (Oto-Yedek)",
    appliedToast: "Geri alınabilir yedekle kaydedildi",
    noPreview:
      "Vibecoder modunda herhangi bir arayüz, araç veya mini oyun iste — canlı etkileşimli önizlemesi anında burada açılır.",
    noCheckpoints:
      "Projeye uygulanan her dosya değişikliği otomatik yedeklenir; tek tıkla geri alabilirsin.",
    undoBtn: "Geri Al",
    profModalTitle: "10 Sektör × 100 Meslek",
    profModalSub:
      "İstediğin mesleği seç; sohbet uzmanlığı, arka plan planlayıcı ve eleştirmen anında o alana uyarlansın.",
    profSearch: "100 meslek içinde ara (örn. Oyun geliştirici, Avukat, Doktor, YouTuber, Mimar)...",
    allSectors: "Tüm Sektörler",
    useProfession: "Rolü Aktifleştir",
    lanes: {
      PLAN: "Plan",
      THINK: "Kritik",
      BUILD: "Üretim",
      VERIFY: "Doğrula",
      VOICE: "Ses",
    },
  },
} as const;
