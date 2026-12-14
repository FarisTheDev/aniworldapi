import { useState } from "react";
import { Playground } from "./components/Playground";
import { MobileBar, PatchMark, Rail } from "./components/Rail";
import { ENDPOINTS } from "./data/endpoints";
import patchbay from "./assets/patchbay.jpg?inline";

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

const SPECS = [
  { k: "Source host", v: "tooniboy.xyz" },
  { k: "Runtime", v: "node · express 4" },
  { k: "Parser", v: "cheerio 1.0" },
  { k: "Deploy", v: "vercel serverless" },
  { k: "Licence", v: "mit" },
];

const SELECTORS = [
  { k: "result grid", v: "#aa-movies ul.post-lst li" },
  { k: "season switch", v: ".season-btn[data-season]" },
  { k: "episode list", v: "#episode_by_temp li" },
  { k: "language tabs", v: ".video-options .lrt" },
  { k: "server tabs", v: ".aa-tbs-video li a.btn" },
  { k: "player panes", v: "#aa-options .video iframe" },
  { k: "download modal", v: ".cyber-modal .link-row" },
  { k: "backdrop art", v: ".bghd img.TPostBg" },
];

function SectionHead({
  num,
  title,
  meta,
}: {
  num: string;
  title: string;
  meta: string;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-4">
      <div className="flex items-baseline gap-4">
        <span className="tabular font-mono text-[13px] font-medium text-tally">{num}</span>
        <h2 className="font-display text-[clamp(1.5rem,4vw,2.5rem)] font-bold uppercase leading-none tracking-[0.03em] text-bone">
          {title}
        </h2>
      </div>
      <span className="legend text-dim">{meta}</span>
    </div>
  );
}

function Terminal({ lines }: { lines: { t: string; c?: "dim" | "amber" | "cyan" }[] }) {
  return (
    <div className="monitor border border-line">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <span className="h-2 w-2 rounded-full bg-signal shadow-[0_0_8px_#3BE0D0]" />
        <span className="legend text-dim">shell — local</span>
      </div>
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[12.5px] leading-[1.8]">
        {lines.map((l, i) => (
          <div key={i} className="flex gap-3">
            <span className="select-none text-[#6E7681]">{String(i + 1).padStart(2, "0")}</span>
            <span
              className={
                l.c === "amber"
                  ? "text-lit"
                  : l.c === "cyan"
                    ? "text-signal"
                    : l.t.startsWith("#")
                      ? "text-[#8A8F98]"
                      : "text-bone"
              }
            >
              {l.t}
            </span>
          </div>
        ))}
      </pre>
    </div>
  );
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="monitor border border-line">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="legend text-dim">{title}</span>
        <span className="legend text-[#838B98]">read only</span>
      </div>
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[12.5px] leading-[1.75] text-bone">
        {code}
      </pre>
    </div>
  );
}

export default function App() {
  const [selected, setSelected] = useState("search");

  const load = (id: string) => {
    setSelected(id);
    document.getElementById("console")?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="min-h-screen bg-void">
      {/* film grain over the whole rack */}
      <div
        className="pointer-events-none fixed inset-0 z-50 opacity-[0.05] mix-blend-overlay"
        style={{ backgroundImage: GRAIN }}
        aria-hidden="true"
      />

      <Rail />
      <MobileBar />

      <main className="lg:pl-[92px]">
        {/* ============================ 00 OVERVIEW ============================ */}
        <section id="overview" className="relative scroll-mt-24 overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${patchbay})` }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-[linear-gradient(97deg,rgba(14,16,19,0.94)_0%,rgba(14,16,19,0.88)_42%,rgba(14,16,19,0.5)_72%,rgba(14,16,19,0.74)_100%)]"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-void to-transparent"
            aria-hidden="true"
          />
          <div className="grid-etch absolute inset-0 opacity-40" aria-hidden="true" />

          <div className="relative px-5 pb-14 pt-14 sm:px-8 md:pb-20 md:pt-20 lg:px-12">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <span className="flex items-center gap-2 border border-tally/60 bg-void/70 px-2.5 py-1.5">
                <span className="h-2 w-2 rounded-full bg-tally animate-lamp shadow-[0_0_9px_#FFB020]" />
                <span className="legend text-tally">on air</span>
              </span>
              <span className="legend text-dim">master control · routing schedule tw-2400</span>
              <span className="legend ml-auto hidden text-[#838B98] sm:block">00 / 05</span>
            </div>

            <h1 className="mt-8 font-display text-[clamp(2.7rem,10.5vw,8.5rem)] font-bold uppercase leading-[0.86] tracking-[-0.02em] text-bone">
              Toons<span className="text-tally">World</span>
              <br />
              API
            </h1>

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,44rem)_minmax(0,1fr)] lg:gap-14">
              <p className="max-w-[44rem] text-[15px] leading-[1.75] text-[#B9BDC4] sm:text-[16.5px]">
                A single-source extraction service for{" "}
                <span className="text-bone">ToonStream</span>, pointed at its new home{" "}
                <span className="font-mono text-lit">tooniboy.xyz</span>. One host in, clean JSON
                out: search grids, season switches, episode lists, language and server tabs,
                player iframes, download mirrors — plus the TMDb still that artwork hangs on.
                Scraped on request, never stored.
              </p>

              <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-2">
                {SPECS.map((s) => (
                  <div key={s.k} className="bg-face/90 px-3.5 py-3">
                    <dt className="legend text-[#838B98]">{s.k}</dt>
                    <dd className="mt-2 font-mono text-[13px] text-bone">{s.v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-3">
              <a
                href="#console"
                className="flex h-12 items-center gap-3 bg-tally px-7 font-display text-[13px] font-semibold uppercase tracking-[0.24em] text-void transition-colors hover:bg-lit"
              >
                open console
              </a>
              <a
                href="#endpoints"
                className="flex h-12 items-center border border-line px-7 font-display text-[13px] font-semibold uppercase tracking-[0.24em] text-bone transition-colors hover:border-tally hover:text-tally"
              >
                route table
              </a>
              <span className="legend hidden text-[#838B98] sm:block">
                5 routes · 0 keys required to start
              </span>
            </div>
          </div>
        </section>

        {/* =========================== 01 QUICKSTART =========================== */}
        <section
          id="quickstart"
          className="scroll-mt-24 border-t border-line px-5 py-14 sm:px-8 md:py-20 lg:px-12"
        >
          <SectionHead num="01" title="Quickstart" meta="local boot · three commands" />

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
            <Terminal
              lines={[
                { t: "# 01 — dependencies (express, axios, cheerio)", c: "dim" },
                { t: "npm install express axios cheerio", c: "cyan" },
                { t: "# 02 — boot the rack", c: "dim" },
                { t: "node api/index.js", c: "cyan" },
                { t: "ToonsWorld API listening on http://localhost:3000", c: "amber" },
                { t: "# 03 — first probe", c: "dim" },
                { t: 'curl "http://localhost:3000/search?q=naruto"', c: "cyan" },
                { t: '{"query":"naruto","source":"ToonStream","total":9,…}', c: "amber" },
              ]}
            />

            <div className="border border-line bg-face">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="legend text-dim">parsed from tooniboy.xyz</span>
                <span className="legend text-[#838B98]">8 selectors</span>
              </div>
              <ul>
                {SELECTORS.map((s, i) => (
                  <li
                    key={s.k}
                    className="flex items-baseline gap-3 border-b border-line/70 px-4 py-2.5 last:border-b-0"
                  >
                    <span className="tabular font-mono text-[11px] text-[#838B98]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="legend shrink-0 text-dim">{s.k}</span>
                    <span className="ml-auto truncate font-mono text-[12px] text-lit">{s.v}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ============================ 02 CONSOLE ============================ */}
        <section
          id="console"
          className="scroll-mt-24 border-t border-line px-5 py-14 sm:px-8 md:py-20 lg:px-12"
        >
          <SectionHead
            num="02"
            title="Console"
            meta="sim plays back recorded payloads · live hits the rack"
          />
          <Playground endpointId={selected} onSelect={setSelected} />
        </section>

        {/* =========================== 03 ENDPOINTS =========================== */}
        <section
          id="endpoints"
          className="scroll-mt-24 border-t border-line px-5 py-14 sm:px-8 md:py-20 lg:px-12"
        >
          <SectionHead num="03" title="Route table" meta="click a row to load it into the console" />

          <div className="-mx-5 overflow-x-auto sm:-mx-8 lg:-mx-12">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="border-y border-line bg-face">
                  <th className="legend px-5 py-3 text-[#838B98] sm:px-8 lg:px-12">№</th>
                  <th className="legend px-3 py-3 text-[#838B98]">verb</th>
                  <th className="legend px-3 py-3 text-[#838B98]">route</th>
                  <th className="legend px-3 py-3 text-[#838B98]">params</th>
                  <th className="legend px-3 py-3 text-[#838B98]">returns</th>
                  <th className="legend px-3 py-3 text-[#838B98] sm:px-8 lg:px-12">load</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map((ep) => (
                  <tr
                    key={ep.id}
                    onClick={() => load(ep.id)}
                    className="group cursor-pointer border-b border-line/70 transition-colors hover:bg-tally/[0.06]"
                  >
                    <td className="tabular px-5 py-4 font-mono text-[12px] text-tally sm:px-8 lg:px-12">
                      {ep.num}
                    </td>
                    <td className="px-3 py-4">
                      <span className="legend border border-etch px-2 py-1 text-etch">
                        {ep.method}
                      </span>
                    </td>
                    <td className="px-3 py-4 font-mono text-[13.5px] text-bone">{ep.path}</td>
                    <td className="px-3 py-4 font-mono text-[12px] text-dim">
                      {ep.params.length
                        ? ep.params.map((p) => p.name).join(" · ")
                        : "—"}
                    </td>
                    <td className="px-3 py-4 font-mono text-[12px] text-[#B9BDC4]">
                      {ep.returns}
                    </td>
                    <td className="px-3 py-4 text-right sm:px-8 lg:px-12">
                      <span className="legend text-[#838B98] transition-colors group-hover:text-tally">
                        route →
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <CodeBlock
              title="error envelope"
              code={`HTTP 400  { "error": "Query parameter 'q' is required" }

HTTP 403  { "error": "Access blocked by target server",
            "upstream_status": 403, "details": "…" }

HTTP 404  { "error": "Season 2 not found",
            "available_seasons": ["1"] }`}
            />
            <CodeBlock
              title="guard rails"
              code={`# only the source host is accepted
GET /toonstream/streams?url=https://evil.com/x
→ 400 { "error": "Only https://tooniboy.xyz URLs
        are accepted" }

# unknown route
GET /nope
→ 404 { "error": "Unknown endpoint: GET /nope",
        "hint": "See GET / for the endpoint list." }`}
            />
          </div>
        </section>

        {/* ============================ 04 SIGNAL ============================= */}
        <section
          id="signal"
          className="scroll-mt-24 border-t border-line px-5 py-14 sm:px-8 md:py-20 lg:px-12"
        >
          <SectionHead num="04" title="Signal path" meta="fig. 01 — request routing" />

          <div className="-mx-5 overflow-x-auto px-5 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12">
            <svg
              viewBox="0 0 900 400"
              className="h-auto w-full min-w-[720px]"
              role="img"
              aria-label="Signal flow: client to ToonsWorld API to tooniboy.xyz and TMDb, returning a JSON payload"
            >
              <defs>
                <marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
                  <path d="M0 0 L9 4.5 L0 9 z" fill="#FFB020" />
                </marker>
                <marker id="arrowDim" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
                  <path d="M0 0 L9 4.5 L0 9 z" fill="#838B98" />
                </marker>
              </defs>

              {/* client */}
              <rect x="18" y="150" width="150" height="84" fill="#171A1F" stroke="#2A2F37" />
              <text x="34" y="182" fill="#8A8F98" fontFamily="Chakra Petch" fontSize="11" letterSpacing="2.4">
                CLIENT
              </text>
              <text x="34" y="208" fill="#EDE7DC" fontFamily="IBM Plex Mono" fontSize="13">
                GET /search
              </text>

              {/* api */}
              <rect x="248" y="118" width="238" height="148" fill="#171A1F" stroke="#FFB020" />
              <rect x="248" y="118" width="238" height="26" fill="#FFB020" />
              <text x="262" y="136" fill="#0E1013" fontFamily="Chakra Petch" fontSize="12" fontWeight="700" letterSpacing="2.2">
                TOONSWORLD API
              </text>
              <text x="264" y="176" fill="#EDE7DC" fontFamily="IBM Plex Mono" fontSize="13">
                express · axios · cheerio
              </text>
              <text x="264" y="202" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="12">
                host allowlist: tooniboy
              </text>
              <text x="264" y="224" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="12">
                headers: ua · referer
              </text>
              <text x="264" y="252" fill="#3BE0D0" fontFamily="IBM Plex Mono" fontSize="12">
                res.json(payload)
              </text>

              {/* targets */}
              <rect x="600" y="34" width="272" height="80" fill="#171A1F" stroke="#2A2F37" />
              <text x="618" y="64" fill="#FFD27A" fontFamily="Chakra Petch" fontSize="12" letterSpacing="2.2">
                TOONIBOY.XYZ
              </text>
              <text x="618" y="88" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="12">
                html → cheerio selectors
              </text>
              <text x="618" y="106" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="11">
                search · seasons · players · mirrors
              </text>

              <rect x="600" y="160" width="272" height="80" fill="#171A1F" stroke="#2A2F37" />
              <text x="618" y="190" fill="#FFD27A" fontFamily="Chakra Petch" fontSize="12" letterSpacing="2.2">
                API.TMDB.ORG
              </text>
              <text x="618" y="214" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="12">
                json → still_path · overview
              </text>
              <text x="618" y="232" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="11">
                optional — needs TMDB_API_KEY
              </text>

              {/* forward paths */}
              <path
                d="M168 192 H248"
                stroke="#FFB020"
                strokeWidth="2"
                markerEnd="url(#arrow)"
                fill="none"
              />
              <path
                d="M486 170 C 540 170, 548 74, 600 74"
                stroke="#FFB020"
                strokeWidth="2"
                fill="none"
                markerEnd="url(#arrow)"
                strokeDasharray="8 8"
                className="animate-dash"
              />
              <path
                d="M486 200 C 540 200, 548 200, 600 200"
                stroke="#FFB020"
                strokeWidth="2"
                fill="none"
                markerEnd="url(#arrow)"
                strokeDasharray="8 8"
                className="animate-dash"
                opacity="0.55"
              />

              {/* payload */}
              <rect x="600" y="292" width="272" height="76" fill="#0E1013" stroke="#3BE0D0" />
              <text x="618" y="322" fill="#3BE0D0" fontFamily="Chakra Petch" fontSize="12" letterSpacing="2.2">
                JSON PAYLOAD
              </text>
              <text x="618" y="348" fill="#8A8F98" fontFamily="IBM Plex Mono" fontSize="12">
                200 · cors * · no cache
              </text>

              <path
                d="M736 240 V292"
                stroke="#3BE0D0"
                strokeWidth="2"
                fill="none"
                markerEnd="url(#arrow)"
              />

              {/* return path */}
              <path
                d="M600 330 H430 V372 H93 V234"
                stroke="#838B98"
                strokeWidth="2"
                fill="none"
                strokeDasharray="6 7"
                markerEnd="url(#arrowDim)"
              />
              <text x="150" y="366" fill="#8A8F98" fontFamily="Chakra Petch" fontSize="11" letterSpacing="2.2">
                RESPONSE · 200 OK
              </text>
            </svg>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                h: "Walk, then sniff",
                b: "Every /embed/ link is fetched once: a nested iframe is followed, otherwise the page source is scanned for a raw .m3u8 or .mp4. If the host only serves its player through JavaScript, the original embed URL comes back untouched — is_bypassed: false.",
              },
              {
                h: "Honest failures",
                b: "Upstream 403 and 404 are passed through as structured errors with the status and message attached, so a Cloudflare block never looks like an empty result set. Search failures return an empty array rather than a lie.",
              },
              {
                h: "Nothing is stored",
                b: "Requests are scraped and answered in one pass. No database, no media files, no re-hosting — the service holds a parsed document for the duration of a single response.",
              },
            ].map((c) => (
              <div key={c.h} className="border-t border-tally/50 bg-face/60 px-4 py-5">
                <h3 className="legend-lg mb-3 text-tally">{c.h}</h3>
                <p className="text-[13.5px] leading-[1.75] text-[#B9BDC4]">{c.b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ============================ 05 DEPLOY ============================= */}
        <section
          id="deploy"
          className="scroll-mt-24 border-t border-line px-5 py-14 sm:px-8 md:py-20 lg:px-12"
        >
          <SectionHead num="05" title="Deploy" meta="vercel · @vercel/node · zero config" />

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
            <CodeBlock
              title="vercel.json"
              code={`{
  "version": 2,
  "builds": [
    { "src": "api/index.js", "use": "@vercel/node" }
  ],
  "routes": [
    { "src": "/(.*)", "dest": "api/index.js" }
  ]
}`}
            />

            <div className="border border-line bg-face">
              <div className="border-b border-line px-4 py-2.5">
                <span className="legend text-dim">environment</span>
              </div>
              <ul>
                {[
                  {
                    k: "TMDB_API_KEY",
                    v: "optional — only /tmdb/episode-thumbnail needs it; the scraper routes run keyless",
                    on: false,
                  },
                  { k: "PORT", v: "local only — defaults to 3000", on: false },
                  { k: "NODE_ENV", v: "set to production by Vercel, so listen() is skipped", on: false },
                  { k: "CORS", v: "wide open — Access-Control-Allow-Origin: * on every route", on: true },
                ].map((e) => (
                  <li key={e.k} className="border-b border-line/70 px-4 py-3 last:border-b-0">
                    <div className="flex items-center gap-3">
                      <span
                        className={`h-2 w-2 rounded-full ${e.on ? "bg-signal shadow-[0_0_8px_#3BE0D0]" : "bg-line"}`}
                      />
                      <span className="font-mono text-[13px] text-bone">{e.k}</span>
                    </div>
                    <p className="mt-1.5 pl-5 text-[13px] leading-relaxed text-dim">{e.v}</p>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-4 py-4">
                <p className="legend mb-2 text-[#838B98]">before you expose it</p>
                <p className="text-[13px] leading-relaxed text-[#B9BDC4]">
                  The route table has no auth and no rate limit. Put it behind a CDN limiter or a
                  token header before you share the URL, and keep the TMDb key in the dashboard —
                  never in the source.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============================= FOOTER ============================== */}
        <footer className="border-t border-line px-5 py-10 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
            <PatchMark size={30} />
            <div>
              <p className="legend-lg text-bone">ToonsWorld API</p>
              <p className="mt-2 font-mono text-[12px] text-dim">
                built against tooniboy.xyz · ToonStream
              </p>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-6">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-tally animate-lamp shadow-[0_0_9px_#FFB020]" />
                <span className="legend text-dim">rack idle</span>
              </span>
              <span className="legend text-[#838B98]">mit · 00–05</span>
            </div>
          </div>
          <p className="mt-8 max-w-3xl text-[12.5px] leading-relaxed text-[#8A8F98]">
            An indexer that reads public pages and returns references. It stores, hosts and
            re-transmits no media. ToonStream, Tooniboy and TMDb are third-party services; this
            project is not affiliated with or endorsed by them.
          </p>
        </footer>
      </main>
    </div>
  );
}


