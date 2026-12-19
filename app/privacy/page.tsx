import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy information",
  description: "Privacy information for operators of WhatsApp AI Receptionist deployments.",
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <Link className="legal-back" href="/">← Back to home</Link>
      <p className="legal-kicker">Privacy</p>
      <h1>Privacy information for this open-source app</h1>
      <p className="legal-lead">This repository is software, not a centrally operated hosted service. Each operator controls the deployment, database, credentials, and privacy notice shown to their users.</p>
      <section><h2>Data the app can store</h2><p>Depending on how an operator configures it, the app stores account email addresses, organization membership, business settings, FAQs, WhatsApp conversations and message content, leads, booking requests, and audit events in its PostgreSQL database.</p></section>
      <section><h2>Connected providers</h2><p>Live WhatsApp messages pass through Meta&apos;s WhatsApp Cloud API. When an operator configures an OpenAI API key, the assistant sends relevant business settings and conversation context to OpenAI to prepare a reply. Operators should review those providers&apos; terms and privacy documentation and disclose these data flows to their users.</p></section>
      <section><h2>Retention and user requests</h2><p>Retention, backups, access requests, deletion, and security practices depend on the operator&apos;s deployment. This app does not currently provide a complete customer data export or retention-management workflow. Contact the operator of the specific deployment for those requests.</p></section>
      <section><h2>Before using a hosted deployment</h2><p>A business that offers this software as a hosted service needs to publish its own complete privacy policy, identify its operator and contact details, describe retention and subprocessors, and meet applicable legal requirements. This page does not replace that policy.</p></section>
      <p className="legal-updated">Information reflects the open-source MVP as of December 2026.</p>
    </main>
  );
}
