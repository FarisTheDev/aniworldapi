// Representative API payloads used by the console in SIM mode (no local server required).
// AnimeSalt examples are illustrative and have not been confirmed against live pages.

export const status = {
  "api": "ToonsWorld API",
  "version": "1.0.0",
  "status": "Active",
  "message": "ToonsWorld scraper API is running.",
  "sources": [
    "ToonStream",
    "AnimeSalt"
  ],
  "base": "https://tooniboy.xyz",
  "bases": { "toonstream": "https://tooniboy.xyz", "animesalt": "https://animesalt.cx" },
  "endpoints": [
    "GET /search?q=<query>&source=toonstream|animesalt|all",
    "GET /toonstream/search?q=<query>",
    "GET /toonstream/episodes?url=<series_url>&season=<n>",
    "GET /toonstream/streams?url=<episode_url>",
    "GET /animesalt/search?q=<query>",
    "GET /animesalt/episodes?url=<series_url>&season=<n>",
    "GET /animesalt/streams?url=<episode_url>",
    "GET /tmdb/episode-thumbnail?title=&season=&episode="
  ]
} as const;

export const search = {
  "query": "naruto",
  "source": "ToonStream",
  "total": 9,
  "results": [
    {
      "title": "Naruto Shippūden",
      "link": "https://tooniboy.xyz/series/naruto-shippuden-hindi-dub/",
      "image": "https://image.tmdb.org/t/p/w780//x0E2Vlh9mZmy9DAKtsOcbAhoiBv.jpg",
      "type": "series",
      "rating": "8.553",
      "source": "ToonStream"
    },
    {
      "title": "The Last: Naruto the Movie",
      "link": "https://tooniboy.xyz/movies/the-last-naruto-the-movie/",
      "image": "https://image.tmdb.org/t/p/w780/99ITF4CxLSXoiAa69FIYdv8g7KS.jpg",
      "type": "movie",
      "rating": "7.745",
      "source": "ToonStream"
    },
    {
      "title": "Stranger Things: Tales from '85",
      "link": "https://tooniboy.xyz/series/stranger-things-tales-from-85/",
      "image": "https://image.tmdb.org/t/p/w780/sJu01MpI8qO1uNCyEqNfIgMx93K.jpg",
      "type": "series",
      "rating": "7.019",
      "source": "ToonStream"
    }
  ]
} as const;

export const episodes = {
  "title": "The Laid-Off Cheat-Granting Mage Enjoys a Second Lease on Life",
  "poster_image": "https://image.tmdb.org/t/p/w780//jFGqk1PzNzDarkoMDkKYJUtJY0f.jpg",
  "thumbnail_image": "https://image.tmdb.org/t/p/w1280/msusxF6ZPGnQmTGXU9iC4UJOohs.jpg",
  "page_url": "https://tooniboy.xyz/series/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life/",
  "seasons": [
    {
      "name": "Season 1",
      "seasonNum": "1",
      "ajaxUrl": "https://tooniboy.xyz/series/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life/season/1"
    }
  ],
  "episodes": [
    {
      "epNum": "1x1",
      "season": "1",
      "episode": "1",
      "title": "S 1 | E 1",
      "link": "https://tooniboy.xyz/episode/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life-1x1/",
      "image": "https://image.tmdb.org/t/p/w780/2gfGd9W8C9f2Uuf2KK2T4Ave6pa.jpg"
    },
    {
      "epNum": "1x2",
      "season": "1",
      "episode": "2",
      "title": "S 1 | E 2",
      "link": "https://tooniboy.xyz/episode/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life-1x2/",
      "image": "https://image.tmdb.org/t/p/w780/9nd5vh6Lome9Vkyki9L5Swsrft7.jpg"
    },
    {
      "epNum": "1x3",
      "season": "1",
      "episode": "3",
      "title": "S 1 | E 3",
      "link": "https://tooniboy.xyz/episode/the-laid-off-cheat-granting-mage-enjoys-a-second-lease-on-life-1x3/",
      "image": "https://image.tmdb.org/t/p/w780/wvo2oDC48Xg9rdGPOfVnZ9gJa8S.jpg"
    }
  ]
} as const;

export const streams = {
  "title": "The Laid-Off Cheat-Granting Mage Enjoys a Second Lease on Life 1x1",
  "poster_image": "https://image.tmdb.org/t/p/w780//jFGqk1PzNzDarkoMDkKYJUtJY0f.jpg",
  "thumbnail_image": "https://image.tmdb.org/t/p/w1280/msusxF6ZPGnQmTGXU9iC4UJOohs.jpg",
  "streams": [
    {
      "language": "Multi Audio",
      "server": "Ruby",
      "link": "https://rubystm.com/e/wmbdf4skt7tn.html",
      "resolved": false,
      "is_bypassed": false,
      "type": "embed",
      "video_url": null,
      "play_url": "https://<your-api>/toonstream/play?url=https://rubystm.com/e/wmbdf4skt7tn.html"
    },
    {
      "language": "Multi Audio",
      "server": "SD",
      "link": "https://filesforever.link/embed/h0zdyu7",
      "resolved": false,
      "is_bypassed": false,
      "type": "embed",
      "video_url": null,
      "play_url": "https://<your-api>/toonstream/play?url=https://filesforever.link/embed/h0zdyu7"
    },
    {
      "language": "Multi Audio",
      "server": "HD",
      "link": "https://filesforever.link/embed/f5d73gb",
      "resolved": false,
      "is_bypassed": false,
      "type": "embed",
      "video_url": null,
      "play_url": "https://<your-api>/toonstream/play?url=https://filesforever.link/embed/f5d73gb"
    },
    {
      "language": "Multi Audio",
      "server": "FHD",
      "link": "https://filesforever.link/embed/e44ksce",
      "resolved": false,
      "is_bypassed": false,
      "type": "embed",
      "video_url": null,
      "play_url": "https://<your-api>/toonstream/play?url=https://filesforever.link/embed/e44ksce"
    }
  ],
  "downloads": [
    {
      "server": "Ruby",
      "language": "Multi Audio",
      "quality": "1080p",
      "link": "https://rubystm.com/d/wmbdf4skt7tn.html"
    },
    {
      "server": "filesforever",
      "language": "Multi Audio",
      "quality": "480p",
      "link": "https://filesforever.link/file/h0zdyu7"
    },
    {
      "server": "filesforever",
      "language": "Multi Audio",
      "quality": "720p",
      "link": "https://filesforever.link/file/f5d73gb"
    }
  ]
} as const;

export const animesaltSearch = {
  source: "AnimeSalt",
  query: "naruto",
  total: 1,
  results: [
    {
      title: "Example Anime Series",
      link: "https://animesalt.cx/anime/example-series/",
      image: "https://images.example/poster.jpg",
      type: "series",
      rating: null,
      source: "AnimeSalt"
    }
  ]
} as const;

export const animesaltEpisodes = {
  source: "AnimeSalt",
  title: "Example Anime Series",
  poster_image: "https://images.example/poster.jpg",
  thumbnail_image: null,
  page_url: "https://animesalt.cx/anime/example-series/",
  seasons: [{ name: "Season 1", seasonNum: "1", ajaxUrl: "https://animesalt.cx/anime/example-series/" }],
  episodes: [
    {
      epNum: "1x1",
      season: "1",
      episode: "1",
      title: "Episode 1",
      link: "https://animesalt.cx/episode/example-series-episode-1/",
      image: null
    }
  ]
} as const;

export const animesaltStreams = {
  source: "AnimeSalt",
  title: "Example Anime Series Episode 1",
  poster_image: "https://images.example/poster.jpg",
  thumbnail_image: null,
  streams: [
    {
      language: "Default",
      server: "Example Player",
      link: "https://player.example/embed/demo",
      resolved: false,
      is_bypassed: false,
      type: "embed",
      video_url: null,
      play_url: "https://<your-api>/toonstream/play?url=https%3A%2F%2Fplayer.example%2Fembed%2Fdemo"
    }
  ],
  downloads: []
} as const;

export const tmdb = {
  "found": true,
  "tv_id": 114410,
  "show_title": "Chainsaw Man",
  "episode_name": "Rescue",
  "overview": "Denji has a simple dream: to live a quiet life with a little happiness and affection. To achieve his dream, he works as a devil hunter with his faithful companion Pochita.",
  "air_date": "2022-11-01",
  "thumbnails": {
    "w500": "https://image.tmdb.org/t/p/w500/78p3CwjbIbJv2MucbLWnvBtF34d.jpg",
    "w780": "https://image.tmdb.org/t/p/w780/78p3CwjbIbJv2MucbLWnvBtF34d.jpg",
    "original": "https://image.tmdb.org/t/p/original/78p3CwjbIbJv2MucbLWnvBtF34d.jpg"
  }
} as const;

export const play = {
  note: "Returns a best-effort framable HTML player page. Point it at streams[].link or use streams[].play_url. Results depend on the host: DRM, CAPTCHA, expiring URLs, bot checks, and dynamically loaded media may still prevent playback.",
  example: "/toonstream/play?url=https%3A%2F%2Frubystm.com%2Fe%2Fwmbdf4skt7tn.html",
  solves: "Rewrites static nested frames and plays direct media URLs when detectable; it cannot guarantee support for every host.",
  extra_params: {
    title: "optional — shown in the player UI",
    poster: "optional — poster image URL"
  }
} as const;

export const embed = {
  note: "Internal recursive proxy used by /toonstream/play for nested iframes. Fetches a remote embed and re-serves it from the API origin so it can be framed anywhere.",
  example: "/toonstream/embed?url=https://rubystm.com/e/wmbdf4skt7tn.html"
} as const;

export type SampleKey = keyof typeof samples;

export const samples = {
  status,
  search,
  episodes,
  streams,
  animesaltSearch,
  animesaltEpisodes,
  animesaltStreams,
  tmdb,
  play,
  embed,
} as const;
