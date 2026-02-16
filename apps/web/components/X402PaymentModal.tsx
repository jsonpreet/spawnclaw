"use client";

import { useState, useEffect } from "react";
import { useDynamicContext } from "@dynamic-labs/sdk-react-core";
import { formatX402Error } from "@/lib/api";

interface X402PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  paymentRequirements: X402PaymentRequirements | null;
  onPaymentSuccess: () => void;
  onPaymentError: (error: string) => void;
  network?: string;
}

export interface X402PaymentRequirements {
  scheme: string;
  price: string;
  network: string;
  payTo: string;
  description?: string;
  amount?: string;
  asset?: string;
}

const USDC_ADDRESS_BASE = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const USDC_ADDRESS_BASE_SEPOLIA = "0x4C58523506c01a04b23D8D3F404BE2f2e1aAc57F";

export function X402PaymentModal({
  isOpen,
  onClose,
  paymentRequirements,
  onPaymentSuccess,
  onPaymentError,
  network = "eip155:8453",
}: X402PaymentModalProps) {
  const { primaryWallet } = useDynamicContext();
  const [loading, setLoading] = useState(false);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<string>("0");
  const [insufficientBalance, setInsufficientBalance] = useState(false);

  const isTestnet = network.includes("84532");
  const usdcAddress = isTestnet ? USDC_ADDRESS_BASE_SEPOLIA : USDC_ADDRESS_BASE;

  useEffect(() => {
    if (isOpen && primaryWallet?.address) {
      checkBalance();
    }
  }, [isOpen, primaryWallet?.address, network]);

  const checkBalance = async () => {
    if (!primaryWallet?.address) return;

    setCheckingBalance(true);
    try {
      const rpcUrl = isTestnet
        ? "https://sepolia.base.org"
        : "https://mainnet.base.org";

      const response = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "eth_call",
          params: [
            {
              to: usdcAddress,
              data: `0x70a08231000000000000000000000000${primaryWallet.address.slice(2)}`,
            },
            "latest",
          ],
          id: 1,
        }),
      });

      const result = await response.json();
      if (result.result) {
        const balanceWei = parseInt(result.result, 16);
        const balanceInUsdc = balanceWei / 1e6;
        setUsdcBalance(balanceInUsdc.toFixed(2));

        const requiredAmount = parseFloat(
          paymentRequirements?.price.replace("$", "") || "0",
        );
        setInsufficientBalance(balanceInUsdc < requiredAmount);
      }
    } catch (err) {
      console.error("Failed to check balance:", err);
      setUsdcBalance("0");
    } finally {
      setCheckingBalance(false);
    }
  };

  if (!isOpen || !paymentRequirements) return null;

  const handlePayment = async () => {
    if (!primaryWallet) {
      setError("Please connect your wallet first");
      return;
    }

    if (insufficientBalance) {
      setError(
        `Insufficient USDC balance. You need at least ${paymentRequirements.price} USDC.`,
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await onPaymentSuccess();
    } catch (err: any) {
      console.error("Payment error:", err);
      const formattedError = formatX402Error(err);
      setError(formattedError);
      onPaymentError(formattedError);
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (price: string) => {
    if (price.startsWith("$")) {
      return price;
    }
    return `$${(parseFloat(price) / 100000).toFixed(2)}`;
  };

  const getNetworkName = (net: string) => {
    if (net.includes("8453")) {
      return net === "eip155:8453" ? "Base Mainnet" : "Base Sepolia (Testnet)";
    }
    if (net.includes("solana")) return "Solana";
    return net;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>

        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-blue-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="font-display font-bold text-xl text-dark">
            Payment Required
          </h2>
          <p className="text-sm text-muted mt-2">
            Pay with USDC to create your instance
          </p>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 mb-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-muted">Your USDC Balance</span>
            {checkingBalance ? (
              <span className="text-sm text-muted">Checking...</span>
            ) : (
              <span
                className={`text-sm font-medium ${
                  insufficientBalance ? "text-red-600" : "text-emerald-600"
                }`}
              >
                {usdcBalance} USDC
              </span>
            )}
          </div>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 mb-4">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm text-muted">Amount Required</span>
            <span className="font-bold text-lg text-dark">
              {formatPrice(paymentRequirements.price)}
            </span>
          </div>
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm text-muted">Network</span>
            <span className="text-sm text-dark font-medium">
              {getNetworkName(paymentRequirements.network)}
            </span>
          </div>
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm text-muted">Token</span>
            <span className="text-sm text-dark font-medium">USDC</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted">Recipient</span>
            <span className="text-sm text-dark font-mono">
              {paymentRequirements.payTo.slice(0, 6)}...
              {paymentRequirements.payTo.slice(-4)}
            </span>
          </div>
        </div>

        {insufficientBalance && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
            <div className="flex items-start gap-3">
              <svg
                className="w-5 h-5 text-red-500 mt-0.5 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <h4 className="font-semibold text-red-800 text-sm">
                  Insufficient Balance
                </h4>
                <p className="text-red-700 text-xs mt-1">
                  You need at least {paymentRequirements.price} USDC to create
                  an instance.
                  {isTestnet &&
                    " Get testnet USDC from the faucet to continue."}
                </p>
                {isTestnet && (
                  <a
                    href="https://faucet.circle.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-2 text-xs font-bold text-red-700 hover:text-red-900 underline"
                  >
                    Get Testnet USDC
                  </a>
                )}
              </div>
            </div>
          </div>
        )}

        {!primaryWallet ? (
          <div className="text-center text-sm text-amber-600 bg-amber-50 rounded-lg p-3 mb-4">
            Please connect your wallet to make payment
          </div>
        ) : null}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
            <div className="flex items-start gap-2">
              <svg
                className="w-4 h-4 text-red-500 mt-0.5 shrink-0"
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
              <p className="text-red-600 text-sm flex-1">{error}</p>
              <button
                onClick={() => setError(null)}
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

        <button
          onClick={handlePayment}
          disabled={
            loading || checkingBalance || !primaryWallet || insufficientBalance
          }
          className="w-full py-3 bg-highlight hover:bg-highlight-hover disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-colors"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Processing Payment...
            </span>
          ) : insufficientBalance ? (
            "Insufficient USDC Balance"
          ) : (
            `Pay ${formatPrice(paymentRequirements.price)} USDC`
          )}
        </button>

        <p className="text-xs text-muted text-center mt-4">
          Payment will be processed via x402 protocol on{" "}
          {getNetworkName(paymentRequirements.network)}. The transaction will be
          signed by your wallet and settled on-chain.
        </p>

        <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex gap-2">
            <svg
              className="w-4 h-4 text-blue-600 shrink-0 mt-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-xs text-blue-700">
              <strong>Wallet Security Notice:</strong> MetaMask may show a
              security warning. This is normal for x402 payments. Your wallet is
              only authorizing the exact payment amount shown above.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function decodePaymentRequirements(
  headerValue: string,
): X402PaymentRequirements | null {
  try {
    let decoded;
    if (typeof Buffer !== "undefined") {
      decoded = JSON.parse(
        Buffer.from(headerValue, "base64").toString("utf-8"),
      );
    } else {
      decoded = JSON.parse(atob(headerValue));
    }

    if (decoded.accepts && decoded.accepts.length > 0) {
      const accept = decoded.accepts[0];
      return {
        scheme: accept.scheme,
        price:
          accept.price ||
          `$${(parseInt(accept.amount || "0") / 100000).toFixed(2)}`,
        network: accept.network,
        payTo: accept.payTo,
        description: decoded.resource?.description || decoded.description,
        amount: accept.amount,
        asset: accept.asset,
      };
    }

    return null;
  } catch (e) {
    console.error("Failed to decode payment requirements:", e);
    return null;
  }
}
