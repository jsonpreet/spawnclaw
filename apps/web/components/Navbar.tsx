'use client';

import Link from 'next/link';
import { ConnectWallet } from './ConnectWallet';

export function Navbar() {
  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-20 items-center">
          <div className="flex items-center gap-12">
            <Link href="/" className="flex items-center gap-2 group">
              <span className="text-2xl font-display font-bold tracking-tighter text-dark">
                Spawn<span className="text-highlight group-hover:text-highlight-hover transition-colors">Claw</span>
              </span>
            </Link>
            <div className="hidden sm:flex sm:gap-8">
              <Link href="#services" className="text-sm font-bold text-muted hover:text-highlight transition-colors">
                Services
              </Link>
              <Link href="#pricing" className="text-sm font-bold text-muted hover:text-highlight transition-colors">
                Pricing
              </Link>
              <Link href="#faq" className="text-sm font-bold text-muted hover:text-highlight transition-colors">
                FAQ
              </Link>
            </div>
          </div>
          <div className="flex items-center">
            <ConnectWallet />
          </div>
        </div>
      </div>
    </nav>
  );
}
