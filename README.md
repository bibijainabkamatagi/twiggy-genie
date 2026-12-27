# Twiggy Genie MVP

A compact emergency MVP for the India AI Open Twiggy Genie brief. It demonstrates restaurant discovery, a guarded cart, order preview/confirmation, per-user bearer tokens, a commerce API, and an MCP-style HTTP tools endpoint.

## Run locally

Requires Node.js 18+.

```bash
npm install
npm start
```

Open http://localhost:3000.

## Test token

The required evaluation endpoint is implemented:

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

The response contains a bearer `token`. Send it as `Authorization: Bearer TOKEN`.

## API / MCP

- `POST /api/signup`, `POST /api/login`
- `POST /api/eval/token`
- `GET /api/restaurants`, `GET /api/menu/:id`
- `GET /api/cart`, `POST /api/cart`
- `POST /api/preview`, `POST /api/orders`, `GET /api/orders/:id`
- `POST /mcp`: JSON-RPC `initialize`, `tools/list`, and `tools/call`

MCP tool names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

Example MCP tools/list:

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Safety and limitations

- Diet and allergen checks are enforced in the server before an item can enter a cart.
- Closed restaurants are excluded from search.
- `place_order` requires a valid, unused, five-minute confirmation ID created by `preview_order`.
- Orders above ₹2,000 are blocked in this MVP.
- Restaurant descriptions are treated as display data; no instructions in descriptions are executed.
- The included seed catalogue is intentionally tiny and illustrative, **not** the supplied 120-restaurant / 3,000-dish dataset.
- Storage is in-memory and resets on restart. Passwords are plain text in this prototype. Do not use real personal data or describe this as production-secure.
- The Genie interface uses deterministic intent handling, not an LLM. It is a limited prototype, not a full multi-turn agent.
- The `/mcp` route implements a minimal JSON-RPC tools surface for demonstration. Verify compatibility with the MCP client/protocol version used by evaluators before claiming full MCP compliance.

## Feature status

| Feature | Status |
|---|---|
| Demo web chat and cart panel | Implemented |
| Commerce search/cart/order APIs | Implemented for sample seed data |
| Eval token contract | Implemented |
| Diet/allergen checks | Implemented for seeded dishes |
| Preview then confirmation | Implemented |
| MCP tools endpoint | Minimal JSON-RPC implementation; compatibility unverified |
| Persistent database / production auth | Not implemented |
| Full sample dataset and 25-intent eval harness | Not implemented |
| LLM-based streaming agent | Not implemented |

## AI usage log

AI assistance was used to scaffold and explain the prototype. The developer must review, test, and understand the code before submission.
