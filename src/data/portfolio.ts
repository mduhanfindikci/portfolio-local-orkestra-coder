export type ProjectStatus = "tasarim" | "prototip" | "laboratuvar";

export interface Capability {
  title: string;
  summary: string;
  items: string[];
}

export interface ProjectCase {
  id: string;
  title: string;
  status: ProjectStatus;
  statusLabel: string;
  sprint: string;
  summary: string;
  flow: string[];
  problem: string;
  architecture: string;
  outcome: string;
  tools: string[];
  repoUrl?: string;
  demoUrl?: string;
}

export interface Principle {
  title: string;
  text: string;
}

export const profile = {
  name: "Muhammet Duhan Fındıkcı",
  title:
    "Yönetim Bilişim Sistemleri Öğrencisi | AI İş Otomasyonu & Ürün Geliştirici",
  location: "İstanbul",
  headline:
    "İş süreçlerini, ekiplerin her gün elle yaptığı işi ortadan kaldıran sistemlere dönüştürüyorum.",
  intro:
    "n8n ile gelen kutusu, CRM ve teklif akışlarını otomatikleştiriyor; AI ajanlarını gerçek iş kurallarına bağlıyor; bunları sade ve hızlı web arayüzleriyle ürüne çeviriyorum.",
  focus: "n8n · AI ajanlar · Web arayüzleri",
};

export const contact = {
  githubUser: "mduhanfindikci",
  githubUrl: "https://github.com/mduhanfindikci",
  email: "muhammetduhanfndkc@gmail.com",
  // LinkedIn hazır olduğunda yalnızca bu alana URL yazın; arayüz otomatik bağlantıya döner.
  linkedinUrl: undefined as string | undefined,
};

export const capabilities: Capability[] = [
  {
    title: "İş Otomasyonu",
    summary:
      "Tekrarlayan operasyonu görünür, izlenebilir ve hata durumunu bilen akışlara çeviriyorum.",
    items: ["Gelen kutusu sınıflandırma", "CRM kayıt ve takip akışları", "Teklif süreçleri", "n8n, webhook ve API entegrasyonları"],
  },
  {
    title: "AI Ajan Akışları",
    summary:
      "Dil modellerini serbest bırakmak yerine net kurallar, araçlar ve insan onayı ile çalışan ajanlara dönüştürüyorum.",
    items: ["Araç kullanan ajanlar", "Yapılandırılmış çıktı ve doğrulama", "İnsan onaylı adımlar", "Prompt ve akış değerlendirmesi"],
  },
  {
    title: "Web & Prototipleme",
    summary:
      "Fikri hızlıca tıklanabilir, hızlı ve erişilebilir bir arayüze dönüştürüyorum.",
    items: ["Next.js ve TypeScript", "Tailwind CSS ile tasarım sistemi", "Hızlı prototip ve demo", "Vercel ile yayın"],
  },
];

export const projects: ProjectCase[] = [
  {
    id: "gelen-kutusu-crm",
    title: "Akıllı Gelen Kutusu & CRM Otomasyonu",
    status: "tasarim",
    statusLabel: "Tasarım & Akış",
    sprint: "Hafta 1–2",
    summary:
      "Gelen e-postaları niyetine göre ayıran, CRM kaydını açan ve doğru kişiye görev atayan otomasyon.",
    flow: ["E-posta", "AI Sınıflandırma", "CRM Kaydı", "Görev Ataması"],
    problem:
      "Küçük ekiplerde müşteri talepleri ortak bir gelen kutusunda birikiyor; hangi mesajın satış, destek ya da teklif talebi olduğu elle ayrılıyor ve takip kaçıyor.",
    architecture:
      "n8n e-postayı webhook ile alır, bir dil modeli mesajı önceden tanımlı kategorilere ayırır, çıktı şemaya göre doğrulanır; geçerli sonuç CRM'de kayıt açar, belirsiz olanlar insan incelemesine düşer.",
    outcome:
      "Hedef: talebin ilk sınıflandırmasının ve CRM kaydının otomatik açılması, belirsiz durumların sessizce kaybolmaması. Ölçümler canlıya alındıktan sonra paylaşılacak.",
    tools: ["n8n", "LLM API", "CRM API", "Webhook"],
  },
  {
    id: "teklif-pazarlama-ajani",
    title: "Otomatik Teklif & Pazarlama Ajanı",
    status: "prototip",
    statusLabel: "Prototip",
    sprint: "Hafta 2–3",
    summary:
      "Müşteri brifinden taslak teklif ve takip e-postası üreten, onay sonrası gönderen ajan akışı.",
    flow: ["Brifing", "Ajan Taslağı", "İnsan Onayı", "Gönderim"],
    problem:
      "Teklif hazırlamak her seferinde aynı bilgileri yeniden yazmayı gerektiriyor; takip e-postaları ise çoğu zaman unutuluyor.",
    architecture:
      "Ajan brifi okur, fiyat ve kapsam kurallarını bir şablon kaynağından çeker, taslak teklifi üretir. Gönderimden önce zorunlu bir onay adımı vardır; onaydan sonra takip hatırlatması zamanlanır.",
    outcome:
      "Hedef: taslağın dakikalar içinde hazırlanması ve hiçbir teklifin onaysız gönderilmemesi. Gerçek müşteri verisi kullanılmadan önce örnek verilerle test edilecek.",
    tools: ["n8n", "LLM API", "Doküman şablonları", "E-posta"],
  },
  {
    id: "video-web-deneyleri",
    title: "Kod Tabanlı Video & Web Deneyleri",
    status: "laboratuvar",
    statusLabel: "Laboratuvar",
    sprint: "Hafta 3–4",
    summary:
      "Videoyu ve etkileşimli web deneyimlerini kodla üretme denemeleri; tekrar üretilebilir, sürümlenebilir çıktılar.",
    flow: ["Senaryo (kod)", "Render", "Web Gömme", "Yayın"],
    problem:
      "Tanıtım videoları ve etkileşimli sayfalar her değişiklikte baştan düzenleme gerektiriyor; sürüm geçmişi ve tekrar üretilebilirlik yok.",
    architecture:
      "Sahneler ve metinler veri olarak tanımlanır, kodla video olarak render edilir ve aynı veri kaynağı web arayüzünde de kullanılır. Böylece tek değişiklik hem videoyu hem sayfayı günceller.",
    outcome:
      "Hedef: küçük, açık kaynak deney depoları ve izlenebilir demolar. Bu alan bir araştırma laboratuvarı; sonuçlar tamamlandıkça buraya eklenecek.",
    tools: ["TypeScript", "React", "Next.js", "Video render araçları"],
  },
];

export const aboutParagraphs: string[] = [
  "İstanbul'da Yönetim Bilişim Sistemleri okuyorum. Bu bölüm bana iki dili birlikte öğretiyor: işletmenin dili (süreç, maliyet, sorumluluk) ve yazılımın dili (veri, akış, arayüz).",
  "Bir otomasyonun işe yarayıp yaramadığı kodun zarafetiyle değil, iş sahibinin haftada kaç saat kazandığıyla ölçülür. Bu yüzden önce süreci anlıyor, sonra aracı seçiyorum.",
  "Hedefim; işletmelerin gerçek problemlerini hızlı prototiplerle test edip, güvenilir ve izlenebilir sistemlere dönüştüren bir ürün geliştirici olmak.",
];

export const principles: Principle[] = [
  {
    title: "Önce süreç, sonra araç",
    text: "Akışı kâğıt üzerinde çizmeden hiçbir otomasyon kurmuyorum.",
  },
  {
    title: "İzlenebilir otomasyon",
    text: "Her adım kayıt tutar; hata ve belirsizlik insana görünür şekilde düşer.",
  },
  {
    title: "Hızlı ürünleştirme",
    text: "Fikri önce küçük bir canlı prototipe çevirir, sonra kullanıcı geri bildirimiyle büyütürüm.",
  },
];

export const navLinks = [
  { href: "#neler-insa-ediyorum", label: "Neler İnşa Ediyorum" },
  { href: "#laboratuvar", label: "Laboratuvar" },
  { href: "#hakkimda", label: "Hakkımda" },
  { href: "#iletisim", label: "İletişim" },
];
