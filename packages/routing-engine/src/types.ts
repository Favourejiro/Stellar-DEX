/** A tradeable pool/pair in the routing graph. */
export interface PoolEdge {
  /** Unique pool identifier (SDEX pair key or AMM contract address) */
  id: string;
  type: "sdex" | "amm";
  assetIn: string;   // e.g. "XLM" or "USDC:GA..."
  assetOut: string;
  /** Effective exchange rate: units of assetOut per unit of assetIn */
  rate: number;
  /** Liquidity depth in assetIn units */
  liquidity: number;
}

export interface RouteHop {
  poolId: string;
  poolType: "sdex" | "amm";
  assetIn: string;
  assetOut: string;
  amountIn: number;
  minAmountOut: number;
}

export interface QuoteResult {
  amountIn: number;
  expectedAmountOut: number;
  slippagePct: number;
  priceImpactPct: number;
  hops: RouteHop[];
  /** Human-readable route label, e.g. "SDEX → Soroswap" */
  routeLabel: string;
}
