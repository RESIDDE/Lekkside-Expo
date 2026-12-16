import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { isBefore, startOfToday } from "date-fns";
import { publicSupabase, PUBLIC_FETCH_TIMEOUT_MS } from "../lib/supabase";
import { PortalAuthModal } from "../components/PortalAuthModal";
import { DropShell, EventsDropBody, type DropView } from "./drop";
import { ContactDropBody } from "./contact";
import { COPY, STUDENT_SIGNUP_ENABLED, cityOf, eventDate, pad2, shortTitle, type ExpoEvent } from "./content";
import { packWorld, tileMeta, type TileSpec } from "./layout";
import { FieldEngine } from "./engine";
import { TileBody, Word } from "./tiles";
import { IndexView, Sheet, type SheetData } from "./panels";
import { clockText, countdownParts, useNow } from "./time";
import "./expo.css";

const INK = "#0e0f0e";

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/** Viewport size, debounced. Height is bucketed so a phone's URL bar never re-packs the field. */
function useViewport() {
  const read = () => ({ vw: window.innerWidth, vh: Math.ceil(window.innerHeight / 200) * 200 });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    let timer = 0;
    const on = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = read();
        setVp((cur) => (cur.vw === next.vw && cur.vh === next.vh ? cur : next));
      }, 150);
    };
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      window.clearTimeout(timer);
    };
  }, []);
  return vp;
}

/** Bottom-right HUD readout: a countdown to the next fair, or the visitor's local time. */
function HudClock({ next }: { next: ExpoEvent | null }) {
  const now = useNow(1000);
  const d = next ? eventDate(next) : null;
  if (next && d && d.getTime() > now) {
    const p = countdownParts(d.getTime() - now);
    return (
      <>
        <span className="xf-coords__next">
          {COPY.clockNext} · {shortTitle(next)}
        </span>
        <b className="xf-coords__clock">
          {p.days}d {p.hms}
        </b>
      </>
    );
  }
  return (
    <>
      <span>{COPY.clockLocal}</span>
      <b className="xf-coords__clock">{clockText(now)}</b>
    </>
  );
}

export function ExpoPage() {
  // ─── data ───
  const [events, setEvents] = useState<ExpoEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await publicSupabase
          .from("events")
          .select("*")
          .order("date", { ascending: true })
          .abortSignal(AbortSignal.timeout(PUBLIC_FETCH_TIMEOUT_MS));
        if (error) throw error;
        if (!cancelled) setEvents(data || []);
      } catch (err) {
        console.error("Error fetching events:", err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retry = () => {
    setLoading(true);
    setLoadError(false);
    setReloadKey((k) => k + 1);
  };

  const { upcoming, past } = useMemo(() => {
    const today = startOfToday();
    const up: ExpoEvent[] = [];
    const done: ExpoEvent[] = [];
    for (const e of events) {
      const d = eventDate(e);
      (d && isBefore(d, today) ? done : up).push(e);
    }
    return { upcoming: up, past: done.reverse() }; // archive: most recent first
  }, [events]);
  const nextEvent = upcoming[0] ?? null;

  // ─── overlays ───
  const [portalOpen, setPortalOpen] = useState(false);
  const [sheetData, setSheetData] = useState<SheetData | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  // The drop-down keeps its last view while it slides away, so open and view are separate.
  const [dropOpen, setDropOpen] = useState(false);
  const [dropView, setDropView] = useState<DropView>("upcoming");
  const indexButtonRef = useRef<HTMLButtonElement>(null);

  const openDrop = (view: DropView) => {
    setIndexOpen(false);
    setDropView(view);
    setDropOpen(true);
  };
  const toggleDrop = (view: DropView) => {
    if (dropOpen && dropView === view) setDropOpen(false);
    else openDrop(view);
  };
  const closeIndex = () => {
    setIndexOpen(false);
    indexButtonRef.current?.focus({ preventScroll: true }); // focus must leave the index or it stays revealed
  };

  const openSheet = (data: SheetData) => {
    setSheetData(data);
    setSheetOpen(true);
  };
  const openEvent = (event: ExpoEvent, isPast: boolean, n: number, total: number) =>
    openSheet({ kind: "event", event, past: isPast, n, total });

  // ─── field ───
  const touch = useMedia("(hover: none) and (pointer: coarse)");
  const reducedMotion = useMedia("(prefers-reduced-motion: reduce)");
  const vp = useViewport();

  const specs = useMemo<TileSpec[]>(() => {
    const out: TileSpec[] = [
      { kind: "hero", id: "hero" },
      { kind: "intro", id: "intro" },
      { kind: "section", id: "sec-up", which: "upcoming", count: loading ? -1 : upcoming.length },
    ];
    let fairs: TileSpec[];
    if (loading) fairs = Array.from({ length: 6 }, (_, i): TileSpec => ({ kind: "skeleton", id: `sk-${i}` }));
    else if (loadError) fairs = [{ kind: "notice", id: "notice", tone: "error" }];
    else if (!upcoming.length) fairs = [{ kind: "notice", id: "notice", tone: "empty" }];
    else
      fairs = upcoming.map(
        (event, i): TileSpec => ({ kind: "event", id: `ev-${event.id}`, event, past: false, n: i + 1, total: upcoming.length }),
      );

    // Weave the portal, countdown and regions tiles between the first fairs, near the hero.
    const extras: TileSpec[] = STUDENT_SIGNUP_ENABLED ? [{ kind: "portal", id: "portal" }] : [];
    if (nextEvent) extras.push({ kind: "countdown", id: "countdown", event: nextEvent });
    extras.push({ kind: "regions", id: "regions" });
    fairs.forEach((t, i) => {
      out.push(t);
      if (i === 0 || i === 1 || i === 3) {
        const extra = extras.shift();
        if (extra) out.push(extra);
      }
    });
    out.push(...extras);

    if (past.length) {
      out.push({ kind: "section", id: "sec-past", which: "past", count: past.length });
      past.forEach((event, i) =>
        out.push({ kind: "event", id: `ev-${event.id}`, event, past: true, n: i + 1, total: past.length }),
      );
    }
    out.push({ kind: "partners", id: "partners" }, { kind: "contact", id: "contact" });
    return out;
  }, [loading, loadError, upcoming, past, nextEvent]);

  const world = useMemo(() => packWorld(specs, vp.vw, vp.vh), [specs, vp]);

  const stageRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const aimRef = useRef<HTMLDivElement>(null);
  const coordXRef = useRef<HTMLElement>(null);
  const coordYRef = useRef<HTMLElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const engineRef = useRef<FieldEngine | null>(null);
  const activateRef = useRef<(id: string) => void>(() => {});

  const activate = (id: string) => {
    const spec = specs.find((s) => s.id === id);
    if (!spec) return;
    switch (spec.kind) {
      case "event":
        openEvent(spec.event, spec.past, spec.n, spec.total);
        break;
      case "countdown":
        openEvent(spec.event, false, upcoming.indexOf(spec.event) + 1, upcoming.length);
        break;
      case "contact":
        openDrop("contact");
        break;
      case "portal":
        setPortalOpen(true);
        break;
      case "section":
        openDrop(spec.which);
        break;
      case "notice":
        if (spec.tone === "error") retry();
        break;
    }
  };

  useLayoutEffect(() => {
    activateRef.current = activate;
  });

  // The engine is created before the world is handed over (layout effects run in order).
  useLayoutEffect(() => {
    const engine = new FieldEngine({
      stage: stageRef.current!,
      label: labelRef.current!,
      aim: aimRef.current!,
      coordX: coordXRef.current!,
      coordY: coordYRef.current!,
      reducedMotion,
      onActivate: (id) => activateRef.current(id),
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [reducedMotion]);

  useLayoutEffect(() => {
    engineRef.current?.setWorld(world, nodes.current, world.heroId);
  }, [world, reducedMotion]);

  const paused = sheetOpen || indexOpen || portalOpen || dropOpen;
  useLayoutEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused, reducedMotion]);

  // ─── HUD actions ───
  const fly = (id: string) => {
    setSheetOpen(false);
    setIndexOpen(false);
    setDropOpen(false);
    engineRef.current?.flyTo(id);
  };

  // Escape closes the sheet first, then the drop-down, then the index.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheetOpen) setSheetOpen(false);
      else if (dropOpen) setDropOpen(false);
      else if (indexOpen) {
        setIndexOpen(false);
        indexButtonRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, dropOpen, indexOpen]);

  // SEO: describe each upcoming fair as a schema.org Event so Google can show it as an event result.
  useEffect(() => {
    if (!upcoming.length) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.dataset.expoEvents = "";
    script.textContent = JSON.stringify(
      upcoming.map((e) => {
        const city = cityOf(e);
        return {
          "@context": "https://schema.org",
          "@type": "EducationEvent",
          name: e.name,
          description: e.description || `Meet international universities in person at ${e.name}.`,
          startDate: e.date,
          eventStatus: "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          image: e.image_url ? [e.image_url] : undefined,
          location: {
            "@type": "Place",
            name: e.venue || city?.name || "To be announced",
            address: { "@type": "PostalAddress", addressLocality: city?.name, addressCountry: city?.country },
          },
          organizer: { "@type": "Organization", name: "Lekkside Education Fair", url: "https://www.lekksideexpo.com/" },
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
            availability: "https://schema.org/InStock",
            url: "https://www.lekksideexpo.com/",
          },
        };
      }),
    );
    document.head.appendChild(script);
    return () => script.remove();
  }, [upcoming]);

  // The field owns the whole window: no page scroll, dark browser chrome.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("xf-lock");
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = INK;
    document.head.appendChild(meta);
    return () => {
      root.classList.remove("xf-lock");
      meta.remove();
    };
  }, []);

  return (
    <>
      <div className={`xf${touch ? " is-touch" : ""}`}>
        <div className="xf-stage" ref={stageRef} aria-hidden="true">
          {world.tiles.map((t) => {
            const meta = tileMeta(t);
            return (
              <div
                key={t.id}
                ref={(el) => {
                  if (el) nodes.current.set(t.id, el);
                  else nodes.current.delete(t.id);
                }}
                className={`xf-tile xf-tile--${t.kind}`}
                data-tile={t.id}
                data-link={meta.link ? "" : undefined}
                data-label={meta.label}
                data-tag={meta.tag}
                style={{ width: t.w, height: t.h, "--w": `${t.w}px` } as CSSProperties}
              >
                <div className="xf-tile__in">
                  <TileBody tile={t} nextEvent={nextEvent} touch={touch} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="xf-vignette" aria-hidden="true" />
        <div className="xf-cross" aria-hidden="true" />
        <div className="xf-aim" ref={aimRef} aria-hidden="true" />

        <DropShell
          open={dropOpen}
          onClose={() => setDropOpen(false)}
          label={dropView === "contact" ? "Contact us" : "All fairs"}
        >
          {dropView === "contact" ? (
            <ContactDropBody onEvents={() => openDrop("upcoming")} />
          ) : (
            <EventsDropBody
              open={dropOpen}
              tab={dropView}
              onTab={openDrop}
              upcoming={upcoming}
              past={past}
              loading={loading}
              error={loadError}
              onRetry={retry}
              onOpenEvent={openEvent}
              vw={vp.vw}
            />
          )}
        </DropShell>

        <header className="xf-hud xf-hud--top">
          <button type="button" className="xf-mark" onClick={() => fly(world.heroId)} aria-label="Lekkside Expo, back to start">
            <img src="/lekkside-logo.png" alt="" />
            <span className="xf-mark__word">
              <Word />
            </span>
          </button>
          <div className="xf-hud__right">
            <nav className="xf-hud__nav" aria-label="Site">
              <button
                type="button"
                aria-expanded={dropOpen && dropView === "upcoming"}
                aria-pressed={dropOpen && dropView === "upcoming"}
                onClick={() => toggleDrop("upcoming")}
              >
                {COPY.navEvents}
                {upcoming.length > 0 && <span className="xf-hud__count">{pad2(upcoming.length)}</span>}
                <span className={`xf-caret${dropOpen && dropView === "upcoming" ? " is-up" : ""}`} aria-hidden="true" />
              </button>
              {past.length > 0 && (
                <button
                  type="button"
                  className="xf-hide-sm"
                  aria-expanded={dropOpen && dropView === "past"}
                  aria-pressed={dropOpen && dropView === "past"}
                  onClick={() => toggleDrop("past")}
                >
                  {COPY.navArchive}
                </button>
              )}
              <button
                type="button"
                className="xf-hide-sm"
                aria-expanded={dropOpen && dropView === "contact"}
                aria-pressed={dropOpen && dropView === "contact"}
                onClick={() => toggleDrop("contact")}
              >
                {COPY.navContact}
                <span className={`xf-caret${dropOpen && dropView === "contact" ? " is-up" : ""}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                ref={indexButtonRef}
                aria-pressed={indexOpen}
                onClick={() => {
                  setDropOpen(false);
                  setIndexOpen((o) => !o);
                }}
              >
                {COPY.navIndex}
              </button>
            </nav>
            <button
              type="button"
              className="xf-pill xf-pill--signal"
              aria-expanded={STUDENT_SIGNUP_ENABLED ? undefined : dropOpen && dropView === "upcoming"}
              onClick={() => (STUDENT_SIGNUP_ENABLED ? setPortalOpen(true) : toggleDrop("upcoming"))}
            >
              <span className="xf-dot xf-dot--ink" />
              {COPY.navRegister}
            </button>
          </div>
        </header>

        <footer className="xf-hud xf-hud--bottom" aria-hidden="true">
          <p className="xf-hint">
            <span className="xf-orbit">
              <span />
            </span>
            {touch ? COPY.hintTouch : COPY.hint}
          </p>
          <p className="xf-coords">
            <HudClock next={nextEvent} />
            <span className="xf-coords__xy">
              <span>·</span>
              <span>X</span>
              <b ref={coordXRef}>+0000</b>
              <span>Y</span>
              <b ref={coordYRef}>+0000</b>
            </span>
          </p>
        </footer>

        <div className="xf-label" ref={labelRef} aria-hidden="true" />

        <IndexView
          open={indexOpen}
          onRequestOpen={() => {
            setDropOpen(false);
            setIndexOpen(true);
          }}
          onClose={closeIndex}
          upcoming={upcoming}
          past={past}
          loading={loading}
          error={loadError}
          onRetry={retry}
          onOpenEvent={openEvent}
          onContact={() => openDrop("contact")}
          onPortal={STUDENT_SIGNUP_ENABLED ? () => setPortalOpen(true) : undefined}
        />

        <Sheet
          data={sheetData}
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onOpen={openSheet}
          onSeeUpcoming={() => {
            setSheetOpen(false);
            openDrop("upcoming");
          }}
        />
      </div>

      {portalOpen && (
        <PortalAuthModal onClose={() => setPortalOpen(false)} initialStep="signup" initialRole="student" />
      )}
    </>
  );
}
