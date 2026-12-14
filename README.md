<p align="center">
  <img src="assets/logo.jpg" alt="BRAIN logo" width="220">
</p>

# BRAIN — Persistent Cognitive Architecture

**Intelligence beyond ephemeral context.**

BRAIN is a wallet-indexed persistent memory architecture for AI inference.
Explicit memory records are partitioned by cryptographic wallet identity,
ranked against each incoming query, and selectively assembled into the
inference context. The result is contextual continuity across independent
sessions, without coupling retained knowledge to browser-dependent storage.

Wallet-scoped persistent memory layer. Facts are stored per wallet, retrieved
by relevance, and injected into third-party model calls through a web
dashboard. The memory travels with the wallet across sessions instead of
living inside ephemeral chats.

**Repository scope:** this repository publishes selected memory components
for public technical review: the wallet-partitioned fact store, lexical
retrieval engine, dependency-free Keccak-256 implementation, interface
rendering, official assets, and local tests. It is not the complete hosted
production service. The dashboard, wallet sessions, and model integration are
not published here.

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)

## 01. Persistent Cognitive Architecture

Conventional conversational inference is session-bound: context is assembled,
consumed, and discarded. BRAIN introduces a persistent state layer between
the user and the model.

Memory is not a transcript archive. It is a set of explicit, self-contained
facts written through the dashboard and indexed against one authenticated
wallet identity. At query time, only that wallet's partition is searched.
Records belonging to another wallet cannot enter the candidate set or alter
its retrieval scores.

### Architectural invariants

- **Wallet-scoped persistence:** every record resolves to exactly one
  normalized wallet identity.
- **Partition-local retrieval:** document frequency, candidate generation,
  and ranking are computed inside the authenticated wallet's fact set.
- **Explicit write path:** BRAIN does not silently extract facts from chat
  history, and model output is not written back automatically.
- **User-governed lifecycle:** records remain inspectable and deletable by
  their wallet owner.
- **Browser-independent identity:** continuity follows the wallet, not a
  browser profile or local device state.

### Lexical retrieval engine

The published store implements deterministic lexical retrieval over fact text
and indexed tags.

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

1. The dashboard authenticates a wallet through a message signature.
2. A query enters NEURON with that wallet identity attached.
3. BRAIN tokenizes the query and ranks only the corresponding partition.
4. The highest-ranked records are assembled as retrieval-augmented context.
5. NEURON submits the current request and selected context for inference.
6. The response returns to the dashboard. The fact store remains unchanged
   unless the user explicitly writes or deletes a record.

There is no automatic expiration or conflict resolution in the published
store. Keeping retained knowledge current remains an explicit user operation.

## 02. NEURON — Context Assembly and Inference

NEURON is the inference interface inside BRAIN. It accepts a wallet-scoped
request, executes partition-local retrieval, assembles prompt context from
the current message and selected memory records, and calls a third-party
foundation model.

BRAIN owns the persistent state architecture around that call: wallet
partitioning, memory records, lexical ranking, context assembly, dashboard,
sessions, and application logic. NEURON does not train or host its own
foundation model.

Authentication uses a wallet message signature: no on-chain transaction and
no gas. The product runs in a web dashboard, with nothing to install. Daily
fair-use limits apply.

External model output can be inaccurate, inconsistent, or stale. Retrieved
memory improves context continuity; it does not turn model output into a
verified fact.

## 03. Computational Economics

$BRAIN defines balance-based access on **Robinhood Chain, chain ID 4663**.

The holder access rule is **at least 0.1% of the total $BRAIN supply**. Daily
fair-use limits apply.

The trading fee schedule is **4% in total**:

| Allocation | Percentage |
|---|---:|
| Pons | 1% |
| BRAIN | 3% |
| **Total** | **4%** |

BRAIN's share funds computational infrastructure, continued BRAIN
development, and support for projects built with BRAIN.

Official contract addresses are published only through BRAIN's official
channels.

## 04. Repository Architecture

Selected memory components, visual assets, and local tests. Not the complete
hosted production service.

| Path | Description |
|---|---|
| `src/store.js` | Wallet-partitioned fact store with explicit writes, deterministic record identifiers, partition-local lexical ranking, and owner-checked deletion. |
| `src/keccak.js` | Dependency-free Keccak-256 implementation for Ethereum function selectors and event topics. |
| `web/orbs.js` | Canvas rendering for the BRAIN interface, with reduced-motion support. |
| `assets/` | Official BRAIN logo and interface assets. |
| `test/run.js` | Local test suite for the published components. |

### Local validation

Run the test suite with Node.js:

```bash
node test/run.js
```

## 05. Isolation and Security Boundaries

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

## 06. Development Status

BRAIN is in active development. The browser-based dashboard is the primary
product environment; this repository publishes selected technical components
for public review.

The engineering focus is persistent state for inference: wallet-indexed
memory, partition-local retrieval, explicit lifecycle control, and contextual
continuity across sessions.

## 07. License

Copyright © 2026 BRAIN Labs. All rights reserved.

See [LICENSE](LICENSE) for the applicable terms.

---

**BRAIN LABS — 2026**

*Inference is transient. Memory gives intelligence continuity.*
