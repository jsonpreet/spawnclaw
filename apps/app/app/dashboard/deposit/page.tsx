"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";

const LANDING_URL =
  process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:6700";

const BUY_LINKS = [
  { name: "Clanker", href: "https://clanker.so" },
  { name: "pump.fun", href: "https://pump.fun" },
  { name: "Bags", href: "https://bags.fun" },
];

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [treasury, setTreasury] = useState<{
    base: string[];
    solana: string[];
  } | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [packages, setPackages] = useState<number | null>(null);
  const [chain, setChain] = useState<"base" | "solana">("base");
  const [txHash, setTxHash] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadTreasury();
      loadBalance();
    }
  }, [isConnected, address]);

  const loadTreasury = async () => {
    try {
      const data = await apiClient.getTreasury();
      setTreasury(data);
    } catch (e) {
      console.error("Failed to load treasury:", e);
    }
  };

  const loadBalance = async () => {
    try {
      const data = await apiClient.getBalance();
      setBalance(data.balance);
      setPackages(data.packages);
    } catch (e) {
      setBalance(0);
      setPackages(0);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    const hash = txHash.trim();
    if (!hash) {
      setError("Enter your transaction hash");
      return;
    }
    setVerifying(true);
    try {
      const result = await apiClient.verifyDeposit(chain, hash);
      setBalance(result.balance);
      setPackages(result.packages);
      setSuccess(
        result.alreadyCredited
          ? "This deposit was already credited."
          : `Credited ${result.credited} tokens. You now have ${result.packages} package(s).`,
      );
      if (!result.alreadyCredited) setTxHash("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  const copyAddress = (addr: string) => {
    navigator.clipboard.writeText(addr);
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Connect your wallet to deposit tokens
          </p>
          <a href={LANDING_URL} className="btn-primary">
            Go to Home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-10 px-4">
      <div className="mb-8">
        <Link
          href="/dashboard"
          className="text-muted hover:text-dark text-sm mb-4 inline-block"
        >
          ← Back to Dashboard
        </Link>
        <h1 className="heading-display text-3xl mb-1 text-dark">
          Deposit Tokens
        </h1>
        <p className="text-muted">
          Buy tokens, send them to a treasury address, then verify your
          transaction below.
        </p>
        {packages !== null && (
          <p className="text-sm text-muted mt-2">
            Current balance: {packages} package{packages !== 1 ? "s" : ""}{" "}
            available
          </p>
        )}
      </div>

      <div className="card mb-6">
        <h2 className="font-display font-semibold text-lg text-dark mb-3">
          Buy Token
        </h2>
        <p className="text-muted text-sm mb-4">
          Get tokens from one of these platforms, then send them to a treasury
          address below.
        </p>
        <div className="flex flex-wrap gap-3">
          {BUY_LINKS.map((link) => (
            <a
              key={link.name}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary text-sm"
            >
              {link.name}
            </a>
          ))}
        </div>
      </div>

      {treasury && (
        <div className="card mb-6">
          <h2 className="font-display font-semibold text-lg text-dark mb-3">
            Treasury Addresses
          </h2>
          <p className="text-muted text-sm mb-4">
            Send your tokens to one of these addresses (same chain as your
            wallet).
          </p>
          {treasury.base.length > 0 && (
            <div className="mb-4">
              <div className="text-muted text-xs uppercase tracking-wider mb-2">
                Base
              </div>
              <ul className="space-y-2">
                {treasury.base.map((addr) => (
                  <li
                    key={addr}
                    className="font-mono text-sm text-dark bg-gray-100 px-3 py-2 rounded-lg flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{addr}</span>
                    <button
                      type="button"
                      onClick={() => copyAddress(addr)}
                      className="btn-secondary text-xs shrink-0"
                    >
                      Copy
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {treasury.solana.length > 0 && (
            <div>
              <div className="text-muted text-xs uppercase tracking-wider mb-2">
                Solana
              </div>
              <ul className="space-y-2">
                {treasury.solana.map((addr) => (
                  <li
                    key={addr}
                    className="font-mono text-sm text-dark bg-gray-100 px-3 py-2 rounded-lg flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{addr}</span>
                    <button
                      type="button"
                      onClick={() => copyAddress(addr)}
                      className="btn-secondary text-xs shrink-0"
                    >
                      Copy
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h2 className="font-display font-semibold text-lg text-dark mb-3">
          I&apos;ve Deposited
        </h2>
        <p className="text-muted text-sm mb-4">
          After sending tokens to a treasury address, paste your transaction
          hash below to credit your balance.
        </p>
        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted mb-2">
              Chain
            </label>
            <select
              value={chain}
              onChange={(e) => setChain(e.target.value as "base" | "solana")}
              className="input w-full"
            >
              <option value="base">Base</option>
              <option value="solana">Solana</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-2">
              Transaction Hash
            </label>
            <input
              type="text"
              value={txHash}
              onChange={(e) => {
                setTxHash(e.target.value);
                setError("");
              }}
              placeholder="0x... or base58 hash"
              className="input w-full font-mono text-sm"
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          {success && <p className="text-emerald-400 text-sm">{success}</p>}
          <button type="submit" className="btn-primary" disabled={verifying}>
            {verifying ? "Verifying..." : "Verify Deposit"}
          </button>
        </form>
      </div>
    </div>
  );
}
