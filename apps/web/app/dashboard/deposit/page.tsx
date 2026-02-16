"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, formatError } from "@/lib/api";
import Link from "next/link";
import { toast } from "sonner";

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [balance, setBalance] = useState<number>(0);
  const [credits, setCredits] = useState<number>(0);
  const [packages, setPackages] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [depositWallet, setDepositWallet] = useState<{
    address: string;
    chain: string;
    createdAt: string;
  } | null>(null);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [txHash, setTxHash] = useState("");

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadData();
    } else {
      apiClient.clearToken();
      setBalance(0);
      setCredits(0);
      setPackages(0);
      setDepositWallet(null);
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      const [balanceData, creditData, walletData, depositsData] =
        await Promise.all([
          apiClient.getBalance(),
          apiClient.getCredits().catch(() => ({ credits: 0 })),
          apiClient.getWallet().catch(() => null),
          apiClient.getDeposits().catch(() => []),
        ]);
      setBalance(balanceData.balance);
      setPackages(balanceData.packages);
      setCredits(creditData.credits);
      setDepositWallet(walletData);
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
      const result = await apiClient.verifyDeposit(txHash.trim(), "base");
      toast.success(result.message);
      setTxHash("");
      await loadData();
    } catch (err) {
      toast.error(formatError(err));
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
          Deposit USDC to your account to create instances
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
          {packages > 0 && (
            <Link
              href="/dashboard/create"
              className="mt-4 inline-block text-sm text-highlight hover:underline"
            >
              Create Instance →
            </Link>
          )}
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

      {/* Deposit Wallet */}
      <div className="bg-white border border-border rounded-xl p-5 mb-6">
        <h2 className="font-display font-semibold text-base text-dark mb-4">
          Your Deposit Wallet
        </h2>
        <p className="text-sm text-muted mb-6">
          Send USDC on Base network to this address to fund your account.
        </p>

        {depositWallet ? (
          <>
            <div className="mb-6">
              <label className="text-xs text-muted uppercase tracking-wider mb-2 block">
                Deposit Address (Base Network)
              </label>
              <div className="flex items-center gap-2 bg-light-gray rounded-lg p-3">
                <code className="text-sm text-dark flex-1 break-all font-mono">
                  {depositWallet.address}
                </code>
                <button
                  onClick={() => copyToClipboard(depositWallet.address)}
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
            </div>

            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <h3 className="font-semibold text-blue-900 text-sm mb-2">
                How to Deposit
              </h3>
              <ol className="text-xs text-blue-700 space-y-1 list-decimal list-inside">
                <li>Send USDC on Base network to the address above</li>
                <li>Wait for the transaction to confirm</li>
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
                  placeholder="0x..."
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
              <p className="text-xs text-muted mt-2">
                Only verify transactions sent from your connected wallet address
              </p>
            </div>
          </>
        ) : (
          <div className="text-center py-8">
            <div className="w-12 h-12 border-4 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-muted text-sm">
              Generating your deposit wallet...
            </p>
          </div>
        )}
      </div>

      {/* Deposit History */}
      {deposits.length > 0 && (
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
                        href={`https://basescan.org/tx/${deposit.tx_hash}`}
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
