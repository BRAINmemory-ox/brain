# CONEC-TOR · User guide

**How to install it and use it, step by step**
Gorilla V · version 0.5.0

| | |
|---|---|
| **For** | Windows, macOS and Linux users |
| **What you will learn** | Install it, load your keys, test it, connect agents and troubleshoot |
| **Requirements** | Windows 10/11, macOS or Linux · internet · your own free keys |
| **Time to get running** | 5 to 10 minutes |

> This guide contains no keys and no personal data. Your keys are stored only on your own machine. Conec-Tor does not sell, resell or share anyone else's quotas.

---

## 1. What Conec-Tor is

Conec-Tor is the program that runs **on your computer** and gathers the free quotas of several AI providers in a single place. Instead of opening ChatGPT, Gemini, Claude or Groq separately, you configure everything once and use a single model called **Gorilla V** (`gorilla`).

If a provider runs out of quota, is slow or fails, Conec-Tor switches to another one on its own. You keep writing and receiving answers without doing anything.

### What you can do

- Chat from the local web panel.
- Connect Claude Code, Codex, Cursor, Cline, Continue or any OpenAI-compatible SDK.
- Use tools (tool calling) and token-by-token streaming.
- See which provider answered, how long it took and how much quota is left.
- Work without paying, using your own free keys.

### What it is NOT

- It is not an account and not a cloud service: it runs on your machine.
- It does not sell or share anyone's tokens.
- It does not create accounts with the providers and does not bypass their limits.
- It does not include keys: the keys are yours.

---

## 2. Requirements

- **Node.js 22.6+** (tested on 24.15). The installer manages it with `winget`.
- Windows 10/11, macOS or Linux.
- An internet connection to reach the providers.
- At least one free API key from a provider.

---

## 3. Installation

### Windows

```bat
INSTALL.bat
```

The installer checks Node, creates `.env` from `.env.example`, installs the development dependencies and puts the `Brain` shortcut on your desktop.

To start it:

```bat
start_brain.bat        :: launches the watchdog and opens the dashboard
START.vbs              :: same, without the console window
npm start              :: foreground (development)
Brain.exe              :: opens console and panel (no Node installed)
```

### macOS and Linux

```bash
./install.sh
./start.sh
```

The binary is generated **on each system** with the local Node:

```bash
npm install
npm run build:unix      # generates ./Brain and verifies it
npm run package:unix    # release/Brain-vX.Y.Z-macos-arm64.tar.gz | linux-x64...
```

- **macOS:** without `MACOS_SIGN_IDENTITY` an ad-hoc signature is applied (valid only on the machine where it was built). To distribute it, build with `MACOS_SIGN_IDENTITY="Developer ID Application: …" npm run build:unix` and then run `scripts/notarize-macos.sh`.
- **Linux:** the binary is left executable; integrity is published with SHA-256 and, optionally, a GPG signature (`GPG_KEY_ID=… scripts/sign-release.sh`).
- The `.tar.gz` package includes `start.sh` and `STOP.sh`.

---

## 4. Loading your keys

Open the dashboard at `http://127.0.0.1:8787` and go to **Keys**. There you can paste the free API key of each provider, with a link to where to get it.

Keys are also editable by hand in the `.env` file:

| Variable | Default | What it is for |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` | Port and bind address |
| `BRAIN_TOKEN` | empty | Auth for non-loopback clients. Rotate with `npm run rotate-token` |
| `BRAIN_ALLOWED_ORIGINS` | empty | Extra CORS origins (comma separated) |
| `BRAIN_ALLOWED_HOSTS` | empty | Extra valid hosts (anti DNS-rebinding) |
| `BRAIN_KEEPALIVE_MS` | `180000` | Warm pool cadence (`0` = off) |
| `BRAIN_CACHE_TTL_MS` | `600000` | Identical-response cache TTL (`0` = off) |
| `*_API_KEY` | empty | One key per provider |

Keys are stored **only** in your local `.env`.

---

## 5. Testing it

Go to **Test** and send a message. You will see the answer stream token by token and, next to it, **which engine actually answered**.

If nothing answers:

1. Check that at least one key is loaded in **Keys**.
2. Open **Status** and look at the connected engines.
3. Try a simpler model or a shorter prompt.

A model with no key simply is not used: the router skips it.

---

## 6. Connecting agents

Go to **Connect**. There you have the endpoint, a ready-to-paste snippet per agent and the token, in three steps.

| Agent | How to connect it |
|---|---|
| **Claude Code** | Card in **Connect**: detects whether it is installed, installs or updates it and opens it pointing at this Brain |
| **Codex** | Same card, same flow |
| **Cursor / Cline / Continue / SDKs** | Copy the JSON snippet shown in **Connect** |

The endpoint always speaks the OpenAI, OpenAI Responses, Anthropic and native Ollama protocols, so any compatible client works.

---

## 7. Status and maintenance

The **Status** screen shows tokens per second, the engines that are connected, quota consumption and the maintenance actions.

Useful endpoints:

| Method and route | What it returns |
|---|---|
| `GET /api/status` | Health, engines, quota and warm pool |
| `GET /api/metrics` | Tokens/s and requests/s (10 s and 60 s windows) |
| `GET /api/usage` | Consumption per provider |
| `GET /api/models` | Available models |
| `POST /api/cache/clear` | Clears the response cache |

Logs are JSON, in `data/logs/app-YYYY-MM-DD.log`, rotated daily and kept for 7 days.

`Brain.exe --supervise` restarts the engine if it crashes; `start_brain.bat` uses it.

---

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `EADDRINUSE` | Another process is on the port. `PORT=8788` or close the other one |
| `401 unauthorized` from another machine | Missing `Authorization: Bearer <token>` |
| `403 host_not_allowed` | Access by an undeclared IP/domain: add it to `BRAIN_ALLOWED_HOSTS` |
| `404 model_not_found` | The model does not exist: use `gorilla` or check `/v1/models` |
| `502 all_models_failed` | Every candidate failed or is in cooldown; check `/api/status` |
| Repeated answers | Cache is on: `BRAIN_CACHE_TTL_MS=0` or `POST /api/cache/clear` |
| The `.exe` does not open | Rebuild with `npm run build` (it verifies its own startup) |

---

## 9. Privacy and what it does not do

- **No telemetry.** Prompts and answers are not stored; only counters per model, quota and the catalog.
- **Your keys never leave your machine** except to travel to the official server of each provider.
- **No accounts, no resale, no limits bypassed.** If a provider exhausts your quota, the engine moves to another provider.
- Review each service's terms before using this in production.

If the machine is shared, protect the folder or use a dedicated user: the keys are in plain text in `.env`.
