import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { resolveEffectivePalette } from "@/lib/security/wcag";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { MotionSmoothProvider } from "@/components/motion/MotionSmoothProvider";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF6EE" },
    { media: "(prefers-color-scheme: dark)", color: "#16110D" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  try {
    const bundle = await getPublicSiteBundle();
    const meta = bundle.settings.eventMeta;
    const baseUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
    return {
      metadataBase: baseUrl,
      title: {
        default: `${meta.event_name} | Festival Teater Kelas 11`,
        template: `%s | ${meta.event_name}`,
      },
      description: meta.tagline,
      icons: meta.logo_url ? { icon: meta.logo_url } : undefined,
      openGraph: {
        title: meta.event_name,
        description: meta.tagline,
        images: meta.og_image_url ? [meta.og_image_url] : undefined,
      },
    };
  } catch {
    return {
      title: "Pena Basanta | Festival Teater Kelas 11",
      description: "Etalase 5 pementasan teater kelas 11 dan pemesanan tiket Pena Basanta.",
    };
  }
}

function getDisplayFontSpec(pair: string): { cssStack: string; preloadHref: string } {
  switch (pair) {
    case "cormorant_jakarta":
      return {
        cssStack: '"Cormorant Garamond", Georgia, "Times New Roman", serif',
        preloadHref: "/fonts/cormorant-garamond-1.woff2",
      };
    case "fraunces_jakarta":
      return {
        cssStack: '"Fraunces", Georgia, "Times New Roman", serif',
        preloadHref: "/fonts/fraunces-1.woff2",
      };
    default:
      return {
        cssStack: '"Playfair Display", Georgia, "Times New Roman", serif',
        preloadHref: "/fonts/playfair-display-1.woff2",
      };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const bundle = await getPublicSiteBundle();
  const { themeMode, themeTokens } = bundle.settings;
  const palette = resolveEffectivePalette(themeTokens);
  const displayFont = getDisplayFontSpec(themeTokens.font_pair);

  const dynamicThemeCss = `
:root {
  --pb-bg: ${palette.light.bg};
  --pb-surface: ${palette.light.surface};
  --pb-text: ${palette.light.text};
  --pb-muted: ${palette.light.muted};
  --pb-accent: ${palette.light.accent};
  --pb-cta-bg: ${palette.light.ctaBg};
  --pb-cta-text: ${palette.light.ctaText};
  --pb-border: ${palette.light.border};
  --font-display: ${displayFont.cssStack};
  --font-body: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
}
html[data-theme="dark"] {
  --pb-bg: ${palette.dark.bg};
  --pb-surface: ${palette.dark.surface};
  --pb-text: ${palette.dark.text};
  --pb-muted: ${palette.dark.muted};
  --pb-accent: ${palette.dark.accent};
  --pb-cta-bg: ${palette.dark.ctaBg};
  --pb-cta-text: ${palette.dark.ctaText};
  --pb-border: ${palette.dark.border};
}`;

  const defaultThemeAttr = themeMode === "DARK" ? "dark" : "light";
  const defaultThemeColor = defaultThemeAttr === "dark" ? palette.dark.bg : palette.light.bg;
  const noFlickerScript =
    themeMode === "USER_TOGGLE"
      ? `(function(){try{var t=localStorage.getItem('penbas_theme_v1');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"][data-pb-theme]');if(m){m.setAttribute('content',t==='dark'?'${palette.dark.bg}':'${palette.light.bg}');}}}catch(e){}})();`
      : "";

  return (
    <html
      lang="id"
      data-theme={defaultThemeAttr}
      suppressHydrationWarning
    >
      <head>
        <meta name="theme-color" content={defaultThemeColor} data-pb-theme="true" />
        <link
          rel="preload"
          href="/fonts/plus-jakarta-sans-1.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href={displayFont.preloadHref}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <style id="penbas-theme-vars">{dynamicThemeCss}</style>
        {noFlickerScript ? (
          <script dangerouslySetInnerHTML={{ __html: noFlickerScript }} />
        ) : null}
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        <ThemeProvider themeMode={themeMode}>
          <MotionSmoothProvider>{children}</MotionSmoothProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
