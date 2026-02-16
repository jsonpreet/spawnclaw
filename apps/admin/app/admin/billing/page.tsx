"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";

interface Transaction {
  id: string;
  userId: string;
  wallet: string;
  type: string;
  category: string;
  description: string;
  amount: number;
  currency: string;
  chain?: string;
  txHash?: string;
  status?: string;
  x402PaymentId?: string;
  facilitator?: string;
  createdAt: string;
}

export default function AdminBillingPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadBilling();
  }, []);

  const loadBilling = async () => {
    try {
      const data = await adminApi.getBilling();
      setTransactions(data);
    } catch (err) {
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
      (filter === "credits" && tx.category === "credits") ||
      (filter === "x402" && !!tx.x402PaymentId) ||
      (filter === "failed" && tx.status === "failed") ||
      (filter === "pending" && tx.status === "pending");
    const matchesSearch =
      searchQuery === "" ||
      tx.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.wallet?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.x402PaymentId?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const totalDeposits = transactions
    .filter((t) => t.type === "deposit")
    .reduce((s, t) => s + t.amount, 0);
  const totalPayments = transactions
    .filter((t) => t.type === "payment")
    .reduce((s, t) => s + Math.abs(t.amount), 0);
  const totalCreditsIssued = transactions
    .filter((t) => t.category === "credits" && t.amount > 0)
    .reduce((s, t) => s + t.amount, 0);
  const totalRevenue = totalDeposits;
  const failedCount = transactions.filter((t) => t.status === "failed").length;
  const pendingCount = transactions.filter(
    (t) => t.status === "pending",
  ).length;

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

  const shortWallet = (w: string | null | undefined) =>
    w ? `${w.slice(0, 6)}...${w.slice(-4)}` : "-";

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">Billing</h1>
          <p className="text-muted text-sm mt-1">All platform transactions</p>
        </div>
        <span className="text-sm text-muted">{transactions.length} total</span>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
        {[
          {
            label: "Total Deposits",
            value: `$${totalRevenue.toFixed(2)}`,
            color: "text-emerald-600",
          },
          {
            label: "Instance Payments",
            value: `$${totalPayments.toFixed(2)}`,
            color: "text-red-600",
          },
          {
            label: "Credits Issued",
            value: String(totalCreditsIssued),
            color: "text-highlight",
          },
          {
            label: "Transactions",
            value: String(transactions.length),
            color: "text-dark",
          },
          {
            label: "Failed",
            value: String(failedCount),
            color: failedCount > 0 ? "text-red-600" : "text-gray-400",
          },
          {
            label: "Pending",
            value: String(pendingCount),
            color: pendingCount > 0 ? "text-yellow-600" : "text-gray-400",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white border border-border rounded-2xl p-5"
          >
            <div className="text-xs text-muted uppercase tracking-wider mb-1">
              {stat.label}
            </div>
            <div className={`text-2xl font-bold ${stat.color}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Transaction table */}
      <div className="bg-white border border-border rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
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
                placeholder="Search wallet, type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-light-gray border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight w-[200px]"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="bg-light-gray border border-border rounded-lg px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            >
              <option value="all">All Types</option>
              <option value="deposits">Deposits</option>
              <option value="payments">Payments</option>
              <option value="credits">Credits</option>
              <option value="x402">x402 Payments</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted text-sm">No transactions found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Payment Details</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tx) => {
                  const amt = getAmountDisplay(tx);
                  return (
                    <tr
                      key={tx.id}
                      className="border-b border-border last:border-0 hover:bg-light-gray transition-colors"
                    >
                      <td className="px-5 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border ${getTypeColor(tx)}`}
                        >
                          {getTypeLabel(tx)}
                        </span>
                        {tx.status && tx.status !== "completed" && (
                          <span
                            className={`ml-1.5 inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              tx.status === "failed"
                                ? "bg-red-100 text-red-700"
                                : tx.status === "pending"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {tx.status}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span className="font-mono text-xs text-dark">
                          {shortWallet(tx.wallet)}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="text-dark">{tx.description}</div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="text-xs space-y-0.5">
                          {tx.x402PaymentId && (
                            <div className="text-muted">
                              <span className="font-medium text-highlight">
                                x402:
                              </span>{" "}
                              <span className="font-mono">
                                {tx.x402PaymentId.slice(0, 16)}...
                              </span>
                            </div>
                          )}
                          {tx.facilitator && (
                            <div className="text-muted">
                              <span className="font-medium">Facilitator:</span>{" "}
                              <span className="font-mono text-[10px]">
                                {tx.facilitator
                                  .replace("https://", "")
                                  .slice(0, 20)}
                                ...
                              </span>
                            </div>
                          )}
                          {tx.txHash && !tx.x402PaymentId && (
                            <div className="text-muted font-mono">
                              {tx.txHash.slice(0, 10)}...{tx.txHash.slice(-6)}
                            </div>
                          )}
                          {tx.chain && (
                            <div className="text-muted">
                              <span className="font-medium">Network:</span>{" "}
                              {tx.chain}
                            </div>
                          )}
                          {!tx.x402PaymentId && !tx.txHash && !tx.chain && (
                            <span className="text-muted">-</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className={`font-semibold ${amt.color}`}>
                          {amt.text}
                        </span>
                        {amt.suffix && (
                          <span className="text-[10px] text-muted ml-1">
                            {amt.suffix}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-muted text-xs whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleDateString()}
                        <div className="text-[10px]">
                          {new Date(tx.createdAt).toLocaleTimeString()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
