"use client";

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";
import { createPublicClient, http, formatUnits, erc20Abi } from "viem";
import { base } from "viem/chains";

const TOKEN_ADDRESS = "0xE9339C6961DbaF6e9C538B77F50663908A83CB07" as const;
const TOKEN_DECIMALS = 18;

export default function HubPage() {
  const { address, isConnected } = useWallet();
  const [loading, setLoading] = useState(true);

  // Token state
  const [tokenBalance, setTokenBalance] = useState<string | null>(null);
  const [tokenPriceUsd, setTokenPriceUsd] = useState<number | null>(null);
  const [instanceCostUsd, setInstanceCostUsd] = useState<number>(15);

  // Platform state
  const [balanceUsd, setBalanceUsd] = useState<number | null>(null);
  const [availableInstances, setAvailableInstances] = useState<number>(0);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [credits, setCredits] = useState<{
    used: number;
    limit: number;
  } | null>(null);
  const [billing, setBilling] = useState<any[]>([]);

  const loadTokenBalance = useCallback(async () => {
    if (!address) return;
    try {
      const client = createPublicClient({ chain: base, transport: http() });
      const bal = await client.readContract({
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [address as `0x${string}`],
      });
      setTokenBalance(formatUnits(bal, TOKEN_DECIMALS));
    } catch {
      setTokenBalance("0");
    }
  }, [address]);

  useEffect(() => {
    if (!isConnected || !address) return;
    apiClient.setToken(address);

    const loadAll = async () => {
      setLoading(true);
      await Promise.allSettled([
        loadTokenBalance(),
        apiClient.getPricing().then((d) => {
          if (d.chains?.base?.tokenPriceUsd)
            setTokenPriceUsd(d.chains.base.tokenPriceUsd);
          if (d.instanceCostUsd) setInstanceCostUsd(d.instanceCostUsd);
        }),
        apiClient.getBalance().then((d) => {
          setBalanceUsd(d.balance);
          setAvailableInstances(d.packages);
        }),
        apiClient.getInstances().then(setInstances),
        apiClient
          .getCredits()
          .then((d) =>
            setCredits({ used: d.credits, limit: d.monthlyFree || 500 }),
          ),
        apiClient.getBilling().then((d) => setBilling(d.slice(0, 5))),
      ]);
      setLoading(false);
    };
    loadAll();
  }, [isConnected, address, loadTokenBalance]);

  if (!isConnected) return null;

  const tokenBalanceNum = tokenBalance ? parseFloat(tokenBalance) : 0;
  const tokenUsdValue = tokenPriceUsd ? tokenBalanceNum * tokenPriceUsd : 0;
  const running = instances.filter((i) => i.status === "running").length;
  const stopped = instances.filter((i) => i.status === "stopped").length;
  const pending = instances.filter(
    (i) => i.status === "pending" || i.status === "initializing",
  ).length;
  const creditsPercent = credits
    ? Math.min(100, Math.round((credits.used / credits.limit) * 100))
    : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted text-sm">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display font-bold text-2xl text-dark">Hub</h1>
        <p className="text-muted text-sm mt-1">
          Overview of your SpawnClaw account
        </p>
      </div>

      {/* Top metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Token Balance
          </div>
          <div className="text-xl font-bold text-dark">
            {tokenBalanceNum.toLocaleString(undefined, {
              maximumFractionDigits: 0,
            })}
          </div>
          <div className="text-xs text-muted mt-0.5">
            ~${tokenUsdValue.toFixed(2)} USD
          </div>
        </div>
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Platform Balance
          </div>
          <div className="text-xl font-bold text-dark">
            ${balanceUsd?.toFixed(2) ?? "0.00"}
          </div>
          <div className="text-xs text-muted mt-0.5">
            Available for {availableInstances} instance
            {availableInstances !== 1 ? "s" : ""}
          </div>
        </div>
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            Active Instances
          </div>
          <div className="text-xl font-bold text-emerald-600">{running}</div>
          <div className="text-xs text-muted mt-0.5">
            {instances.length} total
          </div>
        </div>
        <div className="bg-white border border-border rounded-xl p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">
            AI Credits
          </div>
          <div className="text-xl font-bold text-dark">
            ${((credits?.used ?? 0) / 100).toFixed(2)}
          </div>
          <div className="text-xs text-muted mt-0.5">
            of ${((credits?.limit ?? 0) / 100).toFixed(2)} used
          </div>
        </div>
      </div>

      {/* Main content grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left column - Instances, Activity, Support */}
        <div className="lg:col-span-2 space-y-6">
          {/* Instances */}
          <div className="bg-white border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-base text-dark">
                Instances
              </h2>
              <Link
                href="/dashboard/instances"
                className="text-xs text-highlight hover:underline"
              >
                View all
              </Link>
            </div>

            {instances.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted text-sm mb-3">No instances yet</p>
                <Link
                  href="/dashboard/create"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors"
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
                      d="M12 4.5v15m7.5-7.5h-15"
                    />
                  </svg>
                  Create Instance
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 mb-4">
                  {[
                    {
                      label: "Running",
                      value: running,
                      dot: "bg-emerald-500",
                    },
                    { label: "Stopped", value: stopped, dot: "bg-gray-300" },
                    {
                      label: "Pending",
                      value: pending,
                      dot: "bg-amber-500 animate-pulse",
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="bg-light-gray rounded-lg p-2.5 flex items-center gap-2"
                    >
                      <div className={`w-2 h-2 rounded-full ${s.dot}`} />
                      <span className="text-xs text-muted">{s.label}</span>
                      <span className="text-sm font-bold text-dark ml-auto">
                        {s.value}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-border -mx-5">
                  {instances.slice(0, 5).map((instance) => (
                    <Link
                      key={instance.id}
                      href={`/dashboard/instances/${instance.id}`}
                      className="flex items-center justify-between py-3 px-5 hover:bg-light-gray transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            instance.status === "running"
                              ? "bg-emerald-500"
                              : instance.status === "stopped"
                                ? "bg-gray-300"
                                : instance.status === "error" ||
                                    instance.status === "exited"
                                  ? "bg-red-500"
                                  : "bg-amber-500 animate-pulse"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-dark capitalize truncate">
                            {instance.activator}
                          </div>
                          <div className="text-xs text-muted capitalize">
                            {instance.channel}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-muted shrink-0 ml-4">
                        {instance.createdAt
                          ? new Date(instance.createdAt).toLocaleDateString()
                          : "Just now"}
                      </span>
                    </Link>
                  ))}
                </div>
                {instances.length > 5 && (
                  <div className="pt-3 text-center">
                    <Link
                      href="/dashboard/instances"
                      className="text-xs text-highlight hover:underline"
                    >
                      +{instances.length - 5} more instances
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Activity & Support Grid (Moved here, below Instances) */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Recent transactions */}
            <div className="bg-white border border-border rounded-xl p-5 h-full">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-semibold text-base text-dark">
                  Recent Activity
                </h2>
                <Link
                  href="/dashboard/billing"
                  className="text-xs text-highlight hover:underline"
                >
                  View all
                </Link>
              </div>
              {billing.length === 0 ? (
                <p className="text-muted text-xs py-4 text-center">
                  No recent activity
                </p>
              ) : (
                <div className="space-y-2.5">
                  {billing.map((tx: any, i: number) => (
                    <div
                      key={i}
                      className="flex items-center justify-between py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-dark truncate">
                          {tx.description || tx.type || "Transaction"}
                        </div>
                        <div className="text-[10px] text-muted">
                          {tx.created_at
                            ? new Date(tx.created_at).toLocaleDateString()
                            : ""}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ml-3 ${
                          (tx.amount ?? 0) > 0
                            ? "text-emerald-600"
                            : "text-red-500"
                        }`}
                      >
                        {(tx.amount ?? 0) > 0 ? "+" : ""}$
                        {Math.abs(tx.amount ?? 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Support widget */}
            <div className="bg-white border border-border rounded-xl p-5 h-full">
              <h2 className="font-display font-semibold text-base text-dark mb-2">
                Support
              </h2>
              <p className="text-xs text-muted mb-4">
                Need help? Reach out to our team.
              </p>
              <div className="space-y-2">
                <a
                  href="https://t.me/spawnclaw"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-highlight hover:text-highlight transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-light-gray flex items-center justify-center group-hover:bg-highlight/10 transition-colors">
                    <svg
                      className="w-4 h-4 text-muted group-hover:text-highlight"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-dark group-hover:text-highlight">
                      Telegram
                    </div>
                    <div className="text-[10px] text-muted">@spawnclaw</div>
                  </div>
                </a>
                <a
                  href="https://x.com/spawnclaw"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-highlight hover:text-highlight transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-light-gray flex items-center justify-center group-hover:bg-highlight/10 transition-colors">
                    <svg
                      className="w-4 h-4 text-muted group-hover:text-highlight"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-dark group-hover:text-highlight">
                      X (Twitter)
                    </div>
                    <div className="text-[10px] text-muted">@spawnclaw</div>
                  </div>
                </a>
                <a
                  href="mailto:support@spawnclaw.com"
                  className="flex items-center gap-3 p-2.5 rounded-lg border border-border hover:border-highlight hover:text-highlight transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-light-gray flex items-center justify-center group-hover:bg-highlight/10 transition-colors">
                    <svg
                      className="w-4 h-4 text-muted group-hover:text-highlight"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                      />
                    </svg>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-dark group-hover:text-highlight">
                      Email
                    </div>
                    <div className="text-[10px] text-muted">
                      support@spawnclaw.com
                    </div>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Right column - Credits + Token */}
        <div className="space-y-6">
          {/* Credits card */}
          <div className="bg-white border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base text-dark">
                AI Credits
              </h2>
              <Link
                href="/dashboard/credits"
                className="text-xs text-highlight hover:underline"
              >
                Manage
              </Link>
            </div>
            {credits && (
              <>
                <div className="flex items-end justify-between mb-2">
                  <span className="text-2xl font-bold text-dark">
                    ${(credits.used / 100).toFixed(2)}
                  </span>
                  <span className="text-sm text-muted">
                    / ${(credits.limit / 100).toFixed(2)}
                  </span>
                </div>
                <div className="w-full bg-border rounded-full h-2.5 mb-2">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      creditsPercent > 80
                        ? "bg-red-500"
                        : creditsPercent > 50
                          ? "bg-amber-500"
                          : "bg-highlight"
                    }`}
                    style={{ width: `${creditsPercent}%` }}
                  />
                </div>
                <p className="text-xs text-muted">
                  {creditsPercent}% of monthly credits used
                </p>
              </>
            )}
          </div>

          {/* Token card */}
          <div className="bg-white border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-base text-dark">
                $SPAWNCLAW Token
              </h2>
              {tokenPriceUsd && (
                <span className="text-xs text-muted bg-light-gray px-2 py-1 rounded-md">
                  ${tokenPriceUsd.toFixed(6)}/token
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-light-gray rounded-lg p-3">
                <div className="text-xs text-muted mb-1">Wallet Balance</div>
                <div className="text-lg font-bold text-dark">
                  {tokenBalanceNum.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}
                </div>
                <div className="text-xs text-muted">
                  ~${tokenUsdValue.toFixed(2)} USD
                </div>
              </div>
              <div className="bg-light-gray rounded-lg p-3">
                <div className="text-xs text-muted mb-1">Instance Cost</div>
                <div className="text-lg font-bold text-dark">
                  ${instanceCostUsd}
                </div>
                <div className="text-xs text-muted">
                  {tokenPriceUsd
                    ? `~${(instanceCostUsd / tokenPriceUsd).toLocaleString(undefined, { maximumFractionDigits: 0 })} tokens`
                    : ""}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <Link
                href="/dashboard/deposit"
                className="flex-1 py-2 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold text-center transition-colors"
              >
                Deposit Tokens
              </Link>
              <a
                href="https://clanker.world/clanker/0xE9339C6961DbaF6e9C538B77F50663908A83CB07"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2 px-4 border-2 border-highlight text-highlight rounded-full text-sm font-bold text-center hover:bg-highlight hover:text-white transition-colors"
              >
                Buy $SPAWNCLAW
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
