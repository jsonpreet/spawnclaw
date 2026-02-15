import type { Metadata } from "next";
import { Syne, DM_Sans } from "next/font/google";
import "./globals.css";
import { ConditionalNavbar } from "@/components/ConditionalNavbar";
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
  title: "SpawnClaw - Spawn AI Agents in 1 Minute",
  description:
    "Crypto-native platform that spawns AI agent instances in under 1 minute using Docker",
  icons: {
    icon: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${syne.variable} ${dmSans.variable}`}>
      <body>
        <DynamicProviders>
          <ConditionalNavbar />
          <main className="min-h-screen">{children}</main>
        </DynamicProviders>
        <ToasterProvider />
      </body>
    </html>
  );
}
