"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

interface UserWallet {
  id: string;
  user_id: string;
  address: string;
  chain: string;
  created_at: string;
  wallet_address: string;
  usdcBalance: string;
  usdcBalanceRaw: string;
  error?: string;
}

export default function AdminWalletsPage() {
  const { address, isAdmin } = useWallet();
  const [wallets, setWallets] = useState<UserWallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [transferring, setTransferring] = useState(false);
  const [toAddress, setToAddress] = useState("");
  const [lastTransfer, setLastTransfer] = useState<any>(null);

  useEffect(() => {
    if (address && isAdmin) {
      loadWallets();
    }
  }, [address, isAdmin]);

  const loadWallets = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/wallets`, {
        headers: { Authorization: `Bearer ${address}` },
      });
      const data = await res.json();
      setWallets(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("Failed to load wallets:", e);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const selectAll = () => {
    // Only select wallets with balance > 0
    const withBalance = wallets.filter(
      (w) => parseFloat(w.usdcBalance) > 0 && !w.error,
    );
    if (selectedIds.size === withBalance.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(withBalance.map((w) => w.id)));
    }
  };

  const totalSelected = Array.from(selectedIds).reduce((sum, id) => {
    const w = wallets.find((w) => w.id === id);
    return sum + parseFloat(w?.usdcBalance || "0");
  }, 0);

  const handleTransfer = async () => {
    if (!toAddress) {
      alert("Please enter destination address");
      return;
    }

    if (selectedIds.size === 0) {
      alert("Please select at least one wallet");
      return;
    }

    if (
      !confirm(
        `Transfer USDC from ${selectedIds.size} wallets to ${toAddress}?`,
      )
    ) {
      return;
    }

    setTransferring(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/wallets/transfer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${address}`,
        },
        body: JSON.stringify({
          walletIds: Array.from(selectedIds),
          toAddress,
        }),
      });
      const data = await res.json();
      setLastTransfer(data);

      if (data.error) {
        alert(`Error: ${data.error}`);
      } else {
        alert(
          `Transfer complete!\n\n` +
            `Successful: ${data.successful}\n` +
            `Skipped (no balance): ${data.skipped}\n` +
            `Failed: ${data.failed}\n` +
            `Total transferred: $${data.summary.totalTransferred} USDC`,
        );
        setSelectedIds(new Set());
        loadWallets();
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setTransferring(false);
    }
  };

  const walletsAboveZero = wallets.filter((w) => parseFloat(w.usdcBalance) > 0);
  const totalBalance = wallets.reduce(
    (sum, w) => sum + parseFloat(w.usdcBalance || "0"),
    0,
  );

  if (!isAdmin) {
    return (
      <div className="text-center py-24">
        <p className="text-muted">Admin access required</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">
            User Wallets
          </h1>
          <p className="text-muted text-sm mt-1">
            Manage deposit wallets and transfer USDC to admin wallet
          </p>
        </div>
        <button
          onClick={loadWallets}
          disabled={loading}
          className="btn-secondary flex items-center gap-2"
        >
          <svg
            className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-4 border border-border">
          <div className="text-2xl font-bold text-dark">{wallets.length}</div>
          <div className="text-xs text-muted">Total Wallets</div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-border">
          <div className="text-2xl font-bold text-green-600">
            {walletsAboveZero.length}
          </div>
          <div className="text-xs text-muted">With Balance</div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-border">
          <div className="text-2xl font-bold text-dark">
            ${totalBalance.toFixed(2)}
          </div>
          <div className="text-xs text-muted">Total USDC</div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-border">
          <div className="text-2xl font-bold text-highlight">
            ${totalSelected.toFixed(2)}
          </div>
          <div className="text-xs text-muted">Selected</div>
        </div>
      </div>

      {/* Transfer Panel */}
      {selectedIds.size > 0 && (
        <div className="bg-highlight/5 border border-highlight/20 rounded-xl p-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="text-xs text-muted block mb-1">
                Transfer to (Admin Wallet)
              </label>
              <input
                type="text"
                value={toAddress}
                onChange={(e) => setToAddress(e.target.value)}
                placeholder="0x..."
                className="w-full px-3 py-2 border border-border rounded-lg text-sm"
              />
            </div>
            <div className="text-right pt-5">
              <button
                onClick={handleTransfer}
                disabled={transferring || !toAddress}
                className="btn-primary flex items-center gap-2"
              >
                {transferring ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Transferring...
                  </>
                ) : (
                  <>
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
                        d="M13 5l7 7-7 7M5 5l7 7-7 7"
                      />
                    </svg>
                    Transfer {selectedIds.size} Wallets ($
                    {totalSelected.toFixed(2)})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Last Transfer Result */}
      {lastTransfer && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6">
          <h3 className="font-semibold text-green-800 mb-2">
            Last Transfer Result
          </h3>
          <div className="text-sm text-green-700 space-y-1">
            <p>
              Successful: {lastTransfer.successful} | Skipped:{" "}
              {lastTransfer.skipped} | Failed: {lastTransfer.failed}
            </p>
            <p>
              Total Transferred: ${lastTransfer.summary?.totalTransferred} USDC
            </p>
            {lastTransfer.summary?.transactions?.length > 0 && (
              <div className="mt-2 space-y-1">
                {lastTransfer.summary.transactions.map((tx: any, i: number) => (
                  <a
                    key={i}
                    href={`https://basescan.org/tx/${tx.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-xs text-green-600 hover:underline"
                  >
                    {tx.address.slice(0, 10)}... → {tx.amount} USDC
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Wallets Table */}
      <div className="bg-white rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-light-gray">
              <th className="text-left p-3 w-10">
                <input
                  type="checkbox"
                  checked={
                    selectedIds.size === walletsAboveZero.length &&
                    walletsAboveZero.length > 0
                  }
                  onChange={selectAll}
                  className="rounded"
                />
              </th>
              <th className="text-left p-3 text-xs font-medium text-muted uppercase tracking-wider">
                Address
              </th>
              <th className="text-left p-3 text-xs font-medium text-muted uppercase tracking-wider">
                User Wallet
              </th>
              <th className="text-left p-3 text-xs font-medium text-muted uppercase tracking-wider">
                Chain
              </th>
              <th className="text-right p-3 text-xs font-medium text-muted uppercase tracking-wider">
                USDC Balance
              </th>
              <th className="text-left p-3 text-xs font-medium text-muted uppercase tracking-wider">
                Created
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="text-center py-12">
                  <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-muted text-sm mt-2">Loading wallets...</p>
                </td>
              </tr>
            ) : wallets.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-12 text-muted">
                  No wallets found
                </td>
              </tr>
            ) : (
              wallets.map((wallet) => (
                <tr
                  key={wallet.id}
                  className={`border-b border-border last:border-0 hover:bg-light-gray ${
                    selectedIds.has(wallet.id) ? "bg-highlight/5" : ""
                  }`}
                >
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(wallet.id)}
                      onChange={() => toggleSelect(wallet.id)}
                      disabled={parseFloat(wallet.usdcBalance) === 0}
                      className="rounded"
                    />
                  </td>
                  <td className="p-3">
                    <a
                      href={`https://basescan.org/address/${wallet.address}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-mono text-highlight hover:underline"
                    >
                      {wallet.address.slice(0, 10)}...{wallet.address.slice(-8)}
                    </a>
                  </td>
                  <td className="p-3">
                    <span className="text-sm font-mono text-muted">
                      {wallet.wallet_address
                        ? `${wallet.wallet_address.slice(0, 6)}...${wallet.wallet_address.slice(-4)}`
                        : "-"}
                    </span>
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-1 bg-light-gray rounded text-xs font-medium capitalize">
                      {wallet.chain}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    {wallet.error ? (
                      <span className="text-red-500 text-xs">
                        {wallet.error}
                      </span>
                    ) : (
                      <span
                        className={`font-medium ${
                          parseFloat(wallet.usdcBalance) > 0
                            ? "text-green-600"
                            : "text-muted"
                        }`}
                      >
                        ${wallet.usdcBalance}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-sm text-muted">
                    {new Date(wallet.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
