import type { Metadata } from "next";
import { Syne, DM_Sans } from "next/font/google";
import "./globals.css";
import { DynamicProviders } from "@/components/DynamicProviders";
import { ToasterProvider } from "@/components/ToasterProvider";

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-syne",
  display: "swap",
});
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SpawnClaw Admin",
  description: "SpawnClaw administration panel",
  icons: {
    icon: "/favicon.png",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${syne.variable} ${dmSans.variable}`}>
      <body className="bg-[#0a0a0f] text-white min-h-screen">
        <DynamicProviders>{children}</DynamicProviders>
        <ToasterProvider />
      </body>
    </html>
  );
}
