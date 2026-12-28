export interface SectorDef {
  id: string;
  nameTr: string;
  nameEn: string;
  professions: string[];
}

export interface ProfessionOption {
  id: string;
  name: string;
  sectorId: string;
  sectorLabelTr: string;
  sectorLabelEn: string;
  rolePrompt: string;
}

export const SECTORS: SectorDef[] = [
  {
    id: "software",
    nameTr: "Yazılım ve teknoloji",
    nameEn: "Software & Tech",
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
    nameTr: "Veri ve yönetim bilişimi",
    nameEn: "Data & MIS",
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
    nameTr: "Video, ses ve medya",
    nameEn: "Video, Audio & Media",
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
    nameTr: "Tasarım",
    nameEn: "Design",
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
    nameTr: "Yazı ve dil",
    nameEn: "Writing & Language",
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
    nameTr: "Pazarlama ve satış",
    nameEn: "Marketing & Sales",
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
    nameTr: "Finans ve iş",
    nameEn: "Finance & Business",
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
    nameTr: "Eğitim ve hukuk",
    nameEn: "Education & Law",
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
    nameTr: "Sağlık ve bilim",
    nameEn: "Health & Science",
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
    nameTr: "Sanayi, lojistik ve diğer",
    nameEn: "Industry & Logistics",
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

export const ALL_PROFESSIONS: ProfessionOption[] = SECTORS.flatMap((s) =>
  s.professions.map((name) => ({
    id: `${s.id}:${slugify(name)}`,
    name,
    sectorId: s.id,
    sectorLabelTr: s.nameTr,
    sectorLabelEn: s.nameEn,
    rolePrompt:
      s.id === "health"
        ? `You are a structured decision-support & documentation studio for a ${name}. Always clarify that medical decisions require a licensed clinician.`
        : s.id === "education_law"
          ? `You are a precision domain studio for a ${name}. Provide structured, clear, practical outputs.`
          : `You are an elite, practical local AI studio tailored for a ${name}. Deliver concrete, zero-fluff, immediately usable work.`,
  }))
);

export function getProfessionById(id: string): ProfessionOption {
  return ALL_PROFESSIONS.find((p) => p.id === id) ?? ALL_PROFESSIONS[0];
}
