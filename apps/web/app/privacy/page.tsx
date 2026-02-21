"use client";

import Link from "next/link";
import { Footer } from "@/components/Footer";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="py-20 bg-light-gray border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="heading-display text-4xl md:text-5xl mb-4 text-dark">
              Privacy Policy
            </h1>
            <p className="text-muted text-lg">Last updated: 2026</p>
          </div>
        </div>
      </section>

      {/* Table of Contents and Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex gap-8">
          {/* Sidebar TOC - Sticky on desktop */}
          <aside className="hidden lg:block w-64 shrink-0">
            <nav className="sticky top-24 space-y-2">
              <a
                href="#section-1"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                1. Overview
              </a>
              <a
                href="#section-2"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                2. Data We Collect
              </a>
              <a
                href="#section-3"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                3. AI Models & API Keys
              </a>
              <a
                href="#section-4"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                4. Chat Data
              </a>
              <a
                href="#section-5"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                5. Agent Memory
              </a>
              <a
                href="#section-6"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                6. Data Isolation & Security
              </a>
              <a
                href="#section-7"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                7. Third-Party Services
              </a>
              <a
                href="#section-8"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                8. Cookies
              </a>
              <a
                href="#section-9"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                9. Data Deletion
              </a>
              <a
                href="#section-10"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                10. Changes
              </a>
              <a
                href="#section-11"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                11. Contact
              </a>
            </nav>
          </aside>

          {/* Main Content */}
          <main className="flex-1 max-w-4xl">
            <div className="space-y-12">
              {/* Section 1 */}
              <section id="section-1" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  1
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Overview
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  SpawnClaw collects the minimum data required to operate the
                  service.
                </p>
                <div className="highlight-box ml-8">
                  <p className="font-bold text-dark">
                    We do not sell user data or train AI models on user
                    conversations.
                  </p>
                </div>
              </section>

              {/* Section 2 */}
              <section id="section-2" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  2
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Data We Collect
                </h2>
                <p className="font-bold text-lg mb-3 text-dark pl-8">
                  We may collect:
                </p>
                <div className="card-hover ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>wallet address (for authentication)</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        instance metadata (status, usage, configuration)
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        messaging credentials you provide (e.g. Telegram bot
                        token)
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="highlight-box mt-4 ml-8">
                  <p className="font-bold text-dark">
                    We do not require email, name, or personal identity
                    information.
                  </p>
                </div>
              </section>

              {/* Section 3 */}
              <section id="section-3" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  3
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  AI Models & API Keys
                </h2>
                <div className="card-hover mt-4 ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>SpawnClaw provides AI models directly.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Users do not need to supply their own AI API keys.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Platform API keys are secured and not exposed to users.
                      </span>
                    </li>
                  </ul>
                </div>
              </section>

              {/* Section 4 */}
              <section id="section-4" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  4
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Chat Data
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  We do not store chat conversations for analytics, resale, or
                  training.
                </p>
                <div className="highlight-box ml-8">
                  <p className="font-bold text-dark mb-2">
                    Messages are processed in real time to generate responses
                    and are not kept as platform chat logs.
                  </p>
                </div>
              </section>

              {/* Section 5 */}
              <section id="section-5" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  5
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Agent Memory
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  Agents may store memory inside their own instance to function
                  correctly.
                </p>
                <p className="font-bold text-lg mb-3 text-dark pl-8">
                  This memory:
                </p>
                <div className="card-hover ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>belongs only to your instance</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>is isolated from other users</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>is deleted when the instance is reset</span>
                    </li>
                  </ul>
                </div>
              </section>

              {/* Section 6 */}
              <section id="section-6" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  6
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Data Isolation & Security
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  Each instance runs in an isolated environment.
                </p>
                <div className="highlight-box ml-8">
                  <p className="font-bold text-dark">
                    We apply reasonable security practices, but no system is
                    perfectly secure.
                  </p>
                </div>
              </section>

              {/* Section 7 */}
              <section id="section-7" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  7
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Third-Party Services
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  SpawnClaw integrates with third-party services (AI providers,
                  messaging platforms).
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  Their data handling is governed by their own policies.
                </p>
              </section>

              {/* Section 8 */}
              <section id="section-8" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  8
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Cookies
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  We use only basic technical cookies required for platform
                  functionality.
                </p>
                <div className="highlight-box ml-8">
                  <p className="font-bold text-dark">
                    No advertising or tracking cookies.
                  </p>
                </div>
              </section>

              {/* Section 9 */}
              <section id="section-9" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  9
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Data Deletion
                </h2>
                <p className="text-muted text-base leading-relaxed pl-8">
                  Deleting an instance removes its runtime environment and
                  associated memory.
                </p>
              </section>

              {/* Section 10 */}
              <section id="section-10" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  10
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Changes
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  This policy may change as the platform evolves.
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  Updates will be posted on this page.
                </p>
              </section>

              {/* Section 11 */}
              <section id="section-11" className="relative">
                <div className="text-6xl font-bold text-brand-green/20 absolute -top-4 -left-2">
                  11
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Contact
                </h2>
                <div className="card ml-8">
                  <p className="text-muted text-base">
                    Privacy questions:{" "}
                    <a
                      href="mailto:privacy@spawnclaw.com"
                      className="font-bold text-brand-green hover:underline"
                    >
                      hello@spawnclaw.com
                    </a>
                  </p>
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>

      {/* Contact Section */}
      <section className="py-16 bg-light-gray border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="heading-display text-3xl md:text-4xl mb-4 text-dark">
            Have Privacy Questions?
          </h2>
          <p className="text-muted text-lg mb-8">
            Your data security matters to us. We're here to answer any
            questions.
          </p>
          <a
            href="mailto:hello@spawnclaw.com"
            className="btn-secondary text-lg px-8 py-4"
          >
            Contact Us
          </a>
        </div>
      </section>

      {/* CTA Back to Home */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-muted text-lg mb-6">
            Ready to get started with SpawnClaw?
          </p>
          <Link href="/" className="btn-outline-green text-lg px-8 py-4">
            ← Back to Home
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
