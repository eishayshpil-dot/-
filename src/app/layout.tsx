import type { Metadata, Viewport } from "next";
import "@fontsource/suez-one/400.css";
import "@fontsource/ibm-plex-sans-hebrew/400.css";
import "@fontsource/ibm-plex-sans-hebrew/500.css";
import "@fontsource/ibm-plex-sans-hebrew/600.css";
import "@fontsource/frank-ruhl-libre/hebrew-400.css";
import "@fontsource/frank-ruhl-libre/hebrew-500.css";
import "@fontsource/frank-ruhl-libre/latin-400.css";
import "@fontsource/suez-one/hebrew-400.css";
import "@fontsource/ibm-plex-sans-hebrew/hebrew-400.css";
import "@fontsource/ibm-plex-sans-hebrew/hebrew-600.css";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/layout/sw-register";

export const metadata: Metadata = {
  title: { default: "פתיח — פאנל קוראים לפתיחי ספרים", template: "%s | פתיח" },
  description: "מעלים את הפתיח, קבוצה של קוראים אמיתיים קוראת, ואתם מקבלים דוח: מי היה ממשיך, איפה איבדו עניין ומה הרגישו.",
  manifest: "/manifest.webmanifest",
  applicationName: "פתיח",
  appleWebApp: { capable: true, title: "פתיח", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#f3f5f2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body className="antialiased">
        <a href="#main" className="skip-link">
          דילוג לתוכן הראשי
        </a>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
