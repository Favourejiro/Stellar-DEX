/**
 * Pathfinder — Dijkstra's algorithm over the pool graph.
 *
 * Edge weights are -log(rate) so that maximising output amount
 * is equivalent to finding the shortest path (minimum weight).
 * This naturally handles multi-hop routes.
 */

import { PoolEdge, QuoteResult, RouteHop } from "./types";

interface GraphNode {
  /** Best accumulated log-rate from source */
  dist: number;
  prev: string | null;
  prevEdge: PoolEdge | null;
}

const SLIPPAGE_BPS = 50; // 0.5% default slippage tolerance

/**
 * Find the best single or multi-hop route from `from` to `to`
 * given a set of pool edges and an input amount.
 */
export function findBestRoute(
  edges: PoolEdge[],
  from: string,
  to: string,
  amountIn: number
): QuoteResult | null {
  // Build adjacency list.
  const graph = new Map<string, PoolEdge[]>();
  for (const edge of edges) {
    if (!graph.has(edge.assetIn)) graph.set(edge.assetIn, []);
    graph.get(edge.assetIn)!.push(edge);
  }

  // Dijkstra over log-rate space.
  const nodes = new Map<string, GraphNode>();
  const visited = new Set<string>();
  const queue: string[] = [];

  const init = (asset: string, dist: number) => {
    nodes.set(asset, { dist, prev: null, prevEdge: null });
    queue.push(asset);
  };

  init(from, 0);

  while (queue.length) {
    // Pop node with smallest distance (simple linear scan; fine for small graphs).
    queue.sort((a, b) => (nodes.get(a)?.dist ?? Infinity) - (nodes.get(b)?.dist ?? Infinity));
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    for (const edge of graph.get(current) ?? []) {
      const next = edge.assetOut;
      const weight = -Math.log(edge.rate); // minimise → maximise rate
      const newDist = (nodes.get(current)?.dist ?? Infinity) + weight;
      const existing = nodes.get(next)?.dist ?? Infinity;

      if (newDist < existing) {
        nodes.set(next, { dist: newDist, prev: current, prevEdge: edge });
        if (!visited.has(next)) queue.push(next);
      }
    }
  }

  if (!nodes.has(to)) return null;

  // Reconstruct path.
  const hops: RouteHop[] = [];
  let cursor = to;
  while (nodes.get(cursor)?.prev) {
    const node = nodes.get(cursor)!;
    const edge = node.prevEdge!;
    hops.unshift({
      poolId: edge.id,
      poolType: edge.type,
      assetIn: edge.assetIn,
      assetOut: edge.assetOut,
      amountIn: 0, // filled in below
      minAmountOut: 0,
    });
    cursor = node.prev!;
  }

  if (!hops.length) return null;

  // Forward-pass: compute actual amounts through each hop.
  let running = amountIn;
  for (const hop of hops) {
    const edge = edges.find((e) => e.id === hop.poolId)!;
    hop.amountIn = running;
    const rawOut = running * edge.rate;
    hop.minAmountOut = rawOut * (1 - SLIPPAGE_BPS / 10_000);
    running = rawOut;
  }

  const expectedOut = running;
  const spotRate = amountIn > 0 ? expectedOut / amountIn : 0;
  const bestSingleRate = Math.max(...edges.map((e) => e.rate));
  const priceImpact = bestSingleRate > 0
    ? ((bestSingleRate - spotRate) / bestSingleRate) * 100
    : 0;

  return {
    amountIn,
    expectedAmountOut: expectedOut,
    slippagePct: SLIPPAGE_BPS / 100,
    priceImpactPct: Math.max(0, priceImpact),
    hops,
    routeLabel: hops.map((h) => (h.poolType === "sdex" ? "SDEX" : h.poolId.split(":")[0])).join(" → "),
  };
}
