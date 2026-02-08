"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";

const LANDING_URL =
  process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:6700";

export default function Home() {
  const router = useRouter();
  const { isConnected } = useWallet();

  useEffect(() => {
    if (isConnected) {
      router.push("/dashboard");
    } else {
      // Redirect to landing page if not connected
      window.location.href = LANDING_URL;
    }
  }, [isConnected, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto mb-4"></div>
        <p className="text-muted">Redirecting...</p>
      </div>
    </div>
  );
}
