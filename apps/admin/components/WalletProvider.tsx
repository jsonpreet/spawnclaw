'use client';

import React, { useState, useEffect, ReactNode } from 'react';
import { WalletContext } from './WalletContext';
import { adminApi } from '@/lib/admin-api';

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('adminWallet');
    if (saved) {
      setAddress(saved);
      setIsConnected(true);
      checkAdmin(saved);
    }
  }, []);

  const checkAdmin = async (wallet: string) => {
    try {
      adminApi.setToken(wallet);
      const res = await adminApi.checkAuth();
      setIsAdmin(res.isAdmin);
    } catch {
      setIsAdmin(false);
    }
  };

  const connect = async () => {
    setIsConnecting(true);
    try {
      if (typeof window !== 'undefined' && (window as any).ethereum) {
        const accounts = await (window as any).ethereum.request({
          method: 'eth_requestAccounts',
        });
        if (accounts.length > 0) {
          const wallet = accounts[0];
          setAddress(wallet);
          setIsConnected(true);
          localStorage.setItem('adminWallet', wallet);
          await checkAdmin(wallet);
        }
      } else {
        alert('Please install MetaMask to connect your wallet');
      }
    } catch (error) {
      console.error('Failed to connect wallet:', error);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnect = () => {
    setAddress(null);
    setIsConnected(false);
    setIsAdmin(null);
    localStorage.removeItem('adminWallet');
    adminApi.clearToken();
  };

  return (
    <WalletContext.Provider value={{ address, isConnected, isAdmin, connect, disconnect, isConnecting }}>
      {children}
    </WalletContext.Provider>
  );
}

export { useWallet } from './WalletContext';
