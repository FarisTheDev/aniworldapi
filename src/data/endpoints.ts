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
 * every payload in `samples` was recorded from a live run against tooniboy.xyz.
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
    blurb: "Unified search across ToonStream, scoped to the real result grid so the site's random rails never leak in.",
    returns: "{ query, total, results[] }",
    params: [{ name: "q", placeholder: "naruto", def: "naruto" }],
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
    id: "tmdb",
    num: "04",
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
