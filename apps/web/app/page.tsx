"use client";
//https://github.com/Sarai-Chinwag/spawn
import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";

const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL || "http://localhost:6701";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

export default function Home() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const { isConnected, openAuthModal } = useWallet();

  useEffect(() => {
    fetch(`${API_URL}/api/config/instance-packages`)
      .then(r => r.ok ? r.json() : [])
      .then(setPackages)
      .catch(() => {});
  }, []);

  const handleGetStarted = () => {
    if (isConnected) {
      window.location.href = `${DASHBOARD_URL}/dashboard`;
    } else {
      openAuthModal();
    }
  };

  const handleDeployNow = () => {
    if (isConnected) {
      window.location.href = `${DASHBOARD_URL}/dashboard/create`;
    } else {
      openAuthModal();
    }
  };

  return (
    <div className="relative min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-white pt-32 pb-24 md:pt-40 md:pb-48">
        {/* Sleek Background Design */}
        <div className="absolute inset-0 hero-grid opacity-[0.4]" />
        <div className="absolute inset-0 hero-mesh opacity-80" />

        {/* Animated Background Elements - More Pronounced */}
        <div className="absolute -top-20 -left-20 w-[600px] h-[600px] bg-highlight/10 rounded-full blur-[120px] animate-pulse-soft" />
        <div
          className="absolute -bottom-40 -right-20 w-[800px] h-[800px] bg-brand-green/5 rounded-full blur-[150px] animate-pulse-soft"
          style={{ animationDelay: "2s" }}
        />

        {/* Floating Decorative Shapes - Expanded Collection */}
        <div className="hidden lg:block absolute top-[15%] left-[5%] animate-float">
          <svg
            width="80"
            height="80"
            viewBox="0 0 80 80"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect
              opacity="0.15"
              x="10"
              y="10"
              width="60"
              height="60"
              rx="15"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-highlight"
            />
          </svg>
        </div>
        <div
          className="hidden lg:block absolute top-[25%] right-[8%] animate-spin-slow"
          style={{ animationDuration: "20s" }}
        >
          <svg
            width="60"
            height="60"
            viewBox="0 0 60 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              opacity="0.1"
              d="M30 10 L50 45 L10 45 Z"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-highlight"
            />
          </svg>
        </div>
        <div
          className="hidden lg:block absolute bottom-[20%] right-[5%] animate-float"
          style={{ animationDelay: "3s" }}
        >
          <svg
            width="120"
            height="120"
            viewBox="0 0 120 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle
              opacity="0.12"
              cx="60"
              cy="60"
              r="50"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-brand-green"
            />
          </svg>
        </div>
        <div
          className="hidden lg:block absolute bottom-[30%] left-[8%] animate-float"
          style={{ animationDelay: "1.5s" }}
        >
          <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              opacity="0.15"
              d="M10 20 H30 M20 10 V30"
              stroke="currentColor"
              strokeWidth="3"
              className="text-brand-green"
            />
          </svg>
        </div>

        {/* Scattered Subtle Dots */}
        <div className="absolute top-[20%] left-[40%] text-highlight/20 animate-pulse-soft">
          •
        </div>
        <div
          className="absolute top-[60%] right-[30%] text-brand-green/20 animate-pulse-soft"
          style={{ animationDelay: "2.5s" }}
        >
          •
        </div>
        <div
          className="absolute bottom-[20%] left-[20%] text-highlight/20 animate-pulse-soft"
          style={{ animationDelay: "4s" }}
        >
          •
        </div>

        <div className="relative max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-light-gray border border-border mb-8 animate-fade-in shadow-sm">
              <span className="w-2 h-2 rounded-full bg-highlight" />
              <span className="text-sm font-bold text-dark">
                Precision AI Deployment
              </span>
            </div>
            <h1 className="heading-display text-6xl md:text-8xl lg:text-[80px] mb-8 text-dark leading-[1.0] tracking-tightest">
              Spawn Your <br /> <span className="text-highlight">AI Agent</span>
              <br className="hidden md:block" />
              in Under 60 Seconds.
            </h1>
            <p className="text-xl md:text-3xl text-muted max-w-3xl mx-auto mb-14 font-medium leading-tight">
              SpawnClaw is the deployment layer for OpenClaw AI agents. Create a
              dedicated instance, connect Telegram, and start running your
              AI—instantly.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-8">
              <button
                onClick={handleGetStarted}
                className="btn-primary text-2xl px-16 py-5"
              >
                Spawn Your Agent
              </button>
              <a
                href="#services"
                className="btn-outline-green text-2xl px-16 py-5"
              >
                Discover Services
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section
        id="services"
        className="py-24 bg-light-gray border-y border-border"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">
              Built for Fast, Secure AI Deployment
            </h2>
            <p className="text-muted text-lg max-w-2xl mx-auto font-medium">
              Everything required to deploy, secure, and operate AI
              agents—without managing infrastructure.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: "🚀",
                title: "Instance Deployment",
                desc: "Launch a fully configured OpenClaw AI instance in under 60 seconds. We handle Docker, servers, and networking—so you focus on what your agent does.",
              },
              {
                icon: "📱",
                title: "Messaging Bridges",
                desc: "Connect your AI agents directly to Telegram and WhatsApp. Messages flow securely between users and your agent with zero additional setup.",
              },
              {
                icon: "⛓️",
                title: "Wallet-Based Auth",
                desc: "Secure agent instances using crypto-native authentication. Your wallet is your identity—no passwords, no accounts, no friction.",
              },
              {
                icon: "📦",
                title: "Package Management",
                desc: "Choose how much compute your agent gets with simple, package-based pricing. Start small or scale to multiple instances as needed.",
              },
            ].map((service) => (
              <div key={service.title} className="card-hover">
                <div className="w-14 h-14 rounded-xl bg-highlight/5 flex items-center justify-center mb-5 text-3xl">
                  {service.icon}
                </div>
                <h3 className="font-display font-semibold text-xl mb-3 text-dark">
                  {service.title}
                </h3>
                <p className="text-muted text-sm leading-relaxed">
                  {service.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Package Explanation */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="heading-display text-4xl md:text-5xl mb-6">
                How SpawnClaw{" "}
                <span className="text-highlight">Packages Work</span>
              </h2>
              <div className="space-y-8">
                <div>
                  <h3 className="font-display font-bold text-xl mb-2 text-dark">
                    What is a Package?
                  </h3>
                  <p className="text-muted leading-relaxed">
                    A package gives you one dedicated AI agent instance. When
                    you purchase a package, SpawnClaw provisions a private,
                    containerized environment where your OpenClaw agent runs
                    continuously and securely.
                  </p>
                </div>
                <div>
                  <h3 className="font-display font-bold text-xl mb-2 text-dark">
                    How do I get a Package?
                  </h3>
                  <p className="text-muted leading-relaxed">
                    Each package costs $15 worth of $SPAWNCLAW, calculated at
                    live market price. Just deposit tokens to your SpawnClaw
                    balance. Once credited, you can immediately spawn your AI
                    instance—no approvals, no waiting.
                  </p>
                </div>
                <div className="flex gap-4">
                  <div className="p-4 rounded-xl bg-light-gray border border-border flex-1">
                    <div className="text-highlight font-bold text-2xl mb-1">
                      1:1 Ratio
                    </div>
                    <div className="text-xs text-muted uppercase tracking-wider font-bold">
                      Instance Per Package
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-light-gray border border-border flex-1">
                    <div className="text-brand-green font-bold text-2xl mb-1">
                      Instant Deployment
                    </div>
                    <div className="text-xs text-muted uppercase tracking-wider font-bold">
                      Ready in under 60 seconds
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="absolute inset-0 bg-highlight/5 rounded-3xl -rotate-2" />
              <div className="card relative bg-white border-2 border-highlight p-8">
                <div className="space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <div className="font-bold text-dark">
                      Deployable Instance
                    </div>
                    <div className="px-2 py-1 bg-brand-green/10 text-brand-green text-xs font-bold rounded">
                      Active
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Node Type</span>
                      <span className="font-medium text-dark">
                        Standard AI Node
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Resources</span>
                      <span className="font-medium text-dark">
                        Dedicated CPU/RAM
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Uptime</span>
                      <span className="font-medium text-dark">
                        99.9% Guaranteed
                      </span>
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-border">
                    <div className="text-center">
                      <div className="text-sm text-muted mb-2 font-medium">
                        Unlocked with
                      </div>
                      <div className="text-highlight font-bold text-lg">
                        $SPAWNCLAW Token
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">
              How SpawnClaw Works
            </h2>
            <p className="text-muted text-lg max-w-2xl mx-auto">
              From wallet to live AI agent—in under 60 seconds.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mb-16">
            <div className="card-hover">
              <div className="w-12 h-12 rounded-full bg-highlight/10 flex items-center justify-center mb-4 text-xl font-bold text-highlight">
                1
              </div>
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">
                Connect Wallet
              </h3>
              <p className="text-sm text-muted mb-2 font-medium">
                Authenticate Instantly
              </p>
              <p className="text-muted text-sm leading-relaxed">
                Connect your crypto wallet to access SpawnClaw. No emails, no
                passwords—your wallet is your identity.
              </p>
            </div>

            <div className="card-hover">
              <div className="w-12 h-12 rounded-full bg-highlight/10 flex items-center justify-center mb-4 text-xl font-bold text-highlight">
                2
              </div>
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">
                Fund Your Package
              </h3>
              <p className="text-sm text-muted mb-2 font-medium">
                Unlock a Deployable Instance
              </p>
              <p className="text-muted text-sm leading-relaxed">
                Deposit $SPAWNCLAW to activate your package. Each package
                unlocks one dedicated AI agent instance.
              </p>
            </div>

            <div className="card-hover">
              <div className="w-12 h-12 rounded-full bg-highlight/10 flex items-center justify-center mb-4 text-xl font-bold text-highlight">
                3
              </div>
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">
                Configure Your Agent
              </h3>
              <p className="text-sm text-muted mb-2 font-medium">
                Choose Your Channel
              </p>
              <p className="text-muted text-sm leading-relaxed">
                Select how your agent goes live:{" "}
                <span className="font-medium text-dark">Telegram</span> or{" "}
                <span className="font-medium text-dark">WhatsApp</span>. Provide
                your bot details and permissions.
              </p>
            </div>

            <div className="card-hover">
              <div className="w-12 h-12 rounded-full bg-highlight/10 flex items-center justify-center mb-4 text-xl font-bold text-highlight">
                4
              </div>
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">
                Spawn & Go Live
              </h3>
              <p className="text-sm text-muted mb-2 font-medium">
                Deploy in Under 60 Seconds
              </p>
              <p className="text-muted text-sm leading-relaxed">
                SpawnClaw provisions a secure, containerized OpenClaw instance
                and brings your agent online instantly. Your AI is now live,
                running 24/7.
              </p>
            </div>
          </div>

          <div className="text-center mb-8">
            <p className="text-muted text-sm">
              One package = one always-on AI agent. Scale when you're ready.
            </p>
          </div>

          <div className="text-center">
            <button
              onClick={handleGetStarted}
              className="btn-primary text-lg px-8 py-4"
            >
              👉 Spawn Your First Agent
            </button>
          </div>
        </div>
      </section>

      {/* Pricing / Packages Tiers */}
      <section
        id="pricing"
        className="py-24 bg-light-gray border-y border-border"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">
              Launch Package
            </h2>
            <p className="text-muted text-lg">
              Choose the right scale for your AI fleet.
            </p>
          </div>
          <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-4 max-w-5xl mx-auto">
            {/* Dynamic packages from API */}
            {packages.map((pkg: any) => {
              const features = Array.isArray(pkg.features) ? pkg.features : [];
              const isFeatured = !!pkg.is_featured;
              return (
                <div
                  key={pkg.id}
                  className={`card relative bg-white text-center ${
                    isFeatured
                      ? 'border-2 border-highlight shadow-xl shadow-highlight/5 md:col-span-2 lg:col-span-2 lg:row-span-2'
                      : ''
                  }`}
                >
                  {pkg.badge && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-highlight text-white text-xs font-bold rounded-full uppercase tracking-wider">
                      {pkg.badge}
                    </div>
                  )}
                  <h3 className="font-display font-semibold text-xl mb-2 text-dark">
                    {pkg.name}
                  </h3>
                  <div className="text-4xl font-bold text-highlight mb-2">
                    ${Number(pkg.price_usd).toFixed(0)}
                  </div>
                  {pkg.subtitle && (
                    <div className="text-muted mb-6">{pkg.subtitle}</div>
                  )}
                  {features.length > 0 && (
                    <ul className="text-muted space-y-3 mb-8 text-left text-sm">
                      {features.map((f: string, i: number) => (
                        <li key={i} className="flex items-center gap-2 font-medium">
                          <span className="text-brand-green">&#10003;</span> {f}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    onClick={handleGetStarted}
                    className="btn-primary w-full shadow-highlight/20"
                  >
                    {pkg.button_text || 'Spawn Instance'}
                  </button>
                </div>
              );
            })}
            {/* Fallback if no packages loaded yet */}
            {packages.length === 0 && (
              <div className="card relative bg-white border-2 border-highlight text-center shadow-xl shadow-highlight/5 md:col-span-2 lg:col-span-2 lg:row-span-2">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-highlight text-white text-xs font-bold rounded-full uppercase tracking-wider">
                  Starting Pack
                </div>
                <h3 className="font-display font-semibold text-xl mb-2 text-dark">
                  Starter Instance
                </h3>
                <div className="text-4xl font-bold text-highlight mb-2">$15</div>
                <div className="text-muted mb-6">
                  One-time payment per AI instance
                </div>
                <ul className="text-muted space-y-3 mb-8 text-left text-sm">
                  <li className="flex items-center gap-2 font-medium">
                    <span className="text-brand-green">&#10003;</span> 1 Dedicated Instance
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <span className="text-brand-green">&#10003;</span> Pay with $SPAWNCLAW
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <span className="text-brand-green">&#10003;</span> Telegram or WhatsApp
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <span className="text-brand-green">&#10003;</span> Standard support
                  </li>
                </ul>
                <button
                  onClick={handleGetStarted}
                  className="btn-primary w-full shadow-highlight/20"
                >
                  Spawn Instance
                </button>
              </div>
            )}
            <div className="card bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-highlight/10 flex items-center justify-center text-xl">
                  ⚡
                </div>
                <h4 className="font-bold text-dark">Instant Deploy</h4>
              </div>
              <p className="text-sm text-muted">
                Deploy your AI agent in under 60 seconds.
              </p>
            </div>
            <div className="card bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-brand-green/10 flex items-center justify-center text-xl">
                  🔒
                </div>
                <h4 className="font-bold text-dark">Secure</h4>
              </div>
              <p className="text-sm text-muted">
                Wallet-based auth and encrypted channels.
              </p>
            </div>
            <div className="card bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-brand-green/10 flex items-center justify-center text-xl">
                  🌍
                </div>
                <h4 className="font-bold text-dark">Global</h4>
              </div>
              <p className="text-sm text-muted">
                99.9% uptime with distributed compute.
              </p>
            </div>
            <div className="card bg-white p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-highlight/10 flex items-center justify-center text-xl">
                  💬
                </div>
                <h4 className="font-bold text-dark">Multi-Channel</h4>
              </div>
              <p className="text-sm text-muted">
                Telegram & WhatsApp out of the box.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">
              Common Questions
            </h2>
            <p className="text-muted text-lg">
              Everything you need to know about the platform.
            </p>
          </div>
          <div className="space-y-4">
            {[
              {
                q: "Is SpawnClaw part of OpenClaw?",
                a: "SpawnClaw is a specialized deployment layer built specifically for the OpenClaw framework. While OpenClaw provides the AI engine, SpawnClaw provides the infrastructure to run it reliably in the real world.",
              },
              {
                q: "Which tokens can I use to buy packages?",
                a: "We exclusively accept $SPAWNCLAW token. Each instance costs $15 worth of $SPAWNCLAW at current market price. Simply deposit to our treasury address and your balance will be credited automatically.",
              },
              {
                q: "How long does a deployment take?",
                a: "Once your package is unlocked, deploying an agent instance takes less than 60 seconds. Our automated pipeline handles the setup instantly.",
              },
              {
                q: "Can I move an agent from Telegram to WhatsApp?",
                a: "Yes! You can re-configure your instances at any time from your command center dashboard. Your conversation history and settings are preserved.",
              },
            ].map((faq, i) => (
              <div
                key={i}
                className={`card-hover cursor-pointer ${openFaq === i ? "border-highlight ring-1 ring-highlight/10" : ""}`}
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
              >
                <div className="flex justify-between items-center">
                  <span className="font-bold text-dark">{faq.q}</span>
                  <span
                    className={`text-highlight transition-transform duration-300 ${openFaq === i ? "rotate-180" : ""}`}
                  >
                    ▼
                  </span>
                </div>
                {openFaq === i && (
                  <p className="text-muted mt-4 text-sm leading-relaxed">
                    {faq.a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Options */}
      <section className="py-24 bg-light-gray border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">
              Contact Options
            </h2>
            <p className="text-muted text-lg">Recommended support channels</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto mb-12">
            <div className="card bg-white">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-highlight/10 flex items-center justify-center text-xl">
                  🛠️
                </div>
                <h3 className="font-bold text-dark">Support</h3>
              </div>
              <p className="text-sm text-muted mb-4">
                Questions about deployment, packages, or wallet setup?
              </p>
              <a
                href="mailto:support@spawnclaw.com"
                className="text-sm font-bold text-highlight hover:underline"
              >
                📩 support@spawnclaw.com
              </a>
            </div>

            <div className="card bg-white">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-brand-green/10 flex items-center justify-center text-xl">
                  🤝
                </div>
                <h3 className="font-bold text-dark">Partnerships</h3>
              </div>
              <p className="text-sm text-muted mb-4">
                Building on OpenClaw or want custom deployments?
              </p>
              <a
                href="mailto:partners@spawnclaw.com"
                className="text-sm font-bold text-highlight hover:underline"
              >
                📩 partners@spawnclaw.com
              </a>
            </div>

            <div className="card bg-white">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-highlight/10 flex items-center justify-center text-xl">
                  💬
                </div>
                <h3 className="font-bold text-dark">Community</h3>
              </div>
              <p className="text-sm text-muted mb-4">
                Join community for updates and support.
              </p>
              <div className="space-y-2">
                <a
                  href="https://t.me/SpawnClaw"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-bold text-highlight hover:underline block"
                >
                  • Telegram: @SpawnClaw
                </a>
                <a
                  href="https://twitter.com/SpawnClawAI"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-bold text-highlight hover:underline block"
                >
                  • X (Twitter): @SpawnClawAI
                </a>
              </div>
            </div>
          </div>

          <div className="text-center">
            <p className="text-xs text-muted">
              SpawnClaw is crypto-native infrastructure. We don't sell your
              data. Ever.
            </p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-32 relative overflow-hidden bg-white">
        <div className="absolute inset-x-0 bottom-0 h-96 bg-gradient-to-t from-light-gray to-transparent" />
        <div className="relative max-w-3xl mx-auto px-4 text-center">
          <h2 className="heading-display text-4xl md:text-6xl mb-6 text-dark text-balance">
            Your AI Agent Fleet{" "}
            <span className="text-highlight font-black">Starts Here.</span>
          </h2>
          <p className="text-muted text-xl mb-10 font-medium">
            Connect your wallet, spawn your first AI instance, and go live in
            under 60 seconds.
          </p>
          <button
            onClick={handleGetStarted}
            className="btn-primary text-lg px-12 py-4 shadow-lg shadow-highlight/10"
          >
            Spawn Your First Agent
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-light-gray border-t border-border py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-dark tracking-tighter">
                Spawn<span className="text-highlight">Claw</span>
              </span>
            </div>
            <div className="flex gap-10">
              <a
                href="#pricing"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Pricing
              </a>
              <a
                href="#how-it-works"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                How It Works
              </a>
              <a
                href="#services"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Services
              </a>
              <a
                href="#faq"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                FAQ
              </a>

              <a
                href="#contact"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Contact
              </a>
            </div>
            <div className="text-muted text-sm font-medium">
              © {new Date().getFullYear()} SpawnClaw. AI Agent Infrastructure.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
