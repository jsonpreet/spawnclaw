"use client";

import Link from "next/link";
import { Footer } from "@/components/Footer";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="py-20 bg-light-gray border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="heading-display text-4xl md:text-5xl mb-4 text-dark">
              Terms of Service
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
                1. What SpawnClaw Is
              </a>
              <a
                href="#section-2"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                2. Access & Eligibility
              </a>
              <a
                href="#section-3"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                3. Packages & Payments
              </a>
              <a
                href="#section-4"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                4. AI Usage
              </a>
              <a
                href="#section-5"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                5. User Responsibility
              </a>
              <a
                href="#section-6"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                6. Instance Lifecycle
              </a>
              <a
                href="#section-7"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                7. Service Changes
              </a>
              <a
                href="#section-8"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                8. No Warranties
              </a>
              <a
                href="#section-9"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                9. Limitation of Liability
              </a>
              <a
                href="#section-10"
                className="block text-sm font-bold text-muted hover:text-highlight transition-colors py-1"
              >
                10. Contact
              </a>
            </nav>
          </aside>

          {/* Main Content */}
          <main className="flex-1 max-w-4xl">
            <div className="space-y-12">
              {/* Section 1 */}
              <section id="section-1" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  1
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  What SpawnClaw Is
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  SpawnClaw provides infrastructure to deploy and run AI agent
                  instances. We provide compute, managed AI model access, and
                  messaging integrations.
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  We are not a financial service, investment platform, or
                  advisory service.
                </p>
              </section>

              {/* Section 2 */}
              <section id="section-2" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  2
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Access & Eligibility
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  You access SpawnClaw using a crypto wallet.
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  By using the service, you confirm that you are allowed to use
                  blockchain-based services in your jurisdiction.
                </p>
              </section>

              {/* Section 3 */}
              <section id="section-3" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  3
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Packages & Payments
                </h2>
                <div className="card-hover mt-4 ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Packages are purchased using the $SPAWNCLAW token.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Prices are shown in USD value and settled in tokens at
                        the time of purchase.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Each package unlocks one AI agent instance and a defined
                        amount of AI usage.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="highlight-box mt-4 ml-8">
                  <p className="font-bold text-dark">
                    All purchases are final. No refunds.
                  </p>
                </div>
              </section>

              {/* Section 4 */}
              <section id="section-4" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  4
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  AI Usage
                </h2>
                <div className="card-hover mt-4 ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        AI usage is deducted based on actual model cost.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>Usage limits, caps, or rate limits may apply.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        When included AI balance is exhausted, AI responses may
                        pause until you upgrade or refill.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="highlight-box mt-4 ml-8">
                  <p className="font-bold text-dark">
                    We do not guarantee response quality, accuracy.
                  </p>
                </div>
              </section>

              {/* Section 5 */}
              <section id="section-5" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  5
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  User Responsibility
                </h2>
                <p className="font-bold text-lg mb-3 text-dark pl-8">
                  You are responsible for:
                </p>
                <div className="card-hover ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>how your agent is used</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>content your agent generates or sends</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        complying with laws and platform rules (e.g. Telegram
                        policies)
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="highlight-box mt-4 ml-8">
                  <p className="font-bold text-dark">
                    You must not use SpawnClaw for illegal activity, abuse,
                    spam, or malicious automation.
                  </p>
                </div>
              </section>

              {/* Section 6 */}
              <section id="section-6" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  6
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Instance Lifecycle
                </h2>
                <div className="card-hover ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>Each package provisions an isolated instance.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        Resetting or deleting an instance permanently removes
                        its environment and memory.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>
                        SpawnClaw does not guarantee long-term data retention.
                      </span>
                    </li>
                  </ul>
                </div>
              </section>

              {/* Section 7 */}
              <section id="section-7" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  7
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Service Changes
                </h2>
                <p className="text-muted text-base leading-relaxed mb-4 pl-8">
                  We may modify features, limits, or availability at any time.
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  Continued use means you accept those changes.
                </p>
              </section>

              {/* Section 8 */}
              <section id="section-8" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  8
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  No Warranties
                </h2>
                <p className="text-muted text-base leading-relaxed pl-8">
                  SpawnClaw is provided "as is".
                </p>
                <p className="text-muted text-base leading-relaxed pl-8">
                  We make no guarantees about uptime, performance, or results.
                </p>
              </section>

              {/* Section 9 */}
              <section id="section-9" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  9
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Limitation of Liability
                </h2>
                <p className="font-bold text-lg mb-3 text-dark pl-8">
                  To the maximum extent allowed by law, SpawnClaw is not liable
                  for:
                </p>
                <div className="card-hover ml-8">
                  <ul className="space-y-3 text-muted text-base">
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>loss of data</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>loss of funds</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>service interruptions</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-brand-green mt-1">•</span>
                      <span>misuse of AI-generated content</span>
                    </li>
                  </ul>
                </div>
              </section>

              {/* Section 10 */}
              <section id="section-10" className="relative">
                <div className="text-6xl font-bold text-highlight/20 absolute -top-4 -left-2">
                  10
                </div>
                <h2 className="font-display font-bold text-2xl mb-4 text-dark pl-8">
                  Contact
                </h2>
                <div className="card ml-8">
                  <p className="text-muted text-base">
                    Legal questions:{" "}
                    <a
                      href="mailto:legal@spawnclaw.com"
                      className="font-bold text-highlight hover:underline"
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
            Have Legal Questions?
          </h2>
          <p className="text-muted text-lg mb-8">
            Our legal team is here to help clarify any questions about our
            terms.
          </p>
          <a
            href="mailto:hello@spawnclaw.com"
            className="btn-primary text-lg px-8 py-4"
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
          <Link href="/" className="btn-outline-highlight text-lg px-8 py-4">
            ← Back to Home
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
