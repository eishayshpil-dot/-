import type { Metadata, Viewport } from "next";
import "@fontsource-variable/heebo";
import "@fontsource/frank-ruhl-libre/400.css";
import "@fontsource/frank-ruhl-libre/700.css";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/layout/sw-register";

export const metadata: Metadata = {
  title: { default: "פתיח — פאנל קוראים לפתיחי ספרים", template: "%s · פתיח" },
  description: "מעלים את הפתיח, קבוצה של קוראים אמיתיים קוראת, ואתם מקבלים דוח: מי היה ממשיך, איפה איבדו עניין ומה הרגישו.",
  manifest: "/manifest.webmanifest",
  applicationName: "פתיח",
  appleWebApp: { capable: true, title: "פתיח", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#fbf7f0",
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
