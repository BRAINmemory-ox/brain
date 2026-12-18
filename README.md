<p align="center">
  <img src="assets/brain-logo-transparent-512.png" alt="BRAIN logo" width="220">
</p>

# BRAIN — AI Lab

**Zero-Cost AI Inference & Persistent Memory**

[![CI](https://github.com/BRAINmemory-ox/brain/actions/workflows/ci.yml/badge.svg)](https://github.com/BRAINmemory-ox/brain/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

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

### Agent tools

| Tool | Purpose |
| --- | --- |
| `chat` | Chat with NEURON and retrieve wallet-scoped memory |
| `memory_store` | Store a fact, preference, or lesson |
| `memory_search` | Search wallet-scoped memory by relevance |
| `memory_delete` | Delete a memory |
| `image` | Generate an image |
| `video` | Generate a video |
| `voice` | Generate voice audio |
| `web_search` | Search the web |
| `trade_status` | Check Mr. Tradey status |
| `trade_train` | Start a Mr. Tradey drill |
| `trade_portfolio` | Check the Mr. Tradey paper portfolio |
| `trade_why` | Ask Mr. Tradey why it made a decision |

### Agent commands

| Command | Purpose |
| --- | --- |
| `/memory` | Store a fact, preference, or lesson |
| `/remember` | Recall wallet-scoped memory |
| `/forget` | Delete a memory |
| `/image` | Generate an image |
| `/video` | Generate a video |
| `/voice` | Generate voice audio |
| `/search` | Search the web |
| `/trade status` | Check Mr. Tradey status |
| `/trade train` | Start a Mr. Tradey drill |
| `/trade portfolio` | Check the Mr. Tradey paper portfolio |
| `/trade why` | Ask Mr. Tradey why it made a decision |

### API

```bash
curl -X POST https://brain.archi/api/v1/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $NEURON_API_KEY" \
  -d '{
    "model": "neuron-1",
    "messages": [{"role": "user", "content": "Hello"}]
  }'
```

### Daily limits per wallet

| Tier | Balance | Daily text tokens | Daily image tokens | Daily video | Daily voice |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.1% | 100,000 | 10,000 | 2 | 1 |
| 2 | 1% | 200,000 | 20,000 | 4 | 2 |
| 3 | 2.5% | 300,000 | 30,000 | 6 | 3 |
| 4 | 5% | 400,000 | 40,000 | 8 | 4 |
| 5 | 10% | 500,000 | 50,000 | 10 | 5 |

### Computational Model

| Source | Share |
| --- | --- |
| Trading fees | 4% |
| - BRAIN share | 2% |
| - - Burn | 0.5% |
| - - Marketing | 0.5% |
| - - Team | 1% |
| - Robinhood Chain | 2% |

| Product | Price |
| --- | --- |
| NEURON text | 0.0001 $BRAIN per 1k tokens |
| NEURON image | 0.001 $BRAIN per image |
| NEURON video | 0.01 $BRAIN per video |
| NEURON voice | 0.005 $BRAIN per minute |

The contract address is `0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6`.

## 02. Persistent Memory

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

## 03. $BRAIN

$BRAIN is the BRAIN token. It is the only token that unlocks access.

- Hold at least 0.1% of the $BRAIN supply to use NEURON, Video, Voice, and Mr. Tradey.
- Hold at least 0.1% of the $BRAIN supply to use the Chrome extension.
- There is no fee to use memory.
- Tokens are burned when NEURON tokens are spent.
- Top-ups can be purchased with USDC.

The contract address is `0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6` (Robinhood Chain, 4663).

## 04. Mr. Tradey

![Mr. Tradey](assets/mr-tradey.webp)

Mr. Tradey is a new model from BRAIN Labs: a trading agent you train yourself. Not NEURON. Not Brainy. Yours.

Hatch one in the dashboard, set its style and limits, and train it on real market history with the fee and slippage of a real trade. It trades ETH, BTC, and SOL on paper, publishes its decisions, stops, and targets, and learns from every correction. Paper only: no custody, no private keys, no real orders.

Holder access starts at 0.1% of the $BRAIN supply. In the dashboard web chat, the same agent answers in chat with `/trade status`, `/trade train`, `/trade portfolio`, and `/trade why`. The Chrome extension is an additional surface for the same agent.

Train it. Correct it. Watch it learn.

Tradey Arena is live at [brain.archi/memory/arena](https://brain.archi/memory/arena).

The same wallet, agent, and paper book work in the dashboard, in Tradey Arena, and in the Chrome extension.

### NEURON GPU

**NEURON GPU is live** — [brain.archi/memory/gpu](https://brain.archi/memory/gpu)

Job 01, the Tradey Strategy Sweep, computes 16,384 complete strategy simulations over 1,000 real candles in parallel on the visitor's own GPU, in the browser. Every run names the GPU that computed it and re-checks the winning strategy on the CPU before showing a result. Paper research on a past window.

The ETH 1-hour sweep is open to everyone. Every other market and interval (ETH / BTC / SOL × 1h / 4h / 1d) requires a signed session and a 0.1% BRAIN hold, enforced on the server.

The trading fee is 0.10% per side, in paper only.

Competitions are live in Tradey Arena, with a real paper ranking by wallet: paper PnL, closed trades, win rate, and XP. They use the same paper book. They are paper only: no real orders, no prizes.

### How Mr. Tradey works

1. Connect and sign with a wallet that holds at least 0.1% of $BRAIN.
2. Hatch the agent and set its style, risk, assets, and limits.
3. Start a drill. Read the chart and choose Long or Stay out. The future is revealed after the call.
4. Complete 8 drills. Every call trains the model your wallet carries.
5. Open the paper portfolio. Mr. Tradey trades selected assets on live data, in paper only.
6. Correct each decision: Good call, Too aggressive, Too timid, or Never like this.
7. Check What it learned for the exact weights, threshold, size, and lesson history.

## 05. Repository Architecture

| Component | Purpose |
| --- | --- |
| `web/` | Browser dashboard |
| `extensions/chrome/` | Chrome extension |
| `src/` | NEURON inference system |
| `examples/` | Usage examples |
| `test/` | Test suite |
| `assets/` | Images and media |
| `installers/` | Platform installers |

## 06. Access and Security

- NEURON works without custody. No wallet funds are held.
- Wallet-scoped memory never leaves the wallet. It is never sold, shared, or used for training.
- Your keys stay in your wallet.
- Your API key is your own key. It is never shared with BRAIN.

## 07. Development Status

BRAIN is live. NEURON chat, development agents, Chrome extension, persistent memory, Video, Voice, Brainy, Mr. Tradey, Tradey Arena, and NEURON GPU are in production at [brain.archi](https://brain.archi/).

For the roadmap, see [ROADMAP.md](ROADMAP.md).

## 08. License

MIT. See [LICENSE](LICENSE).

## 09. Contact

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)
