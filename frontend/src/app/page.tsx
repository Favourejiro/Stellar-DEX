import { SwapCard } from "@/components/SwapCard";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Stellar-DEX</h1>
        <p className="text-gray-400 text-sm mt-1">Best swap rates across SDEX &amp; Soroban AMMs</p>
      </div>
      <SwapCard />
    </main>
  );
}
