'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import ConnectWallet from './ConnectWallet';
import { useWallet } from './WalletProvider';

export default function Navbar() {
  const pathname = usePathname();
  const isDashboard = pathname?.startsWith('/dashboard');
  const { isConnected } = useWallet();

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-10">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-xl font-display font-bold tracking-tight text-dark">
                Spawn<span className="text-accent">Claw</span>
              </span>
            </Link>
            <div className="hidden sm:flex sm:gap-6">
              <Link href="/#features" className="text-sm font-medium text-muted hover:text-dark transition-colors">
                About
              </Link>
              <Link href="/#pricing" className="text-sm font-medium text-muted hover:text-dark transition-colors">
                Pricing
              </Link>
              <Link href="/#faq" className="text-sm font-medium text-muted hover:text-dark transition-colors">
                FAQ
              </Link>
              {isConnected && !isDashboard && (
                <Link href="/dashboard" className="text-sm font-medium text-muted hover:text-dark transition-colors">
                  Dashboard
                </Link>
              )}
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
