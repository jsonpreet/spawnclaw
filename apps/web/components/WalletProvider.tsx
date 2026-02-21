"use client";

import React, { useEffect, useCallback, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { WalletContext } from "./WalletContext";
import { useDynamicContext, useIsLoggedIn } from "@dynamic-labs/sdk-react-core";

export function WalletProvider({ children }: { children: ReactNode }) {
  const { primaryWallet, setShowAuthFlow, handleLogOut } = useDynamicContext();
  const isLoggedIn = useIsLoggedIn();
  const router = useRouter();

  const address = primaryWallet?.address ?? null;
  const isConnected = isLoggedIn && !!address;

  useEffect(() => {
    if (isLoggedIn) {
      const timer = setTimeout(() => {
        router.push("/dashboard");
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isLoggedIn, router]);

  // Clean up legacy localStorage entries
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("walletAddress");
      localStorage.removeItem("authToken");
    }
  }, []);

  const connect = useCallback(async () => {
    setShowAuthFlow(true);
  }, [setShowAuthFlow]);

  const disconnect = useCallback(() => {
    handleLogOut();
  }, [handleLogOut]);

  const openAuthModal = useCallback(() => {
    if (isConnected && address) {
      window.location.href = "/dashboard/create";
    } else {
      setShowAuthFlow(true);
    }
  }, [isConnected, address, setShowAuthFlow]);

  return (
    <WalletContext.Provider
      value={{
        address,
        isConnected,
        connect,
        disconnect,
        isConnecting: false,
        openAuthModal,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export { useWallet } from "./WalletContext";
