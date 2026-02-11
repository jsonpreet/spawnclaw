"use client";

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  formatUnits,
  parseUnits,
  erc20Abi,
} from "viem";
import { base } from "viem/chains";

const TOKEN_ADDRESS = "0xE9339C6961DbaF6e9C538B77F50663908A83CB07" as const;
const TOKEN_DECIMALS = 18;

export default function DepositPage() {
  const { address, isConnected } = useWallet();
  const [treasury, setTreasury] = useState<{
    base: string[];
    solana: string[];
  } | null>(null);
  const [randomTreasuryBase, setRandomTreasuryBase] = useState<string | null>(
    null,
  );
  const [randomTreasurySolana, setRandomTreasurySolana] = useState<
    string | null
  >(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [packages, setPackages] = useState<number | null>(null);
  const [chain, setChain] = useState<"base" | "solana">("base");
  const [txHash, setTxHash] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyProgress, setVerifyProgress] = useState(0);
  const [verifyTimedOut, setVerifyTimedOut] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Token balance state
  const [tokenBalance, setTokenBalance] = useState<string | null>(null);
  const [tokenBalanceRaw, setTokenBalanceRaw] = useState<bigint>(0n);
  const [tokenPriceUsd, setTokenPriceUsd] = useState<number | null>(null);
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferSuccess, setTransferSuccess] = useState("");

  // Chain detection
  const [currentChainId, setCurrentChainId] = useState<number | null>(null);
  const [switchingChain, setSwitchingChain] = useState(false);
  const isOnBase = currentChainId === base.id; // 8453

  useEffect(() => {
    const ethereum = (window as any).ethereum;
    if (!ethereum) return;

    const handleChainChanged = (chainId: string) => {
      setCurrentChainId(parseInt(chainId, 16));
    };

    // Get current chain
    ethereum
      .request({ method: "eth_chainId" })
      .then((chainId: string) => setCurrentChainId(parseInt(chainId, 16)))
      .catch(() => {});

    ethereum.on("chainChanged", handleChainChanged);
    return () => ethereum.removeListener("chainChanged", handleChainChanged);
  }, []);

  const switchToBase = async () => {
    const ethereum = (window as any).ethereum;
    if (!ethereum) return;

    setSwitchingChain(true);
    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x2105" }], // 8453 = Base
      });
    } catch (err: any) {
      // Chain not added to wallet — add it
      if (err?.code === 4902) {
        await ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: "0x2105",
              chainName: "Base",
              nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
              rpcUrls: ["https://mainnet.base.org"],
              blockExplorerUrls: ["https://basescan.org"],
            },
          ],
        });
      }
    } finally {
      setSwitchingChain(false);
    }
  };

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadTreasury();
      loadBalance();
      loadTokenBalance();
      loadPricing();
    }
  }, [isConnected, address]);

  const loadTreasury = async () => {
    try {
      const data = await apiClient.getTreasury();
      setTreasury(data);
      if (data.base.length > 0) {
        setRandomTreasuryBase(
          data.base[Math.floor(Math.random() * data.base.length)],
        );
      }
      if (data.solana.length > 0) {
        setRandomTreasurySolana(
          data.solana[Math.floor(Math.random() * data.solana.length)],
        );
      }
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

  const loadPricing = async () => {
    try {
      const data = await apiClient.getPricing();
      if (data.chains?.base?.tokenPriceUsd) {
        setTokenPriceUsd(data.chains.base.tokenPriceUsd);
      }
    } catch (e) {
      console.error("Failed to load pricing:", e);
    }
  };

  const loadTokenBalance = useCallback(async () => {
    if (!address) return;
    try {
      const client = createPublicClient({
        chain: base,
        transport: http(),
      });
      const bal = await client.readContract({
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [address as `0x${string}`],
      });
      setTokenBalanceRaw(bal);
      setTokenBalance(formatUnits(bal, TOKEN_DECIMALS));
    } catch (e) {
      console.error("Failed to load token balance:", e);
      setTokenBalance("0");
    }
  }, [address]);

  const transferUsdValue =
    transferAmount && tokenPriceUsd
      ? (parseFloat(transferAmount) * tokenPriceUsd).toFixed(2)
      : null;

  const handleTransfer = async () => {
    if (!address || !randomTreasuryBase || !transferAmount) return;

    const amount = parseFloat(transferAmount);
    if (isNaN(amount) || amount <= 0) {
      setTransferError("Enter a valid amount");
      return;
    }

    const amountRaw = parseUnits(transferAmount, TOKEN_DECIMALS);
    if (amountRaw > tokenBalanceRaw) {
      setTransferError("Insufficient token balance");
      return;
    }

    setTransferring(true);
    setTransferError("");
    setTransferSuccess("");

    try {
      if (!(window as any).ethereum) {
        throw new Error("No wallet provider found");
      }

      const walletClient = createWalletClient({
        chain: base,
        transport: custom((window as any).ethereum),
      });

      const hash = await walletClient.writeContract({
        account: address as `0x${string}`,
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "transfer",
        args: [randomTreasuryBase as `0x${string}`, amountRaw],
      });

      setTransferSuccess(
        `Transfer sent! Tx: ${hash.slice(0, 10)}...${hash.slice(-6)}`,
      );
      setTxHash(hash);
      setTransferAmount("");

      // Refresh balance after a short delay
      setTimeout(() => {
        loadTokenBalance();
        loadBalance();
      }, 5000);
    } catch (err: any) {
      if (err?.code === 4001 || err?.message?.includes("rejected")) {
        setTransferError("Transaction rejected by user");
      } else {
        setTransferError(
          err?.shortMessage || err?.message || "Transfer failed",
        );
      }
    } finally {
      setTransferring(false);
    }
  };

  const USD_PRESETS = [5, 10, 15, 30, 50];

  const setUsdAmount = (usd: number) => {
    if (!tokenPriceUsd || tokenPriceUsd <= 0) return;
    const tokens = (usd / tokenPriceUsd).toFixed(6);
    setTransferAmount(tokens);
    setTransferError("");
  };

  const setMaxAmount = () => {
    if (tokenBalance) {
      setTransferAmount(tokenBalance);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setVerifyTimedOut(false);
    const hash = txHash.trim();
    if (!hash) {
      setError("Enter your transaction hash");
      return;
    }
    setVerifying(true);
    setVerifyProgress(0);

    // Progress animation — fills over 30s
    const startTime = Date.now();
    const progressInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(95, (elapsed / 30000) * 100);
      setVerifyProgress(pct);
      if (elapsed >= 30000) {
        clearInterval(progressInterval);
      }
    }, 200);

    // 30s timeout race
    const timeout = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), 30000),
    );

    try {
      const result = await Promise.race([
        apiClient.verifyDeposit(chain, hash),
        timeout,
      ]);

      clearInterval(progressInterval);

      if (result === null) {
        // Timed out
        setVerifyTimedOut(true);
        setVerifyProgress(100);
        setError(
          "Verification is taking longer than expected. Your deposit will be credited automatically once confirmed on-chain. You can also try verifying again later.",
        );
      } else {
        setVerifyProgress(100);
        setBalance(result.balanceUsd);
        setPackages(result.instances);
        setSuccess(
          result.alreadyCredited
            ? "This deposit was already credited."
            : `Credited $${result.creditedUsd?.toFixed(2)} USD. You now have ${result.instances} instance(s) available.`,
        );
        if (!result.alreadyCredited) setTxHash("");
        // Refresh token balance
        loadTokenBalance();
      }
    } catch (err) {
      clearInterval(progressInterval);
      setVerifyProgress(100);
      setError((err as Error).message);
    } finally {
      setVerifying(false);
      // Reset progress after a delay
      setTimeout(() => setVerifyProgress(0), 2000);
    }
  };

  const copyAddress = (addr: string) => {
    navigator.clipboard.writeText(addr);
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
            Connect your wallet to deposit tokens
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
          Deposit Tokens
        </h1>
        <p className="text-muted text-sm">
          Send $SPAWNCLAW tokens to a treasury address to fund your account.
        </p>
      </div>

      {/* Token Balance Card */}
      <div className="bg-white border border-border rounded-xl p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-base text-dark">
            Your $SPAWNCLAW Balance
          </h2>
          <button
            onClick={loadTokenBalance}
            className="text-xs text-highlight hover:underline"
          >
            Refresh
          </button>
        </div>
        <div className="flex items-end gap-3 mb-1">
          <span className="text-3xl font-bold text-dark">
            {tokenBalance !== null
              ? parseFloat(tokenBalance).toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })
              : "..."}
          </span>
          <span className="text-sm text-muted pb-1">SPAWNCLAW</span>
        </div>
        {tokenPriceUsd && tokenBalance !== null && (
          <div className="text-sm text-muted">
            ~${(parseFloat(tokenBalance) * tokenPriceUsd).toFixed(2)} USD
            <span className="text-xs ml-2">
              (${tokenPriceUsd.toFixed(6)}/token)
            </span>
          </div>
        )}
        {packages !== null && (
          <div className="mt-3 pt-3 border-t border-border text-sm text-muted">
            Platform balance: {packages} package{packages !== 1 ? "s" : ""}{" "}
            available
          </div>
        )}
      </div>

      {/* Transfer to Treasury */}
      {randomTreasuryBase && (
        <div className="bg-white border border-border rounded-xl p-5 mb-6">
          <h2 className="font-display font-semibold text-base text-dark mb-1">
            Transfer to Treasury
          </h2>
          <p className="text-muted text-xs mb-4">
            Send tokens directly from your wallet to the treasury on Base.
          </p>

          <div className="mb-3">
            <div className="text-xs text-muted uppercase tracking-wider mb-1.5">
              Treasury Address
            </div>
            <div className="font-mono text-xs text-dark bg-light-gray px-3 py-2 rounded-lg flex items-center justify-between gap-2">
              <span className="truncate">{randomTreasuryBase}</span>
              <button
                type="button"
                onClick={() => copyAddress(randomTreasuryBase)}
                className="text-highlight hover:underline text-xs shrink-0"
              >
                Copy
              </button>
            </div>
          </div>

          <div className="mb-3">
            <label className="text-xs text-muted uppercase tracking-wider mb-1.5 block">
              Amount
            </label>
            {tokenPriceUsd && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {USD_PRESETS.map((usd) => (
                  <button
                    key={usd}
                    type="button"
                    onClick={() => setUsdAmount(usd)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      usd === 15
                        ? "bg-highlight text-white hover:bg-highlight-hover"
                        : "bg-light-gray border border-border text-dark hover:border-highlight hover:text-highlight"
                    }`}
                  >
                    ${usd}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={setMaxAmount}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-light-gray border border-border text-dark hover:border-highlight hover:text-highlight transition-colors"
                >
                  MAX
                </button>
              </div>
            )}
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                value={transferAmount}
                onChange={(e) => {
                  setTransferAmount(e.target.value);
                  setTransferError("");
                }}
                placeholder="0.00"
                className="w-full bg-light-gray border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
              />
            </div>
            {transferUsdValue && (
              <div className="text-xs text-muted mt-1.5">
                ~${transferUsdValue} USD
              </div>
            )}
          </div>

          {!isOnBase && currentChainId !== null && (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
              <span className="text-amber-600 text-xs">
                Wrong network — switch to Base to transfer tokens.
              </span>
            </div>
          )}

          {transferError && (
            <p className="text-red-500 text-xs mb-3">{transferError}</p>
          )}
          {transferSuccess && (
            <p className="text-emerald-500 text-xs mb-3">{transferSuccess}</p>
          )}

          {!isOnBase && currentChainId !== null ? (
            <button
              onClick={switchToBase}
              disabled={switchingChain}
              className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-full font-bold text-sm transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {switchingChain ? "Switching..." : "Switch to Base Network"}
            </button>
          ) : (
            <button
              onClick={handleTransfer}
              disabled={transferring || !transferAmount}
              className="w-full py-3 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {transferring ? "Sending..." : "Transfer to Treasury"}
            </button>
          )}
        </div>
      )}

      {/* Solana Treasury */}
      {randomTreasurySolana && (
        <div className="bg-white border border-border rounded-xl p-5 mb-6">
          <h2 className="font-display font-semibold text-base text-dark mb-1">
            Solana Treasury
          </h2>
          <p className="text-muted text-xs mb-3">
            For Solana deposits, send to this address manually.
          </p>
          <div className="font-mono text-xs text-dark bg-light-gray px-3 py-2 rounded-lg flex items-center justify-between gap-2">
            <span className="truncate">{randomTreasurySolana}</span>
            <button
              type="button"
              onClick={() => copyAddress(randomTreasurySolana)}
              className="text-highlight hover:underline text-xs shrink-0"
            >
              Copy
            </button>
          </div>
        </div>
      )}

      {/* Verify Deposit */}
      <div className="bg-white border border-border rounded-xl p-5">
        <h2 className="font-display font-semibold text-base text-dark mb-1">
          Verify Deposit
        </h2>
        <p className="text-muted text-xs mb-4">
          After transferring, paste your transaction hash to credit your
          account.
        </p>
        <form onSubmit={handleVerify} className="space-y-3">
          <div>
            <label className="text-xs text-muted uppercase tracking-wider mb-1.5 block">
              Chain
            </label>
            <select
              value={chain}
              onChange={(e) => setChain(e.target.value as "base" | "solana")}
              className="w-full bg-light-gray border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            >
              <option value="base">Base</option>
              <option value="solana">Solana</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-muted uppercase tracking-wider mb-1.5 block">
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
              className="w-full bg-light-gray border border-border rounded-xl px-4 py-3 text-sm text-dark font-mono placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
            />
          </div>
          {verifying && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Verifying on-chain...</span>
                <span className="text-muted">
                  {Math.round(verifyProgress)}%
                </span>
              </div>
              <div className="w-full bg-border rounded-full h-2 overflow-hidden">
                <div
                  className="h-2 rounded-full bg-highlight transition-all duration-200"
                  style={{ width: `${verifyProgress}%` }}
                />
              </div>
            </div>
          )}
          {error && (
            <div
              className={`text-xs p-3 rounded-lg ${verifyTimedOut ? "bg-amber-50 border border-amber-200 text-amber-700" : "text-red-500"}`}
            >
              {error}
            </div>
          )}
          {success && (
            <div className="text-xs p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
              {success}
            </div>
          )}
          <button
            type="submit"
            className="w-full py-3 px-4 border-2 border-highlight text-highlight rounded-full font-bold text-sm hover:bg-highlight hover:text-white transition-all duration-300 disabled:opacity-50"
            disabled={verifying}
          >
            {verifying
              ? "Verifying..."
              : verifyTimedOut
                ? "Retry Verification"
                : "Verify Deposit"}
          </button>
        </form>
      </div>
    </div>
  );
}
