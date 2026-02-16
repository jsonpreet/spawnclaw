"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, formatX402Error } from "@/lib/api";
import Link from "next/link";
import { toast } from "sonner";

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [balance, setBalance] = useState<number>(0);
  const [credits, setCredits] = useState<number>(0);
  const [packages, setPackages] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [x402Enabled, setX402Enabled] = useState(true);
  const [treasury, setTreasury] = useState<{
    base: string[];
    solana: string[];
  }>({
    base: [],
    solana: [],
  });
  const [deposits, setDeposits] = useState<any[]>([]);
  const [txHash, setTxHash] = useState("");
  const [selectedChain, setSelectedChain] = useState<"base" | "solana">("base");

  useEffect(() => {
    fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702"}/api/x402/status`,
    )
      .then((res) => res.json())
      .then((data) => setX402Enabled(data.enabled))
      .catch(() => setX402Enabled(false));
  }, []);

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadData();
    } else {
      apiClient.clearToken();
      setBalance(0);
      setCredits(0);
      setPackages(0);
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      const [balanceData, creditData, treasuryData, depositsData] =
        await Promise.all([
          apiClient.getBalance(),
          apiClient.getCredits().catch(() => ({ credits: 0 })),
          apiClient.getTreasury().catch(() => ({ base: [], solana: [] })),
          apiClient.getDeposits().catch(() => []),
        ]);
      setBalance(balanceData.balance);
      setPackages(balanceData.packages);
      setCredits(creditData.credits);
      setTreasury(treasuryData);
      setDeposits(depositsData);
    } catch (e) {
      setBalance(0);
      setCredits(0);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyDeposit = async () => {
    if (!txHash.trim()) {
      toast.error("Please enter a transaction hash");
      return;
    }

    setVerifying(true);
    try {
      const result = await apiClient.verifyDeposit(
        txHash.trim(),
        selectedChain,
      );
      toast.success(result.message);
      setTxHash("");
      await loadData();
    } catch (err) {
      toast.error(formatX402Error(err));
    } finally {
      setVerifying(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Address copied to clipboard");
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
          {x402Enabled
            ? "View your balance and add funds via instant USDC payments"
            : "Deposit USDC to your account to create instances"}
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
            {!loading && packages > 0 && (
              <span className="text-sm text-muted mb-1">
                ({packages} instance{packages !== 1 ? "s" : ""})
              </span>
            )}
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

      {/* x402 Enabled - Show simple message */}
      {x402Enabled && (
        <div className="bg-white border border-border rounded-xl p-5 mb-6">
          <h2 className="font-display font-semibold text-base text-dark mb-4">
            How to Add Funds
          </h2>
          <p className="text-sm text-muted mb-6">
            We use x402 for instant USDC payments. No manual deposits needed -
            just create an instance or buy credits and pay directly with USDC
            from your wallet.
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
      )}

      {/* x402 Disabled - Show manual deposit form */}
      {!x402Enabled && (
        <div className="bg-white border border-border rounded-xl p-5 mb-6">
          <h2 className="font-display font-semibold text-base text-dark mb-4">
            Deposit USDC
          </h2>
          <p className="text-sm text-muted mb-6">
            Transfer USDC to one of our treasury addresses, then verify the
            transaction to credit your account.
          </p>

          {/* Chain selector */}
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setSelectedChain("base")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                selectedChain === "base"
                  ? "bg-highlight text-white"
                  : "bg-light-gray text-dark hover:bg-gray-200"
              }`}
            >
              Base
            </button>
            <button
              onClick={() => setSelectedChain("solana")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                selectedChain === "solana"
                  ? "bg-highlight text-white"
                  : "bg-light-gray text-dark hover:bg-gray-200"
              }`}
            >
              Solana
            </button>
          </div>

          {/* Treasury addresses */}
          <div className="mb-6">
            <label className="text-xs text-muted uppercase tracking-wider mb-2 block">
              {selectedChain === "base"
                ? "Base USDC Treasury"
                : "Solana USDC Treasury"}
            </label>
            {treasury[selectedChain].length > 0 ? (
              treasury[selectedChain].map((addr) => (
                <div
                  key={addr}
                  className="flex items-center gap-2 bg-light-gray rounded-lg p-3 mb-2"
                >
                  <code className="text-sm text-dark flex-1 break-all">
                    {addr}
                  </code>
                  <button
                    onClick={() => copyToClipboard(addr)}
                    className="text-muted hover:text-dark transition-colors shrink-0"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted">
                No treasury address configured for {selectedChain}
              </p>
            )}
          </div>

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
            <h3 className="font-semibold text-blue-900 text-sm mb-2">
              How to Deposit
            </h3>
            <ol className="text-xs text-blue-700 space-y-1 list-decimal list-inside">
              <li>Send USDC to the treasury address above (minimum $1)</li>
              <li>Wait for the transaction to confirm on-chain</li>
              <li>Enter the transaction hash below and click Verify</li>
              <li>Your balance will be credited automatically</li>
            </ol>
          </div>

          {/* Verify form */}
          <div>
            <label className="text-xs text-muted uppercase tracking-wider mb-2 block">
              Transaction Hash
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                placeholder={
                  selectedChain === "base"
                    ? "0x..."
                    : "Enter Solana transaction signature"
                }
                className="input flex-1"
              />
              <button
                onClick={handleVerifyDeposit}
                disabled={verifying || !txHash.trim()}
                className="btn-primary whitespace-nowrap"
              >
                {verifying ? "Verifying..." : "Verify"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deposit History */}
      {!x402Enabled && deposits.length > 0 && (
        <div className="bg-white border border-border rounded-xl p-5">
          <h2 className="font-display font-semibold text-base text-dark mb-4">
            Deposit History
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Chain</th>
                  <th className="pb-3">Amount</th>
                  <th className="pb-3">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((deposit) => (
                  <tr
                    key={deposit.id}
                    className="border-b border-gray-100 last:border-0"
                  >
                    <td className="py-3 text-dark">
                      {new Date(deposit.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-1 bg-light-gray rounded text-xs font-medium text-dark capitalize">
                        {deposit.chain}
                      </span>
                    </td>
                    <td className="py-3 font-medium text-green-600">
                      +${Number(deposit.amount).toFixed(2)}
                    </td>
                    <td className="py-3">
                      <a
                        href={
                          deposit.chain === "base"
                            ? `https://basescan.org/tx/${deposit.tx_hash}`
                            : `https://solscan.io/tx/${deposit.tx_hash}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-highlight hover:underline text-xs font-mono"
                      >
                        {deposit.tx_hash.slice(0, 10)}...
                        {deposit.tx_hash.slice(-6)}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
