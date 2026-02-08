"use client";

import { useWallet } from "./WalletProvider";

const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL || "http://localhost:6701";

export function ConnectWallet() {
  const { address, isConnected, connect, disconnect, isConnecting } =
    useWallet();

  if (isConnected && address) {
    return (
      <div className="flex items-center gap-4">
        <a
          href={`${DASHBOARD_URL}/dashboard`}
          className="text-sm font-bold text-highlight hover:text-highlight-hover transition-colors"
        >
          Dashboard
        </a>
        <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-light-gray border border-border">
          <div className="w-2 h-2 rounded-full bg-brand-green" />
          <span className="text-sm font-mono font-bold text-dark">
            {address.slice(0, 6)}...{address.slice(-4)}
          </span>
        </div>
        <button
          onClick={disconnect}
          className="text-xs font-bold text-muted hover:text-dark transition-colors"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      disabled={isConnecting}
      className="btn-primary text-sm font-bold px-6"
    >
      {isConnecting ? "Connecting..." : "Connect Wallet"}
    </button>
  );
}
