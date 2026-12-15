# ToonsWorld API ™

A multi-source anime search and stream extraction API for **ToonStream**
(`https://tooniboy.xyz`) and **AnimeSalt** (`https://animesalt.cx`). The API
normalizes search, episode, and player-link responses while keeping source-specific
routes available.

---

## Endpoints

| # | Method | Route | Params | Returns |
|---|--------|-------|--------|---------|
| 00 | `GET` | `/` | — | service card + route list |
| 01 | `GET` | `/search` | `q`, `source?` | `{ query, source, total, results[] }` |
| 02 | `GET` | `/toonstream/search` | `q` | `{ source, results[] }` |
| 03 | `GET` | `/toonstream/episodes` | `url`, `season?` | `{ seasons[], episodes[] }` |
| 04 | `GET` | `/toonstream/streams` | `url` | `{ streams[], downloads[] }` |
| 05 | `GET` | `/animesalt/search` | `q` | `{ source, results[] }` |
| 06 | `GET` | `/animesalt/episodes` | `url`, `season?` | `{ seasons[], episodes[] }` |
| 07 | `GET` | `/animesalt/streams` | `url` | `{ streams[], downloads[] }` |
| 08 | `GET` | `/tmdb/episode-thumbnail` | `title`, `season`, `episode` | `{ found, thumbnails{} }` |
| 09 | `GET` | `/toonstream/play` | `url`, `title?`, `poster?` | **framable HTML player page** |
| 10 | `GET` | `/toonstream/embed` | `url` | **framable HTML (recursive proxy)** |

```bash
curl "http://localhost:3000/search?q=naruto&source=all"
curl "http://localhost:3000/animesalt/search?q=naruto"
curl "http://localhost:3000/animesalt/episodes?url=https://animesalt.cx/anime/<slug>/"
curl "http://localhost:3000/animesalt/streams?url=https://animesalt.cx/episode/<slug>/"
curl "http://localhost:3000/toonstream/episodes?url=https://tooniboy.xyz/series/<slug>/&season=2"
curl "http://localhost:3000/toonstream/streams?url=https://tooniboy.xyz/episode/<slug>/"
```

### Sample — `/toonstream/streams`

```json
{
  "title": "… 1x1",
  "poster_image": "https://image.tmdb.org/t/p/w780/….jpg",
  "thumbnail_image": "https://image.tmdb.org/t/p/w1280/….jpg",
  "streams": [
    { "language": "Multi Audio", "server": "Ruby",
      "link": "https://rubystm.com/e/….html",
      "resolved": false, "is_bypassed": false,
      "type": "embed", "video_url": null,
      "play_url": "https://<your-api>/toonstream/play?url=…" }
  ],
  "downloads": [
    { "server": "Ruby", "language": "Multi Audio",
      "quality": "1080p", "link": "https://rubystm.com/d/….html" }
  ]
}
```

---

## Making every player work (the universal player)

ToonStream hands back several servers per episode — `Ruby` (`rubystm.com`) is a
real embed **player**, but the rest (`filesforever`, `filesunny`, `Moly` /
`vidmoly`, `openx`, …) are **file / download hosts**. If you drop
`streams[].link` straight into an `<iframe>` on your own domain, two things
break:

1. **Some embed players refuse framing** using `X-Frame-Options`, CSP,
   Cloudflare, or their own browser-side checks — this can cause the
   *"Player Not Showing"* symptom.
2. **File hosts render a download page**, not a video, so they "don't work" as
   players.

`GET /toonstream/streams` now also returns, for every server:

```jsonc
{
  "language": "Multi Audio",
  "server": "Ruby",
  "link": "https://rubystm.com/e/wmbdf4skt7tn.html",
  "resolved": false,
  "is_bypassed": false,
  "type": "embed",                 // embed | download
  "video_url": null,               // direct .m3u8/.mp4 when we could resolve it
  "play_url": "https://<your-api>/toonstream/play?url=https://rubystm.com/e/…"
}
```

### Use `play_url`, not `link`

`play_url` points at `GET /toonstream/play`, which serves a framable player page
from the API origin instead of putting the third-party URL directly in your
site's iframe. It best-effort:

* rewrites static nested iframes recursively;
* sends the source page as the `Referer` on server-side requests;
* attempts to dismiss common click-to-play overlays;
* detects direct `.m3u8` / `.mp4` URLs in returned markup and plays them in a
  `<video>` element (HLS via hls.js).

This is not a guarantee that every host will play. It cannot bypass DRM,
CAPTCHAs, expiring tokens, host-side bot checks, or formats that require a
host's own JavaScript/API. Some resources are loaded dynamically and are not
visible in the initial HTML. The sandbox could only test this against a local
mock embed host; verify each provider from the deployed API before relying on
it in production.

```html
<!-- BEFORE: only Ruby works, the rest are blank / download pages -->
<iframe src={stream.link}></iframe>

<!-- AFTER: route every server through the best-effort player -->
<iframe
  src={stream.play_url}
  allow="autoplay; fullscreen; encrypted-media"
  allowfullscreen
  referrerpolicy="no-referrer"></iframe>
```

You can also hit `/toonstream/play` directly with any `link`:

```bash
curl "https://<your-api>/toonstream/play?url=https://rubystm.com/e/wmbdf4skt7tn.html"
# -> framable HTML player page
```

> **Note:** `/toonstream/play` performs server-side fetches, follows redirects
> only after validating each destination, and rejects private/reserved network
> targets. Some hosts hide the real file behind a click-wall or load it
> dynamically; the player may still be unavailable. Put a rate limiter in front
> before sharing this public proxy endpoint.

---

## Local setup

```bash
# 01 — dependencies
npm install express axios cheerio

# 02 — boot
node api/index.js
# → ToonsWorld API listening on http://localhost:3000

# 03 — probe
curl "http://localhost:3000/search?q=naruto"
```

`package.json` in this workspace is ESM (`"type": "module"`), so `api/index.js`
uses `import` syntax and `export default app`.

## Environment

| Variable | Required | Purpose |
|----------|----------|---------|
| `TMDB_API_KEY` | only for `/tmdb/episode-thumbnail` | TMDb show/episode lookup. The scraper routes run keyless — no key is hard-coded in the source. |
| `PORT` | no | local port, defaults to `3000` |
| `NODE_ENV` | set by Vercel | `production` skips `listen()`, the platform invokes the exported app |

## Deploy (Vercel)

`vercel.json` builds **two** things: the static docs console (`dist/`) and the
Express function (`api/index.js`). Routes are evaluated top to bottom, so the API
claims its paths first and everything else falls through to the console:

```json
{
  "version": 2,
  "builds": [
    { "src": "package.json", "use": "@vercel/static-build",
      "config": { "distDir": "dist" } },
    { "src": "api/index.js", "use": "@vercel/node" }
  ],
  "routes": [
    { "src": "/search",           "dest": "/api/index.js" },
    { "src": "/toonstream/(.*)",  "dest": "/api/index.js" },
    { "src": "/tmdb/(.*)",        "dest": "/api/index.js" },
    { "src": "/status",           "dest": "/api/index.js" },
    { "src": "/api(.*)",          "dest": "/api/index.js" },
    { "src": "/(.*)",             "dest": "/index.html" }
  ]
}
```

### Troubleshooting: every route returns `404 NOT_FOUND`

That symptom means Vercel deployed the **static site only** — it auto-detected
Vite, ran `npm run build`, and served `dist/index.html` with no function
attached. `GET /` returns `200 text/html` while `/search` returns
`x-vercel-error: NOT_FOUND`. The fix is exactly this `vercel.json`; without it
the scraper never gets built. After pushing it, verify:

```bash
curl "https://<your-project>.vercel.app/status"          # service card, 200
curl "https://<your-project>.vercel.app/search?q=naruto" # results, 200
```

`/api/*` is an alias of the root routes (`/api/search` ≡ `/search`). AnimeSalt
has source-specific routes under `/animesalt/*`; `/search?source=all` queries both
providers.

---

## What it parses on tooniboy.xyz

| Purpose | Selector |
|---------|----------|
| result grid | `#aa-movies ul.post-lst li` |
| season switch | `.season-btn[data-season]` |
| episode list | `#episode_by_temp li` |
| language tabs | `.video-options .lrt` |
| server tabs | `.aa-tbs-video li a.btn` |
| player panes | `#aa-options .video iframe` |
| download modal | `.cyber-modal .link-row` |
| backdrop art | `.bghd img.TPostBg` |

## AnimeSalt extraction behavior

The AnimeSalt adapter queries `/?s=<query>` (then tries `/search?keyword=` if no
cards are found) and recognizes common anime-theme cards, season lists, episode
lists, static iframes, `<video>/<source>` tags, and links labeled as players or
downloads. It attempts to infer audio language from nearby labels and
`data-language` attributes. Its output uses the same normalized fields as ToonStream. Because AnimeSalt's page selectors may change, the route
can return empty lists when its markup differs or content is rendered only by
client-side JavaScript. Live AnimeSalt pages could not be fetched from this
sandbox, so these selectors are best-effort and still need verification against
the deployed provider.

Notes:

* Search results are scoped to `#aa-movies` for ToonStream so the site's *Random Series* /
  *Random Movies* rails are never reported as matches.
* `season=n` fetches the site's own AJAX fragment (`/series/<slug>/season/<n>`),
  which returns bare `<li>` nodes.
* ToonStream routes accept `tooniboy.xyz` URLs; AnimeSalt routes accept
  `animesalt.cx` and its subdomains.
* Embeds are walked once: a nested iframe is followed, otherwise the page is
  scanned for a raw `.m3u8` / `.mp4`. If the host only serves its player through
  JavaScript, the original embed URL is returned with `is_bypassed: false`.
* CORS is open (`Access-Control-Allow-Origin: *`). There is no auth and no rate
  limit — put a limiter in front before sharing the URL.

## Licence

MIT.
