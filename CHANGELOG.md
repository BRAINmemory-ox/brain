# Changelog

All notable work on Brain ($BRAIN). Dates are the real delivery dates; the Git history was
reconstructed afterwards from the delivered code, in the order described in
[ROADMAP-GIT.md](ROADMAP-GIT.md).

## 1.0.0 — 2026-11-28

Launch-ready. Audited in four phases (code, infrastructure, console, documentation) with every
finding verified before being fixed.

### Security

- **The server's own code is no longer web-reachable.** A strict allow-list serves only the page
  assets; `GET /memory/server.js` (and every other `.js` of the backend) answers `404`.
- **The console requires the private slug.** nginx injects `X-Brain-Slug` only on the secret path;
  without it `/memory/app` is a `404`.
- **One payment, one connection.** `data/paid.json` records every used transaction. A repeat claim
  from the same payer rotates the key (the previous one is revoked) instead of minting another.
- **The fact owner cannot be forged.** `arguments.owner` is ignored; the owner always comes from
  the authenticated key.
- **Sessions are HMAC-signed tokens**, valid for 30 minutes, and they survive a restart.
- **Signature checks hardened:** `v` must be 27/28, `s ≤ N/2`, and the signature must be exactly
  65 bytes of hex.
- **No keys in logs:** the API writes its own access log without the query string.
- Body limit measured in bytes, `initialize` no longer echoes an unknown protocol version, internal
  errors are logged instead of returned.

### Payments

- Token `decimals()` is read on chain instead of assuming 18.
- Optional `BRAIN_MIN_RATIO` for fee-on-transfer tokens (e.g. `0.97` accepts a 97-of-100 receipt).
- Clear errors: expired session, payment of another wallet, transaction pending.
- `data/paid.json` keeps the audit trail payment → key.

### Console

- The pending payment is stored in `localStorage` **before** waiting for the receipt and claimed
  automatically on the next visit: closing the tab no longer costs 100 $BRAIN.
- The key lives in `localStorage`, is validated on load and cleared with a clear message if the
  server rejects it.
- `chain_id` is checked against the real RPC (4663) with `wallet_switchEthereumChain`.
- `accountsChanged` / `chainChanged` are wired; cursor and VS Code buttons are keyboard-accessible.
- Effects fixed for `prefers-reduced-motion` after a resize.

### Infrastructure

- Service moved to port **8741**.
- `deploy.sh` now checks syntax, backs up, validates nginx **before** installing, restarts, runs 10
  HTTP assertions and fails loudly.
- `MemoryMax=512M`, `StartLimitBurst=5`, `Permissions-Policy`, `client_max_body_size 1m`.

### Documentation

- Rewrote the install guide, launch runbook, contract checklist and the pending-tasks list.
- Removed every reference to the deleted escrow/hours model, to dead URLs and to claims the product
  does not deliver.

## 0.9.0 — 2026-11-27

Four independent audits (code, production, console, documentation): 93 findings, 3 critical, all
verified by hand. Details in [AUDIT-4-PHASES.md](AUDIT-4-PHASES.md).

Along the way the model was simplified to what it is today: connect a wallet is free, connecting an
agent costs 100 $BRAIN once, the key never expires. The escrow system, the hourly billing and the
ETH payment path were removed from the codebase and the docs.

## 0.5.0 — 2026-11-27

- Infrastructure as code: systemd unit, nginx site, single private entry point, `410` everywhere
  else, `noindex` headers.
- Deploy script with validation and rollback.
- Telemetry separated from billing (`usage.js` never charges anything).

## 0.3.0 — 2026-11-26

- `set-token.js`: bind a deployed ERC-20 to the running app, reading name, symbol and decimals, and
  validating that there is code at the address.
- `discover.js`: token and chain discovery with cache and in-flight deduplication.
- The paywall opens by itself the moment a token is bound.

## 0.2.0 — 2026-11-26

- ERC-20 payment verification: the receipt, the `Transfer` topic, the sender, the treasury and the
  amount all checked on chain.
- API keys issued only after a verified payment, stored as SHA-256, sent as `Authorization: Bearer`.
- Single-page console with wallet connection, deeplinks and JSON config.

## 0.1.0 — 2026-11-24

- MCP server over JSON-RPC 2.0 / streamable HTTP: `initialize`, `tools/list`, `tools/call`,
  `notifications`, SSE on request.
- Four tools backed by an append-only JSONL store with an in-memory index and lexical recall.
- Hand-written keccak-256 and secp256k1 EIP-191 recovery, no dependencies.
