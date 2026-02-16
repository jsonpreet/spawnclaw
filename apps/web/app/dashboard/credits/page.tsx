"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, formatError } from "@/lib/api";
import Link from "next/link";
import { toast } from "sonner";

export default function CreditsPage() {
  const { address, isConnected } = useWallet();
  const [credits, setCredits] = useState<number | null>(null);
  const [instanceCredits, setInstanceCredits] = useState(0);
  const [storedCredits, setStoredCredits] = useState(0);
  const [monthlyFree, setMonthlyFree] = useState(0);
  const [instanceCount, setInstanceCount] = useState(0);
  const [totalUsed, setTotalUsed] = useState(0);
  const [packages, setPackages] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<any>(null);
  const [couponError, setCouponError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadData();
    } else {
      // Clear credits when disconnected
      apiClient.clearToken();
      setCredits(null);
      setMonthlyFree(0);
      setHistory([]);
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      const [creditData, pkgs, hist] = await Promise.all([
        apiClient.getCredits().catch(() => ({
          credits: 0,
          instanceCredits: 0,
          storedCredits: 0,
          monthlyFreeCredits: 500,
          instanceCount: 0,
          totalUsed: 0,
        })),
        apiClient.getCreditPackages().catch(() => []),
        apiClient.getCreditHistory().catch(() => []),
      ]);
      setCredits(creditData.credits);
      setInstanceCredits(creditData.instanceCredits || 0);
      setStoredCredits(creditData.storedCredits || 0);
      setMonthlyFree(creditData.monthlyFreeCredits || 500);
      setInstanceCount(creditData.instanceCount || 0);
      setTotalUsed(creditData.totalUsed || 0);
      setPackages(pkgs);
      setHistory(hist);
    } catch (err) {
      console.error("Failed to load credits:", err);
    } finally {
      setLoading(false);
    }
  };

  const validateCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponError("");
    setCouponResult(null);
    try {
      const result = await apiClient.validateCoupon(couponCode.trim());
      setCouponResult(result);
      toast.success(
        `Coupon applied: ${result.type === "percent" ? `${result.value}% off` : `$${result.value} off`}`,
      );
    } catch (err) {
      setCouponError(formatError(err));
      toast.error(formatError(err));
    }
  };

  const purchasePackage = async (pkg: any) => {
    setPurchasing(pkg.id);
    setError("");
    setSuccess("");
    try {
      const result = await apiClient.purchaseCredits(
        pkg.id,
        couponResult?.valid ? couponCode.trim() : undefined,
      );
      toast.success(
        `Purchased ${result.creditsAdded} credits! New balance: ${result.newCredits}`,
      );
      setCouponCode("");
      setCouponResult(null);
      await loadData();
      // Notify layout to refresh balance in sidebar
      window.dispatchEvent(new CustomEvent("balanceUpdated"));
    } catch (err) {
      toast.error(formatError(err));
      setError(formatError(err));
    } finally {
      setPurchasing(null);
    }
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Please connect your wallet to view credits
          </p>
          <Link href="/" className="btn-primary">
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="py-10">
      <h1 className="heading-display text-2xl mb-6 text-dark">AI Credits</h1>

      {/* Balance Card */}
      <div className="card mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-muted text-sm mb-1">Your Credit Balance</p>
            <p className="text-4xl font-bold text-dark">{credits ?? 0}</p>
            <p className="text-muted text-sm mt-1">credits</p>
          </div>
          <div className="text-right">
            <p className="text-muted text-sm mb-1">Monthly Free Credits</p>
            <p className="text-xl font-bold text-accent">{monthlyFree}</p>
            <p className="text-muted text-xs mt-1">per month</p>
          </div>
        </div>

        {/* Credits Breakdown */}
        <div className="border-t border-border pt-4 mt-4">
          <p className="text-sm font-medium text-dark mb-2">
            Credits Breakdown
          </p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted">From Instances ({instanceCount})</p>
              <p className="font-semibold text-dark">
                {instanceCredits} credits
              </p>
              <p className="text-xs text-muted">$5 per instance</p>
            </div>
            <div>
              <p className="text-muted">Stored Credits</p>
              <p className="font-semibold text-dark">{storedCredits} credits</p>
            </div>
            <div>
              <p className="text-muted">Total Used</p>
              <p className="font-semibold text-red-600">-{totalUsed} credits</p>
            </div>
            <div>
              <p className="text-muted">Remaining</p>
              <p className="font-semibold text-green-600">
                {credits ?? 0} credits
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <div className="flex items-start gap-3">
            <svg
              className="w-5 h-5 text-red-500 mt-0.5 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <p className="text-red-400 text-sm flex-1">{error}</p>
            <button
              onClick={() => setError("")}
              className="text-red-400 hover:text-red-600 transition-colors"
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4 mb-4">
          <p className="text-green-400 text-sm">{success}</p>
        </div>
      )}

      {/* Credit Packages */}
      <h2 className="font-display font-semibold text-lg mb-4 text-dark">
        Buy Credits
      </h2>
      {packages.length === 0 ? (
        <div className="card text-center py-8 mb-6">
          <p className="text-muted">
            No credit packages available at this time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {packages.map((pkg: any) => {
            const discountedPrice = couponResult?.valid
              ? couponResult.type === "percent"
                ? Number(pkg.price_usd) * (1 - couponResult.value / 100)
                : Math.max(0, Number(pkg.price_usd) - couponResult.value)
              : null;

            return (
              <div
                key={pkg.id}
                className="card hover:border-primary transition-colors"
              >
                <h3 className="font-semibold text-lg mb-1">{pkg.name}</h3>
                {pkg.description && (
                  <p className="text-muted text-sm mb-3">{pkg.description}</p>
                )}
                <div className="mb-3">
                  {discountedPrice !== null ? (
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold text-accent">
                        ${discountedPrice.toFixed(2)}
                      </span>
                      <span className="text-sm text-muted line-through">
                        ${Number(pkg.price_usd).toFixed(2)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-2xl font-bold text-dark">
                      ${Number(pkg.price_usd).toFixed(2)}
                    </span>
                  )}
                </div>
                <p className="text-muted text-sm mb-4">
                  {Number(pkg.credits)} credits
                </p>
                <button
                  onClick={() => purchasePackage(pkg)}
                  disabled={purchasing === pkg.id}
                  className="btn-primary w-full"
                >
                  {purchasing === pkg.id ? "Purchasing..." : "Buy Now"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Coupon Code */}
      <div className="card mb-6">
        <h3 className="font-semibold mb-3">Have a Coupon?</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={couponCode}
            onChange={(e) => {
              setCouponCode(e.target.value.toUpperCase());
              setCouponResult(null);
              setCouponError("");
            }}
            placeholder="Enter coupon code"
            className="input flex-1"
          />
          <button
            onClick={validateCoupon}
            disabled={!couponCode.trim()}
            className="btn-outline-highlight"
          >
            Apply
          </button>
        </div>
        {couponResult?.valid && (
          <p className="text-green-400 text-sm mt-2">
            Coupon applied:{" "}
            {couponResult.type === "percent"
              ? `${couponResult.value}% off`
              : `$${couponResult.value} off`}
          </p>
        )}
        {couponError && (
          <p className="text-red-400 text-sm mt-2">{couponError}</p>
        )}
      </div>

      {/* Transaction History */}
      <h2 className="font-display font-semibold text-lg mb-4 text-dark">
        Transaction History
      </h2>
      {history.length === 0 ? (
        <div className="card text-center py-8">
          <p className="text-muted">No credit transactions yet.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-muted text-xs uppercase tracking-wider">
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {history.map((tx: any) => (
                <tr
                  key={tx.id}
                  className="border-b border-gray-100 last:border-0"
                >
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        Number(tx.amount) > 0
                          ? "bg-green-100 text-green-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {tx.type}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3 font-medium ${Number(tx.amount) > 0 ? "text-green-600" : "text-red-600"}`}
                  >
                    {Number(tx.amount) > 0 ? "+" : ""}
                    {tx.amount}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {tx.description || "-"}
                  </td>
                  <td className="px-4 py-3 text-muted text-xs">
                    {tx.created_at
                      ? new Date(tx.created_at).toLocaleDateString()
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
