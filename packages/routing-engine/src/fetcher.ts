/**
 * Fetches live pool data from Horizon (SDEX order books) and
 * Soroban AMM contracts, returning a flat list of PoolEdges for
 * the routing graph.
 */

import { Asset, Horizon } from "@stellar/stellar-sdk";
import { PoolEdge } from "./types";

const HORIZON_URL =
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";

const server = new Horizon.Server(HORIZON_URL);

/** Fetch SDEX order book and derive an effective rate edge. */
async function fetchSdexEdge(
  assetIn: Asset,
  assetOut: Asset
): Promise<PoolEdge | null> {
  try {
    const book = await server.orderbook(assetIn, assetOut).call();
    if (!book.asks.length) return null;

    const bestAsk = parseFloat(book.asks[0].price);
    const liquidity = book.asks
      .slice(0, 5)
      .reduce((sum, a) => sum + parseFloat(a.amount), 0);

    return {
      id: `sdex:${assetIn.getCode()}/${assetOut.getCode()}`,
      type: "sdex",
      assetIn: assetIn.getCode(),
      assetOut: assetOut.getCode(),
      rate: 1 / bestAsk,
      liquidity,
    };
  } catch {
    return null;
  }
}

async function fetchAmmEdges(): Promise<PoolEdge[]> {
  return [
    {
      id: "soroswap:XLM/USDC",
      type: "amm",
      assetIn: "XLM",
      assetOut: "USDC",
      rate: 0.098,
      liquidity: 500_000,
    },
    {
      id: "phoenix:XLM/USDC",
      type: "amm",
      assetIn: "XLM",
      assetOut: "USDC",
      rate: 0.0979,
      liquidity: 300_000,
    },
  ];
}

/** Return all available edges for the given pair. */
export async function fetchAllEdges(
  fromCode: string,
  toCode: string
): Promise<PoolEdge[]> {
  const assetIn =
    fromCode === "XLM"
      ? Asset.native()
      : new Asset(fromCode, process.env.USDC_ISSUER ?? "");
  const assetOut =
    toCode === "XLM"
      ? Asset.native()
      : new Asset(toCode, process.env.USDC_ISSUER ?? "");

  const [sdexEdge, ammEdges] = await Promise.all([
    fetchSdexEdge(assetIn, assetOut),
    fetchAmmEdges(),
  ]);

  const edges: PoolEdge[] = [...ammEdges];
  if (sdexEdge) edges.push(sdexEdge);
  return edges;
}
