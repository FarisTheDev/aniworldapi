# ToonsWorld API — Reference

This API searches ToonStream and AnimeSalt, extracts series episodes and stream links, and provides a best-effort HTML player proxy.

> **Base URL:** Replace `https://<api-domain>` in examples with the domain of your deployed **API** project in Vercel. Do not assume the API and the ToonsWorld website use the same domain.
>
> **Playback integration:** The API can return `play_url`, but your website must use that value as the iframe `src` for the proxy player to be used.

## General

- Methods: `GET` (and `OPTIONS` for CORS preflight)
- Responses: JSON for data routes; HTML for player routes
- CORS: `Access-Control-Allow-Origin: *`
- The `/api` prefix is also supported: `/api/search` is equivalent to `/search`, and similarly for the other API routes.
- ToonStream routes read from `https://tooniboy.xyz`; AnimeSalt routes read from `https://animesalt.cx`.
- AnimeSalt extraction targets common static anime-site markup. Its live page structure has not been validated from this sandbox, so returned lists may be empty or incomplete if the site uses different selectors or client-rendered content.

## Endpoints

### `GET /` or `GET /status` — service information

Returns the service name, status, source, and route list.

```bash
curl 'https://<api-domain>/status'
```

### `GET /search` — search one or both providers

| Query | Required | Description |
|---|---:|---|
| `q` | Yes | Search text |
| `source` | No | `toonstream` (default), `animesalt`, or `all` |

`GET /toonstream/search` and `GET /animesalt/search` are provider-specific routes.

```bash
curl 'https://<api-domain>/search?q=naruto&source=all'
curl 'https://<api-domain>/animesalt/search?q=naruto'
```

Response shape:

```json
{
  "query": "naruto",
  "source": "ToonStream",
  "total": 1,
  "results": [
    {
      "title": "Example series",
      "link": "https://tooniboy.xyz/series/example/",
      "image": "https://example.com/poster.jpg",
      "type": "series",
      "rating": null,
      "source": "ToonStream"
    }
  ]
}
```

Result links and images depend on the source page. `type` is `series` or `movie` when detected.

### `GET /toonstream/episodes` — list seasons and episodes

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | Tooniboy series page URL |
| `season` | No | Season number; when supplied, returns that season’s episode list |

```bash
curl 'https://<api-domain>/toonstream/episodes?url=https%3A%2F%2Ftooniboy.xyz%2Fseries%2Fexample%2F&season=1'
```

Response shape:

```json
{
  "title": "Example series",
  "poster_image": "https://example.com/poster.jpg",
  "thumbnail_image": "https://example.com/backdrop.jpg",
  "page_url": "https://tooniboy.xyz/series/example/season/1",
  "seasons": [
    { "name": "Season 1", "seasonNum": "1", "ajaxUrl": "https://tooniboy.xyz/series/example/season/1" }
  ],
  "episodes": [
    {
      "epNum": "1x1",
      "season": "1",
      "episode": "1",
      "title": "Episode 1",
      "link": "https://tooniboy.xyz/episode/example-1x1/",
      "image": "https://example.com/episode.jpg"
    }
  ]
}
```

Image and metadata fields can be `null`; actual titles, episode numbering, and season URLs come from the source.

### `GET /toonstream/streams` — get stream and download links

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | Tooniboy episode page URL |

```bash
curl 'https://<api-domain>/toonstream/streams?url=https%3A%2F%2Ftooniboy.xyz%2Fepisode%2Fexample-1x1%2F'
```

Each stream object includes the original/extracted `link`, language and server labels, resolution flags, plus:

- `type`: heuristic classification, `embed` or `download`.
- `video_url`: a candidate link when the scraper resolves a target; it is not guaranteed to be a direct media file.
- `play_url`: URL for the API’s best-effort player route. Use this for the website iframe.

Example shape:

```json
{
  "title": "Example series 1x1",
  "poster_image": "https://example.com/poster.jpg",
  "thumbnail_image": "https://example.com/backdrop.jpg",
  "streams": [
    {
      "language": "Multi Audio",
      "server": "Ruby",
      "link": "https://player.example/e/abc.html",
      "resolved": false,
      "is_bypassed": false,
      "type": "embed",
      "video_url": null,
      "play_url": "https://<api-domain>/toonstream/play?url=https%3A%2F%2Fplayer.example%2Fe%2Fabc.html"
    }
  ],
  "downloads": [
    {
      "server": "Mirror 1",
      "language": "Multi Audio",
      "quality": "1080p",
      "link": "https://download.example/file/abc"
    }
  ]
}
```

### `GET /animesalt/episodes` — list AnimeSalt seasons and episodes

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | AnimeSalt series page URL (`animesalt.cx` or a subdomain) |
| `season` | No | Optional season number, when the source page exposes season data |

```bash
curl 'https://<api-domain>/animesalt/episodes?url=https%3A%2F%2Fanimesalt.cx%2Fanime%2Fexample-series%2F'
```

Returns the same normalized `title`, `poster_image`, `seasons[]`, and `episodes[]` fields as the ToonStream episode route, prefixed with `source: "AnimeSalt"`. Episode extraction uses common season/episode link markup and can return incomplete results if AnimeSalt changes its theme or builds its episode list in browser JavaScript.

### `GET /animesalt/streams` — extract AnimeSalt player links

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | AnimeSalt episode page URL (`animesalt.cx` or a subdomain) |

```bash
curl 'https://<api-domain>/animesalt/streams?url=https%3A%2F%2Fanimesalt.cx%2Fepisode%2Fexample-episode%2F'
```

Returns `source`, `title`, `poster_image`, `streams[]`, and `downloads[]`. The adapter inspects static iframe/frame, video/source, and player/download links in the returned HTML. It attempts to infer language from nearby labels and `data-language` attributes; missing labels remain `Default`. Each extracted stream has a `play_url` pointing to `/toonstream/play`. Client-rendered server selectors or API-loaded player links may not appear in the HTML and therefore may be missed.

### `GET /toonstream/play` — best-effort framable player

Returns HTML, not JSON.

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | Public HTTP(S) stream/embed URL |
| `title` | No | Optional page title |
| `poster` | No | Optional video poster image URL |

```text
https://<api-domain>/toonstream/play?url=https%3A%2F%2Fplayer.example%2Fe%2Fabc.html
```

Example website usage:

```jsx
<iframe
  src={stream.play_url}
  title="Episode player"
  allow="autoplay; fullscreen; encrypted-media"
  allowFullScreen
/>
```

The route attempts to detect direct HLS/MP4 URLs present in the fetched HTML. Otherwise it proxies the page and rewrites static nested frames through `/toonstream/embed`. Detection and playback are best-effort; DRM, CAPTCHA, expiring tokens, host-side bot protection, or dynamically loaded media may prevent playback.

### `GET /toonstream/embed` — recursive frame proxy

Returns HTML. Used by `/toonstream/play` for nested frames; it can also be called directly.

| Query | Required | Description |
|---|---:|---|
| `url` | Yes | Public HTTP(S) embed URL |

```text
https://<api-domain>/toonstream/embed?url=https%3A%2F%2Fplayer.example%2Fembed%2Fabc
```

The proxy rejects private/reserved network destinations and validates redirect destinations. Upstream requests may take up to 25 seconds; the Vercel function is configured for a 30-second execution window. This endpoint is a best-effort compatibility layer, not a DRM or CAPTCHA bypass.

### `GET /tmdb/episode-thumbnail` — TMDb episode metadata

| Query | Required | Description |
|---|---:|---|
| `title` | Yes | TV series title used for TMDb search |
| `season` | Yes | Season number |
| `episode` | Yes | Episode number |

Requires `TMDB_API_KEY` in the deployment environment.

```bash
curl 'https://<api-domain>/tmdb/episode-thumbnail?title=Chainsaw%20Man&season=1&episode=4'
```

On success, returns `found`, TV/show and episode metadata, and image URLs under `thumbnails` (`w500`, `w780`, `original`).

## Errors and troubleshooting

- Missing required query parameters generally return `400`.
- A requested season that is not found returns `404` and may include `available_seasons`.
- Missing `TMDB_API_KEY` returns `503` for the TMDb route.
- The player routes return HTML. Invalid or private-network targets return `400`; upstream fetch failures return `502`.
- Scraper routes can return upstream errors when ToonStream or AnimeSalt blocks, changes, or times out. Check the JSON `error`, `upstream_status`, and `details` fields.
- If streams are returned but playback fails, confirm your site uses `stream.play_url` (not `stream.link`) and check whether that host requires DRM, CAPTCHA, or dynamic scripts.

## Security and deployment notes

The player routes fetch user-supplied public URLs, so they validate public network addresses and re-check redirects. The API has no authentication or built-in rate limiter; apply rate limiting and monitor usage before exposing it broadly. Do not enable `ALLOW_PRIVATE_PROXY_TARGETS` on a public deployment.

For local development, install the project dependencies and run `node api/index.js`. The server defaults to port `3000`; set `PORT` to override it.
