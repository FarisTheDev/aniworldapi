import { samples } from "./samples";

export type ParamDef = {
  name: string;
  placeholder: string;
  def: string;
};

export type EndpointDef = {
  id: string;
  num: string;
  method: "GET";
  path: string;
  blurb: string;
  returns: string;
  params: ParamDef[];
  sampleKey: keyof typeof samples;
};

/**
 * The routing schedule. Every row here is a real route in api/index.js and
 * payloads in `samples` are representative examples; proxy samples use a local mock.
 */
export const ENDPOINTS: EndpointDef[] = [
  {
    id: "status",
    num: "00",
    method: "GET",
    path: "/",
    blurb: "Service card — name, source host and the route list.",
    returns: "object",
    params: [],
    sampleKey: "status",
  },
  {
    id: "search",
    num: "01",
    method: "GET",
    path: "/search",
    blurb: "Search ToonStream, AnimeSalt, or both with source=toonstream|animesalt|all. Results include the source name.",
    returns: "{ query, source, total, results[] }",
    params: [
      { name: "q", placeholder: "naruto", def: "naruto" },
      { name: "source", placeholder: "toonstream | animesalt | all", def: "toonstream" },
    ],
    sampleKey: "search",
  },
  {
    id: "episodes",
    num: "02",
    method: "GET",
    path: "/toonstream/episodes",
    blurb: "Season buttons plus the episode grid. Pass season=n to pull the site's own AJAX fragment for that season.",
    returns: "{ seasons[], episodes[] }",
    params: [
      {
        name: "url",
        placeholder: "https://tooniboy.xyz/series/…/",
        def: "https://tooniboy.xyz/series/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life/",
      },
      { name: "season", placeholder: "1", def: "1" },
    ],
    sampleKey: "episodes",
  },
  {
    id: "streams",
    num: "03",
    method: "GET",
    path: "/toonstream/streams",
    blurb: "Language tabs → server tabs → iframes, plus the download mirror table. Embeds are walked one level for nested players or m3u8/mp4.",
    returns: "{ streams[], downloads[] }",
    params: [
      {
        name: "url",
        placeholder: "https://tooniboy.xyz/episode/…/",
        def: "https://tooniboy.xyz/episode/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life-1x1/",
      },
    ],
    sampleKey: "streams",
  },
  {
    id: "animesalt-search",
    num: "04",
    method: "GET",
    path: "/animesalt/search",
    blurb: "Search AnimeSalt and normalize matching anime pages to the same result fields as ToonStream.",
    returns: "{ source, query, total, results[] }",
    params: [{ name: "q", placeholder: "naruto", def: "naruto" }],
    sampleKey: "animesaltSearch",
  },
  {
    id: "animesalt-episodes",
    num: "05",
    method: "GET",
    path: "/animesalt/episodes",
    blurb: "Extract season and episode links from an AnimeSalt series page. Pass season=n when available.",
    returns: "{ source, seasons[], episodes[] }",
    params: [
      { name: "url", placeholder: "https://animesalt.cx/anime/…", def: "https://animesalt.cx/anime/example/" },
      { name: "season", placeholder: "1", def: "1" },
    ],
    sampleKey: "animesaltEpisodes",
  },
  {
    id: "animesalt-streams",
    num: "06",
    method: "GET",
    path: "/animesalt/streams",
    blurb: "Extract static iframe, video, and download links from an AnimeSalt episode page. Results depend on the current site markup.",
    returns: "{ source, streams[], downloads[] }",
    params: [
      { name: "url", placeholder: "https://animesalt.cx/episode/…", def: "https://animesalt.cx/episode/example-episode/" },
    ],
    sampleKey: "animesaltStreams",
  },
  {
    id: "tmdb",
    num: "07",
    method: "GET",
    path: "/tmdb/episode-thumbnail",
    blurb: "The artwork layer — show lookup, episode still, overview and air date. Needs TMDB_API_KEY.",
    returns: "{ found, thumbnails{} }",
    params: [
      { name: "title", placeholder: "Chainsaw Man", def: "Chainsaw Man" },
      { name: "season", placeholder: "1", def: "1" },
      { name: "episode", placeholder: "4", def: "4" },
    ],
    sampleKey: "tmdb",
  },
  {
    id: "play",
    num: "08",
    method: "GET",
    path: "/toonstream/play",
    blurb: "Best-effort framable player page. Rewrites static nested iframes and can play direct HLS/MP4 URLs when they are exposed in the initial HTML; protected or dynamically loaded hosts may still fail.",
    returns: "text/html (player page)",
    params: [
      { name: "url", placeholder: "https://rubystm.com/e/…", def: "https://rubystm.com/e/wmbdf4skt7tn.html" },
      { name: "title", placeholder: "Episode title", def: "" },
      { name: "poster", placeholder: "poster url", def: "" },
    ],
    sampleKey: "play",
  },
  {
    id: "embed",
    num: "09",
    method: "GET",
    path: "/toonstream/embed",
    blurb: "Recursive proxy used internally by /toonstream/play for nested iframes. Fetches a remote embed and re-serves it from the API origin so it can be framed anywhere.",
    returns: "text/html (proxied embed)",
    params: [
      { name: "url", placeholder: "https://…/embed/…", def: "https://rubystm.com/e/wmbdf4skt7tn.html" },
    ],
    sampleKey: "embed",
  },
];

export const DEFAULT_VALUES = (ep: EndpointDef): Record<string, string> =>
  Object.fromEntries(ep.params.map((p) => [p.name, p.def]));

export const buildQuery = (ep: EndpointDef, values: Record<string, string>) => {
  const q = ep.params
    .filter((p) => (values[p.name] ?? "").trim().length > 0)
    .map((p) => `${p.name}=${encodeURIComponent(values[p.name].trim())}`)
    .join("&");
  return q ? `?${q}` : "";
};

export const samplePayload = (ep: EndpointDef) => samples[ep.sampleKey];
