import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SITE_CONFIG } from "@/config/site";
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
const publicSiteUrl = URL.parse(process.env.NEXT_PUBLIC_SITE_URL ?? "");
const metadataBase =
  publicSiteUrl?.protocol === "https:" &&
  !publicSiteUrl.hostname.endsWith(".example.com")
    ? new URL(publicSiteUrl.origin)
    : undefined;

export const metadata: Metadata = {
  // Next.js can resolve the image URLs from the deployment when the site URL is absent.
  metadataBase,
  title: {
    default: siteTitle,
    template: `%s · ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.shortDescription,
  openGraph: {
    type: "website",
    siteName: SITE_CONFIG.name,
    title: siteTitle,
    description: SITE_CONFIG.shortDescription,
    url: metadataBase ? "./" : undefined,
  },
  twitter: { card: "summary_large_image" },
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
        <ToastProvider>{children}</ToastProvider>
        <Analytics />
      </body>
    </html>
  );
}
