"use client";

import { useState, useEffect, useRef } from "react";

export interface QuoteResult {
  amountIn: number;
  expectedAmountOut: number;
  slippagePct: number;
  priceImpactPct: number;
  hops: { poolId: string; poolType: string; assetIn: string; assetOut: string }[];
  routeLabel: string;
}

const ROUTING_API = process.env.NEXT_PUBLIC_ROUTING_API ?? "http://localhost:3001";

export function useQuote(from: string, to: string, amount: string) {
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const parsed = parseFloat(amount);
    if (!from || !to || !parsed || parsed <= 0) {
      setQuote(null);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `${ROUTING_API}/quote?from=${from}&to=${to}&amount=${parsed}`
        );
        if (!res.ok) throw new Error(await res.text());
        setQuote(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Quote failed");
        setQuote(null);
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [from, to, amount]);

  return { quote, loading, error };
}
