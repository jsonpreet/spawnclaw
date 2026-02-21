"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useWallet } from "./WalletProvider";

export function ConnectWallet() {
  const { address, isConnected, connect, disconnect, isConnecting } =
    useWallet();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    };

    if (showProfileMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showProfileMenu]);

  if (isConnected && address) {
    return (
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setShowProfileMenu(!showProfileMenu)}
          className="flex items-center gap-3 px-3 py-2 rounded-full bg-light-gray border border-border hover:border-highlight transition-colors"
        >
          <div className="w-2 h-2 rounded-full bg-brand-green" />
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-highlight to-purple-500 flex items-center justify-center text-white font-bold text-xs">
            {address.slice(0, 2).toUpperCase()}
          </div>
        </button>

        {showProfileMenu && (
          <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-border rounded-xl shadow-lg overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-border">
              <div className="text-[10px] text-muted uppercase tracking-wider mb-1">
                Connected Wallet
              </div>
              <div className="text-sm font-mono text-dark">
                {address.slice(0, 6)}...{address.slice(-4)}
              </div>
            </div>
            <Link
              href="/dashboard"
              onClick={() => setShowProfileMenu(false)}
              className="flex items-center gap-3 px-4 py-3 text-sm text-dark hover:bg-light-gray transition-colors"
            >
              <svg
                className="w-4 h-4 text-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                />
              </svg>
              Dashboard
            </Link>
            <button
              onClick={() => {
                disconnect();
                setShowProfileMenu(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-500 hover:bg-red-50 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
                />
              </svg>
              Logout
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      disabled={isConnecting}
      className="btn-primary text-sm font-bold px-6"
    >
      {isConnecting ? "Connecting..." : "Connect Wallet"}
    </button>
  );
}
