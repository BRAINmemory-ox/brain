# Changelog

## 2026-12-18
- NEURON GPU is live: browser-side verified compute at brain.archi/memory/gpu, with server-side CPU verification of every result.
- Tradey Arena is live: paper-trading ranking by wallet at brain.archi/memory/arena.
- Mr. Tradey is live in the dashboard.
- Site footer now shows real visit counts (VISITS).

## 2026-12-14 — Launch

- $BRAIN launched on Robinhood Chain (chain ID 4663). Official contract: `0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6`.
- Holder access is live: at least 0.1% of the total $BRAIN supply, with daily limits per wallet.
- NEURON is live in the web dashboard: streaming chat, web search with citations, compatible development agents through `/v1`, and an MCP interface.
- Persistent wallet memory is live across chats and sessions.
- The public roadmap is live at [brain.archi](https://brain.archi/).

## 2026-12-15 — NEURON Video

- NEURON Video is live for qualifying holders in the NEURON chat, in the dashboard panel, and through the API with a wallet-bound API key.
- API: `POST /v1/videos`, `GET /v1/videos/{id}`, and `GET /v1/videos/{id}/content`.
- Video format: 4 seconds, 720p, 16:9, at five videos per wallet per day.

## 2026-12-15 — NEURON Voice

- NEURON Voice is live for qualifying holders: voice notes of up to 60 seconds in the dashboard chat, transcribed in the thread.
- One NEURON for text and voice: the same conversation, wallet memory, and web search. The reply is a single answer, shown as text and read back as a playable voice note in the same language.
- Thirty voice notes per wallet per day.

## 2026-12-16 — Brainy and the Chrome extension

- Brainy, the 3D NEURON mascot, is live in the dashboard: it walks, sits, and works alongside NEURON while it generates.
- The official BRAIN — NEURON Chrome extension v1.2.0 is live in the [Chrome Web Store](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/cnllhngccpccihnlfkcbdbbdkkpkjbjf).

## 2026-12-16 — Mr. Tradey

- Mr. Tradey is live in the dashboard for holders of at least 0.1% of the $BRAIN supply. Train a trading agent on real market history with the future hidden, then it keeps a paper book in ETH, BTC, and SOL on live market data.
- In the Chrome extension, the same agent answers in text with `/trade status`, `/trade train`, `/trade portfolio`, and `/trade why`.
- Added the Brainy dashboard image (`assets/brainy-dashboard.png`) and the Mr. Tradey image (`assets/mr-tradey.webp`) to the README.

## 2026-12-17 — Repository aligned with production

- Added [`examples/`](examples/): copy-ready NEURON chat, asynchronous Video (`POST /v1/videos`, poll, MP4 download), MCP, and Chrome extension examples, verified against the live documentation at [brain.archi/docs](https://brain.archi/docs).
- Added `package.json` so `npm test` runs the local test suite (`node test/run.js`), matching CI.
- README: CI and license badges, examples link, official extension listing with its separate revocable key and page-access defaults, asynchronous Video and Voice audio handling, and architecture rows for `examples/`, `package.json`, and CI.
- Repository topics and description set for discovery; stale phase issues aligned with the roadmap.

## 2026-12-17 — Tradey Arena

- Tradey Arena is live at [brain.archi/memory/arena](https://brain.archi/memory/arena).
- The same wallet, Mr. Tradey agent, and paper book work in the dashboard, in Tradey Arena, and in the Chrome extension.
- The How Mr. Tradey works tutorial is live, with 7 steps: connect and sign, hatch and set style, start a drill, complete 8 drills, open the paper portfolio, correct each decision, and check what it learned.
- Competitions are next. They are paper only.

## 2026-12-17 — Tradey Arena Competitions and Mr. Tradey on the web
- Tradey Arena Competitions are live, with a real paper ranking by wallet: paper PnL, closed trades, win rate, and XP. Paper only: no real orders, no prizes.
- Mr. Tradey now works fully on the web, without the Chrome extension: the `/trade` commands also route inside the dashboard web chat. The Chrome extension is an additional surface for the same agent.

