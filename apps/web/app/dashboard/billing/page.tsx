"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";

interface Transaction {
  id: string;
  type: string;
  category: string;
  description: string;
  amount: number;
  currency: string;
  chain?: string;
  txHash?: string;
  status?: string;
  createdAt: string;
}

export default function BillingPage() {
  const { address, isConnected } = useWallet();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadBilling();
      // Refresh every 10 seconds
      const interval = setInterval(loadBilling, 10000);
      return () => clearInterval(interval);
    }
  }, [isConnected, address]);

  const loadBilling = async () => {
    try {
      setError(null);
      const data = await apiClient.getBilling();
      setTransactions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load billing");
      console.error("Failed to load billing:", err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = transactions.filter((tx) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "deposits" && tx.type === "deposit") ||
      (filter === "payments" && tx.type === "payment") ||
      (filter === "credits" && tx.category === "credits");
    const matchesSearch =
      searchQuery === "" ||
      tx.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.type.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const totalDeposits = transactions
    .filter((t) => t.type === "deposit")
    .reduce((s, t) => s + t.amount, 0);
  const totalPayments = transactions
    .filter((t) => t.type === "payment")
    .reduce((s, t) => s + Math.abs(t.amount), 0);
  const totalCreditsEarned = transactions
    .filter((t) => t.category === "credits" && t.amount > 0)
    .reduce((s, t) => s + t.amount, 0);

  const getTypeColor = (tx: Transaction) => {
    if (tx.type === "deposit")
      return "bg-emerald-50 text-emerald-600 border-emerald-200";
    if (tx.type === "payment") return "bg-red-50 text-red-600 border-red-200";
    if (tx.type === "purchase")
      return "bg-blue-50 text-blue-600 border-blue-200";
    if (tx.type === "free_monthly")
      return "bg-purple-50 text-purple-600 border-purple-200";
    if (tx.type === "admin_grant")
      return "bg-amber-50 text-amber-600 border-amber-200";
    if (tx.type === "ai_usage")
      return "bg-gray-50 text-gray-600 border-gray-200";
    if (tx.type === "allocate")
      return "bg-cyan-50 text-cyan-600 border-cyan-200";
    return "bg-gray-50 text-muted border-border";
  };

  const getTypeLabel = (tx: Transaction) => {
    switch (tx.type) {
      case "deposit":
        return "Deposit";
      case "payment":
        return "Payment";
      case "purchase":
        return "Credit Purchase";
      case "free_monthly":
        return "Free Credits";
      case "admin_grant":
        return "Admin Grant";
      case "ai_usage":
        return "AI Usage";
      case "allocate":
        return "Instance Allocation";
      default:
        return tx.type;
    }
  };

  const getAmountDisplay = (tx: Transaction) => {
    if (tx.currency === "credits") {
      return {
        text: `${tx.amount > 0 ? "+" : ""}${tx.amount}`,
        suffix: "credits",
        color: tx.amount > 0 ? "text-emerald-600" : "text-red-600",
      };
    }
    return {
      text: `${tx.amount > 0 ? "+" : ""}$${Math.abs(tx.amount).toFixed(2)}`,
      suffix: "",
      color: tx.amount > 0 ? "text-emerald-600" : "text-red-600",
    };
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Please connect your wallet to view billing
          </p>
          <Link href="/" className="btn-primary">
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  if (error && !loading) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-red-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
              />
            </svg>
          </div>
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Failed to Load Billing
          </h2>
          <p className="text-muted mb-6">{error}</p>
          <button onClick={loadBilling} className="btn-primary">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display font-bold text-2xl text-dark mb-6">
        Billing
      </h1>

      {/* Summary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Total Deposited
          </div>
          <div className="text-2xl font-bold text-emerald-600">
            ${totalDeposits.toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Total Spent
          </div>
          <div className="text-2xl font-bold text-red-600">
            ${totalPayments.toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Credits Earned
          </div>
          <div className="text-2xl font-bold text-highlight">
            {totalCreditsEarned}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-base text-dark">
            Transactions
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <svg
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                />
              </svg>
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-light-gray border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-highlight w-[160px]"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-light-gray border border-border rounded-lg px-3 py-2 text-sm text-dark focus:outline-none focus:ring-1 focus:ring-highlight"
            >
              <option value="all">All</option>
              <option value="deposits">Deposits</option>
              <option value="payments">Payments</option>
              <option value="credits">Credits</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-12 h-12 rounded-xl bg-highlight/10 flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-6 h-6 text-highlight"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"
                />
              </svg>
            </div>
            <p className="text-muted text-sm">No transactions found.</p>
          </div>
        ) : (
          <div className="divide-y divide-border -mx-6">
            {filtered.map((tx) => {
              const amt = getAmountDisplay(tx);
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between py-3.5 px-6 hover:bg-light-gray transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border shrink-0 ${getTypeColor(tx)}`}
                    >
                      {getTypeLabel(tx)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm text-dark truncate">
                        {tx.description}
                      </div>
                      <div className="text-xs text-muted flex items-center gap-1.5">
                        <span>
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </span>
                        {tx.chain && (
                          <>
                            <span>·</span>
                            <span className="capitalize">{tx.chain}</span>
                          </>
                        )}
                        {tx.txHash && (
                          <>
                            <span>·</span>
                            <span className="font-mono">
                              {tx.txHash.slice(0, 8)}...{tx.txHash.slice(-4)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <div className={`text-sm font-semibold ${amt.color}`}>
                      {amt.text}
                    </div>
                    {amt.suffix && (
                      <div className="text-[10px] text-muted">{amt.suffix}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
