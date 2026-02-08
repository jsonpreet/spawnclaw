"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ConnectWallet } from "./ConnectWallet";

export function Navbar() {
  const [tokenPrice, setTokenPrice] = useState<string | null>("$1000");
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

  useEffect(() => {
    async function fetchPrice() {
      try {
        const res = await fetch(`${API_URL}/api/pricing`);
        if (res.ok) {
          const data = await res.json();
          const price =
            data.chains.base?.tokenPriceUsd ||
            data.chains.solana?.tokenPriceUsd;
          if (price) {
            setTokenPrice(`$${price.toFixed(6)}`);
          }
        }
      } catch (err) {
        console.error("Failed to fetch token price:", err);
      }
    }

    fetchPrice();
    const interval = setInterval(fetchPrice, 60000);
    return () => clearInterval(interval);
  }, [API_URL]);

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-20 items-center">
          <div className="flex items-center gap-12">
            <Link href="/" className="flex items-center gap-2 group">
              <img
                src="/logo.png"
                alt="SpawnClaw Logo"
                className="w-8 h-8 group-hover:scale-105 transition-transform"
              />
              <span className="text-2xl font-display font-bold tracking-tighter text-dark">
                Spawn
                <span className="text-highlight group-hover:text-highlight-hover transition-colors">
                  Claw
                </span>
              </span>
            </Link>
            <div className="hidden sm:flex sm:gap-8">
              <Link
                href="#pricing"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Pricing
              </Link>
              <Link
                href="#how-it-works"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                How It Works
              </Link>
              <Link
                href="#services"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Services
              </Link>
              <Link
                href="#faq"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                FAQ
              </Link>
              <Link
                href="#contact"
                className="text-sm font-bold text-muted hover:text-highlight transition-colors"
              >
                Contact
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {tokenPrice && (
              <div className="hidden lg:flex items-center gap-2 px-4 py-2 rounded-full bg-light-gray border border-border">
                <span className="w-2 h-2 rounded-full bg-brand-green animate-pulse" />
                <span className="text-sm font-bold text-muted">$SPAWNCLAW</span>
                <span className="text-sm font-bold text-highlight">
                  {tokenPrice}
                </span>
              </div>
            )}
            <ConnectWallet />
          </div>
        </div>
      </div>
    </nav>
  );
}
