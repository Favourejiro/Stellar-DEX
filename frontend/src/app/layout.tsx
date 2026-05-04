import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stellar-DEX | Best Swap Rates on Stellar",
  description: "DEX aggregator for the Stellar blockchain",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 font-mono antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
