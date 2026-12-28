export type Lang = "en" | "tr";

export interface UiStrings {
  appName: string;
  tagline: string;
  menu: string;
  views: {
    MATRIX: string;
    PATCHBAY: string;
    ARTIFACT: string;
    TIMELINE: string;
  };
  top: {
    professionsTitle: string;
    voiceOn: string;
    voiceLive: string;
    voiceOff: string;
    stopAll: string;
    activeRatio: string;
    commandPalette: string;
  };
  rail: {
    tabStudios: string;
    tabAgents: string;
    tabLocal: string;
    allProfessionsTitle: string;
    allProfessionsSub: string;
    studiosHeading: string;
    agentsHeading: string;
    localHeading: string;
    refresh: string;
    scanning: string;
    addAgentShort: string;
    newAgentBtn: string;
    agentsCount: string;
    flagship: string;
    removeAgent: string;
  };
  command: {
    placeholder: string;
    runTeam: string;
    restartTeam: string;
    broadcastBtn: string;
    modes: {
      PARALLEL: { label: string; desc: string };
      PIPELINE: { label: string; desc: string };
      RELAY: { label: string; desc: string };
      ARENA: { label: string; desc: string };
    };
    hops: string;
    engineLocal: string;
    enginePreview: string;
    engineCloud: string;
    readyAgents: string;
  };
  pane: {
    streamTab: string;
    outputTab: string;
    diffTab: string;
    sendToBtn: string;
    pipeMenuTitle: string;
    sendNow: string;
    addToMaster: string;
    speak: string;
    expand: string;
    collapse: string;
    pause: string;
    resume: string;
    stop: string;
    guidePlaceholder: string;
    send: string;
    routesOut: string;
    masterTarget: string;
  };
  voice: {
    label: string;
    mutedHint: string;
    idleHint: string;
    queue: string;
    sfxOn: string;
    sfxOff: string;
    testVoice: string;
    skip: string;
    mute: string;
    unmute: string;
    testUtterance: string;
  };
  master: {
    title: string;
    blocks: string;
    all: string;
    exportMd: string;
    clear: string;
    expand: string;
    collapse: string;
    empty: string;
    sendToAgent: string;
    pickTarget: string;
    speak: string;
    forkAgent: string;
    copy: string;
    copied: string;
  };
  patchbay: {
    title: string;
    hintIdle: string;
    hintSelected: string;
    cancel: string;
    connectIn: string;
    disconnectIn: string;
    fireNow: string;
    activeLinks: string;
    noLinks: string;
  };
  artifacts: {
    emptyTitle: string;
    emptyBody: string;
    listTitle: string;
    compareOn: string;
    compareOff: string;
    arenaRival: string;
    approve: string;
    approved: string;
    pickWinner: string;
    winnerPicked: string;
  };
  timeline: {
    title: string;
    windowLabel: string;
    eventsLabel: string;
    agentCol: string;
    waiting: string;
  };
  professions: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allSectors: string;
    sampleTask: string;
    addToCurrent: string;
    loadStudio: string;
  };
  forge: {
    title: string;
    nameLabel: string;
    roleLabel: string;
    laneLabel: string;
    runtimeLabel: string;
    permissionLabel: string;
    badgeLabel: string;
    scopeLabel: string;
    instructionsLabel: string;
    autoPipeLabel: string;
    autoMasterLabel: string;
    autoVoiceLabel: string;
    cancel: string;
    createBtn: string;
  };
  palette: {
    placeholder: string;
  };
  footer: {
    cmd: string;
    professions: string;
    newAgent: string;
    master: string;
    voice: string;
    streams: string;
    routed: string;
    outputs: string;
  };
  lanes: Record<"PLAN" | "THINK" | "BUILD" | "VERIFY" | "VOICE", string>;
}

export const DICT: Record<Lang, UiStrings> = {
  en: {
    appName: "Portfolio Local Manager",
    tagline: "Universal Local AI Agent Studio",
    menu: "Menu",
    views: {
      MATRIX: "Workspace",
      PATCHBAY: "Flow Map",
      ARTIFACT: "Outputs",
      TIMELINE: "Timeline",
    },
    top: {
      professionsTitle: "Browse 10 Sectors & 100 Professions (G)",
      voiceOn: "Voice On",
      voiceLive: "Speaking",
      voiceOff: "Voice Off",
      stopAll: "Stop All",
      activeRatio: "running",
      commandPalette: "Search",
    },
    rail: {
      tabStudios: "Studios",
      tabAgents: "Team",
      tabLocal: "Local AI",
      allProfessionsTitle: "100 Professions Directory",
      allProfessionsSub: "Instant team for any field or role",
      studiosHeading: "One-Click Studio Recipes",
      agentsHeading: "Active Team Agents",
      localHeading: "Detected Local Runtimes",
      refresh: "Rescan",
      scanning: "Scanning...",
      addAgentShort: "+ Add",
      newAgentBtn: "Create Custom Agent",
      agentsCount: "agents",
      flagship: "Flagship",
      removeAgent: "Remove agent",
    },
    command: {
      placeholder:
        "Describe your goal for the team (or start with @all to message every running agent)...",
      runTeam: "Run Team",
      restartTeam: "Run Again",
      broadcastBtn: "Broadcast @all",
      modes: {
        PARALLEL: {
          label: "Parallel",
          desc: "Every agent works at the exact same time",
        },
        PIPELINE: {
          label: "Step-by-Step",
          desc: "Plan → Think → Build → Verify → Voice in sequence",
        },
        RELAY: {
          label: "Debate Loop",
          desc: "Agents pass outputs back and forth to refine quality",
        },
        ARENA: {
          label: "Compare",
          desc: "Multiple agents solve independently for side-by-side review",
        },
      },
      hops: "Rounds",
      engineLocal: "Engine: Real Local Mac AI",
      enginePreview: "Engine: Instant Interactive Preview",
      engineCloud: "Engine: Live Interactive Preview + Voice",
      readyAgents: "agents ready",
    },
    pane: {
      streamTab: "Live Feed",
      outputTab: "Result",
      diffTab: "Diff",
      sendToBtn: "Send to",
      pipeMenuTitle: "Route this agent's output",
      sendNow: "Send Now",
      addToMaster: "Save to Master",
      speak: "Speak",
      expand: "Expand",
      collapse: "Restore",
      pause: "Pause",
      resume: "Resume",
      stop: "Stop",
      guidePlaceholder: "Guide or reply to this agent...",
      send: "Send",
      routesOut: "Sends to",
      masterTarget: "Master Output",
    },
    voice: {
      label: "Live Voice",
      mutedHint: "Voice narration is muted (press V to unmute).",
      idleHint:
        "Ready to narrate summaries, debates, and outputs aloud on your Mac.",
      queue: "Queue",
      sfxOn: "Sounds On",
      sfxOff: "Sounds Off",
      testVoice: "Test Voice",
      skip: "Skip",
      mute: "Mute",
      unmute: "Unmute",
      testUtterance:
        "Portfolio Local Manager voice engine is active. Your local AI agents are ready to collaborate in parallel.",
    },
    master: {
      title: "Master Output",
      blocks: "items",
      all: "All",
      exportMd: "Export .md",
      clear: "Clear",
      expand: "Expand",
      collapse: "Compact",
      empty:
        "Every agent's key outputs gather here automatically. Click any block to send it to another agent, speak it aloud, or fork a new specialist.",
      sendToAgent: "Send to Agent",
      pickTarget: "Choose target agent",
      speak: "Speak",
      forkAgent: "New Agent",
      copy: "Copy",
      copied: "Copied",
    },
    patchbay: {
      title: "Visual Signal Flow Map",
      hintIdle:
        "Click any agent's OUT port, then click another agent's IN port to connect or disconnect live routing.",
      hintSelected:
        "Source selected — now click any target agent's IN port to link or trigger.",
      cancel: "Cancel",
      connectIn: "Connect IN",
      disconnectIn: "Disconnect",
      fireNow: "Send Now",
      activeLinks: "Active Connections",
      noLinks: "No active connections yet.",
    },
    artifacts: {
      emptyTitle: "No deliverables generated yet",
      emptyBody:
        "Click Run Team above to generate code diffs, game specs, documents, tables, and scripts you can inspect or compare side-by-side here.",
      listTitle: "Deliverables",
      compareOn: "Side-by-Side On",
      compareOff: "Compare Side-by-Side",
      arenaRival: "Compare with",
      approve: "Approve",
      approved: "Approved",
      pickWinner: "Select Winner",
      winnerPicked: "Selected",
    },
    timeline: {
      title: "Live Execution Timeline",
      windowLabel: "Total Window",
      eventsLabel: "Events",
      agentCol: "Agent & Role",
      waiting: "Waiting for run...",
    },
    professions: {
      title: "10 Sectors × 100 Professions",
      subtitle:
        "Pick any profession for a ready 4-agent team, or mix multiple fields together.",
      searchPlaceholder:
        "Search any profession (e.g. Game Developer, Lawyer, Doctor, YouTuber, Architect, Pilot)...",
      allSectors: "All Sectors",
      sampleTask: "Starter Goal",
      addToCurrent: "+ Add to Current Team",
      loadStudio: "Load Team",
    },
    forge: {
      title: "Create Custom Micro-Agent",
      nameLabel: "Agent Handle",
      roleLabel: "Role / Profession Title",
      laneLabel: "Stage / Lane",
      runtimeLabel: "Local AI Runtime",
      permissionLabel: "Access Mode",
      badgeLabel: "Custom Tag (optional)",
      scopeLabel: "Folder / Scope",
      instructionsLabel: "Agent Instructions",
      autoPipeLabel: "Automatically forward output to:",
      autoMasterLabel: "Automatically add outputs to Master Output",
      autoVoiceLabel: "Speak summary aloud when finished",
      cancel: "Cancel",
      createBtn: "Add Agent to Team",
    },
    palette: {
      placeholder: "Search actions, 13 studios, or 100 professions...",
    },
    footer: {
      cmd: "Search",
      professions: "100 Professions",
      newAgent: "New Agent",
      master: "Master Output",
      voice: "Voice",
      streams: "Running",
      routed: "Routed",
      outputs: "Outputs",
    },
    lanes: {
      PLAN: "Plan",
      THINK: "Think",
      BUILD: "Create",
      VERIFY: "Verify",
      VOICE: "Voice",
    },
  },
  tr: {
    appName: "Portfolio Local Manager",
    tagline: "Evrensel Yerel AI Ajan Stüdyosu",
    menu: "Menü",
    views: {
      MATRIX: "Çalışma Alanı",
      PATCHBAY: "Akış Haritası",
      ARTIFACT: "Çıktılar",
      TIMELINE: "Zaman Akışı",
    },
    top: {
      professionsTitle: "10 Sektör × 100 Meslek Kataloğu (G)",
      voiceOn: "Ses Açık",
      voiceLive: "Konuşuyor",
      voiceOff: "Ses Kapalı",
      stopAll: "Durdur",
      activeRatio: "aktif",
      commandPalette: "Ara",
    },
    rail: {
      tabStudios: "Stüdyolar",
      tabAgents: "Ekip",
      tabLocal: "Yerel AI",
      allProfessionsTitle: "100 Meslek Rehberi",
      allProfessionsSub: "Her meslek için tek tıkla hazır ekip",
      studiosHeading: "Tek Tıkla Hazır Stüdyolar",
      agentsHeading: "Aktif Ajan Ekibi",
      localHeading: "Mac'te Bulunan Yerel Araçlar",
      refresh: "Tara",
      scanning: "Taranıyor...",
      addAgentShort: "+ Ekle",
      newAgentBtn: "Yeni Ufak Ajan Oluştur",
      agentsCount: "ajan",
      flagship: "Öne Çıkan",
      removeAgent: "Ajanı kaldır",
    },
    command: {
      placeholder:
        "Ekibinin yapmasını istediğin işi yaz (veya @all ile tüm ajanlara anlık mesaj gönder)...",
      runTeam: "Ekibi Çalıştır",
      restartTeam: "Tekrar Çalıştır",
      broadcastBtn: "@all Yayınla",
      modes: {
        PARALLEL: {
          label: "Paralel",
          desc: "Tüm ajanlar aynı anda çalışır",
        },
        PIPELINE: {
          label: "Adım Adım",
          desc: "Plan → Düşünme → Üretim → Doğrulama → Ses sırayla akar",
        },
        RELAY: {
          label: "Tartışma Döngüsü",
          desc: "Ajanlar çıktıyı birbirine paslayarak geliştirir",
        },
        ARENA: {
          label: "Karşılaştır",
          desc: "Birden fazla ajan aynı işi yarıştırarak çözer",
        },
      },
      hops: "Tur",
      engineLocal: "Motor: Gerçek Yerel Mac AI",
      enginePreview: "Motor: Anlık Etkileşimli Önizleme",
      engineCloud: "Motor: Canlı Önizleme + Ses",
      readyAgents: "ajan hazır",
    },
    pane: {
      streamTab: "Canlı Akış",
      outputTab: "Çıktı",
      diffTab: "Diff",
      sendToBtn: "Gönder",
      pipeMenuTitle: "Bu ajanın çıktısını yönlendir",
      sendNow: "Şimdi At",
      addToMaster: "Genel Çıktıya Ekle",
      speak: "Seslendir",
      expand: "Büyüt",
      collapse: "Küçült",
      pause: "Duraklat",
      resume: "Devam Et",
      stop: "Durdur",
      guidePlaceholder: "Bu ajana canlı yön ver veya soru sor...",
      send: "Gönder",
      routesOut: "Akış hedefi",
      masterTarget: "Genel Çıktı",
    },
    voice: {
      label: "Canlı Ses",
      mutedHint: "Sesli anlatım kapalı (açmak için V tuşuna bas).",
      idleHint:
        "Ajan özetlerini, tartışmaları ve çıktıları Mac'inde canlı seslendirmeye hazır.",
      queue: "Kuyruk",
      sfxOn: "Efekt Açık",
      sfxOff: "Efekt Kapalı",
      testVoice: "Sesi Dene",
      skip: "Geç",
      mute: "Sustur",
      unmute: "Sesi Aç",
      testUtterance:
        "Portfolio Local Manager ses motoru aktif. Yerel ajan ekibin paralel çalışmaya ve çıktı paylaşmaya hazır.",
    },
    master: {
      title: "Genel Çıktı",
      blocks: "blok",
      all: "Tümü",
      exportMd: ".md İndir",
      clear: "Temizle",
      expand: "Büyüt",
      collapse: "Küçült",
      empty:
        "Tüm ajanların çıktıları burada otomatik toplanır. İstediğin bloğu tek tıkla başka bir ajana gönderebilir, seslendirebilir veya yeni ajan açabilirsin.",
      sendToAgent: "Ajana Gönder",
      pickTarget: "Hedef ajan seç",
      speak: "Seslendir",
      forkAgent: "Yeni Ajan",
      copy: "Kopyala",
      copied: "Kopyalandı",
    },
    patchbay: {
      title: "Görsel Sinyal Akış Haritası",
      hintIdle:
        "Bir ajanın OUT çıkışına tıkla, sonra başka bir ajanın IN girişine tıklayarak canlı bağlantı kur veya kaldır.",
      hintSelected:
        "Kaynak seçildi — şimdi hedef ajanın IN girişine tıklayarak bağla.",
      cancel: "İptal",
      connectIn: "Bağla (IN)",
      disconnectIn: "Bağlantıyı Kes",
      fireNow: "Şimdi Gönder",
      activeLinks: "Aktif Bağlantılar",
      noLinks: "Henüz aktif bağlantı yok.",
    },
    artifacts: {
      emptyTitle: "Henüz üretilmiş çıktı yok",
      emptyBody:
        "Yukarıdan Ekibi Çalıştır dediğinde ajanların ürettiği kod değişiklikleri, oyun belgeleri, tablolar ve senaryolar burada incelenir veya yan yana karşılaştırılır.",
      listTitle: "Üretilen Çıktılar",
      compareOn: "Karşılaştırma Açık",
      compareOff: "Yan Yana Karşılaştır",
      arenaRival: "Karşılaştırılan",
      approve: "Onayla",
      approved: "Onaylandı",
      pickWinner: "Kazananı Seç",
      winnerPicked: "Seçildi",
    },
    timeline: {
      title: "Canlı Çalışma Zaman Çizelgesi",
      windowLabel: "Toplam Süre",
      eventsLabel: "Adım",
      agentCol: "Ajan ve Rol",
      waiting: "Çalıştırma bekleniyor...",
    },
    professions: {
      title: "10 Sektör × 100 Meslek",
      subtitle:
        "İstediğin mesleği seçerek anında 4 ajanlık ekip kur veya farklı meslekleri aynı masada birleştir.",
      searchPlaceholder:
        "Meslek ara (örn. Oyun geliştirici, Avukat, Doktor, YouTuber, Mimar, Pilot)...",
      allSectors: "Tüm Sektörler",
      sampleTask: "Örnek Görev",
      addToCurrent: "+ Mevcut Ekibe Ekle",
      loadStudio: "Ekibi Yükle",
    },
    forge: {
      title: "Yeni Ufak Ajan Oluştur",
      nameLabel: "Kısa Ad",
      roleLabel: "Meslek / Rol Başlığı",
      laneLabel: "Görev Şeridi",
      runtimeLabel: "Yerel AI Motoru",
      permissionLabel: "Yetki Seviyesi",
      badgeLabel: "Özel Etiket (opsiyonel)",
      scopeLabel: "Klasör / Kapsam",
      instructionsLabel: "Ajan Yönergesi",
      autoPipeLabel: "Çıktıyı otomatik hangi ajanlara göndersin?",
      autoMasterLabel: "Çıktıları otomatik Genel Çıktı havuzuna ekle",
      autoVoiceLabel: "Bittiğinde özeti canlı seslendir",
      cancel: "İptal",
      createBtn: "Ajanı Ekibe Ekle",
    },
    palette: {
      placeholder: "Komut, 13 hazır stüdyo veya 100 meslek içinde ara...",
    },
    footer: {
      cmd: "Ara",
      professions: "100 Meslek",
      newAgent: "Yeni Ajan",
      master: "Genel Çıktı",
      voice: "Ses",
      streams: "Aktif",
      routed: "Aktarım",
      outputs: "Çıktı",
    },
    lanes: {
      PLAN: "Planlama",
      THINK: "Düşünme",
      BUILD: "Üretim",
      VERIFY: "Doğrulama",
      VOICE: "Seslendirme",
    },
  },
};
