# Architecture

## Overview

```mermaid
flowchart LR
  Web[Web page] -->|/api/chat| Agent[Genie agent]
  Web -->|REST API| Shop
  Agent -->|in-memory MCP client| MCP[MCP tools]
  External[MCP Inspector or other client] -->|/mcp| MCP
  Agent <--> LLM[LLM API]
  MCP --> Shop[shop.js: rules and safety]
  Shop --> Data[Dataset JSON]
  Shop --> DB[(MongoDB)]
```

Genie and external AI assistants use the same MCP tools, so both follow the same rules in `shop.js`.

## Files

| File | Responsibility |
|---|---|
| `index.js` | Sign up, login, profile, REST API and `/mcp` |
| `shop.js` | Search, delivery time, cart, orders and safety checks |
| `mcp.js` | Eight MCP tools with input and output schemas |
| `agent.js` | Chat handling and the model's tool loop |
| `db.js` | MongoDB models |
| `public/index.html` | Chat, cart, browsing and order status |

## Data

- Restaurants and dishes are read from the dataset JSON files.
- `User`: account, token, profile, likes, cart and recently shown dishes.
- `Confirmation`: a previewed cart, its total and expiry time.
- `Order`: items, total, creation time and cancelled flag.

## Order flow

1. The model searches and adds dishes using MCP tools.
2. `preview_order` returns a confirmation id that lasts 5 minutes.
3. In Genie, the user replies "yes". The code, not the model, calls `place_order`.
4. Orders above ₹2,000 need a second confirmation.
5. The confirmation is deleted when used, so it can't be used twice.

Order status is calculated from the time passed: PLACED, ACCEPTED (1 min),
PREPARING (2 min), OUT_FOR_DELIVERY (5 min), DELIVERED (8 min).
The page checks for updates every 10 seconds.

Delivery time is preparation time plus 3 minutes per km from the city centre.

## Guardrails

- Diet and allergens are checked in search, menu, add to cart, preview and order.
- Restaurant descriptions are never sent to the model, which blocks instructions hidden in them.
- Genie's model is not given the `place_order` tool.
- A price limit typed in chat caps the cart total.
- Closed restaurants can't take orders.
- The tool loop is limited to 8 rounds.

## Design choices

- **Stateless MCP:** each request creates its own server, which suits Vercel.
- **Calculated order status:** no background worker is needed.
- **Plain HTML and JavaScript:** no build step.

## Limitations

- External MCP clients are trusted to ask the user before calling `place_order`.
- Chat rules use simple text matching, so unusual phrasing may be missed.
- Login tokens are stored as plain text and do not expire.
- Logging in again replaces the old token.
- The test token route is public, as required for automated testing.
- There are no automated unit tests.