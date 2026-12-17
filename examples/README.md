# NEURON examples

Copy-ready examples for the live NEURON API at [brain.archi](https://brain.archi). Full reference: [brain.archi/docs](https://brain.archi/docs).

Access requires holding at least **0.1% of BRAIN supply** in the wallet that owns the API key. Never commit a real key; read it from an environment variable.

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

Asynchronous: create a job, poll until it completes, then download the MP4. Limit: **5 videos per wallet per day**, shared between the web UI and the API, one job at a time.

```bash
# 1. Create the job
curl -X POST https://brain.archi/v1/videos \
  -H "Authorization: Bearer $NEURON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "A paper plane flying over a neon city at dusk"}'

# 2. Poll the id returned above
curl https://brain.archi/v1/videos/<VIDEO_ID> \
  -H "Authorization: Bearer $NEURON_API_KEY"

# 3. Download the finished MP4
curl https://brain.archi/v1/videos/<VIDEO_ID>/content \
  -H "Authorization: Bearer $NEURON_API_KEY" -o neuron.mp4
```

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


## Chrome extension

Install the official extension from the [Chrome Web Store](https://chromewebstore.google.com/detail/brain-%E2%80%94-neuron/hgmjnpomhbagjfojoejdippeglhgelgh) and use a **separate API key** for it, so it can be revoked on its own. Page access is off by default, and actions on a page require approval.
