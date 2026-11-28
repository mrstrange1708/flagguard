import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "FlagGuard: bad config never reaches your users",
  description:
    "Schema validation and automatic rollback for Flagsmith remote config. Open source, self-hosted, built on Flagsmith's webhooks and Admin API.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-screen bg-[#05070a] font-sans text-neutral-200">{children}</body>
    </html>
  );
}
