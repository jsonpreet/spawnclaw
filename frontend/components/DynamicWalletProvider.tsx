'use client';

import React, { ReactNode } from 'react';
import { useDynamicContext } from '@dynamic-labs/sdk-react-core';
import { WalletContext } from './WalletContext';

export function DynamicWalletProvider({ children }: { children: ReactNode }) {
  const { primaryWallet, setShowAuthFlow, handleLogOut } = useDynamicContext();
  const address = primaryWallet?.address ?? null;
  const isConnected = Boolean(primaryWallet);

  const connect = async () => {
    setShowAuthFlow(true);
  };

  const disconnect = () => {
    handleLogOut();
  };

  return (
    <WalletContext.Provider
      value={{
        address,
        isConnected,
        connect,
        disconnect,
        isConnecting: false,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}
