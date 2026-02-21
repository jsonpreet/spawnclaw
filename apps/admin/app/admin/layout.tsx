'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/components/WalletProvider';
import AdminSidebar from '@/components/AdminSidebar';

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isConnected, isAdmin } = useWallet();

  useEffect(() => {
    if (!isConnected || isAdmin === false) {
      router.push('/');
    }
  }, [isConnected, isAdmin, router]);

  if (!isConnected || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <AdminSidebar />
      <main className="flex-1 min-w-0 bg-light-gray">
        <div className="p-6 md:p-8 max-w-full">
          {children}
        </div>
      </main>
    </div>
  );
}
