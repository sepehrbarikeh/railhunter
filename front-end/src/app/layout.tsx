import "./globals.css";
import localFont from "next/font/local";
import type { Metadata, Viewport } from "next";
import { Providers } from "@/shared/providers/Providers";

// Vazirmatn (variable, weights 100–900) is bundled locally — no request to Google Fonts at build or run time.
const vazir = localFont({ src: "./fonts/Vazirmatn.woff2", variable: "--font-vazir", weight: "100 900", display: "swap" });

export const metadata: Metadata = { title: "ریل‌هانتر", description: "پایش و رزرو هوشمند بلیت قطار" };
export const viewport: Viewport = { themeColor: "#f4f9fa" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazir.variable}>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
