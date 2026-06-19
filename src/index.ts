#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { arnfa, skyVerdict } from "./arnfa.js";

/**
 * Arnfa MCP — lets any AI agent read the Thai sky and plan a weather-fit day.
 * Reads Arnfa's open API (no key). Set ARNFA_BASE to point at a custom deployment.
 */
const server = new McpServer({ name: "arnfa", version: "0.2.0" });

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

server.tool(
  "arnfa_where",
  "Rank WHERE the sky is clearest across Thailand for a chosen day — the 'ไปไหนดี / where should I go' view. One bulk real forecast, never fabricated.",
  { day: z.number().int().min(0).max(6).optional().describe("0=today … 6 days ahead") },
  async ({ day }) => {
    const d = await arnfa.where(day ?? 0);
    const top = (d.areas ?? []).slice(0, 12).map((a: any, i: number) => `${i + 1}. ${a.th} / ${a.en} (${a.zone}) — ${a.tempC}°, ${a.rainProb}% rain [${a.verdict}]`);
    return { content: [{ type: "text", text: top.length ? `Clearest skies ${d.date} (day +${d.day}):\n${top.join("\n")}` : "No ranking available right now." }] };
  },
);

server.tool(
  "arnfa_cooling_centers",
  "Nearest OFFICIAL Bangkok cooling centers (ห้องหลบร้อน) to a point — for dangerous heat or PM2.5. Real กทม. open data.",
  { lat: z.number(), lng: z.number(), n: z.number().int().min(1).max(8).optional().describe("how many (default 3)") },
  async ({ lat, lng, n }) => {
    const d = await arnfa.cooling(lat, lng, n ?? 3);
    const list = (d.centers ?? []).map((c: any, i: number) => `${i + 1}. ${c.name} (${c.district}) — ${c.km < 1 ? Math.round(c.km * 1000) + "m" : c.km.toFixed(1) + "km"}${c.time ? " · " + c.time : ""}`);
    return { content: [{ type: "text", text: list.length ? `Nearest official cooling centers (source: ${d.source}):\n${list.join("\n")}` : "No cooling centers found nearby." }] };
  },
);

server.tool(
  "arnfa_ask",
  "Ask Arnfa AI in natural Thai or English — it reads the REAL sky and returns a weather-fit plan (the same grounded engine, narrated). For a follow-up that refines the last plan, pass back the `intent` from the previous reply as `prior`.",
  { message: z.string().describe("e.g. 'อยากไปคาเฟ่ชิลๆ พรุ่งนี้ เลี่ยงฝน'"), prior: z.any().optional().describe("the intent object from a previous arnfa_ask reply, to refine (change day, area, vibe…)") },
  async ({ message, prior }) => {
    const d = await arnfa.ask(message, prior);
    if (!d.available) return { content: [{ type: "text", text: "Arnfa AI isn't configured on this deployment (no model key) — use arnfa_plan_day instead." }] };
    const stops = (d.plan?.stops ?? []).map((s: any, i: number) => `${i + 1}. ${s.name} — ~${s.arrival}, ${s.sky} ${s.tempC}° ${s.rainProb}% rain`);
    return { content: [{ type: "text", text: `${d.answer}\n\n${d.plan?.areaTh} · ${d.plan?.dayLabel}:\n${stops.join("\n")}\n\n[intent for follow-up: ${JSON.stringify(d.intent)}]` }] };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("arnfa-mcp running on stdio · base:", arnfa.base);
