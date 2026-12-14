<p align="center">
  <img src="assets/logo.jpg" alt="BRAIN logo" width="220">
</p>

# BRAIN — Persistent Intelligence. Wallet-Native Identity.

**Intelligence should not reset with every interaction.**

BRAIN builds persistent memory infrastructure for AI: wallet-scoped context,
relevance-based retrieval, and a browser-based dashboard with nothing to
install.

The result is continuity. Relevant knowledge remains available across
sessions, so users do not have to rebuild their context every time they start
a conversation.

**Repository scope:** this repository publishes selected memory components
for public review — the owner-scoped fact store, dependency-free Keccak-256,
interface rendering, assets, and tests. It is not the hosted production
service: the dashboard, wallet sessions, model integration, and token gate
run in the hosted environment and are not published here.

- **Website:** [brain.archi](https://brain.archi/)
- **X:** [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- **GitHub:** [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- **Contact:** [labsbrain327@gmail.com](mailto:labsbrain327@gmail.com)

## 01. Persistent Memory Architecture

Most conversational AI systems operate inside isolated sessions. BRAIN adds a
persistent memory layer tied to wallet identity.

Users save relevant information through the dashboard. Each memory record is
scoped to one wallet, indexed, and retrieved only when it is relevant to a
later request. Retrieval never searches another wallet's records.

The architecture provides three core capabilities:

- **Contextual persistence:** Knowledge remains available beyond a single session.
- **Selective retrieval:** Relevant records are added to the context for later requests.
- **User-controlled memory:** Records can be reviewed, managed, and deleted.

The principle is computational continuity: intelligence informed by persistent
knowledge, not isolated interactions.

### Core Model

- A fact is a short, self-contained record owned by exactly one wallet.
- Storage is partitioned by wallet. A query for wallet A never searches facts
  belonging to wallet B.
- The write path is explicit. BRAIN does not silently extract facts from chat
  history; users create and delete records through the dashboard.

### Query-Time Flow

1. A user submits a message in a session tied to a wallet.
2. BRAIN retrieves records from that wallet's fact set only.
3. The selected facts are added to the model context as retrieval-augmented
   prompt context.
4. The model responds using the current message, conversation context, and
   retrieved facts.
5. Chat output is not written back into the fact store automatically.

The published store uses lexical retrieval: normalized tokens, inverse
document frequency, query coverage, and record weight. It does not claim
embedding-based semantic search.

### Lifecycle

Facts persist across sessions when the same wallet is used. Users can inspect
and delete their records. There is no automatic expiration or conflict
resolution in the published store, so keeping facts current remains under user
control.

In engineering terms, BRAIN is a wallet-partitioned memory store with an
explicit write path and an automatic retrieval path.

## 02. NEURON — The Inference Layer

NEURON is the conversational AI service inside BRAIN.

It combines third-party AI models with BRAIN's wallet-scoped memory
infrastructure. BRAIN builds the memory architecture, contextual retrieval,
inference integration, and application layer around those models.

NEURON is not an independently trained foundation model. Its distinction is
the persistent context and product infrastructure built around existing model
capabilities.

At request time, NEURON:

1. Accepts a message scoped to a wallet.
2. Runs BRAIN retrieval against that wallet's memory store.
3. Builds model context from the conversation and selected facts.
4. Sends the request to a third-party foundation model.
5. Returns the model's response.

BRAIN owns the surrounding product surface: the memory store, wallet
isolation, dashboard, session management, and application logic. NEURON does
not train or host its own base model.

Daily fair-use limits may apply. External model output can be inaccurate,
inconsistent, or stale, and should be verified before it informs a
consequential decision.

## 03. Tokenomics — Computational Economics

BRAIN defines a token-gated access model that links participation to
computational access.

The holder access rule is **0.1% of the total $BRAIN supply**.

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

Selected memory components, visual assets, and local tests. Not the hosted
production service.

| Path | Description |
|---|---|
| `src/store.js` | Persistent memory store with owner-scoped indexing, relevance-based retrieval, and isolation between memory owners. |
| `src/keccak.js` | Dependency-free Keccak-256 implementation for Ethereum function selectors and event topics. |
| `web/orbs.js` | Canvas rendering for the BRAIN interface, with reduced-motion support. |
| `assets/` | Official BRAIN logo and interface assets. |
| `test/run.js` | Local test suite for the published components. |

### Local Validation

Run the test suite with Node.js:

```bash
node test/run.js
```

## 05. Privacy and Memory Isolation

BRAIN associates memory records with individual wallet identities. In the
published memory store, owner-scoped separation restricts retrieval to the
corresponding wallet, and explicit deletion removes the selected record.

Wallet-native identity does not mean memory is stored on-chain, and wallet
ownership alone does not guarantee confidentiality. The published store is a
single-process JSON Lines component, not an authentication boundary: the
calling service authenticates the wallet and passes the authenticated owner.
Deletion in this component removes the record from this store. Retrieved
facts are user data, and calling services should present them to a model as
data, not as system instructions.

Never enter private keys, seed phrases, passwords, authentication credentials,
or other sensitive material into the hosted environment.

## 06. Development Status

BRAIN is in active development.

The browser-based dashboard is the primary product environment. This repository
publishes selected technical components as they are ready for public review.

Development is focused on persistent context, inference integration,
wallet-native access, and computational continuity.

## 07. License

Copyright © 2026 BRAIN Labs. All rights reserved.

See [LICENSE](LICENSE) for the applicable terms.

---

**BRAIN LABS — 2026**

*Inference is a computational process. Memory is what gives intelligence continuity.*
