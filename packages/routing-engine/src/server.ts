/**
 * Routing Engine HTTP API
 *
 * GET /quote?from=XLM&to=USDC&amount=100
 * → QuoteResult JSON
 */

import express, { Request, Response } from "express";
import { fetchAllEdges } from "./fetcher";
import { findBestRoute } from "./pathfinder";

const app = express();
const PORT = process.env.PORT ?? 3001;

app.get("/quote", async (req: Request, res: Response) => {
  const { from, to, amount } = req.query;

  if (!from || !to || !amount) {
    return res.status(400).json({ error: "from, to, and amount are required" });
  }

  const amountIn = parseFloat(amount as string);
  if (isNaN(amountIn) || amountIn <= 0) {
    return res.status(400).json({ error: "amount must be a positive number" });
  }

  try {
    const edges = await fetchAllEdges(from as string, to as string);
    const quote = findBestRoute(edges, from as string, to as string, amountIn);

    if (!quote) {
      return res.status(404).json({ error: "no route found" });
    }

    return res.json(quote);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "internal error" });
  }
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => console.log(`Routing engine listening on :${PORT}`));

export default app;
