import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CircleDollarSign } from "lucide-react";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Current billing status for WhatsApp AI Receptionist.",
};

export default function PricingPage() {
  return (
    <main className="legal-page pricing-page">
      <Link className="legal-back" href="/">← Back to home</Link>
      <span className="pricing-icon"><CircleDollarSign size={22} /></span>
      <p className="legal-kicker">Pricing</p>
      <h1>Pricing is not set yet.</h1>
      <p className="legal-lead">This MVP does not include subscription billing or published plan tiers. You can create a workspace without entering payment details.</p>
      <p className="pricing-note">WhatsApp, OpenAI, hosting, and database providers may charge separately based on the accounts you configure.</p>
      <Link className="pricing-start" href="/sign-up">Create a workspace <ArrowUpRight size={16} /></Link>
    </main>
  );
}
