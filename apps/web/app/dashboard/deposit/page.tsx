"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [balance, setBalance] = useState<number>(0);
  const [credits, setCredits] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadData();
    } else {
      // Clear data when disconnected
      apiClient.clearToken();
      setBalance(0);
      setCredits(0);
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      const [balanceData, creditData] = await Promise.all([
        apiClient.getBalance(),
        apiClient.getCredits().catch(() => ({ credits: 0 })),
      ]);
      setBalance(balanceData.balance);
      setCredits(creditData.credits);
    } catch (e) {
      setBalance(0);
      setCredits(0);
    } finally {
      setLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Connect your wallet to view your account
          </p>
          <Link href="/" className="btn-primary">
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display font-bold text-2xl text-dark mb-1">
          Account Overview
        </h1>
        <p className="text-muted text-sm">
          View your balance and add funds via instant USDC payments
        </p>
      </div>

      {/* Current Balances */}
      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <div className="bg-white border border-border rounded-xl p-5">
          <h2 className="font-display font-semibold text-base text-dark mb-1">
            Account Balance
          </h2>
          <p className="text-muted text-xs mb-3">
            USD balance for creating instances
          </p>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-bold text-dark">
              ${loading ? "..." : balance.toFixed(2)}
            </span>
          </div>
          <Link
            href="/dashboard/create"
            className="mt-4 inline-block text-sm text-highlight hover:underline"
          >
            Create Instance →
          </Link>
        </div>

        <div className="bg-white border border-border rounded-xl p-5">
          <h2 className="font-display font-semibold text-base text-dark mb-1">
            AI Credits
          </h2>
          <p className="text-muted text-xs mb-3">Credits for AI model usage</p>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-bold text-dark">
              {loading ? "..." : credits.toLocaleString()}
            </span>
          </div>
          <Link
            href="/dashboard/credits"
            className="mt-4 inline-block text-sm text-purple-600 hover:underline"
          >
            Buy Credits →
          </Link>
        </div>
      </div>

      {/* How to Add Funds */}
      <div className="bg-white border border-border rounded-xl p-5 mb-6">
        <h2 className="font-display font-semibold text-base text-dark mb-4">
          How to Add Funds
        </h2>
        <p className="text-sm text-muted mb-6">
          We use x402 for instant USDC payments. No manual deposits needed -
          just create an instance or buy credits and pay directly with USDC from
          your wallet.
        </p>

        <div className="grid md:grid-cols-2 gap-4">
          <Link
            href="/dashboard/create"
            className="block p-5 border-2 border-highlight rounded-xl hover:bg-highlight/5 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-highlight/10 flex items-center justify-center mb-3">
              <svg
                className="w-5 h-5 text-highlight"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4v16m8-8H4"
                />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-dark mb-1">
              Create Instance
            </h3>
            <p className="text-xs text-muted">
              $15 per instance. Pay with USDC instantly.
            </p>
          </Link>

          <Link
            href="/dashboard/credits"
            className="block p-5 border-2 border-purple-500 rounded-xl hover:bg-purple-50 transition-colors"
          >
            <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center mb-3">
              <svg
                className="w-5 h-5 text-purple-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-dark mb-1">
              Buy Credits
            </h3>
            <p className="text-xs text-muted">
              Purchase AI credits. Pay with USDC instantly.
            </p>
          </Link>
        </div>
      </div>
    </div>
  );
}
