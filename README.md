# arnfa-mcp

MCP server for **[Arnfa](https://arnfa.vercel.app)** — weather-aware trip planning across Thailand. Lets any AI agent read the Thai sky and plan a weather-fit day in 150+ areas (Bangkok neighbourhoods & districts, all 76 province cities, tourist hotspots).

Reads Arnfa's open API — **no key, no fabrication** (real forecast or an honest error).

## Tools
- `arnfa_list_areas(query?, tier?)` — find a valid area key (search by Thai/English name).
- `arnfa_plan_day(area, budget?, day?)` — an ordered, weather-fit itinerary; `day` 0–6 plans ahead.
- `arnfa_sky_now(area)` — current sky + a go-out verdict.

## Run
```bash
npm install && npm run build
node dist/index.js          # stdio MCP server
ARNFA_BASE=http://localhost:3248 npm run smoke   # quick check against a deployment
```

Wire into a client (e.g. Claude Code `.mcp.json`):
```json
{ "mcpServers": { "arnfa": { "command": "node", "args": ["/abs/path/arnfa-mcp/dist/index.js"] } } }
```

`ARNFA_BASE` (default `https://arnfa.vercel.app`) points the tools at any Arnfa deployment.

MIT.
