import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpenText,
  CalendarCheck2,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  Clock3,
  Headset,
  MessagesSquare,
  Phone,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
  UsersRound,
  Workflow,
} from "lucide-react";

import { BrandMark } from "@/components/landing/brand-mark";
import { MarketingNav } from "@/components/landing/marketing-nav";
import { Reveal } from "@/components/landing/reveal";
import { UseCaseSelector } from "@/components/landing/use-case-selector";

export function MarketingSite() {
  return (
    <main className="landing-page">
      <MarketingNav />

      <section className="hero-section" id="product">
        <div className="hero-grid page-shell">
          <div className="hero-copy">
            <div className="hero-eyebrow">
              <span className="eyebrow-spark"><Sparkles size={13} /></span>
              AI-powered WhatsApp business assistant
            </div>
            <h1>Your business never has to miss a WhatsApp message again.</h1>
            <p className="hero-description">
              Answer customer questions, capture leads and booking requests, and keep every conversation moving—even after hours.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary button-large" href="/sign-up">
                Get started free <ArrowUpRight aria-hidden="true" size={17} />
              </Link>
              <a className="button button-quiet button-large" href="#how-it-works">
                See how it works <ArrowDown aria-hidden="true" size={16} />
              </a>
            </div>
            <p className="hero-footnote">
              <ShieldCheck aria-hidden="true" size={15} /> Your team stays in control. No messages are sent from this demo.
            </p>
          </div>

          <div className="hero-stage" aria-label="Illustrative product preview">
            <div className="stage-orbit" aria-hidden="true" />
            <div className="inbox-window">
              <div className="inbox-topbar">
                <div className="window-controls" aria-hidden="true"><i /><i /><i /></div>
                <span>Inbox preview</span>
                <span className="inbox-topbar-dot" />
              </div>
              <div className="inbox-body">
                <aside className="inbox-sidebar" aria-label="Example inbox sidebar">
                  <div className="inbox-account">
                    <span className="account-avatar">S</span>
                    <span><b>Studio Sol</b><small>Business inbox</small></span>
                    <ChevronDown size={13} />
                  </div>
                  <div className="inbox-search"><span>⌕</span> Search conversations</div>
                  <div className="inbox-filter"><span>Recent</span><span>2</span></div>
                  <div className="inbox-thread is-selected">
                    <span className="customer-avatar">M</span>
                    <span className="thread-copy"><b>Maya Patel</b><small>Thanks! 6 PM works.</small></span>
                    <span className="thread-time">now</span>
                  </div>
                  <div className="inbox-thread">
                    <span className="customer-avatar customer-avatar-blue">A</span>
                    <span className="thread-copy"><b>Arun Shah</b><small>Do you offer coloring?</small></span>
                    <span className="thread-unread" />
                  </div>
                  <div className="inbox-sidebar-bottom"><Settings2 size={14} /> Inbox settings</div>
                </aside>

                <section className="chat-preview" aria-label="Illustrative sample conversation">
                  <div className="chat-header">
                    <span className="customer-avatar customer-avatar-large">M</span>
                    <span><b>Maya Patel</b><small><i /> Sample conversation</small></span>
                    <button aria-label="More conversation options" className="chat-more" type="button">•••</button>
                  </div>
                  <div className="chat-body">
                    <div className="chat-day">TODAY · SAMPLE</div>
                    <div className="chat-message customer-message message-one"><p>Hi! Do you have any appointments available today?</p><time>4:42 PM</time></div>
                    <div className="chat-message assistant-message message-two"><p>Absolutely! 😊 What service are you interested in?</p><time>4:42 PM <CheckCheck size={11} /></time></div>
                    <div className="chat-message customer-message message-three"><p>I need a haircut.</p><time>4:43 PM</time></div>
                    <div className="chat-message assistant-message message-four"><p>Our haircut service starts at ₹300. What time would work best?</p><time>4:43 PM <CheckCheck size={11} /></time></div>
                    <div className="chat-message customer-message message-five"><p>6 PM.</p><time>4:44 PM</time></div>
                    <div className="typing-row"><span className="typing-indicator"><i /><i /><i /></span><small>Assistant is replying</small></div>
                    <div className="chat-message assistant-message message-six"><p>Thanks! I&apos;ve recorded your booking request. Our team will confirm shortly.</p><time>4:44 PM <CheckCheck size={11} /></time></div>
                  </div>
                  <div className="chat-input-preview">
                    <Plus size={15} /><span>Reply to Maya…</span><AudioLines size={15} />
                  </div>
                </section>
              </div>
              <div className="inbox-caption"><span className="caption-live-dot" /> Illustrative preview · no live messages</div>
            </div>
            <div className="hero-status-float">
              <span className="status-icon"><CalendarCheck2 size={17} /></span>
              <span><b>Booking request saved</b><small>Ready for team follow-up</small></span>
              <Check size={15} />
            </div>
            <div className="hero-ai-float"><Sparkles size={15} /> Business-aware replies</div>
          </div>
        </div>
        <div className="hero-bottom page-shell">
          <span>Built for the conversations that keep a business moving</span>
          <a href="#features">Explore the product <ArrowRight size={14} /></a>
        </div>
      </section>

      <section className="value-strip" aria-label="Product benefits">
        <div className="value-grid page-shell">
          <div className="value-item"><span><Clock3 size={17} /></span><div><b>Always ready</b><small>Answers common questions after hours</small></div></div>
          <div className="value-item"><span><UserRoundPlus size={17} /></span><div><b>Leads captured</b><small>Enquiries organized for follow-up</small></div></div>
          <div className="value-item"><span><Headset size={17} /></span><div><b>People in control</b><small>Bring your team into any conversation</small></div></div>
          <div className="value-item"><span><BookOpenText size={17} /></span><div><b>Business-aware</b><small>Replies shaped by your saved information</small></div></div>
        </div>
      </section>

      <section className="section-block page-shell features-section" id="features">
        <Reveal className="section-heading-row">
          <div>
            <p className="section-kicker">A clearer way to work</p>
            <h2>Every enquiry gets somewhere.</h2>
          </div>
          <p className="section-intro">A useful assistant, a focused inbox, and the right details ready for your team.</p>
        </Reveal>

        <div className="feature-grid">
          <Reveal className="feature-panel feature-panel-large">
            <div className="feature-copy">
              <span className="feature-index">01 / REPLY</span>
              <h3>AI WhatsApp assistant</h3>
              <p>Answer common enquiries with replies grounded in your business details, FAQs, services, and pricing notes.</p>
            </div>
            <div className="feature-visual assistant-visual">
              <div className="assistant-orb"><span /><Sparkles size={21} /></div>
              <div className="assistant-flow-line" />
              <div className="assistant-answer"><span className="small-spark">✳</span><span>Grounded in your business info</span><Check size={14} /></div>
              <div className="assistant-prompt">“What are your Saturday hours?”</div>
              <div className="assistant-response">We&apos;re open from 10 AM to 4 PM.</div>
            </div>
          </Reveal>

          <Reveal className="feature-panel feature-panel-inbox">
            <div className="feature-copy">
              <span className="feature-index">02 / ORGANIZE</span>
              <h3>A focused team inbox</h3>
              <p>See customer conversations and follow-up status together in one workspace.</p>
            </div>
            <div className="mini-inbox-visual">
              <div className="mini-inbox-row"><span className="mini-avatar">R</span><span><b>Riya Mehta</b><small>Asked about today&apos;s hours</small></span><em>Open</em></div>
              <div className="mini-inbox-row"><span className="mini-avatar avatar-lilac">K</span><span><b>Kabir Rao</b><small>Booking request · 6 PM</small></span><em className="mini-em-green">New</em></div>
              <div className="mini-inbox-footer"><span className="mini-green-dot" /> 2 conversations to review</div>
            </div>
          </Reveal>

          <Reveal className="feature-panel feature-panel-knowledge">
            <div className="feature-copy">
              <span className="feature-index">03 / INFORM</span>
              <h3>Your knowledge, in the reply</h3>
              <p>Add FAQs, services, opening hours, and pricing notes. The assistant uses this context to respond.</p>
            </div>
            <div className="knowledge-visual">
              <div className="knowledge-toolbar"><BookOpenText size={16} /><span>Business knowledge</span><span className="saved-state"><i /> Saved</span></div>
              <div className="knowledge-row"><span>01</span><b>Opening hours</b><span>Weekdays · 9 AM–6 PM</span></div>
              <div className="knowledge-row"><span>02</span><b>Services</b><span>Haircut, styling, color</span></div>
              <div className="knowledge-row"><span>03</span><b>FAQ</b><span>Parking &amp; appointments</span></div>
            </div>
          </Reveal>

          <Reveal className="feature-panel feature-panel-leads">
            <div className="feature-copy">
              <span className="feature-index">04 / CAPTURE</span>
              <h3>Enquiries become follow-ups</h3>
              <p>Useful contact details are collected alongside the conversation, so your team has a clear next step.</p>
            </div>
            <div className="lead-visual">
              <div className="lead-visual-heading"><span><UserRoundPlus size={15} /></span><b>New lead</b><span className="lead-added">Added</span></div>
              <div className="lead-name">Maya Patel</div>
              <div className="lead-tags"><span>Booking enquiry</span><span>WhatsApp</span></div>
              <div className="lead-line"><i style={{ width: "78%" }} /><i style={{ width: "48%" }} /></div>
            </div>
          </Reveal>

          <Reveal className="feature-panel feature-panel-handover">
            <div className="feature-copy">
              <span className="feature-index">05 / HAND OVER</span>
              <h3>Bring a person in</h3>
              <p>Mark a conversation for follow-up and assign it to a teammate when a personal response is needed.</p>
            </div>
            <div className="handover-visual">
              <div className="handover-message">I have a question about a custom order.</div>
              <div className="handover-divider"><span /> Team follow-up <span /></div>
              <div className="handover-assignee"><span className="assignee-avatar">A</span><span><b>Assigned to Aisha</b><small>Team member · follow-up needed</small></span><Check size={14} /></div>
            </div>
          </Reveal>

          <Reveal className="feature-panel feature-panel-automation">
            <div className="feature-copy">
              <span className="feature-index">06 / SAVE TIME</span>
              <h3>Less repetitive work</h3>
              <p>Automate FAQ replies, lead capture, and booking requests with settings your team controls.</p>
            </div>
            <div className="automation-visual">
              <div className="automation-node"><MessagesSquare size={16} /><span>Customer asks</span></div>
              <div className="automation-connector"><i /><i /><i /></div>
              <div className="automation-result"><span><Sparkles size={15} /></span><b>Answer or capture</b><small>Team can take over</small></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="page-shell how-inner">
          <Reveal className="how-heading">
            <p className="section-kicker">Simple to shape around your business</p>
            <h2>Start with what your team already knows.</h2>
            <p>Bring your number, add the details customers ask about, then review every hand-off in your workspace.</p>
          </Reveal>
          <div className="steps-row">
            <Reveal className="step-card">
              <span className="step-number">01</span><span className="step-icon"><Phone size={19} /></span>
              <h3>Connect WhatsApp</h3><p>Add your supported WhatsApp Business account details and webhook configuration.</p>
            </Reveal>
            <span className="step-connector" aria-hidden="true"><ArrowRight size={17} /></span>
            <Reveal className="step-card">
              <span className="step-number">02</span><span className="step-icon"><BookOpenText size={19} /></span>
              <h3>Teach your assistant</h3><p>Add FAQs, services, hours, pricing notes, and the tone you want to use.</p>
            </Reveal>
            <span className="step-connector" aria-hidden="true"><ArrowRight size={17} /></span>
            <Reveal className="step-card">
              <span className="step-number">03</span><span className="step-icon"><Workflow size={19} /></span>
              <h3>Handle enquiries</h3><p>Let it answer common questions and prepare leads or booking requests for your team.</p>
            </Reveal>
          </div>
          <p className="setup-note"><CircleHelp size={14} /> A Meta app, WhatsApp credentials, and a public HTTPS webhook are required for live messages.</p>
        </div>
      </section>

      <section className="section-block page-shell usecases-section" id="use-cases">
        <Reveal className="section-heading-row">
          <div><p className="section-kicker">Different businesses, same calm inbox</p><h2>Made for the questions customers ask every day.</h2></div>
          <p className="section-intro">Choose an industry to see an illustrative workflow. Replies use information your team has added.</p>
        </Reveal>
        <Reveal><UseCaseSelector /></Reveal>
      </section>

      <section className="human-section">
        <div className="page-shell human-layout">
          <Reveal className="human-copy">
            <p className="section-kicker">AI where it helps. People where they matter.</p>
            <h2>AI handles the repetitive. Your team handles the important.</h2>
            <p>Set the assistant&apos;s tone and business information. Let it answer common questions, then bring a teammate into conversations that need judgment or care.</p>
            <ul className="human-points">
              <li><Check size={15} /> Your team controls the saved knowledge</li>
              <li><Check size={15} /> Auto-replies can be switched off in settings</li>
              <li><Check size={15} /> Owners and admins can assign follow-up</li>
            </ul>
            <Link className="text-link" href="/sign-up">Set up your workspace <ArrowUpRight size={15} /></Link>
          </Reveal>
          <Reveal className="human-visual-wrap">
            <div className="human-visual-label"><span className="human-label-dot" /> One conversation, two kinds of help</div>
            <div className="human-conversation">
              <div className="human-chat-head"><span className="customer-avatar customer-avatar-large">M</span><span><b>Maya Patel</b><small>Sample conversation</small></span><span className="conversation-state">Needs follow-up</span></div>
              <div className="human-chat-body">
                <div className="human-bubble human-customer">Can you help me choose a service for an event?</div>
                <div className="human-bubble human-ai"><span className="ai-mini-mark">✳</span><span>I can share the services we offer. I&apos;ll ask the team to help you choose the best fit.</span></div>
                <div className="human-handoff"><span className="handoff-line" /><span><UsersRound size={14} /> Team member joined</span><span className="handoff-line" /></div>
                <div className="human-bubble human-staff"><span className="assignee-avatar">A</span><span><b>Aisha · Team</b><small>Happy to help you choose. What kind of event are you planning?</small></span></div>
              </div>
              <div className="human-chat-footer"><span>Conversation assigned to Aisha</span><span><CheckCheck size={13} /> Seen</span></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="faq-section page-shell" id="faq">
        <Reveal className="faq-heading"><p className="section-kicker">Good to know</p><h2>Questions, answered.</h2><p>Clear expectations make for better conversations.</p></Reveal>
        <div className="faq-list">
          <details className="faq-item"><summary>What is an AI WhatsApp Assistant?<ChevronDown size={17} /></summary><p>It can reply to common WhatsApp enquiries using the business details and FAQs you provide, and help capture leads or booking requests for follow-up.</p></details>
          <details className="faq-item"><summary>Do I need technical knowledge?<ChevronDown size={17} /></summary><p>You can manage business details, FAQs, team members, and conversations in the app. Connecting live WhatsApp messages still requires Meta Business setup, credentials, and a public HTTPS webhook.</p></details>
          <details className="faq-item"><summary>Can I customize the AI?<ChevronDown size={17} /></summary><p>Yes. You can set its tone, opening hours, services, pricing notes, escalation message, and whether automatic replies, lead capture, or booking capture are enabled.</p></details>
          <details className="faq-item"><summary>Can I connect my own WhatsApp Business number?<ChevronDown size={17} /></summary><p>The app supports WhatsApp Cloud API configuration for a business number. Connection is configured with Meta credentials; self-service OAuth onboarding and tenant-specific encrypted tokens are not available yet.</p></details>
          <details className="faq-item"><summary>Can my team manage conversations?<ChevronDown size={17} /></summary><p>Owners and admins can add existing accounts as members and assign conversations to agents. Invitations by email are not available yet.</p></details>
          <details className="faq-item"><summary>Can I pause the AI anytime?<ChevronDown size={17} /></summary><p>Yes. Turn off Auto reply in your bot settings. Your team can still review and manage conversations.</p></details>
          <details className="faq-item"><summary>Does the AI use my business information?<ChevronDown size={17} /></summary><p>Replies are based on the business settings, FAQs, and recent conversation context available to the assistant. If an OpenAI key is configured, message context is sent to OpenAI to generate the reply.</p></details>
          <details className="faq-item"><summary>Is there a free plan?<ChevronDown size={17} /></summary><p>Account creation currently does not require payment details. Billing and published subscription plans are not implemented in this MVP.</p></details>
        </div>
      </section>

      <section className="final-cta page-shell">
        <div className="cta-grid-mark" aria-hidden="true" />
        <Reveal className="final-cta-content">
          <span className="cta-icon"><MessagesSquare size={20} /></span>
          <p className="section-kicker">A better first reply starts here</p>
          <h2>Turn every WhatsApp enquiry into an opportunity.</h2>
          <p>Give customers faster answers and give your team more room to focus on growing the business.</p>
          <div className="final-cta-actions">
            <Link className="button button-primary button-large" href="/sign-up">Get started free <ArrowUpRight size={17} /></Link>
            <Link className="final-login" href="/sign-in">Already have an account? Log in</Link>
          </div>
        </Reveal>
      </section>

      <footer className="site-footer page-shell">
        <div className="footer-main">
          <div className="footer-brand-block">
            <Link href="/" aria-label="WhatsApp AI Receptionist home"><BrandMark /></Link>
            <p>A business-aware assistant for WhatsApp questions, leads, bookings, and human follow-up.</p>
          </div>
          <div className="footer-column"><b>Explore</b><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#use-cases">Use cases</a><a href="#faq">FAQ</a></div>
          <div className="footer-column"><b>Workspace</b><Link href="/sign-up">Get started</Link><Link href="/sign-in">Log in</Link><Link href="/pricing">Pricing</Link></div>
          <div className="footer-column"><b>Legal &amp; project</b><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href="https://github.com/BuildWithAbid/whatsapp-ai-receptionist" rel="noreferrer" target="_blank">GitHub <ArrowUpRight size={13} /></a><a href="https://github.com/BuildWithAbid/whatsapp-ai-receptionist/blob/main/LICENSE" rel="noreferrer" target="_blank">Apache 2.0 license <ArrowUpRight size={13} /></a><a href="https://github.com/BuildWithAbid/whatsapp-ai-receptionist/blob/main/SECURITY.md" rel="noreferrer" target="_blank">Security policy <ArrowUpRight size={13} /></a></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} WhatsApp AI Receptionist. Open source under Apache 2.0.</span><span>Built to keep every conversation moving.</span></div>
      </footer>
    </main>
  );
}
