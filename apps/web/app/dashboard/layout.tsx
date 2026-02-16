"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { useDynamicContext } from "@dynamic-labs/sdk-react-core";
import { isEthereumWallet } from "@dynamic-labs/ethereum";
import { apiClient } from "@/lib/api";

const navItems = [
  {
    href: "/dashboard",
    label: "Hub",
    icon: "M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z",
  },
  {
    href: "/dashboard/instances",
    label: "Instances",
    icon: "M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01",
  },
  {
    href: "/dashboard/analytics",
    label: "Analytics",
    icon: "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
  },
  {
    href: "/dashboard/chat",
    label: "Chat",
    icon: "M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z",
  },
  {
    href: "/dashboard/files",
    label: "Files",
    icon: "M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z",
  },
  {
    href: "/dashboard/crons",
    label: "Crons",
    icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  {
    href: "/dashboard/deposit",
    label: "Deposit",
    icon: "M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  {
    href: "/dashboard/credits",
    label: "AI Credits",
    icon: "M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z",
  },
  {
    href: "/dashboard/billing",
    label: "Billing",
    icon: "M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2zM10 8.5a.5.5 0 11-1 0 .5.5 0 011 0zm5 5a.5.5 0 11-1 0 .5.5 0 011 0z",
  },
  {
    href: "/dashboard/settings",
    label: "Settings",
    icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z",
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isConnected, address, disconnect, connect, isConnecting } =
    useWallet();
  const { primaryWallet } = useDynamicContext();
  const [credits, setCredits] = useState<{
    balance: number;
    monthlyFree: number;
  } | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [platformBalance, setPlatformBalance] = useState<{
    balance: number;
    totalDeposits: number;
    totalPayments: number;
  } | null>(null);

  const loadPlatformBalance = useCallback(async () => {
    if (!address) return;
    try {
      const data = await apiClient.getBalance();
      setPlatformBalance({
        balance: data.balance,
        totalDeposits: data.totalDeposits,
        totalPayments: data.totalPayments,
      });
    } catch {
      setPlatformBalance({ balance: 0, totalDeposits: 0, totalPayments: 0 });
    }
  }, [address]);

  useEffect(() => {
    if (isConnected && address && primaryWallet) {
      apiClient.setToken(address);

      // Set wallet signer for x402 payments
      apiClient.setWalletSigner({
        address: primaryWallet.address,
        signTypedData: async (domain, types, primaryType, message) => {
          if (!isEthereumWallet(primaryWallet)) {
            throw new Error("Wallet does not support typed data signing");
          }
          const walletClient = await primaryWallet.getWalletClient();

          // Switch to the correct chain if needed (x402 payments require Base chain)
          const targetChainId = domain?.chainId ? Number(domain.chainId) : 8453;
          const currentChainId = await walletClient.getChainId();

          if (currentChainId !== targetChainId) {
            try {
              await walletClient.switchChain({ id: targetChainId });
            } catch (switchError: any) {
              // If chain not added, add it (Base mainnet)
              if (switchError.code === 4902) {
                await walletClient.addChain({
                  chain: {
                    id: 8453,
                    name: "Base",
                    nativeCurrency: {
                      name: "Ethereum",
                      symbol: "ETH",
                      decimals: 18,
                    },
                    rpcUrls: {
                      default: { http: ["https://mainnet.base.org"] },
                    },
                    blockExplorers: {
                      default: {
                        name: "BaseScan",
                        url: "https://basescan.org",
                      },
                    },
                  },
                });
                await walletClient.switchChain({ id: targetChainId });
              } else {
                throw switchError;
              }
            }
          }

          return walletClient.signTypedData({
            account: primaryWallet.address as `0x${string}`,
            domain: domain as any,
            types: types as any,
            primaryType,
            message: message as any,
          });
        },
      });

      apiClient
        .getCredits()
        .then((d) =>
          setCredits({ balance: d.credits, monthlyFree: d.monthlyFree || 500 }),
        )
        .catch(() => {});
      loadPlatformBalance();
    } else {
      // Clear token and credits when disconnected
      apiClient.clearToken();
      apiClient.setWalletSigner(null);
      setCredits(null);
      setPlatformBalance(null);
    }
  }, [isConnected, address, primaryWallet, loadPlatformBalance]);

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-light-gray">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center gap-2 mb-2">
              <img src="/logo.png" alt="SpawnClaw Logo" className="w-10 h-10" />
              <h1 className="font-display font-bold text-3xl tracking-tight text-dark">
                Spawn<span className="text-highlight">Claw</span>
              </h1>
            </div>
            <p className="text-muted text-sm mt-2">Command Center</p>
          </div>
          <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
            <p className="text-sm text-muted mb-4 text-center">
              Connect your wallet to access the dashboard.
            </p>
            <button
              onClick={connect}
              disabled={isConnecting}
              className="w-full py-3 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm transition-all duration-300 disabled:opacity-50"
            >
              {isConnecting ? "Connecting..." : "Connect Wallet"}
            </button>
            <Link
              href="/"
              className="block text-center text-sm text-muted hover:text-dark mt-4 transition-colors"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard";
    }
    if (href === "/dashboard/instances") {
      return (
        pathname === "/dashboard/instances" ||
        pathname?.startsWith("/dashboard/instances/") ||
        pathname?.startsWith("/dashboard/create")
      );
    }
    return pathname?.startsWith(href);
  };

  const creditsPercent = credits
    ? Math.min(100, Math.round((credits.balance / 1000) * 100)) // Relative to $10 baseline
    : 0;

  return (
    <div className="flex min-h-screen">
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 flex items-center gap-2 p-3 bg-white border-b border-border overflow-x-auto">
        <Link
          href="/"
          className="font-display font-bold text-sm text-dark mr-2 shrink-0"
        >
          Spawn<span className="text-highlight">Claw</span>
        </Link>
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              isActive(item.href)
                ? "bg-highlight text-white"
                : "text-muted hover:text-dark hover:bg-light-gray"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {/* Desktop sidebar */}
      <aside className="w-60 bg-white border-r border-border shrink-0 hidden md:flex flex-col h-screen sticky top-0">
        <div className="p-5 border-b border-border">
          <Link href="/" className="flex items-center gap-2 mb-0.5">
            <img src="/logo.png" alt="SpawnClaw Logo" className="w-6 h-6" />
            <h1 className="font-display font-bold text-lg tracking-tight text-dark">
              Spawn<span className="text-highlight">Claw</span>
            </h1>
          </Link>
          <p className="text-xs text-muted">Command Center</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive(item.href)
                  ? "bg-highlight text-white"
                  : "text-muted hover:text-dark hover:bg-light-gray"
              }`}
            >
              <svg
                className="w-[18px] h-[18px] shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={item.icon}
                />
              </svg>
              {item.label}
            </Link>
          ))}
        </nav>

        {/* New Instance Button */}
        <div className="px-4 pb-2">
          <Link
            href="/dashboard/create"
            className="flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-lg text-sm font-bold transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.5v15m7.5-7.5h-15"
              />
            </svg>
            New Instance
          </Link>
        </div>

        {/* Platform balance */}
        {platformBalance !== null && (
          <div className="px-4 pb-2">
            <div className="bg-light-gray rounded-xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-dark">USDC</span>
                <button
                  onClick={loadPlatformBalance}
                  className="text-[10px] text-highlight hover:underline"
                >
                  Refresh
                </button>
              </div>
              <div className="text-lg font-bold text-dark leading-tight">
                ${platformBalance?.balance?.toFixed(2) ?? "0.00"}
              </div>
              <div className="text-[11px] text-muted mt-1 space-y-0.5">
                <div className="flex justify-between">
                  <span>Deposited:</span>
                  <span className="text-green-600">
                    +${(platformBalance?.totalDeposits ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Spent:</span>
                  <span className="text-red-500">
                    -${(platformBalance?.totalPayments ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>
              <Link
                href="/dashboard/deposit"
                className="text-[10px] text-highlight hover:underline mt-2 inline-block"
              >
                Deposit tokens
              </Link>
            </div>
          </div>
        )}

        {/* Credits progress bar */}
        {credits && (
          <div className="px-4 pb-3">
            <div className="bg-light-gray rounded-xl p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-dark">
                  AI Credits
                </span>
                <span className="text-xs text-muted">
                  {credits.balance} credits
                </span>
              </div>
              <div className="w-full bg-border rounded-full h-2">
                <div
                  className="h-2 rounded-full transition-all duration-500 bg-highlight"
                  style={{ width: `${Math.min(creditsPercent, 100)}%` }}
                />
              </div>
              <Link
                href="/dashboard/credits"
                className="text-[10px] text-highlight hover:underline mt-1.5 inline-block"
              >
                Manage credits
              </Link>
            </div>
          </div>
        )}

        {/* Profile section */}
        <div className="p-4 border-t border-border relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-light-gray transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-highlight to-purple-500 flex items-center justify-center text-white font-bold text-sm">
              {address?.slice(0, 2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-dark truncate">
                {address
                  ? `${address.slice(0, 6)}...${address.slice(-4)}`
                  : "Not connected"}
              </div>
              <div className="text-[10px] text-muted">Connected</div>
            </div>
            <svg
              className={`w-4 h-4 text-muted transition-transform ${showProfileMenu ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.5 8.25l-7.5 7.5-7.5-7.5"
              />
            </svg>
          </button>

          {showProfileMenu && (
            <div className="absolute bottom-full left-4 right-4 mb-2 bg-white border border-border rounded-xl shadow-lg overflow-hidden z-50">
              <div className="px-3 py-2 border-b border-border">
                <div className="text-[10px] text-muted uppercase tracking-wider mb-0.5">
                  Wallet Address
                </div>
                <div className="text-xs font-mono text-dark">
                  {address?.slice(0, 6)}...{address?.slice(-4)}
                </div>
              </div>
              <Link
                href="/"
                onClick={() => setShowProfileMenu(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-dark hover:bg-light-gray transition-colors"
              >
                <svg
                  className="w-4 h-4 text-muted"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                  />
                </svg>
                Home
              </Link>
              <button
                onClick={() => {
                  disconnect();
                  setShowProfileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
                  />
                </svg>
                Disconnect
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 bg-light-gray min-w-0 md:pt-0 pt-14">
        <div className="p-6 md:p-8">{children}</div>
      </main>
    </div>
  );
}
