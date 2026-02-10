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
  const [authError, setAuthError] = useState<string | null>(null);

  const address = primaryWallet?.address ?? null;
  const isConnected = isLoggedIn && !!address;

  // Check admin status when connected (with timeout so we don't stay stuck)
  useEffect(() => {
    if (!isConnected || !address) {
      setIsAdmin(null);
      setAuthError(null);
      return;
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('adminWallet');
    }

    setAuthError(null);
    const token = getAuthToken();
    if (token) adminApi.setToken(token);

    const AUTH_CHECK_TIMEOUT_MS = 15000;
    const checkWithTimeout = Promise.race([
      adminApi.checkAuth(),
      new Promise<{ isAdmin: boolean }>((_, reject) =>
        setTimeout(() => reject(new Error('Auth check timed out')), AUTH_CHECK_TIMEOUT_MS)
      ),
    ]);

    checkWithTimeout
      .then((res) => {
        setIsAdmin(res?.isAdmin ?? false);
        setAuthError(null);
      })
      .catch((err) => {
        setIsAdmin(false);
        const msg = err?.message || '';
        setAuthError(
          msg.includes('timed out') || msg.includes('fetch')
            ? 'Could not reach API. Check NEXT_PUBLIC_API_URL and that the API is running.'
            : null
        );
      });
  }, [isConnected, address]);

  const connect = useCallback(async () => {
    setShowAuthFlow(true);
  }, [setShowAuthFlow]);

  const disconnect = useCallback(() => {
    handleLogOut();
    setIsAdmin(null);
    setAuthError(null);
    adminApi.clearToken();
  }, [handleLogOut]);

  return (
    <WalletContext.Provider value={{ address, isConnected, isAdmin, authError, connect, disconnect, isConnecting: false }}>
      {children}
    </WalletContext.Provider>
  );
}

export { useWallet } from './WalletContext';
