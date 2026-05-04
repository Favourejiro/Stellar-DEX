# Contributing to Stellar-DEX

Thank you for helping build open-source DeFi infrastructure on Stellar. This guide covers everything you need to get started.

---

## Code of Conduct

Be respectful. Harassment of any kind will not be tolerated.

---

## Repository Layout

```
Stellar-DEX/
├── contracts/          Soroban smart contracts (Rust)
├── packages/
│   └── routing-engine/ Off-chain pathfinding API (TypeScript)
└── frontend/           Next.js swap UI
```

---

## Getting Started

### Prerequisites

| Tool | Version |
|---|---|
| Rust | stable (≥ 1.78) |
| wasm32 target | `rustup target add wasm32-unknown-unknown` |
| Node.js | ≥ 20 |
| Stellar CLI | `cargo install --locked stellar-cli` |

### Install

```bash
git clone https://github.com/your-org/Stellar-DEX.git
cd Stellar-DEX
npm install          # JS workspaces
```

### Run locally

```bash
# Routing engine (port 3001)
npm run dev:routing

# Frontend (port 3000)
npm run dev:frontend
```

### Run tests

```bash
# Rust contract tests
cargo test

# TypeScript routing engine tests
npm run test --workspace=@stellar-dex/routing-engine
```

---

## Contribution Workflow

1. **Fork** the repository and create a branch: `git checkout -b feat/my-feature`
2. **Write tests** for any new logic before implementing it.
3. **Implement** your change, keeping commits focused and atomic.
4. **Verify** all tests pass locally (`cargo test` + `npm test`).
5. **Open a PR** against `main` with a clear description of what changed and why.

### PR checklist

- [ ] Tests added / updated
- [ ] `cargo clippy` passes with no warnings
- [ ] `npm run lint` passes
- [ ] ARCHITECTURE.md updated if the design changed
- [ ] No secrets or private keys committed

---

## Smart Contract Guidelines

- Every public function must have a rustdoc comment explaining parameters and return value.
- All state mutations must emit a Soroban event.
- New contracts must include a `#[cfg(test)]` module with at least happy-path and error-path tests.
- Run `cargo clippy -- -D warnings` before submitting.

---

## Routing Engine Guidelines

- New pool sources (AMMs) should implement the `PoolEdge` interface in `types.ts`.
- Pathfinder changes must include unit tests in `src/__tests__/`.
- Keep the HTTP API surface minimal; add new query params rather than new endpoints.

---

## Fee & Drips Alignment

Stellar-DEX is a Drips Wave project. 30% of all protocol fees flow to the `drips_address` configured in the `AggregatorRouter` contract, funding active maintainers. If you become a regular contributor, open an issue to be added to the Drips stream.

---

## Reporting Security Issues

Do **not** open a public issue for security vulnerabilities. Email `security@stellar-dex.example` with a description and proof-of-concept. We aim to respond within 48 hours.

---

## License

MIT — see [LICENSE](LICENSE).
