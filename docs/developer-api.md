# Nova Developer API

Nova exposes an OpenAI-compatible API for applications and developer tools.

## Base URL
`https://YOUR_NOVA_DOMAIN/api/v1`

## 1. Create an API key
1. Sign in to Nova.
2. Open Developer Platform → API Keys.
3. Create a named key and copy it immediately. The full secret is shown only once.
4. Store it in your server environment as `NOVA_API_KEY`. Never put it in browser JavaScript or a public repository.

## 2. List available models
```bash
curl https://YOUR_NOVA_DOMAIN/api/v1/models \
  -H "Authorization: Bearer $NOVA_API_KEY"
```

## 3. Create a chat completion
```bash
curl https://YOUR_NOVA_DOMAIN/api/v1/chat/completions \
  -H "Authorization: Bearer $NOVA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gemini-2-5-flash",
    "messages": [
      {"role": "user", "content": "Hello Nova"}
    ]
  }'
```

The API returns an OpenAI Chat Completions-compatible response. Supported provider adapters are Gemini, OpenAI and Anthropic. A model is callable only after an administrator has configured an active provider credential and enabled that model in the Nova catalogue.

## Key safety
- Nova stores only a SHA-256 hash of customer API keys.
- The full key is returned once at creation.
- Keys can be revoked from the Developer Platform.
- Requests require HTTPS and a Bearer API key.
- Keep provider credentials server-side.
- Usage events record model, provider, token counts, latency and status.

## Current limitations
This is the initial API foundation, not a complete commercial billing platform. Usage is metered for visibility, but prepaid credits, invoices, automatic payments, per-plan quotas, streaming responses and formal SLA guarantees are not yet implemented. Do not promise customers billing or availability guarantees until those systems are completed and tested.
