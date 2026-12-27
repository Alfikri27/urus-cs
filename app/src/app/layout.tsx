import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Urus CS — Asisten CS Multi-WhatsApp & AI Gemini",
  description:
    "Platform Customer Service Multi-WhatsApp dengan Template 0 Kredit, AI Gemini, Eskalasi WA Owner, dan Belajar FAQ Otomatis.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Urus CS",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#6D4C41",
  width: "device-width",
  initialScale: 1,
  // Keyboard Android memperkecil halaman, bukan menutupinya.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-cream-50 text-cocoa-800 antialiased">
        {children}
      </body>
    </html>
  );
}
