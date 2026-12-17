import type { Metadata, Viewport } from "next";
import { Cairo, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { dirOf } from "@/i18n/config";
import { getDict, getLocale } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const sans = Plus_Jakarta_Sans({ variable: "--font-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Cairo carries all Arabic text, from body copy to headlines.
const arabic = Cairo({ variable: "--font-arabic", subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700", "800", "900"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Checked Out — Checked pre-owned fashion in Egypt", template: "%s · Checked Out" },
  description:
    "Buy and sell pre-owned clothing, sneakers, bags and luxury pieces. Every item is checked by our team, graded, measured to the millimetre and photographed, with your money back if it isn't as described.",
  openGraph: { type: "website", siteName: "Checked Out", locale: "en_EG" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0f14" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, t] = await Promise.all([getLocale(), getDict()]);
  return (
    <html lang={locale} dir={dirOf(locale)} className={`${sans.variable} ${mono.variable} ${arabic.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2">
          {t.common.skipToContent}
        </a>
        <I18nProvider locale={locale} dict={t}>{children}</I18nProvider>
        <Toaster position="top-center" richColors dir={dirOf(locale)} />
      </body>
    </html>
  );
}
