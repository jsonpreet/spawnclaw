"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "./WalletProvider";

const LANDING_URL =
  process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:6700";

export function DashboardNav() {
  const pathname = usePathname();
  const { address, disconnect } = useWallet();

  const navItems = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/dashboard/create", label: "Create Instance" },
    { href: "/dashboard/deposit", label: "Deposit" },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-10">
            <a href={LANDING_URL} className="flex items-center gap-2">
              <span className="text-xl font-display font-bold tracking-tight text-dark">
                Spawn<span className="text-accent">Claw</span>
              </span>
            </a>
            <div className="hidden sm:flex sm:gap-6">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm font-medium transition-colors ${
                    pathname === item.href
                      ? "text-accent"
                      : "text-muted hover:text-dark"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {address && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-50 border border-border">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-sm font-mono text-muted">
                  {address.slice(0, 6)}...{address.slice(-4)}
                </span>
              </div>
            )}
            <button
              onClick={disconnect}
              className="text-sm font-medium text-muted hover:text-dark transition-colors"
            >
              Disconnect
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
