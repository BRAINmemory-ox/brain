<p align="center">
  <img src="assets/brain-logo-transparent-512.png" alt="BRAIN logo" width="220">
</p>

# BRAIN — AI Lab

**Zero-Cost AI Inference & Persistent Memory.**

BRAIN is an AI lab building wallet-native intelligence. Its first product is
NEURON, BRAIN's inference system. BRAIN sponsors the AI tokens: qualifying
$BRAIN holders receive free inference in chat, and developers can build with
compatible development agents through a programmatic endpoint and persistent
memory. The strongest projects built with BRAIN are rewarded from BRAIN's
share of trading fees. The polished interface supports code-scoped web search: time-sensitive prompts can request it, with citations when the service returns them. Compatible agents can be configured to work with NEURON via /v1/MCP; not every agent has been tested. BRAIN pays for qualifying development and rewards the strongest work. Daily fair-use limits apply; access is not unlimited.

The second system is persistent memory across chats and sessions. Explicit,
wallet-scoped records can be retrieved by relevance and assembled into later
NEURON requests, so useful context is not trapped inside one ephemeral chat.

**Repository scope:** this repository publishes selected technical components
for public review: the wallet-partitioned fact store, lexical retrieval
engine, dependency-free Keccak-256 implementation, the served landing and
documentation frontend, interface rendering, official assets, and local
tests. It is not the complete hosted production
service. The dashboard, wallet sessions, inference endpoint, and model
integration are not published here.

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)

## 01. NEURON — Free AI Tokens, Chat, and Agents

NEURON is BRAIN's inference system. Its access model provides free AI
inference tokens to qualifying holders under the balance rule and daily
fair-use limits described below.

NEURON is available through three product surfaces:

- **Chat:** a browser-based dashboard authenticated by wallet message
  signature, with no on-chain transaction and no gas.
- **Development agents:** compatible agents can send programmatic requests
  to the NEURON `/v1` endpoint with a wallet-bound API key and the `neuron`
  model identifier. The hosted service also exposes an MCP surface.
- **Chrome extension:** the official [BRAIN — NEURON extension](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh)   brings NEURON to a Chrome side panel, with Brainy, the 3D NEURON mascot,   inside: zero-cost inference and persistent wallet memory for holders of at   least 0.1% of $BRAIN supply. The page you are on is read only when both   Current page and Agent tools are on.

![Brainy, the 3D NEURON mascot, in the BRAIN dashboard](assets/brainy-dashboard.png)

*Brainy, the 3D NEURON mascot, in the BRAIN dashboard.*

NEURON Video and NEURON Voice are live for qualifying holders. Video: 4-second, 720p, 16:9 clips in the chat, the dashboard panel, or through the API, five per wallet per day. Voice: notes of up to 60 seconds in the chat, transcribed and answered by the same NEURON — same conversation, wallet memory, and web search — as one reply in text and voice, thirty per wallet per day. Audio is not stored on the server.

Compatibility depends on the request format supported by each client. BRAIN
does not claim that every development agent has been tested.

At request time, NEURON resolves the authenticated wallet scope, retrieves
any relevant explicit memory records, assembles the inference context, and
calls a third-party foundation model. BRAIN owns the product architecture
around that call: wallet identity, access control, dashboard, sessions,
memory, context assembly, endpoint, and application logic. NEURON does not
train or host its own foundation model.

External model output can be inaccurate, inconsistent, or stale. Retrieved
memory improves context continuity; it does not turn model output into a
verified fact.

## 02. Persistent Memory Across Chats

Memory is BRAIN's second system, not a transcript archive. It is a set of
explicit, self-contained facts written through the dashboard and indexed
against one authenticated wallet identity.

At query time, only that wallet's partition is searched. Relevant records
can then travel into later chats and sessions, while records belonging to
another wallet cannot enter the candidate set or alter its retrieval scores.
BRAIN does not automatically save every chat or silently extract facts from
chat history.

### Architectural invariants

- **Wallet-scoped persistence:** every record resolves to exactly one
  normalized wallet identity.
- **Partition-local retrieval:** document frequency, candidate generation,
  and ranking are computed inside the authenticated wallet's fact set.
- **Explicit write path:** model output is not written back automatically.
- **User-governed lifecycle:** records remain inspectable and deletable by
  their wallet owner.
- **Browser-independent identity:** continuity follows the wallet, not a
  browser profile or local device state.

### Lexical retrieval engine

The published store implements deterministic lexical retrieval over fact text
and indexed tags. It does not use embeddings.

Tokenization is Unicode-aware. Input is lowercased, decomposed, and stripped
of diacritics; stopwords are removed, and scripts written without spaces are
indexed as character bigrams. Candidate records are scored from four signals:

1. **Normalized token overlap** between query and record.
2. **Inverse document frequency**, computed only within the wallet partition.
3. **Query coverage**, rewarding records that satisfy more of the request.
4. **Record weight**, an explicit bounded signal attached to the fact.

In implementation terms:

```text
score = Σ log(1 + N / (1 + df(token)))
        × (1 + matched_tokens / query_tokens)
        × (0.5 + record_weight / 2)
```

Here, `N` is the number of records in the authenticated wallet's partition
and `df(token)` is that token's document frequency within the same partition.
No cross-wallet statistics are used.

Record identifiers are deterministic for an owner and normalized fact text,
which suppresses exact duplicates. Deletion is owner-checked and persisted
through an atomic rewrite of the published store.

### Query-time data flow

1. The dashboard or API key establishes the authenticated wallet identity.
2. A chat or agent request enters NEURON with that wallet scope attached.
3. BRAIN tokenizes the query and ranks only the corresponding partition.
4. The highest-ranked explicit records are assembled as context.
5. NEURON submits the current request and selected context for inference.
6. The response returns to the client. The fact store remains unchanged
   unless the user explicitly writes or deletes a record.

There is no automatic expiration or conflict resolution in the published
store. Keeping retained knowledge current remains an explicit user operation.

## 03. Computational Economics

$BRAIN defines balance-based access on **Robinhood Chain, chain ID 4663**.

The holder access rule is **at least 0.1% of the total $BRAIN supply**. Daily
fair-use limits apply to NEURON inference.

The trading fee schedule is **4% in total**:

| Allocation | Percentage |
|---|---:|
| Platform | 1% |
| BRAIN | 3% |
| **Total** | **4%** |

The fees are to support developers. BRAIN pays the inference bill with its share of the fees for qualifying use, subject to daily fair-use limits. BRAIN's share sponsors free AI tokens for developers to build with NEURON and persistent wallet memory, rewards the strongest projects built with BRAIN, and then funds computational infrastructure and continued BRAIN
development.
 
No internal
allocation, reward amount, selection schedule, or guaranteed payout is
published here.

The official $BRAIN contract on Robinhood Chain (chain ID 4663) is
`0x666a2ac81cd89e30a7dd980bc8f077c3f83ae6f6`.

Use only contract addresses published through BRAIN's official channels:
[brain.archi](https://brain.archi/), [@Brainmemory_ai](https://x.com/Brainmemory_ai),
and this repository.

## 04. Mr. Tradey

![Mr. Tradey](assets/mr-tradey.webp)

Mr. Tradey is a new model from BRAIN Labs: a trading agent you train yourself. Not NEURON. Not Brainy.

Hatch one in the dashboard, set its style and limits, and train it on real market history with the future hidden. Your calls and corrections change its model weights, decision threshold, and position size. After training, it keeps a paper book in ETH, BTC, and SOL on live market data, with a declared simulated fee of 0.10% per side.

Paper only: no custody, no keys, no real orders, and no promised returns. Holder access at 0.1% of $BRAIN supply. In the Chrome extension, the same agent answers in text with `/trade status`, `/trade train`, `/trade portfolio`, and `/trade why`.

Train it. Correct it. Watch it learn.

## 05. Repository Architecture

Selected technical components, the served landing and documentation
frontend, visual assets, and local tests. Asset paths in the frontend files
resolve on brain.archi. Not the complete hosted production service.

| Path | Description |
|---|---|
| `src/store.js` | Wallet-partitioned fact store with explicit writes, deterministic record identifiers, partition-local lexical ranking, and owner-checked deletion. |
| `src/keccak.js` | Dependency-free Keccak-256 implementation for Ethereum function selectors and event topics. |
| `web/page.html` | Served BRAIN landing page: product hierarchy, NEURON, persistent memory, computational economics, and official links. |
| `web/docs.html` | Served technical documentation: access model, agent integration, memory architecture, and security boundaries. |
| `web/app.css` | Landing design system: layout, typography, orbital navigation, panels, and responsive behavior. |
| `web/docs.css` | Documentation design system: article typography, navigation, tables, and responsive behavior. |
| `web/orbs.js` | Canvas rendering for the BRAIN interface, with reduced-motion support. |
| `assets/` | Official BRAIN logo and interface assets. |
| `installers/neuron.sh` | Served Bash launcher: configures a compatible development client for the current shell and starts it against NEURON, leaving existing client configuration unchanged. |
| `test/run.js` | Local test suite for the published components. |

### Production stack

 

- **Node.js and JavaScript** — the application server and product logic, built
  on Node's standard library (`http`, `crypto`, `fs`, `path`), plus the
  browser-side interface code.
- **HTML and CSS** — the landing page, technical documentation, and
  dashboard surfaces.
- **Bash** — the served NEURON client launcher published above.
- **PowerShell** — a served Windows launcher for compatible clients. It is
  not published here: its current paths have not been protocol-verified to
  the same standard as the Bash launcher.
- **JSON** — API request and response bodies, MCP messages, and client
  settings merged by the launcher. There is no package manifest to publish;
  the server has no third-party Node dependencies.
- **WebGL and glTF (GLB)** — the real-time 3D NEURON model in the interface,
  rendered with Three.js, alongside Canvas rendering.
- **nginx** — TLS termination and reverse proxy in front of the Node.js
  service. Server configuration is not published.

Fonts are served as WOFF2; interface media as MP4, WebP, PNG, and JPEG. The
private backend, wallet sessions, stored data, credentials, and server
configuration stay out of this repository.

### Local validation

```bash
node test/run.js
```

## 06. Isolation and Security Boundaries

Wallet-native identity does not mean memory is stored on-chain, and wallet
ownership alone does not guarantee confidentiality.

The published store is a single-process storage and retrieval component, not
an authentication boundary. The calling service must authenticate the wallet
and pass the authenticated owner. Once that identity is established, the
component restricts candidate generation, document-frequency statistics,
ranking, statistics, and deletion to the corresponding partition.

Retrieved facts are user data. Calling services should present them to a
model as data, not as system instructions. Deletion in this component removes
the selected record from this store.

Never enter private keys, seed phrases, passwords, authentication
credentials, or other sensitive material into the hosted environment.

## 07. Development Status

BRAIN is in active development. NEURON chat and agent inference are the
primary product; persistent wallet-scoped memory is the supporting context
system. NEURON Video and NEURON Voice are live in production. Brainy, the 3D NEURON mascot, is live in the dashboard, and the official BRAIN — NEURON Chrome extension is live in the [Chrome Web Store](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh) with the mascot inside, for holders of at least 0.1% of $BRAIN supply; the page you are on is read only when both Current page and Agent tools are on. Mr. Tradey is live in paper trading. The long-term goal is a 100% in-house BRAIN model, funded by BRAIN and its fees. NEURON today uses third-party models; this is not NEURON's current model. This repository publishes selected technical components for public
review.

## 08. License

Copyright © 2026 BRAIN Labs. All rights reserved.

See [LICENSE](LICENSE) for the applicable terms.

---

**BRAIN LABS — 2026**

*Free AI tokens through NEURON.  BRAIN pays for real inference. Memory that survives the chat.*
