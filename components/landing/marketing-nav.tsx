"use client";

import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

import { BrandMark } from "@/components/landing/brand-mark";

const links = [
  { label: "Product", href: "#product" },
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Use cases", href: "#use-cases" },
  { label: "FAQ", href: "#faq" },
];

export function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header className={`marketing-nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="nav-inner">
        <Link href="/" className="nav-brand" aria-label="WhatsApp AI Receptionist home">
          <BrandMark />
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="nav-actions">
          <Link className="nav-login" href="/sign-in">
            Log in
          </Link>
          <Link className="button button-primary nav-cta" href="/sign-up">
            Get started <ArrowUpRight aria-hidden="true" size={15} />
          </Link>
          <button
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <nav
        aria-label="Mobile navigation"
        className={`mobile-nav${menuOpen ? " is-open" : ""}`}
        id="mobile-navigation"
        inert={!menuOpen}
      >
        {links.map((link) => (
          <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
            {link.label}
          </a>
        ))}
        <Link href="/sign-in" onClick={() => setMenuOpen(false)}>
          Log in
        </Link>
        <Link className="button button-primary" href="/sign-up" onClick={() => setMenuOpen(false)}>
          Get started <ArrowUpRight aria-hidden="true" size={15} />
        </Link>
      </nav>
    </header>
  );
}
