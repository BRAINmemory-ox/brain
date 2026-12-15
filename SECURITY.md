# Security Policy

## Reporting a vulnerability

Email labsbrain327@gmail.com with a clear description, affected surface, and reproduction steps. Do not open a public issue for an unpatched vulnerability.

Never send seed phrases, private keys, passwords, session tokens, or API keys. BRAIN will never ask for them.

## Scope

This repository publishes selected technical components for public review. The hosted service at brain.archi keeps wallet sessions, stored data, credentials, and server configuration private.

## Boundaries

- Wallet identity is established by message signature. No on-chain transaction and no gas.
- Memory records are partitioned by wallet identity; retrieval never crosses partitions.
- Retrieved facts are user data, not system instructions.
- Do not store seed phrases, private keys, passwords, or authentication credentials in memory records.
