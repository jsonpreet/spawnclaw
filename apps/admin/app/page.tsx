'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/components/WalletProvider';

export default function AdminLogin() {
  const router = useRouter();
  const { isConnected, isAdmin, connect, isConnecting, address, disconnect } = useWallet();

  useEffect(() => {
    if (isConnected && isAdmin === true) {
      router.push('/admin');
    }
  }, [isConnected, isAdmin, router]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="font-display font-bold text-3xl tracking-tight text-white">
            Spawn<span className="text-red-600">Claw</span>
          </h1>
          <p className="text-gray-400 text-sm mt-2">Admin Panel</p>
        </div>

        <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-6">
          {!isConnected ? (
            <>
              <p className="text-sm text-gray-400 mb-4 text-center">
                Connect an authorized admin wallet to continue.
              </p>
              <button
                onClick={connect}
                disabled={isConnecting}
                className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50"
              >
                {isConnecting ? 'Connecting...' : 'Connect Wallet'}
              </button>
            </>
          ) : isAdmin === null ? (
            <div className="text-center py-4">
              <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-gray-400">Verifying admin access...</p>
            </div>
          ) : isAdmin === true ? (
            <div className="text-center py-4">
              <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-gray-400">Redirecting to dashboard...</p>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3">
                <span className="text-red-400 text-lg">!</span>
              </div>
              <p className="text-sm text-red-400 mb-1">Access Denied</p>
              <p className="text-xs text-gray-400 mb-4">
                {address?.slice(0, 6)}...{address?.slice(-4)} is not an admin wallet.
              </p>
              <button
                onClick={disconnect}
                className="text-sm text-red-500 hover:underline"
              >
                Try another wallet
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
