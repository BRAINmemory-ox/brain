# Brain

**Permanent memory for AI agents.** A remote MCP server that gives any agent a memory that
survives the session, the tab and the machine.

```
agent ──remember──▶  "Prefers TypeScript over JavaScript"
agent ──recall────▶  the three facts that matter, in <15 ms
```

One server, four tools, one key. Cursor, VS Code, Codex, Claude, Qwen, DeepSeek Harness or any
MCP client that speaks *streamable HTTP*.

| | |
|---|---|
| MCP endpoint | `https://noxsecurity.tech/memory/mcp` |
| Console (get your key) | `https://noxsecurity.tech/<console-slug>/` |
| Health | `https://noxsecurity.tech/memory/health` |
| Protocol | MCP `2025-06-18` · JSON-RPC 2.0 over HTTP |
| Server info | `brain 0.2.0` |

---

## Tools

| Tool | What it does |
|---|---|
| `remember` | Store one atomic fact. `text`, optional `tags`, `weight` (0.2–3), `raw_bytes` |
| `recall` | Retrieve the most relevant facts for a query. `query`, `k` (1–20, default 8) |
| `forget` | Delete a fact by `id` |
| `memories_list` | List your facts, newest first. `limit` (default 50, max 200) |

Facts are per wallet. Nobody else can read, write or search your memory, and the owner of every
fact is taken from the authenticated key — never from the request body.

## Quick start

Connect your wallet in the console and copy the config it generates. Manual config:

```json
{
  "mcpServers": {
    "Brain": {
      "url": "https://noxsecurity.tech/memory/mcp",
      "headers": { "Authorization": "Bearer <YOUR_KEY>" }
    }
  }
}
```

- **Cursor:** one click from the console, or paste the JSON in `~/.cursor/mcp.json`.
- **VS Code:** one click from the console, or `.vscode/mcp.json` with `"type": "http"`.
- **Claude Desktop:** needs a local bridge (`mcp-remote`) because it only speaks stdio.
- **Codex, Qwen, DeepSeek Harness:** copy the JSON into their config; full examples in
  [MCP-GUIDE.md](MCP-GUIDE.md).

## How access works

| Step | Cost |
|---|---|
| Connect a wallet (sign a message) | **free** — no transaction, nothing is sent on chain |
| Connect an agent (pay the security fee) | **100 $BRAIN, once** |
| Use the key forever | **0** — no subscription, no per-request billing, no per-hour billing |

- The key **does not expire**. You pay again only if you lose it: the server stores just its
  SHA-256, so it cannot be re-sent or recovered.
- One key = one agent connection. Two clients, two keys.
- If a payment goes through but the key never arrives (tab closed, node hiccup, restart), the
  client keeps the transaction and **claims it automatically** on the next visit. The server
  rotates the key — the old one is revoked — so one payment always yields exactly one connection.
- No escrow, no deposit, no lock-up. The fee is the price.

## Architecture

```
                       ┌──────────────────────────────────────┐
  browser (console) ──▶│ nginx  noxsecurity.tech              │
                       │  /<slug>/      → app  (private page) │
  MCP clients ────────▶│  /memory/*     → app  (API, assets)  │
                       │  everything else → 410               │
                       └───────────────┬──────────────────────┘
                                       │ 127.0.0.1:8741
                              ┌────────▼─────────┐
                              │ node, zero deps  │
                              │ JSON-RPC + store │
                              └────────┬─────────┘
                                       │
                         data/ (0600)  │  RPC: Robinhood Chain
                    memories, keys,    │  ERC-20 Transfer check
                    payments, usage    │
```

- **Zero dependencies.** No framework, no ORM, no build step. Node 20 and the standard library.
- Facts live in a JSONL file with an in-memory index; recall is lexical scoring (IDF + coverage +
  manual weight), not embeddings.
- Keys are stored as SHA-256 hashes; the plaintext exists only in your client config.
- Sessions between wallet signature and payment are HMAC-signed tokens that expire in 30 minutes.
- One transaction can only ever produce one active key (`data/paid.json`).

## Repository layout

| Path | Purpose |
|---|---|
| `server.js` | HTTP server, routes, auth, payment verification, MCP methods |
| `store.js` | Fact store: append-only JSONL, in-memory index, lexical recall |
| `verify.js` · `keccak.js` | EIP-191 signature recovery and keccak-256, hand-written |
| `discover.js` | Detects the token and chain metadata, caches, dedupes |
| `usage.js` | Telemetry only (requests, seconds, last seen) |
| `set-token.js` | Binds a deployed ERC-20 to the app without redeploying |
| `page.html` · `app.js` · `app.css` · `orbs.js` | The single-page console and its energy effects |
| `deploy.sh` | Validated deploy: syntax check, backup, install, restart, HTTP assertions |
| `noxsec.conf` · `nginx-brain-log.conf` · `pons-memory.service` | Infrastructure as code |
| `_paytest.js` | Payment test harness: fake chain, real server, 54 assertions |
| `neuron-v/` | NEURON V, local gateway that puts one model id in front of 13 free providers |
| `*.md` | Install guide, launch runbook, security audits |

## Security

- The server's own JavaScript is **not** web-reachable: a strict allow-list serves only the page
  assets, so `GET /memory/server.js` is a 404.
- The console is served only through a secret slug that nginx marks with a private header.
- The access log for the API is written without the query string, so a key pasted in a URL never
  lands on disk.
- Every request is rate-limited per real client IP; bodies are capped at 512 KB.
- The service runs as an unprivileged user with a read-only filesystem apart from `data/`.

## Development

```bash
node _paytest.js        # 54 assertions: signatures, payments, replay, rotation, limits
node test.js            # end-to-end against a running instance
```

The payment harness spins up a fake JSON-RPC endpoint with crafted ERC-20 receipts **and the real
server** in a temp directory, so the whole money path is exercised without a token or a network.

To deploy, see [deploy.sh](deploy.sh) and [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md).

## Status

The token is not deployed yet, so the paywall is closed by design: `GET /memory/config` reports
`"token": null, "ready": false` and the console shows *"Activation opens when $BRAIN is live"*.
The moment a token is bound, the console switches to "Connect an agent · 100 $BRAIN" with no code
change.

## Docs

[MCP-GUIDE.md](MCP-GUIDE.md) · [LAUNCH.md](LAUNCH.md) · [CONTRACT-CHECKLIST.md](CONTRACT-CHECKLIST.md) ·
[DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) · [AUDIT-4-PHASES.md](AUDIT-4-PHASES.md) ·
[AUDIT-COMPLETE.md](AUDIT-COMPLETE.md) · [SECURITY-AUDIT.md](SECURITY-AUDIT.md) ·
[CHANGELOG.md](CHANGELOG.md) · [ROADMAP-GIT.md](ROADMAP-GIT.md)

## Links

- X: `<pending>`
- GitHub: this repository

## License

All rights reserved. See [LICENSE](LICENSE).
