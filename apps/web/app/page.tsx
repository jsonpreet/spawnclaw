'use client';

import { useState } from 'react';
import { useWallet } from '@/components/WalletProvider';

const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:3001';

export default function Home() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const { isConnected, openAuthModal } = useWallet();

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
        <div className="absolute -bottom-40 -right-20 w-[800px] h-[800px] bg-brand-green/5 rounded-full blur-[150px] animate-pulse-soft" style={{ animationDelay: '2s' }} />
        
        {/* Floating Decorative Shapes - Expanded Collection */}
        <div className="hidden lg:block absolute top-[15%] left-[5%] animate-float">
          <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect opacity="0.15" x="10" y="10" width="60" height="60" rx="15" stroke="currentColor" strokeWidth="2.5" className="text-highlight" />
          </svg>
        </div>
        <div className="hidden lg:block absolute top-[25%] right-[8%] animate-spin-slow" style={{ animationDuration: '20s' }}>
          <svg width="60" height="60" viewBox="0 0 60 60" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path opacity="0.1" d="M30 10 L50 45 L10 45 Z" stroke="currentColor" strokeWidth="2.5" className="text-highlight" />
          </svg>
        </div>
        <div className="hidden lg:block absolute bottom-[20%] right-[5%] animate-float" style={{ animationDelay: '3s' }}>
          <svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle opacity="0.12" cx="60" cy="60" r="50" stroke="currentColor" strokeWidth="2.5" className="text-brand-green" />
          </svg>
        </div>
        <div className="hidden lg:block absolute bottom-[30%] left-[8%] animate-float" style={{ animationDelay: '1.5s' }}>
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path opacity="0.15" d="M10 20 H30 M20 10 V30" stroke="currentColor" strokeWidth="3" className="text-brand-green" />
          </svg>
        </div>
        
        {/* Scattered Subtle Dots */}
        <div className="absolute top-[20%] left-[40%] text-highlight/20 animate-pulse-soft">•</div>
        <div className="absolute top-[60%] right-[30%] text-brand-green/20 animate-pulse-soft" style={{ animationDelay: '2.5s' }}>•</div>
        <div className="absolute bottom-[20%] left-[20%] text-highlight/20 animate-pulse-soft" style={{ animationDelay: '4s' }}>•</div>

        <div className="relative max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-light-gray border border-border mb-8 animate-fade-in shadow-sm">
              <span className="w-2 h-2 rounded-full bg-highlight" />
              <span className="text-sm font-bold text-dark">Precision AI Deployment</span>
            </div>
            <h1 className="heading-display text-6xl md:text-8xl lg:text-[120px] mb-8 text-dark leading-[0.85] tracking-tightest">
              Launch Your <span className="text-highlight">AI Assistant</span>
              <br className="hidden md:block" />
              In Under A Minute.
            </h1>
            <p className="text-xl md:text-3xl text-muted max-w-3xl mx-auto mb-14 font-medium leading-tight">
              SpawnClaw is the premier deployment platform for OpenClaw AI agents. 
              Deploy intelligent assistants to Telegram and WhatsApp instantly.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-8">
              <button onClick={handleGetStarted} className="btn-primary text-2xl px-16 py-5">
                Get Started
              </button>
              <a href="#services" className="btn-outline-green text-2xl px-16 py-5">
                Discover Services
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="py-24 bg-light-gray border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">Our Core Services</h2>
            <p className="text-muted text-lg max-w-2xl mx-auto font-medium">
              A comprehensive suite of tools designed to simplify AI agent operations.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: '🚀',
                title: 'Instance Deployment',
                desc: 'Automated Docker-based deployment for your AI agents. We handle the servers, you focus on the logic.',
              },
              {
                icon: '📱',
                title: 'Messaging Bridges',
                desc: 'Seamlessly connect OpenClaw to messaging apps. Native support for Telegram and WhatsApp bots.',
              },
              {
                icon: '⛓️',
                title: 'Wallet-Based Auth',
                desc: 'Modern, crypto-native access control. Secure your assistant deployments with your blockchain identity.',
              },
              {
                icon: '📦',
                title: 'Package Management',
                desc: 'Flexible package-based resource allocation. Scale from individual bots to enterprise fleets.',
              },
            ].map((service) => (
              <div key={service.title} className="card-hover">
                <div className="w-14 h-14 rounded-xl bg-highlight/5 flex items-center justify-center mb-5 text-3xl">
                  {service.icon}
                </div>
                <h3 className="font-display font-semibold text-xl mb-3 text-dark">{service.title}</h3>
                <p className="text-muted text-sm leading-relaxed">{service.desc}</p>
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
                Understanding Our <span className="text-highlight">Packages</span>
              </h2>
              <div className="space-y-8">
                <div>
                  <h3 className="font-display font-bold text-xl mb-2 text-dark">What is a Package?</h3>
                  <p className="text-muted leading-relaxed">
                    A "Package" represents a single dedicated instance for one AI agent. When you purchase a package, you reserve a containerized environment where your OpenClaw assistant runs 24/7.
                  </p>
                </div>
                <div>
                  <h3 className="font-display font-bold text-xl mb-2 text-dark">How to Acquire Packages?</h3>
                  <p className="text-muted leading-relaxed">
                    SpawnClaw is token-native. You can acquire packages by depositing supported tokens (from Clanker or pump.fun) into our treasury. Each deposit unlocks the corresponding package tier for your account.
                  </p>
                </div>
                <div className="flex gap-4">
                  <div className="p-4 rounded-xl bg-light-gray border border-border flex-1">
                    <div className="text-highlight font-bold text-2xl mb-1">1:1 Ratio</div>
                    <div className="text-xs text-muted uppercase tracking-wider font-bold">Instance Per Package</div>
                  </div>
                  <div className="p-4 rounded-xl bg-light-gray border border-border flex-1">
                    <div className="text-brand-green font-bold text-2xl mb-1">Instant</div>
                    <div className="text-xs text-muted uppercase tracking-wider font-bold">Deployment Ready</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="absolute inset-0 bg-highlight/5 rounded-3xl -rotate-2" />
              <div className="card relative bg-white border-2 border-highlight p-8">
                <div className="space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <div className="font-bold text-dark">Deployable Instance</div>
                    <div className="px-2 py-1 bg-brand-green/10 text-brand-green text-xs font-bold rounded">Active</div>
                  </div>
                  <div className="space-y-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Package Type</span>
                      <span className="font-medium text-dark">Standard AI Node</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Resources</span>
                      <span className="font-medium text-dark">Dedicated CPU/RAM</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">Uptime</span>
                      <span className="font-medium text-dark">99.9% Guaranteed</span>
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-border">
                    <div className="text-center">
                      <div className="text-sm text-muted mb-2 font-medium">Unlocked with</div>
                      <div className="text-highlight font-bold text-lg">Community Tokens</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing / Packages Tiers */}
      <section id="pricing" className="py-24 bg-light-gray border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">Package Tiers</h2>
            <p className="text-muted text-lg">Choose the right scale for your AI fleet.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div className="card bg-white text-center">
              <h3 className="font-display font-semibold text-xl mb-2 text-dark">Starter</h3>
              <div className="text-4xl font-bold text-highlight mb-2">500 Credits</div>
              <div className="text-muted mb-6">Perfect for personal use</div>
              <ul className="text-muted space-y-3 mb-8 text-left text-sm">
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 1 Dedicated Instance</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 500 AI Power Credits</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> Telegram or WhatsApp</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> Standard support</li>
              </ul>
              <button onClick={handleGetStarted} className="btn-outline-highlight w-full">Get Starter</button>
            </div>
            <div className="card bg-white border-2 border-highlight text-center relative shadow-xl shadow-highlight/5">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-highlight text-white text-xs font-bold rounded-full uppercase tracking-wider">
                Most Popular
              </div>
              <h3 className="font-display font-semibold text-xl mb-2 text-dark">Pro</h3>
              <div className="text-4xl font-bold text-highlight mb-2">5,000 Credits</div>
              <div className="text-muted mb-6">Unleash your assistant</div>
              <ul className="text-muted space-y-3 mb-8 text-left text-sm">
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 1 Dedicated Instance</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 5,000 AI Power Credits</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> Multi-Platform Access</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> Priority Deployment</li>
              </ul>
              <button onClick={handleDeployNow} className="btn-primary w-full shadow-highlight/20">Get Pro</button>
            </div>
            <div className="card bg-white text-center">
              <h3 className="font-display font-semibold text-xl mb-2 text-dark">Enterprise</h3>
              <div className="text-4xl font-bold text-highlight mb-2">Unlimited</div>
              <div className="text-muted mb-6">Maximum scale & power</div>
              <ul className="text-muted space-y-3 mb-8 text-left text-sm">
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 1 Dedicated Instance</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> Unlimited AI Credits</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> All Integration Channels</li>
                <li className="flex items-center gap-2 font-medium"><span className="text-brand-green">✓</span> 24/7 Dedicated Support</li>
              </ul>
              <button onClick={handleGetStarted} className="btn-outline-highlight w-full">Contact Sales</button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="heading-display text-4xl md:text-5xl mb-4">Common Questions</h2>
            <p className="text-muted text-lg">Everything you need to know about the platform.</p>
          </div>
          <div className="space-y-4">
            {[
              { q: 'Is SpawnClaw part of OpenClaw?', a: 'SpawnClaw is a specialized deployment layer built specifically for the OpenClaw framework. While OpenClaw provides the AI engine, SpawnClaw provides the infrastructure to run it reliably in the real world.' },
              { q: 'Which tokens can I use to buy packages?', a: 'We support a variety of community-launched tokens. Currently, you can use tokens from Clanker or pump.fun to fund your treasury balance.' },
              { q: 'How long does a deployment take?', a: 'Once your package is unlocked, deploying an agent instance takes less than 60 seconds. Our automated pipeline handles the setup instantly.' },
              { q: 'Can I move an agent from Telegram to WhatsApp?', a: 'Yes! You can re-configure your instances at any time from your command center dashboard. Your conversation history and settings are preserved.' },
            ].map((faq, i) => (
              <div
                key={i}
                className={`card-hover cursor-pointer ${openFaq === i ? 'border-highlight ring-1 ring-highlight/10' : ''}`}
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
              >
                <div className="flex justify-between items-center">
                  <span className="font-bold text-dark">{faq.q}</span>
                  <span className={`text-highlight transition-transform duration-300 ${openFaq === i ? 'rotate-180' : ''}`}>▼</span>
                </div>
                {openFaq === i && <p className="text-muted mt-4 text-sm leading-relaxed">{faq.a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-32 relative overflow-hidden bg-white">
        <div className="absolute inset-x-0 bottom-0 h-96 bg-gradient-to-t from-light-gray to-transparent" />
        <div className="relative max-w-3xl mx-auto px-4 text-center">
          <h2 className="heading-display text-4xl md:text-6xl mb-6 text-dark text-balance">
            Your AI Agent Fleet <span className="text-highlight font-black">Starts Here.</span>
          </h2>
          <p className="text-muted text-xl mb-10 font-medium">
            Connect your wallet and launch your first instance today.
          </p>
          <button onClick={handleGetStarted} className="btn-primary text-lg px-12 py-4 shadow-lg shadow-highlight/10">
            Get Your Assistant
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-light-gray border-t border-border py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-dark tracking-tighter">Spawn<span className="text-highlight">Claw</span></span>
            </div>
            <div className="flex gap-10">
              <a href="#services" className="text-sm font-bold text-muted hover:text-highlight transition-colors">Services</a>
              <a href="#pricing" className="text-sm font-bold text-muted hover:text-highlight transition-colors">Pricing</a>
              <a href="#faq" className="text-sm font-bold text-muted hover:text-highlight transition-colors">FAQ</a>
            </div>
            <div className="text-muted text-sm font-medium">© {new Date().getFullYear()} SpawnClaw. Precision AI Deployment.</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
