"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";

const LANDING_URL =
  process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:6700";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard", label: "Instances" },
  { href: "/dashboard/deposit", label: "Deposit" },
  { href: "/dashboard/credits", label: "Credits" },
  { href: "/dashboard/create", label: "Create" },
  { href: "#", label: "Settings" },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isConnected } = useWallet();

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card text-center py-12 max-w-md mx-4">
          <h2 className="heading-display text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Please connect your crypto wallet to access the Command Center
          </p>
          <a href={LANDING_URL} className="btn-primary inline-block">
            Go to Home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <div className="md:hidden flex gap-2 p-4 bg-white border-b border-border overflow-x-auto">
        {navItems.map((item) => (
          <Link
            key={item.href + item.label}
            href={item.href}
            className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${
              (item.href === "/dashboard" &&
                (pathname === "/dashboard" ||
                  pathname?.startsWith("/dashboard/instances/"))) ||
              (item.href === "/dashboard/create" &&
                pathname?.startsWith("/dashboard/create")) ||
              (item.href === "/dashboard/deposit" &&
                pathname?.startsWith("/dashboard/deposit")) ||
              (item.href === "/dashboard/credits" &&
                pathname?.startsWith("/dashboard/credits"))
                ? "bg-accent text-white"
                : "bg-gray-100 text-muted hover:bg-gray-200"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>
      <aside className="w-56 bg-gray-800 text-white flex-shrink-0 hidden md:flex flex-col">
        <div className="p-4 border-b border-gray-700">
          <a
            href={LANDING_URL}
            className="font-display font-bold text-lg hover:text-accent transition-colors"
          >
            Spawn<span className="text-accent">Claw</span>
          </a>
        </div>
        <nav className="p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive =
              item.href === "/dashboard/create"
                ? pathname?.startsWith("/dashboard/create")
                : item.href === "/dashboard/deposit"
                  ? pathname?.startsWith("/dashboard/deposit")
                  : item.href === "/dashboard/credits"
                    ? pathname?.startsWith("/dashboard/credits")
                    : item.href === "/dashboard"
                      ? pathname === "/dashboard" ||
                        pathname?.startsWith("/dashboard/instances/")
                      : false;
            return (
              <Link
                key={item.href + item.label}
                href={item.href}
                className={`px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-accent text-white"
                    : "text-gray-300 hover:bg-gray-700"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="flex-1 bg-gray-50 min-w-0">
        <div className="p-6 md:p-8">{children}</div>
      </main>
    </div>
  );
}
