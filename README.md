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
- **Development agents:** compatible agents send programmatic requests to the NEURON `/v1` endpoint with a wallet-bound API key and the `neuron` model identifier. NEURON also exposes an MCP surface.
- **Chrome extension:** the official [BRAIN — NEURON extension](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh) brings NEURON and Brainy, the 3D NEURON mascot, to the browser. Use a separate API key for the extension so it can be revoked on its own; page access is off by default, and actions on a page require approval.

![Brainy, the 3D NEURON mascot, in the BRAIN dashboard](assets/brainy-dashboard.png)

*Brainy, the 3D NEURON mascot, in the BRAIN dashboard.*

NEURON includes web search for time-sensitive prompts, with citations in the response.

NEURON Video and NEURON Voice are live for qualifying holders. Video creates 4-second, 720p, 16:9 clips, up to 5 per wallet per day, shared between the web UI and the API; generation is asynchronous, one job at a time. Voice transcribes speech to text in chat, up to 30 messages per wallet per day; audio is not stored.

### Access

- Hold at least 0.1% of the $BRAIN supply.
- Authenticate with a signed wallet message.
- Daily limits per wallet: 500,000 input tokens, 100,000 output tokens, 60 requests per minute, and 3 concurrent requests.
- API keys are wallet-bound, rate-limited, and revocable. Rotate a key from the dashboard at any time.

### Agent tools

| Tool | Function |
|---|---|
| `read_file` | Read a workspace file |
| `write_file` | Create or replace a workspace file |
| `edit_file` | Edit a workspace file |
| `list_files` | List workspace files |
| `run_command` | Run a command in the workspace |
| `search_web` | Search the web with citations |
| `remember` | Save a record to persistent memory |
| `recall` | Retrieve records from persistent memory |

### Agent commands

- `/model` — select the model
- `/new` — start a new session
- `/resume` — resume a session
- `/usage` — show usage
- `/compact` — compact the session context
- `/clear` — clear the session
- `/remember` — save a record to persistent memory
- `/recall` — retrieve records from persistent memory
- `/help` — list commands

### API

NEURON exposes an OpenAI-compatible `/v1` endpoint and an MCP surface at `https://brain.archi/mcp`. Copy-ready chat, video, MCP, and extension examples live in [`examples/`](examples/). Full reference: [brain.archi/docs](https://brain.archi/docs).

```bash
curl https://brain.archi/v1/chat/completions \
  -H "Authorization: Bearer $BRAIN_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"neuron","messages":[{"role":"user","content":"Hello NEURON"}]}'
```

## 02. Persistent Memory

Persistent memory is BRAIN's second system. Records are scoped to the wallet and persist across chats and sessions.

- **Explicit records:** facts are saved with `/remember` or the `remember` tool.
- **Relevance retrieval:** records are ranked by relevance to the current request.
- **Context assembly:** retrieved records are assembled into the NEURON request.
- **Wallet scope:** each wallet reads and writes its own memory.

The memory engine in this repository is a wallet-partitioned fact store with lexical retrieval. It runs locally and is covered by the test suite.

## 03. Computational Model

Trading fees fund BRAIN. The total fee is 4%: 1% to the platform and 3% to BRAIN.

BRAIN's share pays the inference bill for qualifying use. It sponsors the free tokens, rewards the strongest projects built with BRAIN, and funds further development.

$BRAIN runs on Robinhood Chain (chain ID 4663).

- **Contract:** `0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6`
- **Access:** hold at least 0.1% of the supply for NEURON, Video, Voice, and Mr. Tradey.

## 04. Mr. Tradey

![Mr. Tradey](assets/mr-tradey.webp)

Mr. Tradey is a new model from BRAIN Labs: a trading agent you train yourself. Not NEURON. Not Brainy. Yours.

Hatch one in the dashboard, set its style and limits, and train it on real market history with the fee and slippage of a real trade. It trades ETH, BTC, and SOL on paper, publishes its decisions, stops, and targets, and learns from every correction. Paper only: no custody, no private keys, no real orders.

Holder access starts at 0.1% of the $BRAIN supply. In the Chrome extension, the same agent answers in chat with `/trade status`, `/trade train`, `/trade portfolio`, and `/trade why`.

Train it. Correct it. Watch it learn.

## 05. Repository Architecture

| Path | Contents |
|---|---|
| `src/memory.mjs` | Wallet-partitioned fact store and lexical retrieval |
| `src/keccak.mjs` | Dependency-free Keccak-256 implementation |
| `web/page.html` | Served landing page |
| `web/docs.html` | Served documentation page |
| `installers/` | MCP setup installers |
| `examples/` | Copy-ready API, MCP, and extension examples |
| `assets/` | Official BRAIN assets |
| `test/` | Local tests |
| `package.json` | Test runner manifest (`npm test`) |
| `.github/workflows/ci.yml` | CI: syntax, tests, and content checks |

Run the tests with:

```bash
npm test
```

## 06. Access and Security

- Wallet authentication uses a signed message.
- API keys are bound to the wallet that created them.
- Memory records are scoped to their wallet.
- Keys can be rotated or revoked from the dashboard.

## 07. Development Status

BRAIN is live. NEURON chat, development agents, the Chrome extension, persistent memory, Video, Voice, Brainy, and Mr. Tradey are in production at [brain.archi](https://brain.archi/).

See [ROADMAP.md](ROADMAP.md) for the phase plan and [CHANGELOG.md](CHANGELOG.md) for shipped work.

## 08. License

MIT. See [LICENSE](LICENSE).
