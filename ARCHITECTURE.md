# Stellar-DEX Architecture & Technical Specification

> Version 1.0 — May 2026  
> Drips Wave Maintainer Application

---

## 1. Overview

Stellar-DEX is a permissionless, open-source DEX aggregator for the Stellar blockchain. It routes swaps across the Stellar Decentralized Exchange (SDEX) order books and Soroban-based AMMs (Soroswap, Phoenix) to guarantee best execution. Protocol fees are transparently split on-chain to fund open-source maintainers via a Drips-compatible fee-split contract.

```
User → Frontend (Next.js)
         │
         ▼
   Routing API (TypeScript/Node.js)
   ┌──────────────────────────────┐
   │  SDEX Order Book Fetcher     │
   │  AMM Reserve Fetcher         │
   │  Pathfinder (Dijkstra)       │
   └──────────┬───────────────────┘
              │  signed route payload
              ▼
   Soroban Smart Contracts (Rust)
   ┌──────────────────────────────┐
   │  AggregatorRouter            │  ← execute_route(), fee_split()
   │  DCAVault                    │  ← deposit(), trigger_swap()
   └──────────────────────────────┘
              │
              ▼
   Stellar Network (Horizon / RPC)
```

---

## 2. System Components

### 2.1 Off-Chain Routing Engine

**Location:** `packages/routing-engine/`  
**Runtime:** Node.js 20 / TypeScript  
**Responsibilities:**
- Poll SDEX order books via Horizon REST API
- Query Soroban AMM pool reserves via Stellar RPC `simulateTransaction`
- Build a weighted directed graph of all tradeable pairs
- Run Dijkstra's algorithm to find the path with minimum slippage/price impact
- Return a serialized `RoutePayload` (hops array + expected output + deadline)

**Key interfaces:**
```
GET /quote?from=XLM&to=USDC&amount=100
→ { path: [...], expectedOut: "99.12", slippage: "0.08%", route: [...hops] }
```

### 2.2 Soroban Smart Contracts

**Location:** `contracts/`  
**Language:** Rust (soroban-sdk)

| Contract | Purpose |
|---|---|
| `aggregator-router` | Executes multi-hop swaps atomically; collects & splits fees |
| `dca-vault` | Holds user deposits; exposes `trigger_swap` for keeper network |

### 2.3 Frontend

**Location:** `frontend/`  
**Stack:** Next.js 14 (App Router), Tailwind CSS, shadcn/ui  
**Wallet support:** Freighter (`@stellar/freighter-api`), xBull (WalletConnect bridge)

---

## 3. Aggregator Router Contract

### 3.1 execute_route

Accepts a `Vec<Hop>` where each hop specifies:
- `pool_id`: SDEX pair or AMM contract address
- `offer_asset` / `ask_asset`
- `offer_amount`
- `min_ask_amount` (slippage guard)

Execution is atomic: if any hop fails, the entire transaction reverts.

### 3.2 fee_split

On every swap, 0.1% of the input amount is withheld:
- **70%** → Protocol treasury (multisig)
- **30%** → `drips_address` (Drips Wave stream recipient)

The `drips_address` is a configurable admin parameter, enabling direct on-chain funding of open-source maintainers.

```
swap_amount = 1000 XLM
fee = 1 XLM (0.1%)
  → 0.70 XLM to treasury
  → 0.30 XLM to drips_address
net_swap = 999 XLM
```

---

## 4. DCA Vault Contract

Users deposit a base asset (XLM or USDC) with parameters:
- `interval_seconds`: how often to swap
- `amount_per_interval`: how much to swap each time
- `target_asset`: destination token

A permissionless keeper network calls `trigger_swap(user)` when `now >= last_swap + interval`. The keeper earns a small tip from the vault balance.

---

## 5. Data Flow: Swap Execution

```
1. User inputs: sell 100 XLM → buy USDC
2. Frontend calls GET /quote → receives RoutePayload
3. Frontend displays route visualization + expected output
4. User clicks "Swap" → Freighter signs XDR transaction
5. Transaction invokes AggregatorRouter.execute_route(route_payload)
6. Contract executes hops atomically on-chain
7. fee_split() fires: 0.1% split to treasury + drips_address
8. Output USDC lands in user's wallet
```

---

## 6. Drips Wave Alignment

| Criterion | Implementation |
|---|---|
| **Open Source** | MIT license; all routing logic in public `packages/routing-engine` |
| **Modular** | Routing engine, contracts, and frontend are independent packages with defined interfaces |
| **Maintainability** | JSDoc + rustdoc throughout; CONTRIBUTING.md; GitHub Actions CI |
| **Fee Sharing** | `fee_split()` in AggregatorRouter hard-wires 30% of protocol fees to `drips_address` |
| **Testing** | Unit tests (Jest + soroban-sdk test harness); integration tests against Testnet |
| **Documentation** | This spec + inline docs + OpenAPI spec for routing API |

---

## 7. Repository Structure

```
Stellar-DEX/
├── ARCHITECTURE.md          ← this file
├── CONTRIBUTING.md
├── contracts/
│   ├── aggregator-router/   ← Soroban Rust crate
│   └── dca-vault/           ← Soroban Rust crate
├── packages/
│   └── routing-engine/      ← TypeScript pathfinder + API server
├── frontend/                ← Next.js app
└── .github/
    └── workflows/
        ├── contracts-ci.yml
        └── frontend-ci.yml
```

---

## 8. Security Considerations

- **Slippage guards:** every hop has a `min_ask_amount`; transaction reverts if not met
- **Reentrancy:** Soroban's execution model prevents reentrancy by design
- **Admin keys:** `drips_address` and treasury are set at deploy time; upgradeable only via multisig
- **Keeper trust:** DCA `trigger_swap` is permissionless but validates timing on-chain; keeper cannot steal funds
- **Audit plan:** contracts to be audited by a Soroban-specialized firm before mainnet

---

## 9. Testnet Deployment Plan

1. Deploy `aggregator-router` to Stellar Testnet
2. Deploy `dca-vault` to Stellar Testnet
3. Point routing engine at Testnet Horizon (`https://horizon-testnet.stellar.org`)
4. Run frontend against Testnet with Freighter in test mode
5. Integration test suite runs against Testnet in CI

---

## 10. Future Roadmap

- **Limit Orders:** leverage SDEX native limit order ops (no extra contract needed)
- **Cross-chain:** Stellar ↔ Ethereum bridge via Wormhole
- **Analytics dashboard:** on-chain volume, fee distribution, route breakdown
- **Governance:** token-weighted voting on fee parameters and drips allocation
