# Architecture

```text
Browser (public/)
   | REST + bearer token
   v
Express server (server.js)
   |-- Auth + per-user in-memory profile/token maps
   |-- Commerce API (restaurant search, menus, cart, orders)
   |-- Guardrails (diet, allergens, budget, confirmation)
   |-- MCP-style JSON-RPC endpoint (/mcp)
   v
In-memory sample catalogue and order store
```

## Data model

- User: `id`, `email`, `password`, `profile {diet, allergens, city, budget, address}`
- Restaurant: `id`, `name`, `city`, `cuisine`, `rating`, `open`
- Dish: `id`, `restaurantId`, `name`, `price`, `veg`, `jain`, `spice`, `allergens`, `prep`
- Cart: keyed by `userId`, contains `{dishId, quantity}`
- Order: `id`, `userId`, `status`, `items`, `total`, `createdAt`
- Confirmation: `confirmation_id`, `userId`, `total`, `expires`, `used`

## Trade-offs

This time-boxed prototype uses Express and in-memory maps to keep setup minimal. It has no persistent database, production password hashing, rate limiting, or external LLM. The browser chat is deterministic. The server-side checks are authoritative for seeded dishes. A production version should use PostgreSQL, hashed passwords, signed sessions, the full supplied dataset, the official MCP SDK with Streamable HTTP transport, a tool-calling model, streaming traces, and a reproducible evaluation harness.
