import type { Metadata, Viewport } from "next";
import { Archivo, Manrope, Space_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const archivo = Archivo({ subsets: ["latin"], weight: ["600", "700", "800", "900"], variable: "--font-archivo", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-manrope", display: "swap" });
const spaceMono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono", display: "swap" });

/** Set to "training" on the practice copy (fake data): every page and email says so. */
const TRAINING = process.env.NEXT_PUBLIC_ENVIRONMENT === "training";

export const metadata: Metadata = {
  title: TRAINING ? { default: "TRAINING · Wii Event — Admin", template: "TRAINING · %s · Wii Event Admin" } : { default: "Wii Event — Admin", template: "%s · Wii Event Admin" },
  description: "Wii Event operations platform: rental, event production, inventory, CRM and finance.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0B0B0D", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${archivo.variable} ${manrope.variable} ${spaceMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen bg-page text-body antialiased">
        {TRAINING ? (
          <div role="note" className="sticky top-0 z-[60] bg-[#F5B400] px-4 py-1.5 text-center text-xs font-bold uppercase tracking-[0.12em] text-[#0B0B0D]">
            Training copy · practice data only · nothing here is real
          </div>
        ) : null}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
