# PORTFOLIO LOCAL MANAGER v2 — Native Rust Core + Calm Chat & Vibecoder Studio (Mimari & Strateji Planı)

> **Durum:** Onay Bekliyor — Dil/mimari seçimi onaylanmadan v2 native kodlamaya geçilmeyecektir (`AGENTS.md` Kural 1).
> **v1 Durumu:** Electron + Next.js Apple Silicon `.dmg` (`v1.0.0`) GitHub Releases üzerinde yayınlandı (`mduhanfindikci/portfolio`).
> **v2 Hedefi:** Web/Electron katmanını geride bırakıp **Rust çekirdekli**, **~8–14 MB `.dmg`** boyutunda, `< 100 ms` açılan, arka planda çoklu ajanlarla sessizce düşünen/planlayan, ön planda ise **sakin bir sohbet + optimize Vibecoder** deneyimi sunan gerçek native macOS uygulaması.

---

## 1. Dil ve Native Mimari Analizi (Mac Apple Silicon — `rustc 1.100.1` & `Swift 6.3.3` Kurulu)

Mevcut makinede hem **`rustc 1.100.1` (`cargo`)** hem **`Apple Swift 6.3.3`** hazır durumda. Web/Electron (`190 MB .dmg`, `~280 MB RAM`) yerine 4 native mimariyi kıyasladık:

| Mimari Seçenek | `.dmg` Boyutu | Boşta RAM | Açılış | Güçlü Yönü | Zayıf Yönü |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Rust Çekirdek (`plm-core`) + Tauri v2 (`WKWebView`)** *(ÖNERİLEN)* | **~7–12 MB** | **~45–70 MB** | **< 150 ms** | Tüm orkestrasyon, Ollama streaming, PTY/CLI süreçleri, git checkpoint ve SQLite hafıza **saf Rust (`tokio`)** ile çalışır. Node.js ve Chromium **yoktur** (macOS'un kendi `WKWebView`'ini kullanır). Vibecoder canlı önizleme, zengin kod diff ve markdown mükemmel çalışır; `CommandLineTools` ile hemen `.dmg` çıkarır; ileride Windows/Linux'a da derlenir. | Tam Apple SwiftUI bileşenleri yerine yerleşik `WKWebView` katmanı kullanır. |
| **2. Rust Çekirdek (`plm-core`) + Native SwiftUI (FFI)** | **~8–14 MB** | **~35–55 MB** | **< 90 ms** | %100 Apple-native `SF Pro` / `Vibrancy` / `AVSpeechSynthesizer` hissiyatı + arkada saf Rust motoru. | Sadece macOS; tam AppKit/SwiftUI kod editörü ve canlı web önizlemesi yazmak daha uzun sürer (tam Xcode.app önerilir). |
| **3. Saf Rust + GPUI / Iced / Slint** | **~10–18 MB** | **~30–50 MB** | **< 60 ms** | Metal GPU üzerinde 120fps, tek dil (100% Rust). | Zengin Türkçe metin seçimi, Markdown, diff, canlı Vibecoder önizleme ve erişilebilirlik üretimi 4–5× yavaşlatır. |
| **4. Saf Swift 6 + SwiftUI** | **~6–10 MB** | **~30–50 MB** | **< 70 ms** | En doğal macOS uygulaması, tek dil. | Motor yalnızca macOS'a kilitlenir, Rust'ın yüksek performanslı sistem/AI ekosisteminden yararlanamaz. |

### Mimari Karar: **Modüler Rust Çekirdek (`crates/plm-core`) + Tauri v2 Native Kabuk**
- **190 MB Electron -> ~8 MB Native `.dmg`** (%95 küçülme, sıfır Node.js, sıfır Chromium).
- Çekirdek motor (`crates/plm-core`) arayüzden tamamen bağımsız saf Rust kütüphanesi olarak yazıldığı için ileride istenirse **SwiftUI** veya **CLI** arayüzü de aynı Rust motoruna tek katmanda bağlanabilir.

---

## 2. Ürün Stratejimiz ve Farkımız ("Sakin Ön Yüz, Çılgın Arka Plan")

Piyasadaki araçlar iki uçta sıkışmıştır: ya tek modelle düz sohbet kutusudur (ChatGPT / Ollama UI) ya da normal kullanıcıyı korkutan karmaşık 10 panelli mühendislik kokpitidir. **Bizim farkımız:**

### 2.1 Ana Ekran = Sakin Sohbet & Üretim Kanvası
- Uygulama açıldığında kullanıcıyı **temiz, sakin, tek odak noktalı bir sohbet ekranı** karşılar.
- Kullanıcı yazılımcı, doktor, avukat, oyun geliştirici veya içerik üreticisi olsun; yalnızca istediğini doğal dilde yazar (veya sesli söyler).

### 2.2 Arka Planda Görünmez Ama Şeffaf "Çoklu-Ajan Beyni" (`Background Swarm Brain`)
- Mesaj gönderildiği anda **Rust `tokio` motoru** arka planda sessizce devreye girer:
  - **Akıllı Yönlendirici (Adaptive Router):** Basit soruysa tek yerel model `< 1 sn`'de doğrudan yanıtlar; büyük/karmaşık bir istekse arka planda paralel mikro-ajanları uyandırır:
    1. `Planner` -> Kapsam, dosya/adım haritası çıkarır.
    2. `Critic (Think)` -> Kör noktaları, hataları, güvenlik/mantık risklerini sessizce yakalar.
    3. `Builder / Vibecoder` -> Kodu, belgeyi, senaryoyu veya tasarımı üretir.
    4. `Verifier` -> Test/tutarlılık kapısından geçirir.
    5. `Voice` *(isteğe bağlı)* -> İş bittiğinde 1 cümlelik sesli özet verir.
- **Sohbet İçinde Tek Satırlık Canlı Beyin Şeridi:**
  `● Planlandı · 1 kritik hata yakalandı · Kod yazıldı (+34/-6) · Test geçti  [Beyni İncele ⌘E]`
  - Günlük kullanıcı temiz sonuca ve canlı önizlemeye bakar.
  - Merak eden veya kontrol isteyen kullanıcı **`[Beyni İncele ⌘E]`** tuşuna bastığında sağdan **Arka Plan Düşünme/Planlama/Akış Çekmecesi** kayarak açılır; tüm ajanların canlı düşünceleri, birbirine pasladıkları çıktılar (`Flow Map`) ve dosya diff'leri şeffaf biçimde görünür!

### 2.3 Optimize Vibecoder Modu ("Sıfır Korku, Maksimum Hız")
- **Tek Tıkla Vibecoder Kanvası:** Sohbetin yanında isteğe bağlı açılan **Canlı Önizleme + Dosya Değişiklikleri + Tek Tıkla Geri Al (Checkpoint)** paneli.
- **Otomatik Güvenlik Kalkanı (`Git Checkpoint Shield`):** Herhangi bir ajan projede tek bir satır değiştirmeden önce Rust çekirdeği anlık checkpoint alır. Beğenmezsen **tek tuşla (`⌘Z Checkpoint`)** milisaniyeler içinde eski haline döner.
- **Apple Silicon Unified Memory Optimizasyonu (Akıllı Model Eşleme):**
  - Hızlı planlama -> Hafif/hızlı yerel model (örn. `Ollama qwen3.5:9b`)
  - Derin eleştiri & muhakeme -> Güçlü analiz modeli (örn. `gemma4:12b` / `deepseek-r1`)
  - Kodlama -> `OpenCode` / `Claude` / `Codex` / yerel coder model
  - Rust bellek yöneticisi aynı anda gereksiz model yükleyip RAM'i şişirmez; sırayı ve paralelliği Mac'in RAM bütçesine göre dinamik dengeler!

### 2.4 100 Meslek + Çift Dil (`EN / TR`) + Yerel Hafıza
- Tüm 10 sektör × 100 meslek ve 13 Stüdyo Reçetesi (Oyun Stüdyosu dahil) sohbetin üstündeki sade **"Mod / Meslek Seç"** menüsünde yaşar; seçildiğinde hem sohbet tonu hem arka plan ajan ekibi hem de sağdaki çıktı/önizleme kanvası o mesleğe dönüşür.
- **Yerel SQLite Hafıza:** Tüm sohbet geçmişi, proje kararları ve öğrenilen tercihler yalnızca kullanıcının Mac'inde (`~/Library/Application Support/PortfolioLocalManager/brain.db`) saklanır; sıfır bulut, tam gizlilik.

---

## 3. Planlanan v2 Rust + Tauri v2 Proje Mimarisi

```text
portfolio-local-manager/
├── crates/
│   └── plm-core/                   # 100% Saf Rust Ajan Motoru (UI'dan bağımsız)
│       ├── Cargo.toml              # tokio, reqwest (streaming), serde, rusqlite, portable-pty
│       └── src/
│           ├── lib.rs
│           ├── discovery.rs        # Mac CLI (opencode/claude/codex/gemini) & Ollama tarama
│           ├── router.rs           # Fast-path vs Background Swarm akıllı karmaşıklık yönlendirici
│           ├── orchestrator.rs     # Paralel/Pipeline/Relay tokio görev yöneticisi + hop kesici
│           ├── ollama.rs           # Gerçek token-by-token Ollama HTTP streaming istemcisi
│           ├── pty_runner.rs       # Yerel CLI ajanları için güvenli süreç/PTY yöneticisi
│           ├── checkpoint.rs       # Vibecoder otomatik git snapshot & anlık rollback motoru
│           ├── memory.rs           # Yerel SQLite sohbet & proje hafızası
│           └── voice.rs            # Native macOS `say` / AVSpeech ses kuyruğu köprüsü
├── src-tauri/                      # Tauri v2 Native macOS Kabuğu (~8 MB .dmg)
│   ├── Cargo.toml
│   ├── tauri.conf.json             # macOS hiddenInset titlebar, icon.icns, arm64 .dmg hedefi
│   └── src/main.rs                 # IPC komutları + canlı event akışı (emit)
└── ui/                             # Hafif, 120Hz sakin Sohbet + Vibecoder + Beyin Çekmecesi (EN/TR)
    ├── ChatCanvas                  # Ana odak: temiz sohbet + satır içi Canlı Beyin Şeridi
    ├── BrainDrawer (⌘E)            # İsteğe bağlı açılan arka plan Plan / Think / Flow Map / Log
    ├── VibecoderPane               # Canlı önizleme, dosya ağacı, unified diff, 1-tık Rollback
    └── StudioPicker (G)            # 100 Meslek & 13 Stüdyo seçici + EN/TR dil anahtarı
```

---

## 4. Uygulama Fazları (Onay Sonrası)

1. **Faz 1 — `crates/plm-core` (Rust Motoru):** `Ollama` (`qwen3.5:9b`, `gemma4:12b`) gerçek streaming, `OpenCode` / CLI süreç yöneticisi, akıllı yönlendirici (`Fast Path` vs `Background Swarm`), SQLite hafıza ve git checkpoint kalkanı.
2. **Faz 2 — `src-tauri` Native macOS Kabuğu:** Tauri v2 kurulumu, native macOS pencere/menü, Rust -> UI gerçek zamanlı olay akışı (`brain:step`, `chat:delta`, `diff:ready`, `voice:speak`).
3. **Faz 3 — Sakin Sohbet + Optimize Vibecoder + Açılır Beyin Çekmecesi (`EN / TR`):** Ana ekranda sıfır kalabalık sohbet, arka planda çalışan ajanları tek tıkla gösteren `Inspect Brain (⌘E)` çekmecesi ve canlı önizlemeli Vibecoder paneli.
4. **Faz 4 — Native `.dmg` (~8 MB) Üretimi & GitHub Release (`v2.0.0`):** Apple Silicon `.dmg` derlemesi, gerçek Ollama modelleriyle uçtan uca yerel test ve GitHub Releases yayını.

---

## 5. Onay Sorusu

1. Önerilen **Rust Çekirdek (`crates/plm-core`) + Tauri v2 (`~8 MB native .dmg`)** mimarisini onaylıyor musun, yoksa saf **SwiftUI + Rust FFI** yolunu mu tercih edersin?
2. v2 kodunu bu aynı repoda (`mduhanfindikci/portfolio`) v1'in üzerine yeni nesil (`v2`) olarak mı kuralım, yoksa ayrı bir dalda (`v2-rust`) mı geliştirelim?
