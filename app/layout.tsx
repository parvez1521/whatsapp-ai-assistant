import type { Metadata } from "next";
import localFont from "next/font/local";

import { Providers } from "@/components/providers";
import "./globals.css";

const manrope = localFont({
  src: "./fonts/manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
});

const ibmPlexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-regular-latin.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-medium-latin.woff2", weight: "500" },
  ],
  variable: "--font-ibm-plex-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL ?? "http://localhost:3000"),
  title: {
    default: "WhatsApp AI Receptionist",
    template: "%s | WhatsApp AI Receptionist",
  },
  description:
    "A multi-tenant SaaS for local businesses to automate WhatsApp FAQs, lead capture, and booking requests.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${manrope.variable} ${ibmPlexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
