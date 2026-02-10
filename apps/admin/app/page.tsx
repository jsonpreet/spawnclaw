"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";

export default function AdminLogin() {
  const router = useRouter();
  const { isConnected, isAdmin, authError, connect, isConnecting, address, disconnect } =
    useWallet();

  useEffect(() => {
    if (isConnected && isAdmin === true) {
      router.push("/admin");
    }
  }, [isConnected, isAdmin, router]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-light-gray">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <img src="/logo.png" alt="SpawnClaw Logo" className="w-10 h-10" />
            <h1 className="font-display font-bold text-3xl tracking-tight text-dark">
              Spawn<span className="text-highlight">Claw</span>
            </h1>
          </div>
          <p className="text-muted text-sm mt-2">Admin Panel</p>
        </div>

        <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
          {!isConnected ? (
            <>
              <p className="text-sm text-muted mb-4 text-center">
                Connect an authorized admin wallet to continue.
              </p>
              <button
                onClick={connect}
                disabled={isConnecting}
                className="w-full py-3 px-4 bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm transition-all duration-300 disabled:opacity-50"
              >
                {isConnecting ? "Connecting..." : "Connect Wallet"}
              </button>
            </>
          ) : isAdmin === null ? (
            <div className="text-center py-4">
              <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-muted">Verifying admin access...</p>
            </div>
          ) : isAdmin === true ? (
            <div className="text-center py-4">
              <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-muted">Redirecting to dashboard...</p>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3">
                <span className="text-red-500 text-lg">!</span>
              </div>
              <p className="text-sm text-red-500 mb-1">
                {authError ? 'Verification failed' : 'Access Denied'}
              </p>
              <p className="text-xs text-muted mb-4">
                {authError
                  ? authError
                  : `${address?.slice(0, 6)}...${address?.slice(-4)} is not an admin wallet.`}
              </p>
              <button
                onClick={disconnect}
                className="text-sm text-highlight hover:underline"
              >
                {authError ? 'Try again' : 'Try another wallet'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
