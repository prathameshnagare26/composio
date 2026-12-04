# OAuth Setup Assistant

Developers need more than OAuth docs. They need to know what to do, what could go wrong, how long it takes, and who does each step. Every guide uses one schema built around that: difficulty, time (hands-on vs provider wait), gate type, steps tagged **Agent can do / You must do / Provider does**, nuances, blockers, and evidence labels.

## Status (read this first)

| Piece | State |
|---|---|
| 4 guides: GitHub, Slack, Google, LinkedIn | Done. Documented from official sources on 2026-12-04. **None Tested** |
| Search box → `/.netlify/functions/generate` (live LLM + web search) | **Written. Not run against the real API.** Only a syntax check was done |
| Evidence downgrade, input validation, rate limit, HTML escaping | Written, untested |
| Research activity list | Shown after the response, from real tool calls |
| Netlify deployment | **Not deployed** |
| Vite/React/Tailwind app, 10-app directory, checklist, Supabase, share URLs, Managed Auth section | **Not built** |

## Deploy

1. `git init && git add . && git commit -m "init"`, create a GitHub repo, and push.
2. Netlify → Add new site → Import from Git → pick the repo. Publish directory `public` (set in `netlify.toml`); no build command needed.
3. Site configuration → Environment variables: set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`, default `claude-sonnet-5-5`).
4. Deploy, open the URL, search "Notion", and confirm the guide appears with sources.
5. Local run: `npm i -g netlify-cli && npm i && netlify dev`.

## Risks to check on first deploy

- **Function timeout:** web research can take a long time. If requests time out on your plan, switch to a Netlify background function or reduce `max_uses`.
- **Model and tool support:** confirm the model you set supports the `web_search_20250305` tool.
- **Rate limit:** in-memory and per function instance only. It is best-effort, not a guarantee.

## How trust works

A claim stays **Documented** only if its URL was actually retrieved by the search tool, uses https, and is not a forum or blog host. This proves retrieval, **not** that the page supports the claim, so spot-check before sharing. Everything else is **Unverified**. The code never produces **Tested**.

## Limitations

No persistence or share URLs yet, so a generated guide disappears on refresh. The page escapes generated text on the server; keep that if you change the renderer.

## Demo script (3 min)

1. Google guide: Instant in testing, Weeks+ for restricted scopes. Point to the owner tags.
2. "What we couldn’t verify" and the Slack correction.
3. Generate an unfamiliar app live. Show the activity list and any claims downgraded to Unverified.
4. Close with what you would test hands-on next.
