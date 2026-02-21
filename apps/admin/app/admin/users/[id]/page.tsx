"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/admin-api";

export default function AdminUserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const userId = params.id as string;

  const [user, setUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [balanceAmount, setBalanceAmount] = useState("0");
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceMessage, setBalanceMessage] = useState<string | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [balanceReason, setBalanceReason] = useState("");

  const [creditAmount, setCreditAmount] = useState("0.00");
  const [creditLoading, setCreditLoading] = useState(false);
  const [creditMessage, setCreditMessage] = useState<string | null>(null);
  const [creditError, setCreditError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const users = await adminApi.getUsers();
        const found = users.find((u: any) => u.id === userId);
        setUser(found || null);
      } catch (err) {
        console.error("Failed to load user:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userId]);

  const handleGrantBalance = async () => {
    setBalanceError(null);
    setBalanceMessage(null);
    const reason = balanceReason.trim();
    const amount = Number(balanceAmount);
    if (!amount || amount <= 0) {
      setBalanceError("Enter a positive USD amount");
      return;
    }
    setBalanceLoading(true);
    try {
      const res = await adminApi.grantBalance({
        userId,
        amount,
        description: reason || "Admin balance adjustment",
      });
      setBalanceMessage(
        `Balance updated. New balance: $${Number(res.balance ?? 0).toFixed(2)}`,
      );
    } catch (err) {
      setBalanceError((err as Error).message);
    } finally {
      setBalanceLoading(false);
    }
  };

  const handleGrantCredits = async () => {
    setCreditError(null);
    setCreditMessage(null);
    const dollars = Number(creditAmount);
    if (!dollars || dollars <= 0) {
      setCreditError("Enter a positive credit amount (USD)");
      return;
    }
    const amount = Math.round(dollars * 100); // convert USD -> cents
    setCreditLoading(true);
    try {
      const res = await adminApi.grantCredits({
        userId,
        amount,
        description: "Admin granted AI credits (USD)",
      });
      setCreditMessage(
        `Credits updated. New total: ${(Number(res.credits ?? 0) / 100).toFixed(
          2,
        )} USD`,
      );
    } catch (err) {
      setCreditError((err as Error).message);
    } finally {
      setCreditLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <div className="bg-white border border-border rounded-2xl p-8">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            User Not Found
          </h2>
          <p className="text-muted text-sm mb-6">
            This user does not exist or could not be loaded.
          </p>
          <button
            onClick={() => router.push("/admin/users")}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            Back to Users
          </button>
        </div>
      </div>
    );
  }

  const totalCredits = Number(user.credits ?? 0);
  const freeLimit = 500; // $5.00 worth
  const freeLeft = Math.min(totalCredits, freeLimit);
  const addonCredits = Math.max(0, totalCredits - freeLimit);

  return (
    <div className="max-w-3xl">
      <button
        onClick={() => router.push("/admin/users")}
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-dark transition-colors mb-4"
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
            d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
          />
        </svg>
        Back to Users
      </button>

      <h1 className="font-display font-bold text-2xl text-dark mb-4">
        User Details
      </h1>

      <div className="grid md:grid-cols-2 gap-5 mb-6">
        <div className="bg-white border border-border rounded-2xl p-5">
          <h2 className="font-display font-semibold text-base text-dark mb-3">
            Profile
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Wallet</span>
              <span className="font-mono text-xs text-dark break-all ml-4">
                {user.wallet_address}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Platform Balance</span>
              <span className="text-dark font-medium">
                ${Number(user.balance ?? 0).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Instances</span>
              <span className="text-dark">{user.instance_count ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Status</span>
              <span className="text-dark">
                {user.blocked_at ? "Blocked" : "Active"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Joined</span>
              <span className="text-dark text-xs">
                {user.created_at
                  ? new Date(user.created_at).toLocaleString()
                  : "-"}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-border rounded-2xl p-5">
          <h2 className="font-display font-semibold text-base text-dark mb-3">
            AI Credits
          </h2>
          <div className="space-y-2 text-sm mb-4">
            <div className="flex justify-between">
              <span className="text-muted">Free Credits</span>
              <span className="font-mono text-xs text-dark">
                {(freeLeft / 100).toFixed(2)} USD
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Addon Credits</span>
              <span className="font-mono text-xs text-dark">
                {(addonCredits / 100).toFixed(2)} USD
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-muted">Add credits (USD)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
              className="w-full bg-white border border-border rounded-xl px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
            {creditError && (
              <div className="text-xs text-red-600 mt-1">{creditError}</div>
            )}
            {creditMessage && (
              <div className="text-xs text-emerald-700 mt-1">
                {creditMessage}
              </div>
            )}
            <button
              onClick={handleGrantCredits}
              disabled={creditLoading}
              className="mt-2 bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-xs px-4 py-2 transition-colors disabled:opacity-50"
            >
              {creditLoading ? "Adding..." : "Add Credits"}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-border rounded-2xl p-5 max-w-xl">
        <h2 className="font-display font-semibold text-base text-dark mb-3">
          Refund to Platform Balance
        </h2>
        <p className="text-xs text-muted mb-3">
          Use this to refund USD balance back to the user's SpawnClaw account
          (off-chain). This does not send on-chain tokens.
        </p>
        <div className="space-y-2">
          <label className="text-xs text-muted">Amount (USD)</label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={balanceAmount}
            onChange={(e) => setBalanceAmount(e.target.value)}
            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
          />
          <label className="text-xs text-muted">Reason (optional)</label>
          <input
            type="text"
            value={balanceReason}
            onChange={(e) => setBalanceReason(e.target.value)}
            placeholder="e.g. Refund for failed instance"
            className="w-full bg-white border border-border rounded-xl px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
          />
          {balanceError && (
            <div className="text-xs text-red-600 mt-1">{balanceError}</div>
          )}
          {balanceMessage && (
            <div className="text-xs text-emerald-700 mt-1">
              {balanceMessage}
            </div>
          )}
          <button
            onClick={handleGrantBalance}
            disabled={balanceLoading}
            className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full font-bold text-xs px-4 py-2 transition-colors disabled:opacity-50"
          >
            {balanceLoading ? "Processing..." : "Refund Balance"}
          </button>
        </div>
      </div>
    </div>
  );
}

