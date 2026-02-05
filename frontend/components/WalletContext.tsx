'use client';

import React, { createContext, useContext, ReactNode } from 'react';

export interface WalletContextType {
  address: string | null;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  isConnecting: boolean;
}

export const WalletContext = createContext<WalletContextType | undefined>(undefined);

export function useWallet() {
  const context = useContext(WalletContext);
  if (context === undefined) {
    throw new Error('useWallet must be used within a WalletProvider or DynamicWalletProvider');
  }
  return context;
}
