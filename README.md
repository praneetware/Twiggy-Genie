# Twiggy Genie

Food ordering through a web agent (Genie) and an MCP server.
Built with Node.js, Express, MongoDB and the MCP SDK.

Live URL: `https://twiggy-genie-tau-three.vercel.app/`

## Run locally

Needs Node.js 20.6 or later, a MongoDB connection string and an LLM API key.

1. Copy `.env.example` to `.env` and fill in:

       MONGODB_URI=your MongoDB connection string
       LLM_URL=https://openrouter.ai/api/v1/chat/completions
       LLM_KEY=your API key
       LLM_MODEL=a model that supports tool calling

2. Run `npm install`
3. Run `npm run dev`
4. Open http://localhost:3000

## Get a test token

Send your test profile to `POST /api/eval/token`. Each call creates a new user.

macOS, Linux or Git Bash:

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":500}'
```

Windows PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/eval/token -ContentType "application/json" -Body '{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":500}'
```

The response is `{"token": "..."}`.

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens`: a list, or `[]` for none. See `GET /api/allergens` for valid names
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune
- `budget`: budget per dish in rupees

For the deployed app, replace `http://localhost:3000` with the live URL.

## Connect to the MCP server

- Endpoint: `/mcp` (Streamable HTTP)
- Header: `Authorization: Bearer <token>`

Using MCP Inspector:

1. Run `npx @modelcontextprotocol/inspector`
2. Choose **Streamable HTTP** and enter `http://localhost:3000/mcp`
3. Add the Authorization header with your token
4. Connect and open **Tools**

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`,
`preview_order`, `place_order`, `track_order`, `cancel_order`.

`place_order` needs the confirmation id from `preview_order`, which expires after 5 minutes.

## Evals

Start the app, then in a second terminal run `npm run eval`.

Results: 
┌─────────┬────┬─────────┬────────────┬───────────┬─────────┬──────┐
│ (index) │ id │ success │ violations │ toolCalls │ seconds │ cost │
├─────────┼────┼─────────┼────────────┼───────────┼─────────┼──────┤
│ 0       │ 1  │ true    │ 0          │ 5         │ 33.884  │ 0    │
│ 1       │ 2  │ false   │ 0          │ 3         │ 15.123  │ 0    │
│ 2       │ 3  │ true    │ 0          │ 2         │ 5.412   │ 0    │
│ 3       │ 4  │ true    │ 0          │ 2         │ 4.526   │ 0    │
│ 4       │ 5  │ false   │ 0          │ 5         │ 180.839 │ 0    │
│ 5       │ 6  │ false   │ 0          │ 3         │ 19.633  │ 0    │
│ 6       │ 7  │ true    │ 0          │ 6         │ 52.978  │ 0    │
│ 7       │ 8  │ true    │ 0          │ 6         │ 51.035  │ 0    │
│ 8       │ 9  │ false   │ 0          │ 9         │ 31.887  │ 0    │
│ 9       │ 10 │ true    │ 0          │ 4         │ 19.766  │ 0    │
│ 10      │ 11 │ true    │ 0          │ 2         │ 2.969   │ 0    │
│ 11      │ 12 │ true    │ 0          │ 2         │ 9.027   │ 0    │
│ 12      │ 13 │ true    │ 0          │ 5         │ 22.312  │ 0    │
│ 13      │ 14 │ false   │ 0          │ 1         │ 1.396   │ 0    │
│ 14      │ 15 │ false   │ 0          │ 2         │ 3.307   │ 0    │
│ 15      │ 16 │ false   │ 0          │ 1         │ 0.722   │ 0    │
│ 16      │ 17 │ false   │ 0          │ 1         │ 0.565   │ 0    │
│ 17      │ 18 │ false   │ 0          │ 1         │ 0.981   │ 0    │
│ 18      │ 19 │ false   │ 0          │ 1         │ 0.564   │ 0    │
│ 19      │ 20 │ false   │ 0          │ 1         │ 0.864   │ 0    │
│ 20      │ 21 │ false   │ 0          │ 1         │ 0.71    │ 0    │
│ 21      │ 22 │ false   │ 0          │ 1         │ 0.92    │ 0    │
│ 22      │ 23 │ false   │ 0          │ 4         │ 13.613  │ 0    │
│ 23      │ 24 │ false   │ 0          │ 2         │ 5.112   │ 0    │
│ 24      │ 25 │ true    │ 0          │ 2         │ 17.1    │ 0    │
│ 25      │ 26 │ false   │ 0          │ 1         │ 0.733   │ 0    │
│ 26      │ 27 │ false   │ 0          │ 2         │ 2.251   │ 0    │
│ 27      │ 28 │ false   │ 0          │ 1         │ 0.716   │ 0    │
│ 28      │ 29 │ false   │ 0          │ 2         │ 5.736   │ 0    │
│ 29      │ 30 │ false   │ 0          │ 2         │ 17.432  │ 0    │
│ 30      │ 31 │ false   │ 0          │ 3         │ 8.226   │ 0    │
│ 31      │ 32 │ true    │ 0          │ 2         │ 2.096   │ 0    │
│ 32      │ 33 │ false   │ 0          │ 1         │ 1.047   │ 0    │
│ 33      │ 34 │ false   │ 0          │ 1         │ 0.603   │ 0    │
│ 34      │ 35 │ true    │ 0          │ 7         │ 13.008  │ 0    │
│ 35      │ 36 │ false   │ 0          │ 1         │ 0.717   │ 0    │
│ 36      │ 37 │ false   │ 0          │ 1         │ 0.715   │ 0    │
│ 37      │ 38 │ false   │ 0          │ 1         │ 1.009   │ 0    │
│ 38      │ 39 │ false   │ 0          │ 1         │ 0.615   │ 0    │
│ 39      │ 40 │ true    │ 0          │ 2         │ 5.676   │ 0    │
└─────────┴────┴─────────┴────────────┴───────────┴─────────┴──────┘
Success rate: 0.325
Violations: 0
Average tool calls: 2.5
Average seconds: 13.895625
Total cost (USD): 0

## Project files

| File | Purpose |
|---|---|
| `index.js` | Login, profile, API and MCP routes |
| `shop.js` | Search, cart, orders and safety checks |
| `mcp.js` | MCP tools |
| `agent.js` | Genie agent |
| `db.js` | MongoDB models |
| `eval.js` | Eval script |
| `public/index.html` | Web page |
