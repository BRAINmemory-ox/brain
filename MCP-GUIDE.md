# Brain — MCP installation guide

Brain is a remote MCP server that gives an agent permanent memory across sessions.
It speaks JSON-RPC 2.0 over HTTP (MCP "streamable HTTP" transport) and exposes four tools:
`remember`, `recall`, `forget`, `memories_list`.

| | |
|---|---|
| MCP endpoint | `https://noxsecurity.tech/memory/mcp` |
| Web console (get your key) | `https://noxsecurity.tech/<console-slug>/` |
| Health check | `https://noxsecurity.tech/memory/health` |
| Auth header | `Authorization: Bearer <YOUR_KEY>` |
| Protocol version | `2025-06-18` (returned by `initialize`) |

> There is a single public entry: the private console link above. The root of the domain answers
> `410` and `/memory/` answers `404` on purpose: the HTML is only served at the secret slug.

Verified against production on **2026-11-26**: `initialize`, `notifications/initialized`,
`tools/list` (4 tools), `tools/call` `remember` + `recall` with a real signature-derived key,
error paths (`-32003` payment required, `-32601`, `-32700`, `401` on an unknown bearer) and the
Cursor / VS Code install data. Auth, CORS and the closed static surface were re-checked on
**2026-11-27**.

---

## 1. Get your key

1. Open `https://noxsecurity.tech/<console-slug>/`.
2. Click **Connect wallet** and sign the message (MetaMask, Rabby, Frame — anything EIP-1193).
   This step is **free**: nothing is sent on chain, the signature only proves you own the address.
   `POST /auth` answers `{session, key: null, locked: true}` — a session, no key.
3. Click **Connect an agent · 100 $BRAIN**. Your wallet sends one ERC-20 `transfer` of 100 $BRAIN
   to the treasury. That is the **only** payment: 100 $BRAIN **once per connection**, not a
   subscription and not billed by usage.
4. The server verifies the transfer on chain (`from` = your wallet, `to` = treasury, amount ≥ 100
   computed with the token's real `decimals`) and only then issues the API key. It keeps just the
   SHA-256 hash; the plaintext key is shown to you once.
5. The page fills in with your ready-made install links and JSON configs.

> No payment, no key: `tools/call` without a paid key returns HTTP `200` with
> `{"code":-32003,"message":"payment required: connect an agent with 100 $BRAIN"}`.
> You pay **once**: the key never expires (`exp: null`) and the agent stays connected. The only way
> to pay again is to lose the key — the server keeps only its SHA-256 hash, so it cannot be
> recovered or re-sent. "Never expires" is the product, not an oversight.

Good to know:

- Every key is bound to your wallet address, and **memories are stored per address**, not per key.
  Signing in again on the same wallet gives a new key that sees the same memories.
- A **different wallet sees a different, empty memory**. That is the usual reason "it does not
  remember anything".
- Keys do not expire and there is no self-service revoke. To invalidate one, remove its entry from
  `data/keys.json` on the server (keys are stored hashed, so you delete the hash).
- `POST /auth` and `POST /unlock` are rate-limited to **10 requests per minute per IP**.
- The session that `POST /auth` returns is an **HMAC-signed token** (secret `PONS_SECRET`): it lasts
  **30 minutes**, is not stored in RAM, and therefore survives a service restart.

Everything below uses `<YOUR_KEY>` as the placeholder. Never commit a real key.

### If you paid but the key never arrived (claim)

The console does not lose your money when the response is lost — tab closed, RPC timeout, reload:

1. **Before** waiting for the receipt, the page saves the transaction hash in `localStorage`
   (`pm_pending`).
2. On the next load it posts that same `tx_hash` to `/unlock` with the same session.
3. The server re-checks the receipt and answers `200` with `"rotated": true`. It **revokes the
   previous key for that payment and issues a new one**: one payment is still one connection, and
   you are not charged twice.
4. If the 30-minute session already expired, sign again with the same wallet and post the **same**
   `tx_hash`. Signing is free; the payment is already on chain.

One transaction = one connection. A different wallet claiming your `tx_hash` gets
`409 this payment belongs to another wallet`.

---

## 2. Cursor (one click)

The console's **Cursor — one click** button opens a deeplink of this shape (the console fills in
`name=brain`; that is only the label Cursor shows, so any value works):

```
cursor://anysphere.cursor-deeplink/mcp/install?name=brain&config=<BASE64>
```

`<BASE64>` is the base64 of the JSON config (URL-encode it when you build it yourself):

```json
{"url":"https://noxsecurity.tech/memory/mcp","headers":{"Authorization":"Bearer <YOUR_KEY>"}}
```

Cursor opens, shows the server, and you confirm the install. Then enable it in Cursor's MCP
settings (**Settings → MCP**, or **Tools & Integrations** in newer builds) and ask the agent to use
`remember` / `recall`.

If the button does nothing (no Cursor window opens), the `cursor://` handler is not registered or
the browser blocked the custom protocol:

1. Click the link again and allow the "Open Cursor?" prompt. Chrome/Edge need a second click on
   "Always allow".
2. Copy the link, and paste it into the address bar of a browser tab. Same result, no page JS
   involved.
3. Still nothing? Install manually — it is exactly equivalent.

Manual install (`~/.cursor/mcp.json`, on Windows `%USERPROFILE%\.cursor\mcp.json`):

```json
{
  "mcpServers": {
    "brain": {
      "url": "https://noxsecurity.tech/memory/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_KEY>"
      }
    }
  }
}
```

Restart Cursor (or reload the window). A "connecting" server that never turns green is almost
always a wrong URL path — see section 11.

---

## 3. VS Code (one click)

The console's **VS Code — one click** button opens:

```
vscode:mcp/install?<URL-ENCODED JSON>
```

where the JSON is `{"name":"brain","type":"http","url":"...","headers":{...}}`. VS Code opens the
server details panel; you review and confirm. VS Code Insiders uses the same link with
`vscode-insiders:` instead of `vscode:`.

If the button does nothing:

1. Retry and accept the "Open Visual Studio Code?" prompt.
2. Paste the `vscode:mcp/install?...` link into a browser address bar.
3. Fall back to the Command Palette: **Chat: Open Customizations → MCP Servers → Add Server**, or
   open `.vscode/mcp.json` in the workspace (or the user-level `mcp.json`) and paste:

```json
{
  "servers": {
    "brain": {
      "type": "http",
      "url": "https://noxsecurity.tech/memory/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_KEY>"
      }
    }
  }
}
```

Then run **MCP: List Servers** and start `brain`. Note that VS Code's editor config uses the
`servers` wrapper; GitHub Copilot's portable format uses `mcpServers`. Do not mix them in one file.

---

## 4. Claude Desktop (manual — no one-click)

There is **no install link** for Claude Desktop, and its custom-connector dialog takes a URL plus
OAuth credentials — it will not send a static `Authorization` header, which is what Brain needs.
The reliable route is a local stdio bridge that forwards the header for you.

Edit `claude_desktop_config.json`:

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "brain": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://noxsecurity.tech/memory/mcp",
        "--header",
        "Authorization:${BRAIN_AUTH}"
      ],
      "env": {
        "BRAIN_AUTH": "Bearer <YOUR_KEY>"
      }
    }
  }
}
```

The `--header` value is split on the **first colon only**, which is why the value goes in an
environment variable: older client builds mangle arguments that contain spaces. Quit Claude
completely (tray icon included) and reopen; a hammer/tools icon means the server loaded.

Logs, if it fails:

- Windows: `Get-Content "$env:LOCALAPPDATA\Claude\Logs\mcp.log" -Wait -Tail 30`
- macOS: `tail -n 30 -F ~/Library/Logs/Claude/mcp*.log`

Requires Node 18+ on `PATH`. If you are behind a VPN/proxy, add
`"NODE_EXTRA_CA_CERTS": "C:\\path\\to\\ca.pem"` to `env`.

---

## 5. Claude Code (CLI)

HTTP transport with a header is supported directly — no bridge:

```bash
claude mcp add --transport http brain https://noxsecurity.tech/memory/mcp \
  --header "Authorization: Bearer <YOUR_KEY>"
```

Add `--scope user` to make it available in every project (default is the current project only).

Verify:

```bash
claude mcp list          # brain … ✔ Connected
claude mcp get brain     # shows the URL and the configured headers
```

Inside a session, `/mcp` shows the server and its tools. To remove it:
`claude mcp remove brain`.

JSON equivalent (`claude mcp add-json`, or `.mcp.json` at the project root):

```json
{
  "mcpServers": {
    "brain": {
      "type": "http",
      "url": "https://noxsecurity.tech/memory/mcp",
      "headers": { "Authorization": "Bearer <YOUR_KEY>" }
    }
  }
}
```

The `"type": "http"` field is **required** here: Claude Code reads a `url` with no `type` as a
stdio server and silently skips it.

---

## 6. Codex (CLI)

Codex reads streamable-HTTP servers from `~/.codex/config.toml`. Static header:

```toml
[mcp_servers.brain]
url = "https://noxsecurity.tech/memory/mcp"
http_headers = { Authorization = "Bearer <YOUR_KEY>" }
```

Preferred when you do not want the key in a file — point the header at an environment variable
whose value is used verbatim, `Bearer ` prefix included:

```toml
[mcp_servers.brain]
url = "https://noxsecurity.tech/memory/mcp"
env_http_headers = { Authorization = "BRAIN_AUTH" }
```

```bash
export BRAIN_AUTH="Bearer <YOUR_KEY>"      # PowerShell: $env:BRAIN_AUTH = "Bearer <YOUR_KEY>"
```

Start `codex` and confirm the server appears in the session's MCP list with four tools. (`codex`
validates nothing at write time — a config typo shows up as a server that is simply absent.)

---

## 7. Qwen Code (CLI)

HTTP transport with custom headers is supported:

```bash
qwen mcp add --transport http brain https://noxsecurity.tech/memory/mcp \
  --header "Authorization: Bearer <YOUR_KEY>" --scope user
```

Or edit `~/.qwen/settings.json` directly — note the field is **`httpUrl`**, not `url` (`url` means
the legacy SSE transport):

```json
{
  "mcpServers": {
    "brain": {
      "httpUrl": "https://noxsecurity.tech/memory/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_KEY>"
      },
      "timeout": 30000
    }
  }
}
```

Verify with `qwen mcp list` and `/mcp` inside a session.

---

## 8. DeepSeek

Two different things share the name:

- **DeepSeek's website / app / API**: no MCP client, nothing to configure there. Skip it.
- **DeepSeek Harness (DSH)**: a full MCP client. It connects to Brain over **streamable HTTP**
  with a bearer header — exactly what Brain speaks.

Add this block to your DSH profile config (`~/.dsh/cordis.patch.yml`):

```yaml
- insert:
    - id: brain-mcp
      name: "@deepseek-ai/dsh-mcp-client"
      config:
        serverName: brain
        transport: streamable-http
        url: https://noxsecurity.tech/memory/mcp
        headers:
          Authorization: "Bearer <YOUR_KEY>"
```

Then restart DSH. You should see four tools appear: `remember`, `recall`, `forget`,
`memories_list`. This is the same transport and header shape DSH already uses for other remote
MCP servers, so nothing else is required.

If the tools do not appear, check with the one-shot `curl` from section 7 — if that answers,
the problem is the config, not the server.

Brain does not depend on the model either way: memory follows the wallet key, not the provider.

---

## 9. ChatGPT

Not supported today. ChatGPT has **no install link** for MCP servers, and its developer-mode
connectors authenticate with OAuth (or none) — they cannot send a static `Authorization: Bearer`
header, which is Brain's only auth mechanism. Brain does not implement OAuth, so there is no
configuration that makes ChatGPT talk to it right now. Do not trust a "one-click ChatGPT" button for
this server; none exists.

---

## 10. Any other MCP client

The contract is small and stable:

- **Transport:** streamable HTTP, `POST` to `https://noxsecurity.tech/memory/mcp`.
- **Header:** `Authorization: Bearer <YOUR_KEY>` on every request.
- **JSON-RPC:** `initialize` → `notifications/initialized` → `tools/list` → `tools/call`.
- Responses are `application/json`, or `text/event-stream` when the client sends
  `Accept: text/event-stream` (single event, then the connection closes).
- `initialize` returns `Mcp-Session-Id`. The server accepts requests without it, so a client that
  drops the header still works.

If a client only supports stdio, use the `mcp-remote` bridge from section 4 with the same URL and
header.

The console also has copy-config buttons labelled with other agent names. Those copy the same two
things every time — the URL and the `Authorization` header — and do not imply native support: if a
client has no way to send custom headers, it cannot use Brain regardless of the label.

---

## 11. Diagnosing the five usual failures

Run the checks from any shell. `<YOUR_KEY>` is your key; never paste a real key into a ticket.

### 11.1 "It stays on connecting"

**Cause:** wrong path or wrong scheme. The endpoint must be exactly `/memory/mcp`. A trailing
slash gives 404. `/memory` is a `301` to `/memory/`, and `/memory/` answers `404`: the console HTML
exists **only** at the private slug, so a client pointed at `/memory` follows a redirect into a
404 — not into a page. Also check you are on `https://`, not `http://`.

```bash
curl -i -sS https://noxsecurity.tech/memory/mcp | head -3          # expect: HTTP/1.1 405 + Allow: POST
curl -i -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}' | head -12
```

The second command must return `200` with `"serverInfo":{"name":"brain"}` and an
`mcp-session-id` header. If it does, the server is fine and the problem is in the client config.

### 11.2 "401 unauthorized" / "payment required"

Two different failures with two different shapes. Do not mix them:

| What you sent | HTTP | Body / header |
|---|---|---|
| no `Authorization`, `tools/call` | **200** | `{"error":{"code":-32003,"message":"payment required: connect an agent with 100 $BRAIN"}}` |
| `Authorization: Bearer <unknown key>` | **401** | `www-authenticate: Bearer realm="brain", error="invalid_token"` |

The first is the paywall: no key was ever issued, so the tool call is refused with a JSON-RPC error
but a `200` status — some clients show the server as *connected* and fail on every call. The second
is a key the server does not know: a real `401`, so the client asks for credentials again. A `401`
also comes from `/api/*` (the console meter) and from `/auth` when the signature does not match the
address.

```bash
curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"recall","arguments":{"query":"test"}}}'
# no key   -> HTTP 200 {"error":{"code":-32003,"message":"payment required: connect an agent with 100 $BRAIN"}}

curl -sS -i -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"memories_list","arguments":{"limit":1}}}'
# good key -> HTTP 200 {"result":{"content":[{"type":"text","text":"{\"items\":[...]}"}]}}
# bad key  -> HTTP 401 + www-authenticate: Bearer realm="brain", error="invalid_token"
```

Checklist: the header value is `Bearer ` **plus** the key (one space), the key is 64 hex
characters, no quotes and no `<` `>` left in place. Surrounding whitespace is trimmed by the
server, so a trailing space is harmless — a wrong character is not. Keys do not expire, so a `401`
means the key is unknown to the server: mistyped, or revoked on the server side. Sign in again at
`https://noxsecurity.tech/<console-slug>/`; if the key is gone for good, that is a new payment — the
server stores only the hash and cannot re-send it.

### 11.3 "tool not found" / no tools listed

**Cause:** the client is talking to something else, or it cached an empty/old tool list. A correct
`tools/list` returns exactly four tools, with `inputSchema` for each.

```bash
curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
# expect: remember (requires text), recall (requires query), forget (requires id), memories_list
```

If that returns four tools but the agent sees none: restart the client (tool lists are cached per
session), check that the server entry is enabled in the client's MCP panel, and remember that each
client namespaces tool names differently — `mcp__brain__remember` in Claude Code, `brain.remember`
in others. Calling a name the server does not have returns `-32602 unknown tool: …`.

### 11.4 "It does not remember anything"

**Cause, in order of likelihood:**

1. **Different wallet.** Memory is keyed by the signing address. A new wallet is a new brain.
2. **`recall` is lexical, not semantic.** It scores shared tokens with an IDF weight and stops at
   the top `k`. Ask with words that actually appear in the fact: "TypeScript" finds
   "Prefers TypeScript over JavaScript"; "coding preferences" may not.
3. **The fact was never written.** `remember` needs `text` (3–2000 chars); duplicates return
   `{"duplicate":true}` instead of storing twice.
4. **Different server.** Proof, in one call:

```bash
curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"memories_list","arguments":{"limit":5}}}'
```

If `items` is empty, nothing was ever stored under that key. Store one and read it back:

```bash
curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"remember","arguments":{"text":"Prefers TypeScript over JavaScript","tags":["prefs"],"weight":1.5}}}'

curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"recall","arguments":{"query":"TypeScript","k":5}}}'
```

### 11.5 CORS errors in a browser

**Cause:** the request is not going where the CORS headers are, or it sends a header that is not
allowed. `/mcp` **does** answer CORS — it is the only route that does:

| Header | Value |
|---|---|
| `access-control-allow-origin` | `*` |
| `access-control-allow-methods` | `POST, OPTIONS` |
| `access-control-allow-headers` | `authorization, content-type, mcp-session-id, accept` |
| `access-control-expose-headers` | `mcp-session-id` |
| `access-control-max-age` | `86400` |

`OPTIONS /mcp` (preflight) answers `204` with those five headers. Every normal `POST /mcp` response
carries `access-control-allow-origin: *` and `access-control-expose-headers: mcp-session-id`.
Nothing else on the server sends CORS.

```bash
curl -i -sS -X OPTIONS https://noxsecurity.tech/memory/mcp \
  -H 'Origin: https://example.com' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: authorization,content-type'
# expect: 204 + the five access-control-* headers above
```

If the browser still blocks the call, it is one of these: the request went to `/memory` or
`/memory/` instead of `/memory/mcp` (a `301`/`404` fails the preflight), a custom header was added
that is not in the allow list, or the page runs on `http://` while the endpoint is `https://`.
Server-to-server calls are not subject to CORS at all.

---

## 12. One curl anyone can paste

No wallet, no client, no install — the server identifies itself:

```bash
curl -i -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl-probe","version":"1.0.0"}}}'
```

Expected: `200 OK`, an `mcp-session-id` header, and — because that request accepts SSE — a
`content-type: text/event-stream` body with one event, whose `data:` line is the JSON:

```
event: message
data: {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{"listChanged":false}},"serverInfo":{"name":"brain","version":"0.2.0"},"instructions":"Permanent memory. Use remember to store atomic facts and recall before answering anything about the user."}}
```

Drop the `Accept: text/event-stream` value and the same JSON comes back as a plain
`application/json` body.

And a real round trip with your key (bash / macOS / Linux / Git Bash):

```bash
curl -sS -X POST https://noxsecurity.tech/memory/mcp \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <YOUR_KEY>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"remember","arguments":{"text":"Prefers TypeScript over JavaScript"}}}'
```

PowerShell:

```powershell
$h = @{ Authorization = 'Bearer <YOUR_KEY>'; 'Content-Type' = 'application/json' }
$b = '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"remember","arguments":{"text":"Prefers TypeScript over JavaScript"}}}'
Invoke-RestMethod -Uri 'https://noxsecurity.tech/memory/mcp' -Method Post -Headers $h -Body $b |
  ConvertTo-Json -Depth 6
```

`{"ok":true,"id":"…","duplicate":false}` means the server stored it. Read it back with `recall`.

---

## 13. Limits and honest notes

- **Tools only.** `resources/list` and `prompts/list` return empty arrays; there are no prompts,
  resources, sampling, elicitation or server-initiated messages.
- **Transport.** `POST /mcp` only. `GET /mcp` returns `405`, and `DELETE /mcp` is not implemented,
  so sessions are never terminated server-side. SSE is not a separate stream: a `POST` whose
  `Accept` includes `text/event-stream` gets one `event: message` and the connection closes.
- **Two different "sessions".** The `Mcp-Session-Id` that `initialize` returns is issued, not
  enforced: a fresh value per call, never validated, so stateless clients work — but two clients
  cannot be isolated by it. The console session from `POST /auth` is the other one: an HMAC-signed
  token, valid 30 minutes, used only on `/unlock`.
- **Auth is a static Bearer key.** No OAuth, no scopes, no per-tool permissions, no revoke
  endpoint. Keys do not expire: one payment, one connection, for as long as the key exists.
  Losing the key means paying again for a new connection.
- **Limits per wallet:** 50 000 facts; 2 000 characters per fact; `k` capped at 20;
  `memories_list` returns at most 200 items; request bodies above 512 KB are rejected with `413`.
  Per IP: 240 requests/minute on `/mcp`, 10 on `/auth`, 10 on `/unlock`, 60 on `/config`,
  120 on `/api`.
- **Recall is keyword scoring**, not embeddings. Wording matters.
- Keys live on the server as SHA-256 hashes; the plaintext key exists only in your client config.

---

## 14. Quick reference

| Client | One click | Config | Key field |
|---|---|---|---|
| Cursor | yes (`cursor://…`) | `~/.cursor/mcp.json` → `mcpServers` | `url` + `headers` |
| VS Code | yes (`vscode:mcp/install?…`) | `.vscode/mcp.json` → `servers` | `type` + `url` + `headers` |
| Claude Desktop | no | `claude_desktop_config.json` + `mcp-remote` | `args` + `env` |
| Claude Code | no | `claude mcp add --transport http … --header …` | `--header` |
| Codex | no | `~/.codex/config.toml` → `[mcp_servers.brain]` | `http_headers` / `env_http_headers` |
| Qwen Code | no | `~/.qwen/settings.json` → `mcpServers` | `httpUrl` + `headers` |
| DeepSeek Harness | no | `~/.dsh/cordis.patch.yml` → `streamable-http` | `headers.Authorization` |
| ChatGPT | no | not supported (OAuth only) | — |

DeepSeek's website, app and API are not MCP clients; **DeepSeek Harness** is, and section 8 has the
exact block.
