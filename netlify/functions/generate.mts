import Anthropic from "@anthropic-ai/sdk";
import type { Context } from "@netlify/functions";

const OWNERS = ["Agent can do", "You must do", "Provider does"];
const LEVELS = ["Instant", "Hours", "Days", "Weeks+"];
const COMMUNITY = ["reddit.com", "stackoverflow.com", "stackexchange.com", "medium.com", "quora.com", "dev.to", "news.ycombinator.com"];
const hits = new Map<string, number[]>();
const LIMIT = 5, WINDOW = 10 * 60_000;

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const esc = (v: any): any =>
  typeof v === "string" ? v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!))
  : Array.isArray(v) ? v.map(esc) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, esc(x)])) : v;

function validate(app: string): string | null {
  if (app.length < 2 || app.length > 200) return "Enter an app name or URL (2–200 characters)";
  if (/^[a-z][a-z0-9+.-]*:/i.test(app)) {
    let u: URL; try { u = new URL(app); } catch { return "Invalid URL"; }
    if (!/^https?:$/.test(u.protocol)) return "Only http(s) URLs are accepted";
    const h = u.hostname;
    if (!h.includes(".") || /^(localhost|.*\.local|.*\.internal)$/i.test(h) || /^[\d.]+$/.test(h) || h.includes(":")) return "Enter a public website, not a local or IP address";
  }
  return null;
}

const SYSTEM = `You research how a developer registers an OAuth app with a provider and gets it approved.
Use web search on the provider's OFFICIAL developer documentation. Rules:
- Mark a claim "D" ONLY if an official page you retrieved supports it, and give that exact URL. Otherwise "U" with url "".
- Never invent URLs, scopes, approval requirements or timelines. If a timeline is not stated in a source, write "not documented".
- Never use "T": nothing has been tested.
- "time" must separate hands-on developer time from provider waiting time.
- Each step owner is exactly one of "Agent can do", "You must do", "Provider does". Agents read docs and draft text; they cannot log in, verify a business, record videos or answer provider email.
- "unver" lists what you could not confirm.
Return ONLY JSON, no prose or fences:
{"name":str,"level":"Instant|Hours|Days|Weeks+","gate":str,"why":str,"time":str,"effort":str,
"steps":[[owner,text,"D|U",url]],"nuances":[[text,"D|U",url]],"blockers":[[symptom,cause,fix,contact]],
"unver":[str],"docs":[url],"portal":url,"redirect_uri_rules":str,"scopes":[str]}`;

export default async (req: Request, ctx: Context) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY is not set. Add it in Netlify → Site configuration → Environment variables." }, 503);

  const ip = ctx.ip ?? "unknown", now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return json({ error: "Rate limit reached. Try again in a few minutes." }, 429);
  hits.set(ip, [...recent, now]);

  let app = "";
  try { app = String((await req.json()).app ?? "").trim(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  const bad = validate(app);
  if (bad) return json({ error: bad }, 400);

  try {
    const client = new Anthropic({ maxRetries: 0 });
    const res = await client.messages.create(
      {
        model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
        max_tokens: 6000, system: SYSTEM,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 8 }],
        messages: [{ role: "user", content: `Research OAuth app setup and approval for: ${app}` }],
      },
      { timeout: 120_000 },
    );

    const seen = new Set<string>(); const activity: string[] = [];
    for (const b of res.content as any[]) {
      if (b.type === "server_tool_use") activity.push(`Searched: ${b.input?.query ?? ""}`);
      if (b.type === "web_search_tool_result" && Array.isArray(b.content))
        for (const r of b.content) if (r.url) { seen.add(r.url); activity.push(`Retrieved: ${r.title ?? r.url}`); }
    }
    const text = (res.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
    const raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

    const ok = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && seen.has(u) && !COMMUNITY.some((c) => x.hostname.endsWith(c)); } catch { return false; } };
    const lvl = (l: string, u: string) => (l === "D" && ok(u) ? "D" : "U");
    const src = (l: string, u: string) => (lvl(l, u) === "D" ? u : "");
    const slug = String(raw.name ?? app).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "guide";

    return json(esc({
      id: slug, mode: "live", researched: new Date().toISOString().slice(0, 10), name: raw.name ?? app,
      level: LEVELS.includes(raw.level) ? raw.level : "Days", gate: raw.gate, why: raw.why, time: raw.time, effort: raw.effort,
      steps: (raw.steps ?? []).map(([o, t, l, u]: string[]) => [OWNERS.includes(o) ? o : "You must do", t, lvl(l, u), src(l, u)]),
      nuances: (raw.nuances ?? []).map(([t, l, u]: string[]) => [t, lvl(l, u), src(l, u)]),
      blockers: raw.blockers ?? [], unver: raw.unver ?? [],
      docs: (raw.docs ?? []).filter(ok), portal: ok(raw.portal) ? raw.portal : "",
      redirect_uri_rules: raw.redirect_uri_rules, scopes: raw.scopes ?? [], activity,
    }));
  } catch (e: any) {
    return json({ error: "Generation failed", detail: String(e?.message ?? e).slice(0, 300) }, 502);
  }
};
