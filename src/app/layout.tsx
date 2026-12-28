import type { Metadata } from "next";
import Script from "next/script";
import { ClerkProvider } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/auth-config";
import { Bricolage_Grotesque, Geist, JetBrains_Mono } from "next/font/google";
import { AuthEnabledProvider } from "@/components/AuthFlag";
import { TooltipProvider } from "@/components/ui/tooltip";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pakistan B2C Buyer Radar",
  description:
    "Discover real-time B2C buyer-intent posts across Pakistan with AI scoring and instant alerts",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const app = (
    <html
      lang="en"
      className={`${geistSans.variable} ${jetbrainsMono.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <head>
        <Script id="theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        {process.env.NODE_ENV === "development" && (
          <Script
            src="//unpkg.com/react-grab/dist/index.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
          />
        )}
      </head>
      <body className="min-h-[100dvh] bg-background font-sans text-foreground antialiased">
        <AuthEnabledProvider enabled={isClerkConfigured()}>
          <TooltipProvider>{children}</TooltipProvider>
        </AuthEnabledProvider>
      </body>
    </html>
  );

  return isClerkConfigured() ? <ClerkProvider>{app}</ClerkProvider> : app;
}
