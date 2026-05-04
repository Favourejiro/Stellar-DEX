# Stellar-DEX

> Premier DEX aggregator for the Stellar blockchain — best swap rates across SDEX order books and Soroban AMMs.

[![Contracts CI](https://github.com/your-org/Stellar-DEX/actions/workflows/contracts-ci.yml/badge.svg)](https://github.com/your-org/Stellar-DEX/actions/workflows/contracts-ci.yml)
[![Frontend CI](https://github.com/your-org/Stellar-DEX/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/your-org/Stellar-DEX/actions/workflows/frontend-ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## What is Stellar-DEX?

Stellar-DEX is a permissionless, open-source DEX aggregator for the Stellar blockchain. Instead of trading on a single exchange, it scans every available liquidity source simultaneously — the Stellar native DEX (SDEX) order books and Soroban-based AMMs (Soroswap, Phoenix) — and routes your swap through whichever combination of pools gives you the best output amount. The entire route executes in a single atomic on-chain transaction: either every hop succeeds, or the whole thing reverts and you keep your funds.

Think of it as Jupiter (jup.ag) on Solana, but built natively for Stellar.

---

## Key Features

- **Smart routing** — Dijkstra's algorithm finds the lowest-slippage path across all pools, including multi-hop routes (e.g. XLM → USDC → BTC in one transaction)
- **Atomic multi-hop swaps** — the `AggregatorRouter` Soroban contract executes every hop in a single transaction with per-hop slippage guards
- **Dollar-cost averaging (DCA)** — the `DCAVault` contract lets users deposit funds and automatically swap on a fixed schedule, powered by a permissionless keeper network
- **Transparent fee sharing** — 0.1% protocol fee, with 30% hard-wired on-chain to a Drips Wave maintainer address to fund open-source development
- **Freighter wallet** — one-click connect and sign via `@stellar/freighter-api`
- **Real-time route visualization** — the UI shows exactly which pools your swap passes through before you confirm

---

## How It Works

### 1. Getting a Quote

When you type an amount into the swap UI, the frontend calls the off-chain routing engine:

```
GET /quote?from=XLM&to=USDC&amount=100
```

The routing engine:
1. Fetches the live SDEX order book for the pair from Horizon
2. Fetches spot prices from known Soroban AMM pools (Soroswap, Phoenix)
3. Builds a weighted directed graph where each edge is a pool and the weight is `-log(rate)` — minimising weight maximises output
4. Runs Dijkstra's algorithm to find the optimal path, which may be a single pool or a chain of pools
5. Returns a `QuoteResult` with the expected output, price impact, slippage tolerance, and the ordered list of hops

### 2. Executing the Swap

When you click Swap:
1. The frontend builds a Stellar XDR transaction that calls `AggregatorRouter.execute_route(hops)`
2. Freighter signs the transaction in your browser — your private key never leaves your wallet
3. The signed transaction is submitted to the Stellar network
4. The `AggregatorRouter` contract pulls your input tokens, deducts the 0.1% protocol fee, then executes each hop sequentially by calling the relevant AMM's `swap` function
5. If any hop produces less than its `min_ask_amount`, the entire transaction reverts
6. On success, the output tokens land directly in your wallet

### 3. Fee Distribution

Every swap contributes a 0.1% fee on the input amount. The contract splits this automatically:

```
Input: 1000 XLM
Fee:      1 XLM (0.1%)
  → 0.70 XLM  to protocol treasury (multisig)
  → 0.30 XLM  to drips_address    (Drips Wave stream)
Net swap: 999 XLM
```

The `drips_address` is configured at deploy time and streams funds directly to active open-source maintainers via the Drips Wave protocol.

### 4. Dollar-Cost Averaging

The `DCAVault` contract enables automated recurring swaps:

1. You call `deposit(base_asset, target_asset, amount, interval_seconds, amount_per_interval, keeper_tip)`
2. Your funds are held in the vault contract
3. Any external account (the keeper network) can call `trigger_swap(user)` once the interval has elapsed
4. The contract validates the timing on-chain — keepers cannot trigger early or steal funds
5. The keeper receives a small tip from your vault balance as an incentive
6. The vault calls `AggregatorRouter.execute_route` to perform the swap
7. You can `withdraw` your remaining balance and cancel at any time

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Browser / Wallet                      │
│   Next.js Frontend  ←→  Freighter (signs XDR)           │
└────────────────────────┬────────────────────────────────┘
                         │ GET /quote
                         ▼
┌─────────────────────────────────────────────────────────┐
│              Routing Engine  (Node.js / TypeScript)      │
│                                                          │
│  fetchAllEdges()  ──→  Horizon REST API  (SDEX books)   │
│                   ──→  Soroban RPC       (AMM reserves)  │
│                                                          │
│  findBestRoute()  ──→  Dijkstra over -log(rate) graph   │
│                   ──→  QuoteResult { hops, expectedOut } │
└────────────────────────┬────────────────────────────────┘
                         │ signed XDR transaction
                         ▼
┌─────────────────────────────────────────────────────────┐
│              Soroban Smart Contracts  (Rust)             │
│                                                          │
│  AggregatorRouter                                        │
│    execute_route(sender, amount, hops) → output_amount  │
│    distribute_fee(asset, fee)  → treasury + drips       │
│                                                          │
│  DCAVault                                                │
│    deposit(user, config)                                 │
│    trigger_swap(keeper, user)  ← keeper network         │
│    withdraw(user)                                        │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
                  Stellar Network
            (Horizon / Soroban RPC)
```

---

## Repository Structure

```
Stellar-DEX/
├── contracts/
│   ├── aggregator-router/      Soroban Rust crate — atomic multi-hop swap + fee split
│   └── dca-vault/              Soroban Rust crate — DCA vault + keeper interface
├── packages/
│   └── routing-engine/         TypeScript — Dijkstra pathfinder + Express quote API
│       ├── src/
│       │   ├── types.ts         PoolEdge, RouteHop, QuoteResult interfaces
│       │   ├── fetcher.ts       Horizon order book + AMM reserve fetching
│       │   ├── pathfinder.ts    Dijkstra routing algorithm
│       │   └── server.ts        Express HTTP server (GET /quote, GET /health)
│       └── src/__tests__/       Jest unit tests for pathfinder
├── frontend/
│   └── src/
│       ├── app/                 Next.js App Router (layout, page)
│       ├── components/
│       │   ├── SwapCard.tsx     Main swap UI — token select, amount, quote display
│       │   └── RouteVisualizer  Hop-by-hop route breakdown with pool labels
│       └── hooks/
│           ├── useWallet.ts     Freighter connect + sign hook
│           └── useQuote.ts      Debounced quote fetching hook
├── .github/workflows/
│   ├── contracts-ci.yml         Rust build + test on every contracts change
│   └── frontend-ci.yml          Jest + Next.js build on every JS change
├── ARCHITECTURE.md              Full technical specification
├── CONTRIBUTING.md              Development setup and contribution guidelines
└── .env.example                 Required environment variables
```

---

## Quick Start

### Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node.js | ≥ 20 | [nodejs.org](https://nodejs.org) |
| Rust | stable | `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \| sh` |
| wasm32 target | — | `rustup target add wasm32-unknown-unknown` |
| Freighter | browser extension | [freighter.app](https://freighter.app) |

### Install & Run

```bash
git clone https://github.com/your-org/Stellar-DEX.git
cd Stellar-DEX

# Copy env vars
cp .env.example .env

# Install all JS dependencies (routing engine + frontend)
npm install

# Terminal 1 — routing engine on :3001
npm run dev:routing

# Terminal 2 — frontend on :3000
npm run dev:frontend
```

Open [http://localhost:3000](http://localhost:3000), connect Freighter (set to Testnet), and swap.

### Contract Development

```bash
# Check contracts compile
cargo check

# Run all contract unit tests (5 tests across 2 contracts)
cargo test

# Build WASM for deployment
cargo build --release --target wasm32-unknown-unknown
```

### Routing Engine Tests

```bash
npm test --workspace=@stellar-dex/routing-engine
# 4 tests: best-pool selection, multi-hop, no-route, slippage guard
```

---

## Environment Variables

See `.env.example` for all variables. Key ones:

| Variable | Default | Description |
|---|---|---|
| `HORIZON_URL` | `https://horizon-testnet.stellar.org` | Horizon endpoint for SDEX data |
| `USDC_ISSUER` | testnet issuer address | USDC asset issuer account |
| `PORT` | `3001` | Routing engine HTTP port |
| `NEXT_PUBLIC_ROUTING_API` | `http://localhost:3001` | Routing engine URL used by the frontend |

---

## Smart Contracts

### AggregatorRouter

The core swap contract. Deployed once; all swaps go through it.

| Function | Description |
|---|---|
| `initialize(admin, treasury, drips_address)` | One-time setup. Sets fee recipients. |
| `execute_route(sender, offer_amount, hops)` | Executes a multi-hop swap atomically. Returns output amount. |
| `set_drips_address(new_address)` | Admin: update the Drips Wave recipient. |
| `set_fee_bps(bps)` | Admin: update fee (max 50 bps = 0.5%). |

### DCAVault

Holds user funds and executes time-weighted swaps via a keeper network.

| Function | Description |
|---|---|
| `initialize(router)` | One-time setup. Points vault at the router contract. |
| `deposit(user, base_asset, target_asset, amount, amount_per_interval, interval_seconds, keeper_tip)` | Deposit funds and configure DCA parameters. |
| `trigger_swap(keeper, user)` | Permissionless. Executes one interval's swap if timing is valid. Pays keeper tip. |
| `withdraw(user)` | Cancel DCA and return remaining balance. |
| `get_config(user)` | Read a user's current DCA configuration. |

---

## Routing Algorithm

The pathfinder models the liquidity landscape as a weighted directed graph:

- **Nodes** — tradeable assets (XLM, USDC, BTC, …)
- **Edges** — pools (SDEX order book entries, Soroswap pools, Phoenix pools)
- **Weight** — `-log(rate)`, so minimising total weight maximises the output amount

Dijkstra's algorithm finds the globally optimal path, which may route through intermediate assets if that produces a better rate than any direct pool. Each hop in the returned route includes a `minAmountOut` calculated with a 0.5% slippage tolerance, which the on-chain contract enforces.

---

## Drips Wave

Stellar-DEX is designed as a public good and submitted as a Drips Wave maintainer application. The `distribute_fee` function in `AggregatorRouter` hard-wires 30% of every protocol fee to a `drips_address` on-chain — no governance vote or manual action required. As swap volume grows, maintainer funding grows proportionally and automatically.

---

## Security

- **Slippage guards** — every hop specifies `min_ask_amount`; the contract reverts the entire transaction if any hop falls short
- **No reentrancy** — Soroban's execution model makes reentrancy attacks impossible by design
- **Keeper cannot steal** — `trigger_swap` validates timing on-chain; the keeper only receives the pre-agreed tip
- **Admin scope** — admin can only update `drips_address` and `fee_bps` (capped at 0.5%); cannot move user funds
- **Audit** — contracts will be audited by a Soroban-specialised firm before mainnet deployment

---

## Roadmap

- [ ] Limit orders via SDEX native order ops (no extra contract needed)
- [ ] Real Soroswap/Phoenix RPC calls replacing AMM stubs in the routing engine
- [ ] XDR transaction builder in the frontend to complete the swap flow end-to-end
- [ ] Keeper bot reference implementation
- [ ] Analytics dashboard — volume, fee distribution, route breakdown
- [ ] Cross-chain swaps via Wormhole (Stellar ↔ Ethereum)
- [ ] Governance — token-weighted voting on fee parameters and drips allocation

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). All contributions welcome — routing improvements, new AMM integrations, UI polish, and documentation are all high-value areas.

---

## License

[MIT](LICENSE)
