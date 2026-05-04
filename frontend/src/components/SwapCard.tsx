"use client";

import { useState } from "react";
import { useWallet } from "@/hooks/useWallet";
import { useQuote } from "@/hooks/useQuote";
import { RouteVisualizer } from "./RouteVisualizer";

const TOKENS = ["XLM", "USDC", "BTC", "ETH"];

export function SwapCard() {
  const [fromToken, setFromToken] = useState("XLM");
  const [toToken, setToToken] = useState("USDC");
  const [amount, setAmount] = useState("");

  const wallet = useWallet();
  const { quote, loading, error: quoteError } = useQuote(fromToken, toToken, amount);

  function flipTokens() {
    setFromToken(toToken);
    setToToken(fromToken);
    setAmount("");
  }

  async function handleSwap() {
    if (!wallet.connected) return wallet.connect();
    if (!quote) return;
    // TODO: build XDR from quote.hops, sign with Freighter, submit to Horizon
    alert(`Swap submitted: ${amount} ${fromToken} → ${quote.expectedAmountOut.toFixed(6)} ${toToken}`);
  }

  return (
    <div className="w-full max-w-md mx-auto rounded-2xl bg-gray-900 border border-gray-800 p-5 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold tracking-tight">Swap</h2>
        {wallet.connected ? (
          <span className="text-xs text-green-400 bg-green-400/10 rounded-full px-3 py-1">
            {wallet.publicKey!.slice(0, 4)}…{wallet.publicKey!.slice(-4)}
          </span>
        ) : (
          <button
            onClick={wallet.connect}
            className="text-xs bg-brand hover:bg-violet-500 transition-colors rounded-full px-3 py-1"
          >
            Connect Wallet
          </button>
        )}
      </div>

      {/* From */}
      <div className="rounded-xl bg-gray-800 p-3 mb-1">
        <label className="text-xs text-gray-400 mb-1 block">You pay</label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="flex-1 bg-transparent text-2xl outline-none placeholder-gray-600"
            aria-label="Amount to sell"
          />
          <TokenSelect value={fromToken} exclude={toToken} onChange={setFromToken} />
        </div>
      </div>

      {/* Flip */}
      <div className="flex justify-center my-1">
        <button
          onClick={flipTokens}
          aria-label="Flip tokens"
          className="rounded-full bg-gray-800 hover:bg-gray-700 p-2 transition-colors"
        >
          ⇅
        </button>
      </div>

      {/* To */}
      <div className="rounded-xl bg-gray-800 p-3 mb-3">
        <label className="text-xs text-gray-400 mb-1 block">You receive</label>
        <div className="flex items-center gap-2">
          <span className="flex-1 text-2xl text-gray-300">
            {loading ? (
              <span className="text-gray-500 text-base animate-pulse">Fetching…</span>
            ) : quote ? (
              quote.expectedAmountOut.toFixed(6)
            ) : (
              <span className="text-gray-600">0.00</span>
            )}
          </span>
          <TokenSelect value={toToken} exclude={fromToken} onChange={setToToken} />
        </div>
      </div>

      {/* Quote details */}
      {quote && (
        <>
          <div className="text-xs text-gray-400 flex justify-between px-1 mb-1">
            <span>Price impact</span>
            <span className={quote.priceImpactPct > 1 ? "text-red-400" : "text-green-400"}>
              {quote.priceImpactPct.toFixed(2)}%
            </span>
          </div>
          <div className="text-xs text-gray-400 flex justify-between px-1 mb-1">
            <span>Slippage tolerance</span>
            <span>{quote.slippagePct}%</span>
          </div>
          <RouteVisualizer hops={quote.hops} routeLabel={quote.routeLabel} />
        </>
      )}

      {/* Errors */}
      {(quoteError || wallet.error) && (
        <p className="text-xs text-red-400 mt-2 px-1">{quoteError ?? wallet.error}</p>
      )}

      {/* CTA */}
      <button
        onClick={handleSwap}
        disabled={!quote && wallet.connected}
        className="mt-4 w-full rounded-xl bg-brand hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors py-3 font-semibold text-sm"
      >
        {!wallet.connected ? "Connect Wallet" : !quote ? "Enter an amount" : `Swap ${fromToken} → ${toToken}`}
      </button>
    </div>
  );
}

// ── Token selector ────────────────────────────────────────────────────────────

function TokenSelect({
  value,
  exclude,
  onChange,
}: {
  value: string;
  exclude: string;
  onChange: (v: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-gray-700 hover:bg-gray-600 transition-colors rounded-lg px-3 py-1.5 text-sm font-semibold outline-none cursor-pointer"
      aria-label="Select token"
    >
      {TOKENS.filter((t) => t !== exclude).map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}
