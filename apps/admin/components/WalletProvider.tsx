'use client';

import React, { useState, useEffect, useCallback, ReactNode } from 'react';
import { WalletContext } from './WalletContext';
import { adminApi } from '@/lib/admin-api';
import {
  useDynamicContext,
  useIsLoggedIn,
  getAuthToken,
} from '@dynamic-labs/sdk-react-core';

export function WalletProvider({ children }: { children: ReactNode }) {
  const { primaryWallet, setShowAuthFlow, handleLogOut } =
    useDynamicContext();
  const isLoggedIn = useIsLoggedIn();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  const address = primaryWallet?.address ?? null;
  const isConnected = isLoggedIn && !!address;

  // Check admin status when connected
  useEffect(() => {
    if (isConnected && address) {
      const token = getAuthToken();
      if (token) {
        adminApi.setToken(token);
        adminApi
          .checkAuth()
          .then((res) => setIsAdmin(res.isAdmin))
          .catch(() => setIsAdmin(false));
      }
    } else {
      setIsAdmin(null);
    }
    // Clean up legacy localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('adminWallet');
    }
  }, [isConnected, address]);

  const connect = useCallback(async () => {
    setShowAuthFlow(true);
  }, [setShowAuthFlow]);

  const disconnect = useCallback(() => {
    handleLogOut();
    setIsAdmin(null);
    adminApi.clearToken();
  }, [handleLogOut]);

  return (
    <WalletContext.Provider value={{ address, isConnected, isAdmin, connect, disconnect, isConnecting: false }}>
      {children}
    </WalletContext.Provider>
  );
}

export { useWallet } from './WalletContext';
