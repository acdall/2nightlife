# 2nightlife

What’s open near you. Posted hours, anywhere.

Live site: https://2nightlife.app

The heat on the map is an automatic estimate: a typical night for that kind of place, adjusted for hours, weather, games and similar signals. A room shows a live number only when someone on staff counts it.

This tree was reconstructed on 27 November 2026 (America/Los_Angeles) from the live public assets and a read-only download of the production Worker bundle, then patched for a Null Island locate bug. The original TypeScript sources were not in any GitHub repo we could find. The production Worker is still named `busybar` on the Cloudflare account that also holds the private [acdall/busybar](https://github.com/acdall/busybar) repo (an earlier Astoria-only “The Rooms” app). That repo’s last push is 26 September 2026 and does not contain this site.

## Null Island fix

The homepage used to treat a missing `lat`/`lon` query as `0,0`, skip the locate screen, and overwrite `localStorage` `nl-spot`. This tree includes three related guards in `public/app.js`:

- `querySpot()` returns null unless both `lat` and `lon` are present and non-empty after trim. Whitespace-only values are rejected, matching the server’s `pointFrom` behavior. A real equator or meridian value such as `?lat=0&lon=1` still works, and an explicit `?lat=0&lon=0` is still accepted.
- `readSpot()` ignores a saved `nl-spot` of exactly `0,0`, so browsers already stuck at Null Island go back to the locate screen. An explicit `?lat=0&lon=0` still works because `querySpot()` runs first.

## Notes for a deploy

- Worker name: `busybar`
- Custom domain: `2nightlife.app` (already attached; `www` is redirected to the apex in the Worker)
- Bindings: D1 `DB` (database name `busybar`) and secret `COUNT_KEY` (not stored in this repo). After a fresh setup, put the secret with `npx wrangler secret put COUNT_KEY`.
- The D1 id is never committed. `wrangler.jsonc` keeps the placeholder `REPLACE_WITH_EXISTING_BUSYBAR_D1_ID`. At deploy time, inject the id from a private config into a temporary copy, deploy from that copy, then shred it. Do not deploy from this tree's wrangler config as-is; among other things, it omits `preview_urls: false`.
- The scheduled handler exists in the bundle. This config records the original project’s `*/15 * * * *` cron; confirm the production schedule before deploying from this tree.
- `workers.dev` appears disabled for this Worker (requests to `busybar.acdall.workers.dev` return Cloudflare 1042).

Do not commit `.dev.vars` or secret values.
