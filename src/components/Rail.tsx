import { useEffect, useState } from "react";
import panel from "../assets/panel.jpg?inline";

export const SECTIONS = [
  { id: "overview", num: "00", label: "Overview" },
  { id: "quickstart", num: "01", label: "Quickstart" },
  { id: "console", num: "02", label: "Console" },
  { id: "endpoints", num: "03", label: "Endpoints" },
  { id: "signal", num: "04", label: "Signal" },
  { id: "deploy", num: "05", label: "Deploy" },
];

/** The routing mark: a patch plug entering a jack field. Drawn, not generated. */
export function PatchMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" stroke="#2A2F37" strokeWidth="2" />
      <circle cx="24" cy="24" r="14.5" stroke="#B87A0E" strokeWidth="2" />
      <path
        d="M24 3.5v9M24 35.5v9M3.5 24h9M35.5 24h9"
        stroke="#2A2F37"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M24 12.5c4.7 0 8.5 3.8 8.5 8.5S28.7 29.5 24 29.5 15.5 25.7 15.5 21 19.3 12.5 24 12.5Z"
        fill="#FFB020"
      />
      <circle cx="24" cy="21" r="3.4" fill="#0E1013" />
      <path d="M24 21h11.5" stroke="#FFB020" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function useActiveSection() {
  const [active, setActive] = useState(SECTIONS[0].id);

  useEffect(() => {
    const nodes = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      Boolean,
    ) as HTMLElement[];
    if (!nodes.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-40% 0px -50% 0px", threshold: [0, 0.25, 0.6, 1] },
    );

    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  return active;
}

/** Fixed patch-bay rail — numbered jacks with a lit signal line down the left. */
export function Rail() {
  const active = useActiveSection();
  const activeIndex = Math.max(
    0,
    SECTIONS.findIndex((s) => s.id === active),
  );
  const progress = ((activeIndex + 0.5) / SECTIONS.length) * 100;

  return (
    <aside className="fixed left-0 top-0 bottom-0 z-40 hidden w-[92px] flex-col border-r border-line bg-face lg:flex">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16] mix-blend-overlay"
        style={{
          backgroundImage: `url(${panel})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        aria-hidden="true"
      />
      <div className="grid-etch pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />

      <div className="relative flex h-[92px] shrink-0 items-center justify-center border-b border-line">
        <PatchMark />
      </div>

      <div className="relative flex-1 py-8">
        {/* signal bus */}
        <div className="absolute bottom-8 left-[30px] top-8 w-px bg-line" aria-hidden="true" />
        <div
          className="absolute left-[30px] top-8 w-px bg-tally transition-[height] duration-300 ease-out"
          style={{ height: `calc(${progress}% - 2rem)`, boxShadow: "0 0 8px #FFB020" }}
          aria-hidden="true"
        />

        <ul className="relative flex h-full min-h-0 flex-col justify-center gap-6 overflow-y-auto py-1 [scrollbar-width:none]">
          {SECTIONS.map((s, i) => {
            const on = i <= activeIndex;
            const isActive = s.id === active;
            return (
              <li key={s.id} className="relative">
                <a
                  href={`#${s.id}`}
                  title={`${s.num} — ${s.label}`}
                  className="group flex items-center gap-3 pl-[18px]"
                  aria-current={isActive ? "true" : undefined}
                >
                  <span
                    className={[
                      "relative z-10 flex h-[25px] w-[25px] items-center justify-center rounded-full border transition-all duration-150",
                      isActive
                        ? "border-tally bg-tally shadow-[0_0_14px_rgba(255,176,32,0.65)]"
                        : on
                          ? "border-etch bg-face"
                          : "border-line bg-face",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "h-[7px] w-[7px] rounded-full transition-colors",
                        isActive ? "bg-void" : on ? "bg-tally" : "bg-line",
                      ].join(" ")}
                    />
                  </span>
                  <span
                    className={[
                      "legend vertical-legend py-1 transition-colors duration-150",
                      isActive ? "text-bone" : "text-dim group-hover:text-lit",
                    ].join(" ")}
                  >
                    {s.num} {s.label}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="relative flex h-[74px] shrink-0 items-center justify-center border-t border-line">
        <span className="legend text-dim">v1.0</span>
      </div>
    </aside>
  );
}

/** Small-screen counterpart: a sticky jack strip instead of the fixed rail. */
export function MobileBar() {
  const active = useActiveSection();

  return (
    <div className="sticky top-0 z-40 border-b border-line bg-face/95 backdrop-blur lg:hidden">
      <div className="flex items-center gap-3 px-4 py-3">
        <PatchMark size={24} />
        <span className="legend-lg text-bone">ToonsWorld API</span>
        <span className="ml-auto flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-signal shadow-[0_0_8px_#3BE0D0]" />
          <span className="legend text-dim">on air</span>
        </span>
      </div>
      <div className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className={[
              "legend shrink-0 whitespace-nowrap border px-3 py-2 transition-colors",
              s.id === active
                ? "border-tally text-tally"
                : "border-line text-dim",
            ].join(" ")}
          >
            {s.num} {s.label}
          </a>
        ))}
      </div>
    </div>
  );
}
