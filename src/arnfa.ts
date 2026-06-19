// Thin client over Arnfa's public API. No key needed; data is open.
const BASE = (process.env.ARNFA_BASE || "https://arnfa.vercel.app").replace(/\/$/, "");

async function get(path: string): Promise<any> {
  const r = await fetch(`${BASE}${path}`, { headers: { "User-Agent": "arnfa-mcp/0.2" } });
  if (!r.ok) throw new Error(`Arnfa ${path} → HTTP ${r.status}`);
  return r.json();
}

async function post(path: string, body: any): Promise<any> {
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "arnfa-mcp/0.2" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Arnfa ${path} → HTTP ${r.status}`);
  return r.json();
}

export const arnfa = {
  base: BASE,
  listAreas: (q?: string, tier?: string) =>
    get(`/api/areas?${new URLSearchParams({ ...(q ? { q } : {}), ...(tier ? { tier } : {}) })}`),
  planDay: (area: string, budget = 240, day = 0) =>
    get(`/api/plan?area=${encodeURIComponent(area)}&budget=${budget}&day=${day}`),
  forecast: (lat: number, lng: number, hours = 6) =>
    get(`/api/forecast?lat=${lat}&lng=${lng}&hours=${hours}`),
  air: (lat: number, lng: number) => get(`/api/air?lat=${lat}&lng=${lng}`),
  where: (day = 0) => get(`/api/where?day=${day}`),
  cooling: (lat: number, lng: number, n = 3) => get(`/api/cooling?lat=${lat}&lng=${lng}&n=${n}`),
  ask: (message: string, prior?: any) => post(`/api/ask`, { message, ...(prior ? { prior } : {}) }),
};

const SKY_TH: Record<string, string> = { clear: "ฟ้าเปิด", partly: "โปร่ง", cloudy: "ครึ้ม", rain: "ฝนพรำ", storm: "ฝนหนัก", night: "กลางคืน" };

export function skyVerdict(f: any): { sky: string; th: string; goOut: boolean } {
  const rainy = f.rainProb > 0.4;
  const hot = f.heatIndex > 0.7;
  const sky = f.rainProb > 0.5 && f.rainIntensity > 0.6 ? "storm" : f.rainProb > 0.35 ? "rain" : f.cloudCover > 0.7 ? "cloudy" : f.cloudCover > 0.35 ? "partly" : "clear";
  return { sky, th: SKY_TH[sky] ?? sky, goOut: !rainy && !hot };
}
