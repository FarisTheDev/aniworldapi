# ToonsWorld API ™

A single-source streaming extraction API for **ToonStream**, pointed at its new home:
**https://tooniboy.xyz**

Built in the spirit of *FetchStream API*, but deliberately narrowed to one target
platform — no AnimeSalt routes, no second scraper, one host in and clean JSON out.

---

## Endpoints

| # | Method | Route | Params | Returns |
|---|--------|-------|--------|---------|
| 00 | `GET` | `/` | — | service card + route list |
| 01 | `GET` | `/search` | `q` | `{ query, total, results[] }` |
| 02 | `GET` | `/toonstream/search` | `q` | `{ source, results[] }` |
| 03 | `GET` | `/toonstream/episodes` | `url`, `season` | `{ seasons[], episodes[] }` |
| 04 | `GET` | `/toonstream/streams` | `url` | `{ streams[], downloads[] }` |
| 05 | `GET` | `/tmdb/episode-thumbnail` | `title`, `season`, `episode` | `{ found, thumbnails{} }` |

```bash
curl "http://localhost:3000/search?q=naruto"
curl "http://localhost:3000/toonstream/episodes?url=https://tooniboy.xyz/series/<slug>/"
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
      "resolved": false, "is_bypassed": false }
  ],
  "downloads": [
    { "server": "Ruby", "language": "Multi Audio",
      "quality": "1080p", "link": "https://rubystm.com/d/….html" }
  ]
}
```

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

`/api/*` is an alias of the root routes (`/api/search` ≡ `/search`), and
`/animesalt/*` deliberately does not exist — ToonsWorld API is single-source.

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

Notes:

* Search results are scoped to `#aa-movies` so the site's *Random Series* /
  *Random Movies* rails are never reported as matches.
* `season=n` fetches the site's own AJAX fragment (`/series/<slug>/season/<n>`),
  which returns bare `<li>` nodes.
* `url` parameters are validated against the source host — only
  `tooniboy.xyz` URLs are accepted.
* Embeds are walked once: a nested iframe is followed, otherwise the page is
  scanned for a raw `.m3u8` / `.mp4`. If the host only serves its player through
  JavaScript, the original embed URL is returned with `is_bypassed: false`.
* CORS is open (`Access-Control-Allow-Origin: *`). There is no auth and no rate
  limit — put a limiter in front before sharing the URL.

## Licence

MIT.
