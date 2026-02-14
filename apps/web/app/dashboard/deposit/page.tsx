"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [packages, setPackages] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadData();
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      const data = await apiClient.getBalance();
      setPackages(data.packages);
    } catch (e) {
      setPackages(0);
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
          <p className="text-muted mb-6">Connect your wallet to add funds</p>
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
          Add Funds
        </h1>
        <p className="text-muted text-sm">
          Add USDC to your account to create agent instances
        </p>
      </div>

      {/* Current Balance */}
      <div className="bg-white border border-border rounded-xl p-5 mb-6">
        <h2 className="font-display font-semibold text-base text-dark mb-1">
          Platform Balance
        </h2>
        <p className="text-muted text-xs mb-4">
          Available instances you can create
        </p>
        <div className="flex items-end gap-3">
          <span className="text-3xl font-bold text-dark">
            {loading ? "..." : packages}
          </span>
          <span className="text-sm text-muted pb-1">
            instance{packages !== 1 ? "s" : ""} available
          </span>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-2 gap-4 mb-6">
        {/* Create Instance */}
        <div className="bg-white border border-border rounded-xl p-5">
          <div className="w-10 h-10 rounded-full bg-highlight/10 flex items-center justify-center mb-4">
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
          <h3 className="font-display font-semibold text-dark mb-2">
            Create Instance
          </h3>
          <p className="text-sm text-muted mb-4">
            Create a new AI agent instance. Payment is processed instantly via
            USDC.
          </p>
          <Link
            href="/dashboard/create"
            className="block w-full py-3 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm text-center transition-colors"
          >
            Create Now
          </Link>
        </div>

        {/* Buy Credits */}
        <div className="bg-white border border-border rounded-xl p-5">
          <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center mb-4">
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
          <h3 className="font-display font-semibold text-dark mb-2">
            Buy Credits
          </h3>
          <p className="text-sm text-muted mb-4">
            Purchase AI credits for your instances. Payment is processed
            instantly via USDC.
          </p>
          <Link
            href="/dashboard/credits"
            className="block w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-full font-bold text-sm text-center transition-colors"
          >
            Buy Credits
          </Link>
        </div>
      </div>

      {/* How it works */}
      <div className="bg-light-gray rounded-xl p-5">
        <h3 className="font-display font-semibold text-dark mb-4">
          How it works
        </h3>
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-highlight text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              1
            </div>
            <div>
              <p className="text-sm text-dark font-medium">
                Choose what to buy
              </p>
              <p className="text-xs text-muted">
                Create an instance or buy credits
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-highlight text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              2
            </div>
            <div>
              <p className="text-sm text-dark font-medium">Pay with USDC</p>
              <p className="text-xs text-muted">
                Payment is processed instantly via x402
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-highlight text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              3
            </div>
            <div>
              <p className="text-sm text-dark font-medium">Get started</p>
              <p className="text-xs text-muted">
                Your account is credited automatically
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
