import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  display: "swap",
});

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  display: "swap",
});

const title =
  "Muhammet Duhan Fındıkcı — AI İş Otomasyonu & Ürün Geliştirici";
const description =
  "İstanbul'da Yönetim Bilişim Sistemleri okuyan Muhammet Duhan Fındıkcı; n8n ile iş süreçleri otomasyonu, AI ajan sistemleri ve modern web arayüzleri geliştiriyor.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, locale: "tr_TR", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#F7F5F0",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="tr"
      className={`${newsreader.variable} ${plexSans.variable} ${plexMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
