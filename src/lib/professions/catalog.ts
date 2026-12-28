import type {
  MicroAgent,
  ProfessionEntry,
  SectorId,
  SectorMeta,
} from "@/lib/engine/types";

export const SECTORS: SectorMeta[] = [
  {
    id: "software",
    name: "Yazılım ve teknoloji",
    shortName: "Yazılım & Tek.",
    buildAlias: "CODE",
    artifactFormat: "diff",
    sampleTask:
      "Gerçek zamanlı rate-limit ve JWT oturum yenileme mimarisini planla, güvenlik açıklarını tara, kodu yaz ve test özetini seslendir.",
    professions: [
      "Yazılım geliştirici",
      "Mobil uygulama geliştirici",
      "Web geliştirici",
      "Oyun geliştirici",
      "AI otomasyon uzmanı",
      "Makine öğrenmesi mühendisi",
      "Siber güvenlik uzmanı",
      "DevOps mühendisi",
      "Yazılım test uzmanı",
      "BT destek uzmanı",
    ],
  },
  {
    id: "data",
    name: "Veri ve yönetim bilişimi",
    shortName: "Veri & YBS",
    buildAlias: "SQL/BI",
    artifactFormat: "sql",
    sampleTask:
      "E-ticaret müşteri kaybı (churn) veri hattını tasarla, istatistiksel sapmaları denetle, SQL/KPI sorgularını üret ve yönetici özetini seslendir.",
    professions: [
      "Veri analisti",
      "Veri bilimci",
      "Veri mühendisi",
      "İş zekâsı uzmanı",
      "Veritabanı yöneticisi",
      "Sistem analisti",
      "ERP danışmanı",
      "CRM uzmanı",
      "İş analisti",
      "Veri etiketleme uzmanı",
    ],
  },
  {
    id: "media",
    name: "Video, ses ve medya",
    shortName: "Video & Medya",
    buildAlias: "PROD",
    artifactFormat: "script",
    sampleTask:
      "12 dakikalık yüksek izleyici tutmalı teknoloji belgeseli senaryosu çıkar, ilk 30 saniye kancasını eleştir, zaman kodlu çekim/altyazı listesi üret ve dublaj provasını canlı oku.",
    professions: [
      "Video editörü",
      "YouTuber",
      "Dublaj sanatçısı",
      "Seslendirmen",
      "Podcast yapımcısı",
      "Animatör",
      "Görsel efekt uzmanı",
      "Fotoğrafçı",
      "Müzik prodüktörü",
      "Altyazı uzmanı",
    ],
  },
  {
    id: "design",
    name: "Tasarım",
    shortName: "Tasarım",
    buildAlias: "SPEC",
    artifactFormat: "markdown",
    sampleTask:
      "Minimalist endüstriyel akıllı saat arayüzü ve ambalaj konseptini planla, ergonomi/kontrast eleştirisi yap, tasarım sistemi ve ölçü şartnamesini üret.",
    professions: [
      "Grafik tasarımcı",
      "UI/UX tasarımcı",
      "İllüstratör",
      "Ürün tasarımcısı",
      "İç mimar",
      "Mimar",
      "Moda tasarımcısı",
      "Endüstriyel tasarımcı",
      "3D modelleme uzmanı",
      "Sanat yönetmeni",
    ],
  },
  {
    id: "writing",
    name: "Yazı ve dil",
    shortName: "Yazı & Dil",
    buildAlias: "METİN",
    artifactFormat: "markdown",
    sampleTask:
      "Yeni nesil yerel yapay zekâ araçları üzerine uzun soluklu teknik makale ve basın bülteni kurgula, ton/SEO eleştirisinden geçir, nihai metni yaz ve sesli prova al.",
    professions: [
      "Metin yazarı",
      "İçerik yazarı",
      "Çevirmen",
      "Editör",
      "Gazeteci",
      "Senarist",
      "Yazar",
      "Teknik yazar",
      "SEO uzmanı",
      "Halkla ilişkiler uzmanı",
    ],
  },
  {
    id: "marketing",
    name: "Pazarlama ve satış",
    shortName: "Pazarlama & Satış",
    buildAlias: "KAMPANYA",
    artifactFormat: "table",
    sampleTask:
      "30 günlük B2B SaaS lansman kampanyasını planla, müşteri itirazlarını ve ROAS risklerini çarpıştır, reklam/satış metinlerini üret ve pitch özetini seslendir.",
    professions: [
      "Dijital pazarlama uzmanı",
      "Sosyal medya yöneticisi",
      "Reklam uzmanı",
      "Marka yöneticisi",
      "Pazar araştırmacısı",
      "E-ticaret uzmanı",
      "Satış temsilcisi",
      "Müşteri hizmetleri temsilcisi",
      "Emlak danışmanı",
      "Etkinlik planlamacısı",
    ],
  },
  {
    id: "finance",
    name: "Finans ve iş",
    shortName: "Finans & İş",
    buildAlias: "MODEL",
    artifactFormat: "table",
    sampleTask:
      "12 aylık nakit akışı ve 3 senaryolu yatırım bütçesi çıkar, vergi/denetim risklerini sorgula, finansal modeli tablo halinde üret ve yönetim kurulu özetini seslendir.",
    professions: [
      "Muhasebeci",
      "Finans analisti",
      "Bankacı",
      "Sigortacı",
      "Denetçi",
      "Vergi danışmanı",
      "İnsan kaynakları uzmanı",
      "Proje yöneticisi",
      "Yönetim danışmanı",
      "Girişimci",
    ],
  },
  {
    id: "education_law",
    name: "Eğitim ve hukuk",
    shortName: "Eğitim & Hukuk",
    buildAlias: "TASLAK",
    artifactFormat: "markdown",
    sampleTask:
      "SaaS hizmet ve KVKK veri işleme sözleşmesi çerçevesini çıkar, karşı taraf avukatı gözüyle zayıf maddeleri eleştir, revize taslağı yaz ve uyum denetimini tamamla.",
    professions: [
      "Öğretmen",
      "Akademisyen",
      "Özel ders eğitmeni",
      "Eğitim içeriği tasarımcısı",
      "Rehber öğretmen",
      "Kütüphaneci",
      "Avukat",
      "Hukuk asistanı",
      "Patent uzmanı",
      "Uyum uzmanı",
    ],
  },
  {
    id: "health",
    name: "Sağlık ve bilim",
    shortName: "Sağlık & Bilim",
    buildAlias: "RAPOR",
    artifactFormat: "checklist",
    sampleTask:
      "Güncel klinik literatür özetini yapılandır, etkileşim ve protokol risklerini karar-destek çerçevesinde incele, hasta bilgilendirme metni ve kontrol listesi oluştur.",
    professions: [
      "Doktor",
      "Radyolog",
      "Hemşire",
      "Eczacı",
      "Diş hekimi",
      "Diyetisyen",
      "Psikolog",
      "Fizyoterapist",
      "Biyoteknoloji araştırmacısı",
      "Tıbbi sekreter",
    ],
  },
  {
    id: "industry",
    name: "Sanayi, lojistik ve diğer",
    shortName: "Sanayi & Lojistik",
    buildAlias: "SAHA",
    artifactFormat: "table",
    sampleTask:
      "Çok depolu tedarik ve üretim hattı çizelgesini planla, darboğaz/maliyet/İSG risklerini denetle, teknik şartname ve kalite kontrol tablosunu üret.",
    professions: [
      "Makine mühendisi",
      "İnşaat mühendisi",
      "Elektrik-elektronik mühendisi",
      "Endüstri mühendisi",
      "Lojistik uzmanı",
      "Tedarik zinciri uzmanı",
      "Kalite kontrol uzmanı",
      "Çiftçi / tarım teknikeri",
      "Pilot",
      "Turizm danışmanı",
    ],
  },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replaceAll("ğ", "g")
    .replaceAll("ü", "u")
    .replaceAll("ş", "s")
    .replaceAll("ı", "i")
    .replaceAll("İ", "i")
    .replaceAll("ö", "o")
    .replaceAll("ç", "c")
    .replaceAll("â", "a")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const ALL_PROFESSIONS: ProfessionEntry[] = SECTORS.flatMap((sector) =>
  sector.professions.map((name) => ({
    id: `${sector.id}:${slugify(name)}`,
    name,
    sectorId: sector.id,
    sectorName: sector.name,
    buildAlias: sector.buildAlias,
  }))
);

export function getSectorById(id: SectorId): SectorMeta {
  return SECTORS.find((s) => s.id === id) ?? SECTORS[0];
}

export function createMicroAgentsForProfession(
  profession: ProfessionEntry,
  startingCode = 1
): MicroAgent[] {
  const sector = getSectorById(profession.sectorId);
  const slug = slugify(profession.name).slice(0, 12);
  const c1 = String(startingCode).padStart(2, "0");
  const c2 = String(startingCode + 1).padStart(2, "0");
  const c3 = String(startingCode + 2).padStart(2, "0");
  const c4 = String(startingCode + 3).padStart(2, "0");

  const id1 = `ag-${slug}-plan-${c1}`;
  const id2 = `ag-${slug}-think-${c2}`;
  const id3 = `ag-${slug}-build-${c3}`;
  const id4 = `ag-${slug}-voice-${c4}`;

  const basePid = 4100 + startingCode * 17;

  return [
    {
      id: id1,
      code: c1,
      name: `${slug}-plan`,
      title: `${profession.name} · Strateji`,
      lane: "PLAN",
      runtimeId: "gemini-cli",
      permission: "READ_ONLY",
      scope: `./${sector.id}/**`,
      systemPrompt: `Sen kıdemli bir ${profession.name} stratejistisin. Görevi ölçülebilir adımlara, kapsam ağacına ve net teslim kriterlerine böl.`,
      status: "IDLE",
      pid: basePid,
      tokens: 0,
      elapsedMs: 0,
      autoMaster: true,
      autoVoice: false,
      pipeTo: [id2, id3],
      incomingFrom: [],
      lines: [
        {
          id: `${id1}-init`,
          ts: "HAZIR",
          kind: "sys",
          text: `Profil yüklendi: ${profession.name} (${sector.shortName}) · [PLAN] şeridi beklemede.`,
        },
      ],
    },
    {
      id: id2,
      code: c2,
      name: `${slug}-kritik`,
      title: `${profession.name} · Analiz & Risk`,
      lane: "THINK",
      runtimeId: "ollama-deepseek-r1",
      permission: "READ_ONLY",
      scope: `./${sector.id}/**`,
      systemPrompt: `Sen eleştirel bir ${profession.name} denetçisisin. Plandaki kör noktaları, riskleri, maliyet/kalite darboğazlarını ve alternatif çözümleri çıkar.`,
      status: "IDLE",
      pid: basePid + 3,
      tokens: 0,
      elapsedMs: 0,
      autoMaster: true,
      autoVoice: false,
      pipeTo: [id3, id4],
      incomingFrom: [id1],
      lines: [
        {
          id: `${id2}-init`,
          ts: "HAZIR",
          kind: "sys",
          text: `IN ← [${c1}:PLAN] · Eleştiri ve derin muhakeme motoru hazır.`,
        },
      ],
    },
    {
      id: id3,
      code: c3,
      name: `${slug}-uretici`,
      title: `${profession.name} · ${sector.buildAlias}`,
      lane: "BUILD",
      laneAlias: sector.buildAlias,
      runtimeId: "claude-code",
      permission: sector.id === "software" ? "WORKTREE_WRITE" : "FULL_WRITE",
      scope: `./${sector.id}/out/**`,
      systemPrompt: `Sen uzman bir ${profession.name} üreticisisin. Plan ve kritik çıktısını birleştirip doğrudan kullanılabilir, somut ${sector.buildAlias} teslimatını üret.`,
      status: "IDLE",
      pid: basePid + 7,
      tokens: 0,
      elapsedMs: 0,
      autoMaster: true,
      autoVoice: true,
      pipeTo: [id4],
      incomingFrom: [id1, id2],
      lines: [
        {
          id: `${id3}-init`,
          ts: "HAZIR",
          kind: "sys",
          text: `IN ← [${c1}:PLAN, ${c2}:THINK] · ${sector.buildAlias} üretim motoru hazır.`,
        },
      ],
    },
    {
      id: id4,
      code: c4,
      name: `${slug}-spiker`,
      title: `${profession.name} · Sesli Brifing`,
      lane: "VOICE",
      runtimeId: "local-tts",
      permission: "AUDIO_OUT",
      scope: "audio://master-bus",
      systemPrompt: `${profession.name} ekibinin kritik bulgularını ve nihai çıktısını kısa, net ve doğal Türkçe sesli brifinge dönüştür.`,
      status: "IDLE",
      pid: basePid + 11,
      tokens: 0,
      elapsedMs: 0,
      autoMaster: true,
      autoVoice: true,
      pipeTo: [],
      incomingFrom: [id2, id3],
      lines: [
        {
          id: `${id4}-init`,
          ts: "HAZIR",
          kind: "voice",
          text: `Canlı ses sentezleyici hazır (Web Speech / macOS say) · Gelen borular: [${c2}, ${c3}].`,
        },
      ],
    },
  ];
}
