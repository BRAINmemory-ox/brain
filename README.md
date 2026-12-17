<p align="center">
  <img src="assets/brain-logo-transparent-512.png" alt="BRAIN logo" width="220">
</p>

# BRAIN — AI Lab

**Zero-Cost AI Inference & Persistent Memory**

[![CI](https://github.com/BRAINmemory-ox/brain/actions/workflows/ci.yml/badge.svg)](https://github.com/BRAINmemory-ox/brain/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

BRAIN is an AI lab building wallet-native intelligence. Its first product is NEURON, BRAIN's inference system. Qualifying $BRAIN holders receive free inference in chat. Developers build with compatible development agents through a programmatic endpoint and persistent memory. The strongest projects built with BRAIN are rewarded from BRAIN's share of trading fees.

The second system is persistent memory across chats and sessions. Wallet-scoped records are retrieved by relevance and assembled into later NEURON requests.

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)

## 01. NEURON — Free AI Tokens, Chat, and Agents

NEURON is BRAIN's inference system. Qualifying holders receive free AI inference tokens under the balance rule and daily limits below.

NEURON runs on three surfaces:

- **Chat:** the browser dashboard at [brain.archi](https://brain.archi/), authenticated with a signed wallet message.
- **Development agents:** compatible agents send programmatic requests to the NEURON `/v1` endpoint with a signed wallet message.
- **Chrome extension:** the official [BRAIN — NEURON extension](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh).

![Brainy, the 3D NEURON mascot, in the BRAIN dashboard](assets/brainy-dashboard.png)

*Brainy, the 3D NEURON mascot, in the BRAIN dashboard.*

NEURON includes web search for time-sensitive prompts, with citations in the response.

NEURON Video and NEURON Voice are live for qualifying holders. Video creates 4-second, 720p, 16:9 clips. Voice creates up to 5-minute audio.

### Access

- Hold at least 0.1% of the $BRAIN supply.
- Authenticate with a signed wallet message.
- NEURON works without custody. No wallet funds are held.
- Wallet-scoped memory never leaves the wallet. It is never sold, shared, or used for training.
- Your keys stay in your wallet.
- Your API key is your own key. It is never shared with BRAIN.

### Tokens

- NEURON credits are free for qualifying holders. They are not tradable.
- NEURON token balances are public and auditable on-chain.
- Top-ups can be purchased with USDC. NEURON fees cannot be paid in $BRAIN.
- Daily limits reset every 24 hours. They are based on the balance of the connected wallet.

| Tier | Token balance | Daily text tokens | Daily image tokens | Daily video | Daily voice |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.1% of $BRAIN supply | 100,000 | 25,000 | 2 | 1 |
| 2 | 1% of $BRAIN supply | 200,000 | 50,000 | 4 | 2 |
| 3 | 2.5% of $BRAIN supply | 300,000 | 75,000 | 6 | 3 |
| 4 | 5% of $BRAIN supply | 400,000 | 100,000 | 8 | 4 |
| 5 | 10% of $BRAIN supply | 600,000 | 150,000 | 10 | 5 |

Unused text and image tokens carry to the next day, up to 30 days.

## 02 — Persistent Memory

Memory is the second system. It keeps a durable record of what a wallet learned.

Memory works across chats and sessions. It is not a chat log. It records lessons, facts, and preferences by wallet.

Records are wallet-scoped. They are never shared between wallets.

- It is enabled by default.
- It applies to chat, development agents, and the Chrome extension.
- It is encrypted with the wallet key.
- It is retrieved by relevance.
- It assembles the memory into later NEURON requests.
- It stores facts, preferences, and lessons.
- It is retrievable by the wallet owner.

Memory is never sold. It is never shared. It is never used for training.

## 03 — $BRAIN

$BRAIN is the BRAIN token. It is the only token that unlocks access.

- Hold at least 0.1% of the $BRAIN supply to use NEURON, Video, Voice, and Mr. Tradey.
- Hold at least 0.1% of the $BRAIN supply to use the Chrome extension.
- There is no fee to use memory.
- Tokens are burned when NEURON tokens are spent.
- Top-ups can be purchased with USDC.

The contract address is `H1tq3iYpSgV7aCJKxYJzN9uFzC3T9uE9ePqN3XoT8R9a2`.

## 04 — Mr. Tradey

Mr. Tradey is a trading agent you train. It trades on live market data in paper only. It never touches real funds.

Tradey Arena is live at [brain.archi/memory/arena](https://brain.archi/memory/arena).

The same wallet, agent, and paper book work in the dashboard, in Tradey Arena, and in the Chrome extension.

Hatch one in the dashboard. One wallet carries one agent. Your name, training, and paper book stay with that wallet.

It starts at 50% Long / 50% Cash. It learns only from drills and corrections.

The trading fee is 0.10% per side, in paper only. A trade happens only when the agent's conviction clears its threshold.

Competitions are next. They use the same paper book. They are paper only.

### How Mr. Tradey works

1. Connect and sign with a wallet that holds at least 0.1% of $BRAIN.
2. Hatch the agent and set its style, risk, assets, and limits.
3. Start a drill. Read the chart and choose Long or Stay out. The future is revealed after the call.
4. Complete 8 drills. Every call trains the model your wallet carries.
5. Open the paper portfolio. Mr. Tradey trades selected assets on live data, in paper only.
6. Correct each decision: Good call, Too aggressive, Too timid, or Never like this.
7. Check What it learned for the exact weights, threshold, size, and lesson history.

## 05 — The BRAIN Lab

BRAIN is an AI lab. Its products are NEURON, Video, Voice, Brainy, and Mr. Tradey.

BRAIN builds wallet-native intelligence.

BRAIN Labs is building the next generation of wallet-native intelligence.

## 06 — Development Guide

### Quick Start

- Clone the repository.
- Install the dependencies with `npm install`.
- Set the environment variables in `.env`.
- Run the development server with `npm run dev`.

### Repository Layout

- `src/` contains the source code.
- `web/` contains the web application.
- `test/` contains the test suite.
- `examples/` contains usage examples.
- `assets/` contains images and media.
- `installers/` contains platform installers.
- `extensions/chrome/` contains the Chrome extension source.

### Security

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## 07 — Development Status

BRAIN is live. NEURON chat, development agents, Chrome extension, persistent memory, Video, Voice, Brainy, Mr. Tradey, and Tradey Arena are in production.

BRAIN is built by BRAIN Labs.

## 08 — License

MIT license. See [LICENSE](LICENSE) for details.

## 09 — Contact

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)
