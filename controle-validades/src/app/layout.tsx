import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#1d4b37",
};

export const metadata: Metadata = {
  title: "Artos Validades - Gestão Inteligente",
  description: "Sistema de controle de validades e prevenção de perdas",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon-artos.png?v=4", sizes: "64x64", type: "image/png" },
      { url: "/icon-192x192.png?v=4", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png?v=4", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/icon-192x192.png?v=4"],
    apple: [
      { url: "/apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Artos",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
