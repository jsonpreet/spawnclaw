'use client';

import React, { useState, useEffect } from 'react';
import DynamicProvider from './DynamicProvider';
import { DynamicWalletProvider } from './DynamicWalletProvider';
import { WalletProvider } from './WalletProvider';

const useDynamic = Boolean(process.env.NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID);

export default function RootWalletWrapper({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Dynamic Labs accesses window during init; only render on client
  if (useDynamic && mounted) {
    return (
      <DynamicProvider>
        <DynamicWalletProvider>{children}</DynamicWalletProvider>
      </DynamicProvider>
    );
  }

  // SSR or non-Dynamic: use WalletProvider (avoids window usage during init)
  return <WalletProvider>{children}</WalletProvider>;
}
