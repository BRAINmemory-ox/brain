# BRAIN

**The AI house. NEURON, our model with persistent memory.**

BRAIN is an AI house with one model, one memory and an account you already own: your wallet.

| | |
|---|---|
| Website | https://brain.archi |
| Dashboard | https://brain.archi/dashboard |
| Docs | https://brain.archi/docs |
| X | https://x.com/Brainmemory_ai |
| Chain | Robinhood Chain (4663) |

---

## The model

Neuron is BRAIN's model. It is one model, not a catalogue: you open the dashboard, ask, and it
answers in the language you write in. There is no key to paste, no extension to install and no
plan to choose before you can say hello.

It is built to hold a conversation, explain things, write, translate and help with code. When a
question needs information from today, it looks it up and leaves the sources under the answer.

What it is not: a marketplace of other people's models, and not a wrapper that asks you for
credentials of any kind.

## The memory

A chat that forgets is a chat you repeat yourself to. Neuron keeps what matters from a
conversation — your context, your preferences, the names and decisions that come up —
**against your wallet**, not against your browser.

- Sign in from another computer and it is already there.
- It is used when it is relevant, not recited back at you.
- You can empty it whenever you want, from the dashboard.

The memory is the product. Everything else is a model answering.

## Your account

The wallet _is_ the account. There is no username, no password and no email to confirm.

- You sign one message. It is not a transaction: it costs no gas and moves no funds.
- That signature proves the wallet is yours, and gives you a session.
- We never ask for a seed phrase. Nobody legitimate ever will.

## Free for holders, fair use

If the wallet holds $BRAIN, **the model costs you nothing**: protocol fees cover it.

A daily cap per wallet keeps it sustainable. It is counted in requests, not tokens, it resets
every day, and the dashboard always shows how much of it you have left.

No subscription, no per-token billing, no card on file.

## Coding with Neuron

Chat is for thinking. For writing code in your own terminal, the dashboard gives you the
configuration for **Claude Code**, **Codex**, **Cursor**, **Cline**, **Aider** and **Antigravity**,
already pointed at Neuron.

Those tools are not ours: you install them from their own source, and the dashboard only tells
them where Neuron lives and which key to use. Nothing from BRAIN is downloaded.

## How access works

| Step | Cost |
|---|---|
| Sign in with a wallet (sign a message) | **free** — no transaction, nothing is sent on chain |
| Connect an agent | **100 $BRAIN, once** |
| Use it as a holder | **0** — protocol fees cover the model, under the daily fair-use cap |

- The key **does not expire**. The server stores only its SHA-256, so it cannot be re-sent or
  recovered.
- One key = one agent connection. Two clients, two keys.
- If a payment goes through but the key never arrives (tab closed, node hiccup, restart), the
  client keeps the transaction and **claims it automatically** on the next visit. The server
  rotates the key, so one payment always yields exactly one connection.

## Status

Pre-launch. The token is not deployed yet, so the free-for-holders tier is not active: the
service reports `"token": null, "ready": false` and the dashboard shows that activation opens
when $BRAIN is live. The moment a token is bound, no code changes.

## The token

$BRAIN is the token of the house. Contract, supply, distribution and pool are published **at
launch**; nothing is on sale before that.

Holding it is what makes Neuron free. It is not a share, it is not a promise of yield, and it
does not give you a say in how the model is built.

## What we never do

- We do not ship installers, executables or browser extensions.
- We do not ask for a seed phrase or a private key.
- We do not resell your conversations.
- We do not claim to have trained a frontier model, because we have not.

## Service endpoints

| | |
|---|---|
| MCP endpoint | `https://brain.archi/memory/mcp` |
| Health | `https://brain.archi/memory/health` |
| Protocol | MCP `2025-06-18` · JSON-RPC 2.0 over HTTP |

## Repository layout

| Path | Purpose |
|---|---|
| `server.js` | HTTP server, routes, auth, payment verification, MCP methods |
| `store.js` | Fact store: append-only JSONL, in-memory index, lexical recall |
| `verify.js` · `keccak.js` | EIP-191 signature recovery and keccak-256, hand-written |
| `discover.js` | Detects the token and chain metadata, caches, dedupes |
| `usage.js` | Telemetry only (requests, seconds, last seen) |
| `set-token.js` | Binds a deployed ERC-20 to the app without redeploying |
| `page.html` · `app.js` · `app.css` · `orbs.js` | The dashboard and its effects |
| `deploy.sh` | Validated deploy: syntax check, backup, install, restart, HTTP assertions |
| `noxsec.conf` · `nginx-brain-log.conf` · `pons-memory.service` | Infrastructure as code |
| `_paytest.js` | Payment test harness: fake chain, real server, 54 assertions |
| `*.md` | Install guide, launch runbook, security audits |

Zero dependencies in runtime: Node and the standard library. Facts live in a JSONL file with an
in-memory index; recall is lexical scoring (IDF + coverage + manual weight), not embeddings.

## Security

- The server's own JavaScript is **not** web-reachable: a strict allow-list serves only the page
  assets, so `GET /memory/server.js` is a 404.
- The access log for the API is written without the query string, so a key pasted in a URL never
  lands on disk.
- Every request is rate-limited per real client IP; bodies are capped at 512 KB.
- The service runs as an unprivileged user with a read-only filesystem apart from `data/`.

## Development

```bash
node _paytest.js        # 54 assertions: signatures, payments, replay, rotation, limits
node test.js            # end-to-end against a running instance
```

## Docs

[MCP-GUIDE.md](MCP-GUIDE.md) · [LAUNCH.md](LAUNCH.md) · [CONTRACT-CHECKLIST.md](CONTRACT-CHECKLIST.md) ·
[DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) · [AUDIT-4-PHASES.md](AUDIT-4-PHASES.md) ·
[AUDIT-COMPLETE.md](AUDIT-COMPLETE.md) · [SECURITY-AUDIT.md](SECURITY-AUDIT.md) ·
[CHANGELOG.md](CHANGELOG.md) · [ROADMAP-GIT.md](ROADMAP-GIT.md)

## Links

- Website: https://brain.archi
- X: https://x.com/Brainmemory_ai
- GitHub: this repository

## License

All rights reserved. See [LICENSE](LICENSE).
