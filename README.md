<p align="center">
  <img src="assets/logo.jpg" alt="BRAIN logo" width="220">
</p>

# BRAIN

**Memory that stays with your wallet.**

BRAIN is a web dashboard with AI memory tied to your wallet. Save the
facts that matter, then chat with an assistant that can recall them. There is
nothing to download and nothing to install.

- Website: [brain.archi](https://brain.archi)
- X: [@Brainmemory_ai](https://x.com/Brainmemory_ai)
- GitHub: [BRAINmemory-ox](https://github.com/BRAINmemory-ox)
- Contact: labsbrain327@gmail.com

## What BRAIN does

Most chats start from zero. BRAIN keeps the useful parts.

You save short facts in the dashboard. Each fact belongs to one wallet. When
you ask a question, BRAIN searches only that wallet's facts and brings the
relevant ones into the chat. You can review what is saved and delete a fact
when it is no longer true.

The value is continuity: your context follows your wallet from one session to
the next, instead of living in a chat you have to explain again.

## NEURON

NEURON is the chat service inside BRAIN. It uses third-party AI models, combined with
the memory saved for your wallet. BRAIN builds the memory, the dashboard, and the product around those
models. It does not claim to have trained its own foundation model.

Usage limits may apply. AI answers can be wrong, so check anything that
matters before you act on it.

## Access and fees

Planned access is simple: hold 0.1% of the token supply.

The planned fee is 4% in total: 1% to Pons and 3% to BRAIN.

No contract address is published in this repository yet. Treat any address
that does not come from brain.archi or the accounts above as unverified.

## What is in this repository

This repository holds the public BRAIN overview and the parts of the product
we can publish today. It is not the full hosted service.

| Path | What it is |
| --- | --- |
| `src/store.js` | The memory store. Facts are kept by owner, indexed, and recalled by relevance. Recall never searches another owner's facts. |
| `src/keccak.js` | Keccak-256 with no dependencies, for Ethereum function selectors and event topics. |
| `web/orbs.js` | The canvas animation for the BRAIN site. It respects reduced-motion settings. |
| `assets/` | The BRAIN logo and icons. |
| `test/run.js` | Local tests for the code above. |

Run the tests with Node:

```bash
node test/run.js
```

## Privacy, in plain terms

Your facts are tied to your wallet. In the published store, each owner's
facts are kept separate, and removing a fact deletes it from that store. Do not save seed phrases, private keys, passwords, or
anything you would not put in a hosted product.

## Status

BRAIN is in active development. The dashboard is the product. This
repository publishes the parts that are ready to show today.

## License

Copyright (c) 2026 BRAIN Labs. All rights reserved. See [LICENSE](LICENSE).
