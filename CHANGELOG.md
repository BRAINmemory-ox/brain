# Changelog

## 2026-12-14 — Launch

- $BRAIN launched on Robinhood Chain (chain ID 4663). Official contract: `0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6`.
- Holder access enabled in production: at least 0.1% of total $BRAIN supply, with daily fair-use limits.
- NEURON live in the web dashboard: streaming chat, code-scoped web search with citations when returned, compatible development agents through /v1, and an MCP interface.
- One claimed development agent per wallet, enforced server-side.
- Persistent wallet-scoped memory: explicit facts, partition-local lexical retrieval, user-governed deletion.
- Daily per-wallet inference limits enforced before upstream calls, sanitized upstream errors, and security headers.
- Public roadmap published on brain.archi.
- This repository publishes selected technical components for public review, not the complete hosted production service.

## 2026-12-15 — NEURON Video

- NEURON Video live in production for qualifying holders, in the NEURON chat (Video toggle next to Web, with an in-thread player and Download), in the dashboard panel, and through the API with a wallet-bound agent API key.
- API: POST /v1/videos, GET /v1/videos/{id}, and GET /v1/videos/{id}/content.
- Asynchronous wallet-scoped jobs: 4 seconds, 720p, 16:9, five videos per wallet per day, one at a time, with a shared chat, dashboard, and API limit.
## 2026-12-15 — NEURON Voice

- NEURON Voice live in production for qualifying holders: voice notes of up to 60 seconds in the dashboard chat, transcribed in the thread.
- One NEURON for text and voice: the same conversation, wallet memory, web search, and limits. The reply is a single answer, shown as text and read back as a playable voice note in the same language.
- Thirty voice notes per wallet per day. Audio is not stored on the server.

## 2026-12-16 — Brainy and the Chrome extension

- Brainy, the 3D NEURON mascot, is live in the dashboard: it walks, sits, and works alongside NEURON while it generates.
- The official BRAIN — NEURON Chrome extension v1.2.0 is live in the [Chrome Web Store](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh) with the mascot inside, for holders of at least 0.1% of $BRAIN supply.
- The extension reads the page you are on only when both Current page and Agent tools are on.

## 2026-12-16 — Mr. Tradey

- Mr. Tradey is live in the dashboard for holders of at least 0.1% of $BRAIN supply: train a trading agent on real market history with the future hidden, then it keeps a paper book in ETH, BTC, and SOL on live market data. Paper only: no custody, no keys, and no real orders.
- In the Chrome extension, the same agent answers in text with `/trade status`, `/trade train`, `/trade portfolio`, and `/trade why`, served from the server.
- Added the Brainy dashboard image (`assets/brainy-dashboard.png`) and the Mr. Tradey image (`assets/mr-tradey.webp`) to the README.
