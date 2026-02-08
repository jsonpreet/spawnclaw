"use client";

import React, { useState, useEffect, ReactNode, useCallback } from "react";
import { WalletContext } from "./WalletContext";

// Dashboard app URL - users will be redirected here after auth
const DASHBOARD_URL =
  process.env.NEXT_PUBLIC_DASHBOARD_URL || "http://localhost:6701";

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    const savedAddress = localStorage.getItem("walletAddress");
    if (savedAddress) {
      setAddress(savedAddress);
      setIsConnected(true);
    }
  }, []);

  const connect = async () => {
    setIsConnecting(true);
    try {
      if (typeof window !== "undefined" && (window as any).ethereum) {
        const accounts = await (window as any).ethereum.request({
          method: "eth_requestAccounts",
        });

        if (accounts.length > 0) {
          setAddress(accounts[0]);
          setIsConnected(true);
          localStorage.setItem("walletAddress", accounts[0]);
        }
      } else {
        alert("Please install MetaMask to connect your wallet");
      }
    } catch (error) {
      console.error("Failed to connect wallet:", error);
      alert("Failed to connect wallet. Please try again.");
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnect = () => {
    setAddress(null);
    setIsConnected(false);
    localStorage.removeItem("walletAddress");
  };

  // Open auth modal or redirect to dashboard if already connected
  const openAuthModal = useCallback(() => {
    if (isConnected && address) {
      // Already connected, redirect to dashboard
      window.location.href = `${DASHBOARD_URL}/dashboard/create`;
    } else {
      // Not connected, trigger wallet connection
      connect();
    }
  }, [isConnected, address]);

  return (
    <WalletContext.Provider
      value={{
        address,
        isConnected,
        connect,
        disconnect,
        isConnecting,
        openAuthModal,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export { useWallet } from "./WalletContext";
