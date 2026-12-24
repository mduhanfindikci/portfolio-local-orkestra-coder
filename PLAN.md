# Muhammet Duhan Fındıkcı — Kişisel Portföy Mimari ve Uygulama Planı

> **Durum:** Onay Bekliyor — Bu plan onaylanmadan herhangi bir uygulama kodu yazılmayacaktır.
> **Referans İlkeler:** `AGENTS.md`, `~/Dev/03-skills/impeccable` (editöryal tasarım zemini, tipografi, renk, yerleşim ve bilişsel yük kuralları) ve `~/Dev/03-skills/superpowers` (yapılandırılmış planlama ve kanıt tabanlı doğrulama).

**Hedef:** İstanbul'da Yönetim Bilişim Sistemleri (YBS) okuyan Muhammet Duhan Fındıkcı için klişe AI şablonlarından tamamen uzak, editoryal, hızlı, erişilebilir ve Vercel üzerinde sıfır hata ile yayınlanabilir Türkçe kişisel portföy sitesi kurmak.

**Mimari:** Next.js App Router (Server Components öncelikli, yalnızca vaka detayı aç/kapa ve e-posta kopyalama etkileşimleri için minimal Client Component'ler) + TypeScript + Tailwind CSS v4 (`@theme inline` ve OKLCH tasarım belirteçleri). Tüm portföy içerikleri, 4 haftalık proje sprinti verileri ve iletişim bağlantıları tek bir tiplenmiş veri katmanında (`src/data/portfolio.ts`) tutularak kod değiştirmeden kolay güncelleme sağlanır.

**Teknoloji Yığını (Context7 ile doğrulandı):**
- **Next.js 16 (App Router)** — `next.config.ts`, statik öncelikli render, Metadata API, `next/font/google` (mevcut yerel çalışma ortamı: Node `v26.15.1`, npm `11.21.3` — Next.js 16'nın minimum Node `20.9.0` gereksinimini fazlasıyla karşılar).
- **React 19 + TypeScript 5+ (`strict: true`)**
- **Tailwind CSS v4** — `@tailwindcss/postcss`, `postcss.config.mjs`, `@import "tailwindcss";` ve `@theme inline` ile CSS değişkeni eşlemesi (eski `tailwind.config.js` kullanılmaz).
- **Sıfır gereksiz bağımlılık:** Harici ikon/animasyon kütüphanesi eklenmeden tutarlı `1.5px` çizgi kalınlıklı özel SVG ikonlar ve saf CSS geçişleri kullanılır.

---

## Küresel Kısıtlar ve Tasarım İlkeleri

1. **Dil ve Karakter Bütünlüğü:** Tüm arayüz Türkçe (`lang="tr"`). Seçilen tüm fontlar `latin-ext` alt kümesiyle yüklenerek `ğ, ü, ş, ı, İ, ö, ç` karakterlerinde sistem fontuna düşme (fallback) engellenir.
2. **Klişe AI Arayüz Yasağı (`AGENTS.md` & `impeccable/craft-floor`):**
   - Mor/neon gradyanlar, koyu tema alışkanlığı, gradyan metin, dekoratif glassmorphism, sıfır ofsetli renkli parlama (glow) kullanılmaz.
   - Her bölümün üstüne küçük büyük-harf kicker/eyebrow etiketi veya anlamsız `01 / 02 / 03` bölüm numarası konulmaz.
   - Eşit boyutlu 3 sütunlu "ikon + başlık + metin" jenerik kart yığınları ve iç içe kartlar (nested cards) kullanılmaz.
   - Tek kenarlı renkli şeritli kutular, dekoratif sahte grafik/metrik blokları ve emoji ikonlar kullanılmaz.
   - Monospace font yalnızca gerçek teknik akış zincirleri (`E-posta → AI Sınıflandırma → CRM`), kullanıcı adları ve teknik etiketler için kullanılır.
3. **Dürüst İçerik ve Gerçeklik İlkesi (`impeccable`):**
   - Önümüzdeki 4 haftada canlıya alınacak 3 proje için sahte müşteri verisi veya uydurma yüzde metrikleri yazılmaz; sprint takvimi, çözülen problem, planlanan sistem mimarisi ve hedeflenen çıktı şeffaf biçimde sunulur.
   - E-posta adresi (onayda iletilmezse) tek noktadan değiştirilebilir açık bir yer tutucu olarak işaretlenir; LinkedIn için kırık `#` bağlantısı yerine erişilebilir "Yakında eklenecek" bilgisi gösterilir.
4. **Erişilebilirlik ve Kontrast:** Gövde metni ≥ 4.5:1, büyük metin ve kontroller ≥ 3:1 WCAG AA kontrast; klavye ile tam gezilebilirlik, görünür odak halkası (`:focus-visible`), `prefers-reduced-motion` desteği ve "İçeriğe atla" bağlantısı.
5. **Doğrulama Kapısı (`AGENTS.md` Madde 5 & `superpowers`):** Her büyük adımdan sonra `npm run lint`, `npx tsc --noEmit`, `npm run build` çalıştırılır ve sayfa Chrome DevTools üzerinden gerçek tarayıcıda **masaüstü (`1440×900`)** ve **mobil (`390×844`)** boyutlarında görsel + konsol denetiminden geçirilir.

---

## 1. Seçilen Tasarım Yönü: "Editoryal Sistem Defteri"

Hedef kitle (işletme sahipleri, operasyon liderleri, teknik işe alımcılar ve girişimciler) bu portföyü çoğunlukla gündüz çalışma saatlerinde masaüstünde veya mobilde inceleyecektir. Görsel dünya, karanlık "developer template" klişesi yerine **sıcak arşiv kağıdı üzerine yüksek kontrastlı mürekkep tipografi ve mimari çizgi disiplini** üzerine kuruludur.

### Renk Paleti (OKLCH — Yüksek Kontrast, Sıcak Gündüz Zemini)

| Rol | Token | OKLCH | Yaklaşık Hex | Kullanım |
|---|---|---|---|---|
| Ana Zemin | `--color-paper` | `oklch(0.975 0.008 85)` | `#F7F5F0` | Sayfa ana arka planı (sıcak kırık beyaz) |
| İkincil Yüzey | `--color-linen` | `oklch(0.946 0.011 84)` | `#EFECE4` | Odak fişi, açık vaka detayı ve teknik akış şeridi |
| Ana Mürekkep | `--color-ink` | `oklch(0.205 0.012 60)` | `#1C1917` | Başlıklar, ana metin, birincil buton (~15.5:1 kontrast) |
| İkincil Mürekkep | `--color-ink-muted` | `oklch(0.455 0.014 60)` | `#5C5650` | Açıklamalar, alt metin, metadata (~6.7:1 kontrast) |
| İnce Çizgi | `--color-rule` | `oklch(0.865 0.012 80)` | `#DDD7CC` | Bölüm ve satır ayırıcı `1px` mimari çizgiler |
| Vurgu (Yanık Kiremit) | `--color-accent` | `oklch(0.515 0.145 34)` | `#B54122` | Aktif link alt çizgisi, odak halkası, etkileşimli vurgu (~5.3:1 kontrast) |
| Durum: Tasarım & Akış | `--color-status-active` | `oklch(0.44 0.085 155)` | `#245B43` | Hafta 1–2 etiketi (yumuşak adaçayı zemin üzerinde) |
| Durum: Prototip | `--color-status-proto` | `oklch(0.48 0.115 68)` | `#7A5010` | Hafta 2–3 etiketi (sıcak parşömen zemin üzerinde) |
| Durum: Laboratuvar | `--color-status-lab` | `oklch(0.44 0.095 245)` | `#2A5282` | Hafta 3–4 etiketi (açık arduvaz zemin üzerinde) |

- **Tarayıcı yüzeyi uyumu:** `::selection` (kiremit tonlu sıcak seçim), `caret-color`, ince özel scrollbar, `text-underline-offset: 4px`, `tabular-nums`.
- **Derinlik kuralı:** Çift yükseltme (hem `1px` kenarlık hem geniş gölge) kullanılmaz; yapısal ayrım temiz `1px` çizgiler ve yüzey tonu geçişleriyle kurulur.

### Tipografi Sistemi (`next/font/google`, `latin` + `latin-ext`)

- **Display / Başlıklar:** `Newsreader` (değişken optik boyutlu editoryal serif, normal + italik; ağırlık `400, 500, 600`).
  - H1: `clamp(2.35rem, 5vw, 4.1rem)`, `line-height: 1.07`, `letter-spacing: -0.025em`, `text-wrap: balance`.
  - Bölüm H2: `clamp(1.75rem, 3vw, 2.5rem)`, `line-height: 1.15`, `letter-spacing: -0.02em`, `text-wrap: balance`.
- **Gövde & Arayüz:** `IBM Plex Sans` (ağırlık `400, 500, 600`).
  - Gövde: `1rem`–`1.0625rem` (`16px`–`17px`), `line-height: 1.65`, okuma genişliği `max-w-[62ch]`, `text-wrap: pretty`.
- **Teknik Akış & Metadata:** `IBM Plex Mono` (ağırlık `400, 500`).
  - Yalnızca otomasyon akış zincirleri (`Webhook → LLM → CRM`), GitHub kullanıcı adı ve sprint takvim etiketleri için.

### Yerleşim ve Bölüm Mimarisi (Monotonluğu Kıran Editoryal Ritim)

Maksimum içerik genişliği `max-w-6xl` (`1152px`), kenar boşlukları mobilde `px-5`, masaüstünde `px-10`.

1. **Üst Gezinme (`Header`)**: Tek satır ince `1px` alt çizgili sabit başlık. Solda sade isim imzası (`Muhammet Duhan Fındıkcı`), sağda 4 net bağlantı (`Neler İnşa Ediyorum`, `Laboratuvar`, `Hakkımda`, `İletişim`). Mobilde taşmayan temiz menü aç/kapa düğmesi.
2. **Bölüm 1 — Hero (Asimetrik 12 Sütunlu Editoryal Üst Alan)**:
   - **Sol (8 sütun):** Doğrudan H1 değer önerisi → altında tam unvan (`Yönetim Bilişim Sistemleri Öğrencisi | AI İş Otomasyonu & Ürün Geliştirici`) → 2 cümlelik odak özeti → 2 net eylem butonu (`İletişime Geç` birincil koyu mürekkep + `GitHub` ikincil çizgili buton).
   - **Sağ (4 sütun):** `#EFECE4` zeminli sade "Çalışma Fişi" (Konum: İstanbul, Odak: n8n · AI Ajanlar · Web, Aktif Sprint: 4 Haftalık Laboratuvar, GitHub: `@mduhanfindikci`).
3. **Bölüm 2 — "Neler İnşa Ediyorum?" (Sol Yapışkan Başlık + Sağda 3 Yatay Çizgili Yetkinlik Bloğu)**:
   - Jenerik 3 kutu yan yana yerine 4/8 asimetrik kolon düzeni.
   - Solda bölüm başlığı ve kısa çerçeve; sağda birbirinden `1px` çizgiyle ayrılan 3 net yetkinlik bloğu (**İş Otomasyonu**, **AI Ajan Akışları**, **Web & Prototipleme**) ve her birinin altında sade araç kapsamı.
4. **Bölüm 3 — Seçilmiş Projeler / Laboratuvar (3 Geniş Vaka Dosyası + Satır İçi Açılır Vaka Detayı)**:
   - Modal kullanmadan, `impeccable` "progressive disclosure" ilkesine uygun etkileşimli vaka dosyaları:
     1. **Akıllı Gelen Kutusu & CRM Otomasyonu** (`Hafta 1–2 · Tasarım & Akış`)
     2. **Otomatik Teklif & Pazarlama Ajanı** (`Hafta 2–3 · Prototip`)
     3. **Kod Tabanlı Video & Web Deneyleri** (`Hafta 3–4 · Laboratuvar`)
   - Her proje bloğunda: Başlık, durum etiketi, kısa özet, tek satır monospace otomasyon akışı ve `Vaka Detayını İncele` ile akıcı şekilde genişleyen **Vaka Detayı Alanı** (Çözülen Problem, Sistem Mimarisi, Hedeflenen Çıktı, Araç Yığını ve canlıya alındığında eklenecek Demo/Repo yuvası). İlk proje varsayılan olarak açık gelir ki ziyaretçi vaka derinliğini tek bakışta görsün; tümü tıklama ve klavye ile açılıp kapanabilir.
   - **Tek imzalı hareket:** Vaka detayı satır içi açılışında üstel ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`) ile pürüzsüz `grid-template-rows` geçişi (`prefers-reduced-motion` uyumlu). Bölümlere rastgele scroll fade-up animasyonu eklenmez.
5. **Bölüm 4 — Hakkımda & YBS Yaklaşımı (7/5 Editoryal Metin + 3 Çalışma İlkesi)**:
   - Solda İstanbul'da YBS okumanın getirdiği **işletme + yazılım köprüsü** yaklaşımı (`62ch` ölçülü temiz paragraflar).
   - Sağda 3 kısa YBS mühendislik ilkesi (*Önce Süreç, Sonra Araç*, *İzlenebilir Otomasyon*, *Hızlı Ürünleştirme*).
6. **Bölüm 5 — İletişim & Alt Bilgi (`Footer`)**:
   - Üç temiz iletişim satırı:
     - **GitHub:** `github.com/mduhanfindikci` (yeni sekmede açılan güvenli link)
     - **E-posta:** Doğrudan `mailto:` linki + tek tıkla kopyalama butonu ve `aria-live="polite"` kopyalandı bildirimi
     - **LinkedIn:** `Yakında eklenecek` şeffaf durum satırı (`portfolio.ts` içine URL eklendiğinde otomatik aktif bağlantıya dönüşecek tasarım)
   - Alt bilgi: Minimal telif ve İstanbul imzası + yukarı dön bağlantısı.

---

## 2. Kurulacak Dosya Yapısı

```text
/Users/duhan/Dev/01-portfolio/
├── AGENTS.md                         # Mevcut proje kuralları (dokunulmaz)
├── PLAN.md                           # Bu mimari ve uygulama planı
├── next.config.ts                    # Next.js 16 TypeScript yapılandırması
├── postcss.config.mjs                # @tailwindcss/postcss v4 yapılandırması
├── tsconfig.json                     # strict TypeScript + @/* alias
├── package.json                      # Minimal bağımlılıklar ve scriptler
├── eslint.config.mjs                 # Next.js ESLint yapılandırması
└── src/
    ├── app/
    │   ├── globals.css               # @import "tailwindcss", @theme inline, OKLCH tokenler, tarayıcı yüzey stilleri
    │   ├── layout.tsx                # Newsreader + IBM Plex Sans + IBM Plex Mono, lang="tr", SEO Metadata
    │   └── page.tsx                  # Ana sayfa kompozisyonu (Server Component)
    ├── data/
    │   └── portfolio.ts              # Tüm tiplenmiş Türkçe içerik, 3 yetkinlik, 3 proje vakası, YBS ilkeleri, iletişim
    └── components/
        ├── icons.tsx                 # Minimal 1.5px stroke SVG ikonlar (harici ikon paketi yok)
        ├── site-header.tsx           # Masaüstü + erişilebilir mobil gezinme çubuğu (Client Component — yalnızca mobil menü state'i)
        ├── hero-section.tsx          # Asimetrik Hero + Çalışma Fişi
        ├── capabilities-section.tsx  # "Neler İnşa Ediyorum?" 3 yetkinlik bloğu
        ├── projects-section.tsx      # "Seçilmiş Projeler / Laboratuvar" kapsayıcı
        ├── project-case-card.tsx     # Durum etiketi + açılır Vaka Detayı bileşeni (Client Component)
        ├── about-section.tsx         # "Hakkımda & YBS Yaklaşımı"
        └── contact-section.tsx       # İletişim satırları + e-posta kopyalama (Client Component) + Footer
```

---

## İnceleme Odağı (Edge Cases & Risk Önleme)

Aşağıdaki 5 gerçek kullanım senaryosu uygulama ve Chrome DevTools doğrulaması sırasında özellikle test edilecektir:

1. **Türkçe karakter ve font yüklenmesi:** `Newsreader`, `IBM Plex Sans`, `IBM Plex Mono` fontlarında `ğ, ü, ş, ı, İ, ö, ç` harflerinin harmanlanmadan tek ailede ve keskin biçimde çizilmesi.
2. **Dar mobil ekranlarda (`390px`) yatay taşma olmaması:** Uzun Türkçe proje başlıkları, monospace otomasyon akış zincirleri ve e-posta adresinin `scrollWidth > clientWidth` taşması yaratmadan doğal sarmalanması.
3. **Klavye ve ekran okuyucu erişilebilirliği:** `Tab` sırasının görsel akışla eşleşmesi, "İçeriğe atla" linkinin çalışması, vaka detayı düğmelerinin `aria-expanded` / `aria-controls` nitelikleri ve e-posta kopyalama geri bildiriminin `aria-live="polite"` ile duyurulması.
4. **LinkedIn ve E-posta yer tutucu güvenliği:** LinkedIn bağlantısı henüz tanımlı değilken ölü `href="#"` veya 404 linki üretilmemesi; URL eklendiğinde tek alan güncellemesiyle otomatik tıklanabilir bağlantıya dönmesi.
5. **Vercel üretime hazır sıfır hata derlemesi:** `npm run lint`, `npx tsc --noEmit` ve `npm run build` komutlarının uyarısız ve `exit 0` ile tamamlanması; statik prerender doğrulanması.

---

## 3. Adım Adım Uygulama Planı

### Görev 1: Proje İskeleti, Tailwind CSS v4 ve Tasarım Belirteçleri
**Dosyalar:** `package.json`, `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`, `eslint.config.mjs`, `src/app/globals.css`, `src/app/layout.tsx`
- [ ] **Adım 1:** Mevcut klasörde (`AGENTS.md` ve `PLAN.md` korunarak) Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + ESLint kurulumunu gerçekleştir (`--src-dir`, `@/*` import alias).
- [ ] **Adım 2:** `src/app/layout.tsx` içinde `Newsreader`, `IBM_Plex_Sans` ve `IBM_Plex_Mono` fontlarını `latin` ve `latin-ext` alt kümeleriyle yapılandır, `lang="tr"` ve Türkçe SEO / Open Graph `metadata` nesnesini ekle.
- [ ] **Adım 3:** `src/app/globals.css` içinde `@import "tailwindcss";`, `@theme inline` font/renk eşlemeleri, OKLCH renk belirteçleri, `::selection`, odak halkası, `prefers-reduced-motion` ve tipografi yardımcı kurallarını tanımla.
- [ ] **Adım 4:** `npx tsc --noEmit && npm run build` çalıştırıp temel kurulumun temiz derlendiğini doğrula.

### Görev 2: Tiplenmiş İçerik Katmanı ve İkon Primitifleri
**Dosyalar:** `src/data/portfolio.ts`, `src/components/icons.tsx`
- [ ] **Adım 1:** `PortfolioData`, `CapabilityItem`, `ProjectCase` (durum türü, sprint haftası, akış adımları, problem, mimari, beklenen çıktı, araçlar, opsiyonel repo/demo URL) ve `ContactLinks` TypeScript arayüzlerini tanımla.
- [ ] **Adım 2:** Muhammet Duhan Fındıkcı için tüm Türkçe içerikleri (Hero konumlandırma, 3 yetkinlik bloğu, 4 haftalık sprintteki 3 proje ve vaka detayları, YBS yaklaşımı ve ilkeler, iletişim bilgileri) dürüst ve net bir üslupla `src/data/portfolio.ts` içine yaz.
- [ ] **Adım 3:** `src/components/icons.tsx` içinde yalnızca gerekli minimal SVG ikonları (dış bağlantı oku, GitHub, e-posta, kopyala/onay, açılır ok, mobil menü) tutarlı `1.5px` stroke ile oluştur.
- [ ] **Adım 4:** `npx tsc --noEmit` ile tip doğruluğunu kontrol et.

### Görev 3: Üst Gezinme, Hero ve "Neler İnşa Ediyorum?" Bölümleri
**Dosyalar:** `src/components/site-header.tsx`, `src/components/hero-section.tsx`, `src/components/capabilities-section.tsx`, `src/app/page.tsx`
- [ ] **Adım 1:** Erişilebilir "İçeriğe atla" bağlantısı ve sade masaüstü/mobil gezinme barını (`site-header.tsx`) geliştir.
- [ ] **Adım 2:** Asimetrik 12 sütunlu Hero (`hero-section.tsx`) ve sağdaki editoryal "Çalışma Fişi" bloğunu oluştur; GitHub (`https://github.com/mduhanfindikci`) ve İletişim CTA'larını bağla.
- [ ] **Adım 3:** 4/8 split düzenli "Neler İnşa Ediyorum?" bölümünü (`capabilities-section.tsx`) 3 çizgili yetkinlik bloğu ile oluştur.
- [ ] **Adım 4:** İlk 2 bölümü `src/app/page.tsx` içinde birleştir, geliştirme sunucusunu başlat ve **Chrome DevTools** ile masaüstü (`1440×900`) + mobil (`390×844`) ilk görünümü, fontları ve boşluk ritmini doğrula.

### Görev 4: Seçilmiş Projeler / Laboratuvar, Hakkımda & YBS ve İletişim Bölümleri
**Dosyalar:** `src/components/project-case-card.tsx`, `src/components/projects-section.tsx`, `src/components/about-section.tsx`, `src/components/contact-section.tsx`, `src/app/page.tsx`
- [ ] **Adım 1:** Durum etiketi, monospace akış hattı ve pürüzsüz açılır **Vaka Detayı Alanı** (Problem, Sistem Mimarisi, Hedeflenen Çıktı, Araçlar) içeren `project-case-card.tsx` ve `projects-section.tsx` bileşenlerini yaz.
- [ ] **Adım 2:** İşletme + yazılım köprüsünü vurgulayan `about-section.tsx` (7/5 metin + 3 YBS ilkesi) bileşenini yaz.
- [ ] **Adım 3:** GitHub, kopyalanabilir E-posta (`aria-live` geri bildirimli) ve şeffaf "Yakında eklenecek" LinkedIn satırını içeren `contact-section.tsx` ile minimal Footer'ı yaz.
- [ ] **Adım 4:** Tüm 5 bölümü `src/app/page.tsx` üzerinde birleştir.

### Görev 5: Tam Tarayıcı Denetimi, Üretim Derlemesi ve Final Cilalama
**Dosyalar:** Gerekli ince ayarlar (yalnızca denetim bulgularına dayalı)
- [ ] **Adım 1:** **Chrome DevTools** üzerinden canlı sayfayı masaüstü (`1440×900`) ve mobil (`390×844`) görünümlerinde incele:
  - Sıfır konsol ve ağ hatası
  - Türkçe karakterlerin doğru fontta render olması
  - Sıfır yatay taşma (`document.documentElement.scrollWidth <= window.innerWidth`)
  - Vaka detayı aç/kapa etkileşimi, e-posta kopyalama geri bildirimi ve mobil menü testi
  - Kontrast, okuma ölçüsü (`ch`) ve görsel hiyerarşi (squint testi)
- [ ] **Adım 2:** Tespit edilen görsel veya etkileşimsel pürüzleri tek seferde düzelt ve yeniden doğrula.
- [ ] **Adım 3:** Temiz üretim doğrulamasını çalıştır:
  - `npm run lint` (0 hata)
  - `npx tsc --noEmit` (0 hata)
  - `npm run build` (`exit 0`, statik üretim hazır)
- [ ] **Adım 4:** Kanıtlarla birlikte son özeti paylaş ve Vercel dağıtımına hazır olduğunu teyit et.
