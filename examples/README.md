# NEURON examples

Copy-ready examples for the live NEURON API at [brain.archi](https://brain.archi). Full reference: [brain.archi/docs](https://brain.archi/docs).

Access requires holding at least **0.1% of BRAIN supply** in the wallet that owns the API key. Create and manage keys at [brain.archi](https://brain.archi). Never commit a real key; read it from an environment variable.

```bash
export NEURON_API_KEY="brain_..."
```

## Chat completions

OpenAI-compatible endpoint. `model` is always `neuron`.

```bash
curl https://brain.archi/v1/chat/completions \
  -H "Authorization: Bearer $NEURON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "neuron",
    "messages": [
      {"role": "system", "content": "You are a concise assistant."},
      {"role": "user", "content": "Summarize persistent memory in one line."}
    ]
  }'
```

Memory is keyed to the wallet behind the key, so the same wallet keeps context across chats, devices, and compatible agents.

## Video generation

Asynchronous: create a job, then poll until `status` is `done` or `failed`. Limit: **5 videos per wallet per day**, shared between the web UI and the API, one job at a time.

```bash
# 1. Create the job
curl -X POST https://brain.archi/v1/video/generations \
  -H "Authorization: Bearer $NEURON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "A paper plane flying over a neon city at dusk"}'

# 2. Poll the job id returned above
curl https://brain.archi/v1/video/generations/JOB_ID \
  -H "Authorization: Bearer $NEURON_API_KEY"
```

A `done` job returns the finished video URL.

## MCP

NEURON memory is available over MCP at `https://brain.archi/mcp` (streamable HTTP), authenticated with the same API key:

```json
{
  "mcpServers": {
    "neuron-memory": {
      "url": "https://brain.archi/mcp",
      "headers": {
        "Authorization": "Bearer ${NEURON_API_KEY}"
      }
    }
  }
}
```

Tools: `memory_search`, `memory_add`, `memory_list`, `memory_delete`.

## Agents and the Chrome extension

- **Development agents:** install NEURON into compatible agents with `curl -fsSL https://brain.archi/install-neuron.sh | bash` (macOS/Linux) or `irm https://brain.archi/install-neuron.ps1 | iex` (Windows). The installer writes the base URL, model, and key into each agent's own config.
- **Chrome extension:** install from the [Chrome Web Store](https://chromewebstore.google.com/detail/brain-memory/fodhmjppfnhhjhfmphfgodddibfpfhlp) and use a **separate API key** for it, so it can be revoked on its own. Page access is off by default and actions on a page require approval.
