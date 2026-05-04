import { findBestRoute } from "../pathfinder";
import { PoolEdge } from "../types";

const edges: PoolEdge[] = [
  { id: "sdex:XLM/USDC",     type: "sdex", assetIn: "XLM",  assetOut: "USDC", rate: 0.098,  liquidity: 1_000_000 },
  { id: "soroswap:XLM/USDC", type: "amm",  assetIn: "XLM",  assetOut: "USDC", rate: 0.0985, liquidity: 500_000 },
  { id: "soroswap:USDC/BTC",  type: "amm",  assetIn: "USDC", assetOut: "BTC",  rate: 0.000015, liquidity: 10_000 },
];

describe("findBestRoute", () => {
  it("picks the higher-rate pool for a direct pair", () => {
    const result = findBestRoute(edges, "XLM", "USDC", 100);
    expect(result).not.toBeNull();
    // Soroswap has rate 0.0985 > SDEX 0.098 → should be chosen
    expect(result!.hops[0].poolId).toBe("soroswap:XLM/USDC");
    expect(result!.expectedAmountOut).toBeCloseTo(9.85, 1);
  });

  it("finds a two-hop route XLM → USDC → BTC", () => {
    const result = findBestRoute(edges, "XLM", "BTC", 100);
    expect(result).not.toBeNull();
    expect(result!.hops).toHaveLength(2);
    expect(result!.hops[0].assetIn).toBe("XLM");
    expect(result!.hops[1].assetOut).toBe("BTC");
  });

  it("returns null when no route exists", () => {
    const result = findBestRoute(edges, "XLM", "ETH", 100);
    expect(result).toBeNull();
  });

  it("sets minAmountOut with slippage tolerance", () => {
    const result = findBestRoute(edges, "XLM", "USDC", 100);
    const hop = result!.hops[0];
    expect(hop.minAmountOut).toBeLessThan(hop.amountIn * 0.0985);
    expect(hop.minAmountOut).toBeGreaterThan(0);
  });
});
