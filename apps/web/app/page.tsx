'use client';

import { useState } from 'react';
import { useWallet } from '@/components/WalletProvider';

const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:3001';

export default function Home() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const { isConnected, openAuthModal } = useWallet();

  // Handle CTA button clicks - either open auth modal or redirect to dashboard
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
      {/* Hero */}
      <section className="relative overflow-hidden bg-white bg-mesh-light">
        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M100 20 Q 140 60 100 100 Q 60 140 100 180' fill='none' stroke='%23dc2626' stroke-width='2'/%3E%3C/svg%3E")`,
          backgroundSize: '60%',
        }} />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 md:py-32">
          <div className="text-center">
            <h1 className="heading-display text-5xl md:text-7xl lg:text-8xl mb-6 text-dark">
              Spawn<span className="text-accent">Claw</span>
            </h1>
            <p className="text-lg text-muted max-w-2xl mx-auto mb-8">
              Launch your OpenClaw AI assistant in under a minute. Deploy to Telegram or WhatsApp with one click.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4 mb-6">
              <button onClick={handleGetStarted} className="btn-primary text-base px-8 py-3.5">
                Start Free Trial
              </button>
              <a
                href="#features"
                className="btn-secondary text-base px-8 py-3.5"
              >
                Learn More
              </a>
            </div>
            <p className="text-sm text-muted">No credit card required.</p>
          </div>
        </div>
      </section>

      {/* Command Center Preview */}
      <section className="py-20 bg-gray-50 border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="heading-display text-3xl md:text-4xl mb-4">Command Center</h2>
          <p className="text-muted mb-10 max-w-2xl">
            Your daily dashboard. Manage AI agent instances, monitor status, and deploy in seconds.
          </p>
          <div className="card overflow-hidden p-0 shadow-xl">
            <div className="flex min-h-[400px]">
              <div className="w-48 bg-gray-800 text-white p-4 flex flex-col gap-2">
                {['Dashboard', 'Instances', 'Deposit', 'Create', 'Settings'].map((item, i) => (
                  <button
                    key={item}
                    onClick={handleGetStarted}
                    className={`text-sm py-2 px-3 rounded-lg text-left ${i === 1 ? 'bg-accent text-white' : 'text-gray-300 hover:bg-gray-700'}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="flex-1 p-6 bg-white relative">
                <div className="absolute top-2 right-2 text-xs text-muted bg-gray-100 px-2 py-1 rounded">Preview</div>
                <div className="flex gap-4 mb-6">
                  <input
                    type="text"
                    placeholder="Search instances..."
                    className="input flex-1 max-w-xs"
                    readOnly
                  />
                  <button className="btn-secondary text-sm">Filter</button>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between py-3 border-b border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-emerald-500" />
                      <div>
                        <div className="font-medium text-dark">my-telegram-bot</div>
                        <div className="text-xs text-muted">Telegram • Running</div>
                      </div>
                    </div>
                    <div className="text-sm text-muted">View</div>
                  </div>
                  <div className="flex items-center justify-between py-3 border-b border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-amber-500" />
                      <div>
                        <div className="font-medium text-dark">support-agent</div>
                        <div className="text-xs text-muted">WhatsApp • Initializing</div>
                      </div>
                    </div>
                    <div className="text-sm text-muted">View</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 mt-6">
                  <div className="p-4 rounded-lg bg-gray-50">
                    <div className="text-xs text-muted mb-1">Running</div>
                    <div className="text-xl font-bold text-dark">1</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-50">
                    <div className="text-xs text-muted mb-1">Pending</div>
                    <div className="text-xl font-bold text-dark">1</div>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-50">
                    <div className="text-xs text-muted mb-1">Packages</div>
                    <div className="text-xl font-bold text-dark">3</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-end mb-10">
            <h2 className="heading-display text-3xl md:text-4xl">An assistant that actually helps.</h2>
            <button onClick={handleGetStarted} className="text-accent font-medium text-sm hover:underline hidden sm:block">View More</button>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: '💬', title: 'AI Messaging', desc: 'Deploy AI agents to Telegram and WhatsApp. Your assistant where your users are.' },
              { icon: '⚡', title: 'Fast Deployment', desc: 'Launch instances in under a minute. No complex setup or infrastructure.' },
              { icon: '🔗', title: 'Wallet Auth', desc: 'Connect with Ethereum or Solana. Crypto-native, permissionless access.' },
              { icon: '🤖', title: 'OpenClaw Powered', desc: 'Built on OpenClaw. Full AI agent capabilities out of the box.' },
            ].map((f) => (
              <div key={f.title} className="card-hover">
                <div className="w-12 h-12 rounded-lg bg-red-50 flex items-center justify-center mb-4 text-2xl">{f.icon}</div>
                <h3 className="font-display font-semibold text-lg mb-2 text-dark">{f.title}</h3>
                <p className="text-muted text-sm">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 bg-gray-50 border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="heading-display text-3xl md:text-4xl text-center mb-4">Simple, flexible pricing</h2>
          <p className="text-muted text-center mb-14">Pay with tokens. One package = one instance.</p>
          <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            <div className="card text-center">
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">Starter</h3>
              <div className="text-3xl font-bold text-dark mb-1">1 Package</div>
              <div className="text-sm text-muted mb-6">Deploy 1 AI agent instance</div>
              <ul className="text-sm text-muted space-y-2 mb-8 text-left">
                <li>• 1 instance</li>
                <li>• Telegram or WhatsApp</li>
                <li>• Standard support</li>
              </ul>
              <button onClick={handleGetStarted} className="btn-secondary w-full">Get Started</button>
            </div>
            <div className="card text-center border-2 border-accent relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-accent text-white text-xs font-medium rounded-full">Popular</div>
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">Pro</h3>
              <div className="text-3xl font-bold text-dark mb-1">5 Packages</div>
              <div className="text-sm text-muted mb-6">Run multiple instances</div>
              <ul className="text-sm text-muted space-y-2 mb-8 text-left">
                <li>• 5 instances</li>
                <li>• All channels</li>
                <li>• Priority support</li>
              </ul>
              <button onClick={handleDeployNow} className="btn-primary w-full">Deploy Now</button>
            </div>
            <div className="card text-center">
              <h3 className="font-display font-semibold text-lg mb-2 text-dark">Scale</h3>
              <div className="text-3xl font-bold text-dark mb-1">Unlimited</div>
              <div className="text-sm text-muted mb-6">Deposit as needed</div>
              <ul className="text-sm text-muted space-y-2 mb-8 text-left">
                <li>• Unlimited instances</li>
                <li>• All features</li>
                <li>• Enterprise support</li>
              </ul>
              <button onClick={handleGetStarted} className="btn-secondary w-full">Contact Us</button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 border-t border-border">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="heading-display text-3xl md:text-4xl text-center mb-14">Questions? Answered</h2>
          <div className="space-y-2">
            {[
              { q: 'What is SpawnClaw?', a: 'SpawnClaw lets you deploy OpenClaw AI agents in under a minute. Connect your wallet, deposit tokens, and launch AI assistants on Telegram or WhatsApp.' },
              { q: 'How does it work?', a: 'Connect your crypto wallet, buy tokens from Clanker or pump.fun, deposit them to our treasury, then create an instance. Your AI agent is deployed via Docker and ready to use.' },
              { q: 'Can I cancel anytime?', a: 'Yes. Stop your instance anytime from the dashboard. No subscriptions—you only pay for what you use via token deposits.' },
              { q: 'What is OpenClaw?', a: 'OpenClaw is the open-source AI agent framework that powers your instances. SpawnClaw handles deployment so you can focus on building.' },
            ].map((faq, i) => (
              <div
                key={i}
                className="card cursor-pointer"
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
              >
                <div className="flex justify-between items-center">
                  <span className="font-medium text-dark">{faq.q}</span>
                  <span className={`text-accent transition-transform ${openFaq === i ? 'rotate-180' : ''}`}>▼</span>
                </div>
                {openFaq === i && <p className="text-muted text-sm mt-3">{faq.a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-24 bg-gray-50 border-t border-border relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.02]" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M100 20 Q 140 60 100 100 Q 60 140 100 180' fill='none' stroke='%23dc2626' stroke-width='2'/%3E%3C/svg%3E")`,
          backgroundSize: '40%',
        }} />
        <div className="relative max-w-2xl mx-auto px-4 text-center">
          <h2 className="heading-display text-3xl md:text-4xl mb-4">Ready to launch your OpenClaw assistant?</h2>
          <p className="text-muted mb-8">Get started in under a minute. No credit card required.</p>
          <button onClick={handleGetStarted} className="btn-primary text-base px-8 py-3.5 inline-block">
            Get Your Assistant
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-border py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="text-muted text-sm">© {new Date().getFullYear()} SpawnClaw. All rights reserved.</div>
          <div className="flex gap-6">
            <a href="#" className="text-muted hover:text-dark text-sm">Privacy Policy</a>
            <a href="#" className="text-muted hover:text-dark text-sm">Terms of Service</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
