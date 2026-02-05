'use client';

import { useWallet } from './WalletProvider';

export default function ConnectWallet() {
  const { address, isConnected, connect, disconnect, isConnecting } = useWallet();

  if (isConnected && address) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-50 border border-border">
          <div className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-sm font-mono text-muted">
            {address.slice(0, 6)}...{address.slice(-4)}
          </span>
        </div>
        <button
          onClick={disconnect}
          className="text-sm font-medium text-muted hover:text-dark transition-colors"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={connect}
      disabled={isConnecting}
      className="btn-primary text-sm font-semibold"
    >
      {isConnecting ? 'Connecting...' : 'Get Started'}
    </button>
  );
}
