import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const title = "Portfolio Local Manager — Universal Local AI Agent Studio";
const description =
  "Run local AI agents in parallel across Plan, Think, Create, Verify, and Voice lanes. Built for macOS & 100 professions across 10 sectors, with live Flow Map routing, real-time voice synthesis, and a bi-directional Master Output bus.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#0C0E12",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="bg-canvas font-sans text-ink-primary antialiased selection:bg-[#E5A93C]/25 selection:text-ink-primary">
        {children}
      </body>
    </html>
  );
}
