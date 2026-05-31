#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { arnfa, skyVerdict } from "./arnfa.js";

/**
 * Arnfa MCP — lets any AI agent read the Thai sky and plan a weather-fit day.
 * Reads Arnfa's open API (no key). Set ARNFA_BASE to point at a custom deployment.
 */
const server = new McpServer({ name: "arnfa", version: "0.1.0" });

server.tool(
  "arnfa_list_areas",
  "List/search Arnfa's plannable areas across Thailand (Bangkok neighbourhoods & districts, all 76 province cities, tourist spots) with real POI counts. Use to find a valid `area` key.",
  { query: z.string().optional().describe("Thai or English name fragment, e.g. 'chiang' or 'ภูเก็ต'"), tier: z.enum(["neighborhood", "district", "province", "spot"]).optional() },
  async ({ query, tier }) => {
    const d = await arnfa.listAreas(query, tier);
    const lines = d.areas.slice(0, 40).map((a: any) => `${a.key} — ${a.th} / ${a.en} (${a.tier}, ${a.count} places)`);
    return { content: [{ type: "text", text: `${d.total} areas (of ${d.poiTotal} real places nationwide):\n${lines.join("\n")}${d.areas.length > 40 ? `\n… +${d.areas.length - 40} more` : ""}` }] };
  },
);

server.tool(
  "arnfa_plan_day",
  "Plan a weather-fit day in an area: the engine reranks real places by the forecast at each arrival time and returns an ordered itinerary. Real forecast only — never fabricated.",
  { area: z.string().describe("area key from arnfa_list_areas, e.g. 'chiang-mai'"), budget: z.enum(["150", "240", "420"]).optional().describe("minutes: 150=quick, 240=half day, 420=full day"), day: z.number().int().min(0).max(6).optional().describe("0=today … 6 days ahead") },
  async ({ area, budget, day }) => {
    const p = await arnfa.planDay(area, budget ? parseInt(budget, 10) : 240, day ?? 0);
    const head = `Plan for ${p.area.th} / ${p.area.en} · day +${p.day} · ${p.budgetMin} min · sky from ${p.providerUsed}`;
    const stops = p.stops.map((s: any, i: number) => `${i + 1}. ${s.name} (${s.category}) — arrive ${s.arrival}, ${s.sky} ${s.tempC}° ${s.rainProb}% rain · ${s.reason}`);
    return { content: [{ type: "text", text: stops.length ? `${head}\n${stops.join("\n")}` : `${head}\n(no stops fit — try more time or another area)` }] };
  },
);

server.tool(
  "arnfa_sky_now",
  "Current sky + a go-out verdict for an area (real forecast at its centre).",
  { area: z.string().describe("area key, e.g. 'phuket'") },
  async ({ area }) => {
    const areas = await arnfa.listAreas(area);
    const a = areas.areas[0];
    if (!a) return { content: [{ type: "text", text: `No area matched "${area}". Try arnfa_list_areas.` }] };
    const f = (await arnfa.forecast(a.lat, a.lng, 3)).hours?.[0];
    if (!f) return { content: [{ type: "text", text: `Couldn't read the sky for ${a.th} right now.` }] };
    const v = skyVerdict(f);
    return { content: [{ type: "text", text: `${a.th} / ${a.en} now: ${v.th} (${v.sky}), ${Math.round(f.tempC)}°, ${Math.round(f.rainProb * 100)}% rain. ${v.goOut ? "Good to be out 👍" : "Lean indoor 🏠"}` }] };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("arnfa-mcp running on stdio · base:", arnfa.base);
