import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms information",
  description: "Terms information for the open-source WhatsApp AI Receptionist software.",
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <Link className="legal-back" href="/">← Back to home</Link>
      <p className="legal-kicker">Terms</p>
      <h1>Terms information</h1>
      <p className="legal-lead">This project is open-source software licensed under Apache License 2.0. The license governs use of the code; it is not a subscription or hosted-service agreement.</p>
      <section><h2>Self-hosted deployments</h2><p>If you install or modify the software, you are responsible for your deployment, credentials, database security, backups, customer notices, and compliance with laws and WhatsApp&apos;s current policies. Review the repository&apos;s <a href="https://github.com/BuildWithAbid/whatsapp-ai-receptionist/blob/main/LICENSE" rel="noreferrer" target="_blank">Apache 2.0 license</a>.</p></section>
      <section><h2>Hosted service terms</h2><p>This MVP does not include billing or a hosted-service agreement. Anyone operating a hosted service must publish its own terms, identify the service operator, define account and acceptable-use rules, and address support, availability, and termination before onboarding customers.</p></section>
      <section><h2>Third-party services</h2><p>WhatsApp Cloud API and OpenAI are separate services with their own terms, account requirements, and policies. Operators are responsible for obtaining permissions and configuring those services appropriately.</p></section>
      <p className="legal-updated">Information reflects the open-source MVP as of December 2026.</p>
    </main>
  );
}
