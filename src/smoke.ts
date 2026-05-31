// Smoke test the Arnfa API client (no MCP transport). Point ARNFA_BASE at a live
// or local deployment. Usage: ARNFA_BASE=http://localhost:3248 node dist/smoke.js
import { arnfa, skyVerdict } from "./arnfa.js";

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) { pass++; console.log("✓", m); } else { fail++; console.error("✗", m); } };

const areas = await arnfa.listAreas("chiang");
ok(areas.total > 0 && areas.poiTotal > 1000, `list_areas: ${areas.total} match, ${areas.poiTotal} POIs`);

const cm = await arnfa.planDay("chiang-mai", 240, 0);
ok(cm.area?.key === "chiang-mai" && Array.isArray(cm.stops), `plan_day chiang-mai: ${cm.stops?.length} stops via ${cm.providerUsed}`);

const future = await arnfa.planDay("phuket", 420, 3);
ok(future.day === 3 && Array.isArray(future.stops), `plan_day future (day+3) phuket: ${future.stops?.length} stops`);

const f = (await arnfa.forecast(18.79, 98.99, 3)).hours?.[0];
ok(!!f, "forecast returns hours");
if (f) { const v = skyVerdict(f); ok(typeof v.goOut === "boolean", `sky verdict: ${v.sky} goOut=${v.goOut}`); }

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
