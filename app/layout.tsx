import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Script from "next/script";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { GoatCounterPageviews } from "@/components/GoatCounter";
import { ActiveRoleProvider } from "@/components/ActiveRoleProvider";
import { I18nProvider } from "@/components/I18nProvider";
import { RoleSwitchToast } from "@/components/RoleSwitcherNav";
import BottomTabs from "@/components/BottomTabs";
import { SiteFooter } from "@/components/SiteChrome";
import { SiteHeader } from "@/components/SiteNav";
import { GOATCOUNTER_ENDPOINT, GOATCOUNTER_SCRIPT_SRC } from "@/lib/goatcounter";
import { chromeCandidates } from "@/lib/chrome";
import { getSiteData } from "@/lib/data";
import { SITE_NAME, fmtUpdated, todayKey } from "@/lib/tournament";
import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const cond = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-cond" });

const DESCRIPTION =
  "Daftar jadwal turnamen tenis meja (ping pong) di Indonesia: tanggal, kota, kategori, biaya, dan kontak panitia.";

const TITLE = "PingpoX · Jadwal Turnamen Tenis Meja Indonesia";

export const metadata: Metadata = {
  metadataBase: new URL("https://pingpox.com"),
  title: { default: TITLE, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  openGraph: { type: "website", locale: "id_ID", siteName: SITE_NAME, title: TITLE, description: DESCRIPTION, url: "/" },
};

export const viewport: Viewport = { themeColor: "#0b0c10", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const data = getSiteData();
  const updated = { id: fmtUpdated(data.updatedAt, "id"), en: fmtUpdated(data.updatedAt, "en") };
  const buildDay = todayKey("Asia/Jakarta");
  const events = chromeCandidates(data.tournaments);
  return (
    <html lang="id" className={`${body.variable} ${cond.variable}`}>
      <body>
        <I18nProvider>
          <ActiveRoleProvider>
            <SiteHeader />
            {children}
            <SiteFooter updated={updated} events={events} buildDay={buildDay} />
            <BottomTabs />
            <RoleSwitchToast />
          </ActiveRoleProvider>
        </I18nProvider>
        <SpeedInsights />
        <Analytics />
        <Script
          src={GOATCOUNTER_SCRIPT_SRC}
          strategy="afterInteractive"
          data-goatcounter={GOATCOUNTER_ENDPOINT}
          data-goatcounter-settings='{"no_onload":true}'
        />
        <GoatCounterPageviews />
      </body>
    </html>
  );
}
