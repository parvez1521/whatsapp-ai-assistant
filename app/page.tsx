import type { Metadata } from "next";

import { MarketingSite } from "@/components/landing/marketing-site";

export const metadata: Metadata = {
  title: "A calmer way to handle every enquiry",
  description:
    "Answer WhatsApp enquiries with business-aware AI, capture leads and booking requests, and bring your team into the conversation when it matters.",
  ...(process.env.APP_BASE_URL && !["localhost", "127.0.0.1"].includes(new URL(process.env.APP_BASE_URL).hostname)
    ? { alternates: { canonical: "/" } }
    : {}),
  openGraph: {
    title: "WhatsApp AI Receptionist",
    description:
      "A business-aware WhatsApp assistant for customer questions, leads, bookings, and human follow-up.",
    type: "website",
    siteName: "WhatsApp AI Receptionist",
  },
  twitter: {
    card: "summary",
    title: "WhatsApp AI Receptionist",
    description:
      "Answer WhatsApp enquiries, capture leads, and keep your team in control.",
  },
};

export default function Home() {
  return <MarketingSite />;
}
