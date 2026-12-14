import { useEffect, useMemo, useRef, useState } from "react";
import { ENDPOINTS, buildQuery, samplePayload } from "../data/endpoints";

type Mode = "sim" | "live";
type Status = "idle" | "running" | "ok" | "error";

type Result = {
  status: Status;
  code: number | null;
  ms: number;
  payload: unknown;
  message?: string;
  simulated: boolean;
};

const IDLE: Result = {
  status: "idle",
  code: null,
  ms: 0,
  payload: null,
  simulated: false,
};

const METER_STEPS = 20;
const METER_CEILING = 1600; // ms — one full meter

/* -------------------------------------------------------------------------- */
/* JSON confidence monitor — escaped first, then tinted token by token         */
/* -------------------------------------------------------------------------- */

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function highlight(value: unknown): string {
  const raw = escapeHtml(JSON.stringify(value, null, 2) ?? "null");
  return raw.replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    (match, str, colon, literal, num) => {
      if (str) {
        return colon
          ? `<span class="text-bone">${str}</span><span class="text-[#8A8F98]">${colon}</span>`
          : `<span class="text-lit">${str}</span>`;
      }
      if (literal) return `<span class="text-rec">${literal}</span>`;
      if (num) return `<span class="text-signal">${num}</span>`;
      return match;
    },
  );
}

/* -------------------------------------------------------------------------- */

function Lamp({
  label,
  state,
}: {
  label: string;
  state: "off" | "amber" | "cyan" | "red" | "pulse";
}) {
  const tone =
    state === "amber"
      ? "bg-tally shadow-[0_0_9px_#FFB020]"
      : state === "cyan"
        ? "bg-signal shadow-[0_0_9px_#3BE0D0]"
        : state === "red"
          ? "bg-rec shadow-[0_0_9px_#E4483C]"
          : state === "pulse"
            ? "bg-tally shadow-[0_0_9px_#FFB020] animate-lamp"
            : "bg-line";

  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${tone}`} />
      <span className="legend text-dim">{label}</span>
    </span>
  );
}

function RackEar({ side }: { side: "left" | "right" }) {
  return (
    <div
      className={[
        "absolute top-0 hidden h-full w-7 flex-col items-center justify-between border-line py-3 md:flex",
        side === "left" ? "left-0 border-r" : "right-0 border-l",
      ].join(" ")}
    >
      <span className="screw h-3 w-3 rounded-full" />
      <span className="legend vertical-legend text-[#838B98]">tw-2400</span>
      <span className="screw h-3 w-3 rounded-full" />
    </div>
  );
}

export function Playground({
  endpointId,
  onSelect,
}: {
  endpointId: string;
  onSelect: (id: string) => void;
}) {
  const endpoint = useMemo(
    () => ENDPOINTS.find((e) => e.id === endpointId) ?? ENDPOINTS[0],
    [endpointId],
  );

  const [mode, setMode] = useState<Mode>("sim");
  const [baseUrl, setBaseUrl] = useState("https://toonsworld-api.vercel.app");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(endpoint.params.map((p) => [p.name, p.def])),
  );
  const [result, setResult] = useState<Result>(IDLE);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  // Reset field defaults whenever the selected route changes.
  useEffect(() => {
    setValues(Object.fromEntries(endpoint.params.map((p) => [p.name, p.def])));
    setResult(IDLE);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [endpoint]);

  const query = buildQuery(endpoint, values);
  const origin = baseUrl.replace(/\/$/, "") || "http://localhost:3000";
  const url = `${origin}${endpoint.path}${query}`;

  const run = async () => {
    if (timer.current) window.clearTimeout(timer.current);
    setResult({ ...IDLE, status: "running" });

    if (mode === "sim") {
      const delay = 340 + Math.round(Math.random() * 260);
      timer.current = window.setTimeout(() => {
        setResult({
          status: "ok",
          code: 200,
          ms: delay + 120,
          payload: samplePayload(endpoint),
          simulated: true,
        });
      }, delay);
      return;
    }

    const started = performance.now();
    try {
      const controller = new AbortController();
      const kill = window.setTimeout(() => controller.abort(), 20000);
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}${endpoint.path}${query}`, {
        signal: controller.signal,
      });
      window.clearTimeout(kill);
      const text = await res.text();
      const ms = Math.round(performance.now() - started);
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        payload = text.slice(0, 4000);
      }
      setResult({
        status: res.ok ? "ok" : "error",
        code: res.status,
        ms,
        payload,
        simulated: false,
        message: res.ok ? undefined : `Upstream responded ${res.status}`,
      });
    } catch (err) {
      setResult({
        status: "error",
        code: null,
        ms: Math.round(performance.now() - started),
        payload: null,
        simulated: false,
        message:
          err instanceof DOMException && err.name === "AbortError"
            ? "Request timed out after 20s."
            : `Cannot reach ${baseUrl}. Start it with  node api/index.js  or flip to SIM.`,
      });
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  const litSteps =
    result.ms > 0
      ? Math.max(1, Math.min(METER_STEPS, Math.round((result.ms / METER_CEILING) * METER_STEPS)))
      : 0;

  const body = highlight(result.payload);

  return (
    <div className="relative border border-line bg-face">
      <RackEar side="left" />
      <RackEar side="right" />

      <div className="md:mx-7">
        {/* ---------------- rack header ---------------- */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-4 py-3 md:px-6">
          <span className="legend-lg text-bone">Confidence monitor</span>
          <span className="legend text-[#838B98]">tw-2400</span>
          <span className="ml-auto flex flex-wrap items-center gap-4">
            <Lamp label="pwr" state="cyan" />
            <Lamp
              label="sig"
              state={
                result.status === "running"
                  ? "pulse"
                  : result.status === "ok"
                    ? "amber"
                    : "off"
              }
            />
            <Lamp label="err" state={result.status === "error" ? "red" : "off"} />
            <span className="legend border border-line px-2 py-1 text-dim">
              {mode === "sim" ? "sim" : "live"}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* ---------------- control side ---------------- */}
          <div className="border-b border-line px-4 py-5 md:px-6 lg:border-b-0 lg:border-r">
            <p className="legend mb-3 text-[#838B98]">Mode</p>
            <button
              type="button"
              onClick={() => setMode(mode === "sim" ? "live" : "sim")}
              className="relative mb-6 h-9 w-[148px] border border-line bg-void"
              aria-label="Toggle between simulated and live requests"
            >
              <span
                className={[
                  "absolute bottom-1 top-1 w-[70px] border border-tally bg-hi transition-[left] duration-150 ease-out",
                  mode === "live" ? "left-[75px]" : "left-1",
                ].join(" ")}
              />
              <span
                className={`legend absolute left-0 top-1/2 w-[64px] -translate-y-1/2 text-center ${mode === "sim" ? "text-tally" : "text-dim"}`}
              >
                sim
              </span>
              <span
                className={`legend absolute right-0 top-1/2 w-[64px] -translate-y-1/2 text-center ${mode === "live" ? "text-tally" : "text-dim"}`}
              >
                live
              </span>
            </button>

            <p className="legend mb-2 text-[#838B98]">Origin</p>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              disabled={mode === "sim"}
              spellCheck={false}
              aria-label="API base URL"
              className="mb-6 w-full border border-line bg-void px-2.5 py-2 font-mono text-[12px] text-bone outline-none transition-colors focus:border-tally disabled:text-[#838B98] disabled:opacity-60"
            />

            <p className="legend mb-2 text-[#838B98]">Route</p>
            <div className="mb-6 flex flex-col gap-1.5">
              {ENDPOINTS.map((ep) => (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => onSelect(ep.id)}
                  className={[
                    "flex items-center gap-2 border px-2.5 py-2 text-left font-mono text-[12px] transition-colors",
                    ep.id === endpoint.id
                      ? "border-tally bg-tally/10 text-lit"
                      : "border-line text-dim hover:border-etch hover:text-bone",
                  ].join(" ")}
                >
                  <span className="legend text-[#838B98]">{ep.num}</span>
                  <span className="truncate">{ep.path}</span>
                </button>
              ))}
            </div>

            {endpoint.params.length > 0 && (
              <>
                <p className="legend mb-2 text-[#838B98]">Parameters</p>
                <div className="mb-6 flex flex-col gap-3">
                  {endpoint.params.map((p) => (
                    <label key={p.name} className="block">
                      <span className="legend mb-1.5 block text-dim">{p.name}</span>
                      <input
                        value={values[p.name] ?? ""}
                        onChange={(e) =>
                          setValues((v) => ({ ...v, [p.name]: e.target.value }))
                        }
                        placeholder={p.placeholder}
                        spellCheck={false}
                        className="w-full border border-line bg-void px-2.5 py-2 font-mono text-[12px] text-bone outline-none transition-colors placeholder:text-[#838B98] focus:border-tally"
                      />
                    </label>
                  ))}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={run}
              disabled={result.status === "running"}
              className="group flex h-12 w-full items-center justify-center gap-3 bg-tally font-display text-[13px] font-semibold uppercase tracking-[0.24em] text-void transition-all hover:bg-lit active:translate-y-px disabled:cursor-wait disabled:bg-etch disabled:text-face"
            >
              <span
                className={[
                  "h-2.5 w-2.5 rounded-full bg-void",
                  result.status === "running" ? "animate-lamp" : "",
                ].join(" ")}
              />
              {result.status === "running" ? "routing" : "run"}
            </button>

            <button
              type="button"
              onClick={copy}
              className="mt-2 h-10 w-full border border-line font-mono text-[12px] text-dim transition-colors hover:border-etch hover:text-bone"
            >
              {copied ? "copied ✓" : "copy request url"}
            </button>
          </div>

          {/* ---------------- monitor side ---------------- */}
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-4 py-3 md:px-6">
              <span
                className={[
                  "font-mono text-[12px] font-medium",
                  result.status === "running"
                    ? "text-tally"
                    : result.code
                      ? result.code < 400
                        ? "text-signal"
                        : "text-rec"
                      : result.status === "error"
                        ? "text-rec"
                        : "text-dim",
                ].join(" ")}
              >
                {result.status === "running"
                  ? "···"
                  : result.code
                    ? `${result.code} ${result.code < 400 ? "OK" : "ERR"}`
                    : result.status === "error"
                      ? "NO SIGNAL"
                      : "—"}
              </span>

              <span className="flex items-center gap-2">
                <span className="legend text-[#838B98]">latency</span>
                <span className="flex gap-[3px]" aria-hidden="true">
                  {Array.from({ length: METER_STEPS }).map((_, i) => (
                    <span
                      key={i}
                      className={[
                        "h-3.5 w-[5px] transition-colors duration-150",
                        i < litSteps
                          ? i > METER_STEPS - 4
                            ? "bg-rec"
                            : "bg-tally"
                          : "bg-line",
                      ].join(" ")}
                    />
                  ))}
                </span>
                <span className="tabular font-mono text-[12px] text-bone">
                  {result.ms > 0 ? `${result.ms} ms` : "—"}
                </span>
              </span>

              <span className="ml-auto max-w-full truncate font-mono text-[11px] text-dim">
                {url}
              </span>
            </div>

            <div className="relative min-h-[340px] flex-1 overflow-hidden lg:min-h-[440px]">
              {result.status === "idle" || result.status === "running" ? (
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center gap-3 px-6 text-center lg:min-h-[440px]">
                  <span
                    className={[
                      "h-3 w-3 rounded-full",
                      result.status === "running" ? "bg-tally animate-lamp" : "bg-line",
                    ].join(" ")}
                  />
                  <p className="legend text-dim">
                    {result.status === "running" ? "routing signal…" : "no signal — press run"}
                  </p>
                  <p className="max-w-sm font-mono text-[12px] leading-relaxed text-[#838B98]">
                    {mode === "sim"
                      ? "SIM plays back a payload recorded from a real run against tooniboy.xyz."
                      : `LIVE issues a real request to ${baseUrl}.`}
                  </p>
                </div>
              ) : result.payload === null ? (
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center gap-4 px-6 text-center lg:min-h-[440px]">
                  <span className="legend-lg text-rec">fault</span>
                  <p className="max-w-md font-mono text-[13px] leading-relaxed text-bone">
                    {result.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMode("sim")}
                    className="border border-tally px-4 py-2 font-mono text-[12px] text-tally transition-colors hover:bg-tally hover:text-void"
                  >
                    switch to sim and run again
                  </button>
                </div>
              ) : (
                <div className="animate-snap">
                  {result.status === "error" && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rec/60 bg-rec/10 px-4 py-2.5 md:px-6">
                      <span className="legend text-rec">fault</span>
                      <span className="font-mono text-[12px] text-bone">
                        {result.message ?? "request failed"}
                      </span>
                    </div>
                  )}
                  <pre
                    className="monitor scrollbar-thin h-full max-h-[520px] overflow-auto px-4 py-4 font-mono text-[12.5px] leading-[1.65] md:px-6"
                    dangerouslySetInnerHTML={{ __html: body }}
                  />
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.035] to-transparent animate-sweep"
                    aria-hidden="true"
                  />
                  {result.simulated && (
                    <span className="pointer-events-none absolute bottom-3 right-4 legend border border-etch px-2 py-1 text-etch">
                      recorded payload
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line px-4 py-3 md:px-6">
          <span className="legend text-[#838B98]">route</span>
          <span className="font-mono text-[12px] text-lit">
            {endpoint.method} {endpoint.path}
          </span>
          <span className="legend text-[#838B98]">returns</span>
          <span className="font-mono text-[12px] text-dim">{endpoint.returns}</span>
        </div>
      </div>
    </div>
  );
}
