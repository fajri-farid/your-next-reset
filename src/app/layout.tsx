import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SITE_CONFIG, getPublicSiteOrigin } from "@/config/site";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteTitle = `${SITE_CONFIG.name} — AI Quota Reset Tracker`;
const metadataBase = getPublicSiteOrigin() ?? undefined;

export const metadata: Metadata = {
  // Next.js can resolve the image URLs from the deployment when the site URL is absent.
  metadataBase,
  title: {
    default: siteTitle,
    template: `%s · ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.shortDescription,
  alternates: metadataBase ? { canonical: "./" } : undefined,
  openGraph: {
    type: "website",
    siteName: SITE_CONFIG.name,
    title: siteTitle,
    description: SITE_CONFIG.shortDescription,
    url: metadataBase ? "./" : undefined,
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: SITE_CONFIG.shortDescription,
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  viewportFit: "cover",
};

const COLOR_SCHEME_INIT_SCRIPT =
  'try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){var m=document.querySelector(\'meta[name="color-scheme"]\');if(m)m.setAttribute("content",s);}}catch(e){}';

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang={SITE_CONFIG.defaultLocale}
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script>{COLOR_SCHEME_INIT_SCRIPT}</script>
      </head>
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegistrar />
        <ToastProvider>{children}</ToastProvider>
        {process.env.VERCEL === "1" && <Analytics />}
      </body>
    </html>
  );
}
