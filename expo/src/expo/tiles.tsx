import { format } from "date-fns";
import {
  COPY,
  FALLBACK_IMAGE,
  PARTNERS,
  cityOf,
  eventDate,
  pad2,
  shortTitle,
  type ExpoEvent,
} from "./content";
import type { FillerVariant, PlacedTile } from "./layout";
import { countdownParts, useNow } from "./time";

interface BodyProps {
  tile: PlacedTile;
  nextEvent: ExpoEvent | null;
  touch: boolean;
}

export function TileBody({ tile, nextEvent, touch }: BodyProps) {
  switch (tile.kind) {
    case "hero":
      return <Hero nextEvent={nextEvent} touch={touch} />;
    case "intro":
      return <Intro />;
    case "section":
      return <Section which={tile.which} count={tile.count} />;
    case "event":
      return <EventTile event={tile.event} past={tile.past} n={tile.n} total={tile.total} />;
    case "skeleton":
      return <Skeleton />;
    case "regions":
      return <Regions />;
    case "partners":
      return <Partners />;
    case "portal":
      return <Portal />;
    case "contact":
      return <Contact touch={touch} />;
    case "countdown":
      return <Countdown event={tile.event} />;
    case "notice":
      return <Notice tone={tile.tone} />;
    case "filler":
      return <Filler variant={tile.variant} />;
  }
}

export function Word() {
  return (
    <span className="xf-word">
      <i>{COPY.wordAccent}</i>
      {COPY.wordRest}
      <sup>{COPY.wordTag}</sup>
    </span>
  );
}

function Hero({ nextEvent, touch }: { nextEvent: ExpoEvent | null; touch: boolean }) {
  const city = nextEvent ? cityOf(nextEvent) : null;
  return (
    <div className="xf-card xf-card--dark xf-hero">
      <div className="xf-row">
        <p className="xf-kicker">
          <span className="xf-dot" />
          {COPY.heroKicker}
        </p>
        {city && (
          <p className="xf-kicker xf-hero__coords">
            {COPY.clockNext} · {city.name}
            <span>{city.coords}</span>
          </p>
        )}
      </div>
      <div className="xf-hero__word">
        <Word />
      </div>
      <div className="xf-row xf-row--end">
        <p className="xf-hero__line">
          {COPY.heroLine1}
          <br />
          <em className="xf-serif">{COPY.heroLine2}</em>
        </p>
        <p className="xf-kicker xf-hero__hint">
          <span className="xf-orbit">
            <span />
          </span>
          {touch ? COPY.heroHintTouch : COPY.heroHint}
        </p>
      </div>
    </div>
  );
}

function Intro() {
  return (
    <div className="xf-card xf-card--paper">
      <p className="xf-kicker">{COPY.introKicker}</p>
      <div>
        <p className="xf-body">{COPY.introBody}</p>
        <p className="xf-body xf-serif xf-intro__accent">{COPY.introAccent}</p>
      </div>
      <p className="xf-kicker">{COPY.introFoot}</p>
    </div>
  );
}

function Section({ which, count }: { which: "upcoming" | "past"; count: number }) {
  const up = which === "upcoming";
  return (
    <div className="xf-card xf-card--outline">
      <p className="xf-kicker">
        {up ? COPY.upcomingKicker : COPY.pastKicker}
        {count >= 0 && ` · ${pad2(count)}`}
      </p>
      <div className="xf-title">
        {up ? COPY.upcomingLine1 : COPY.pastLine1}
        <br />
        <em className="xf-serif">{up ? COPY.upcomingLine2 : COPY.pastLine2}</em>
      </div>
      <p className="xf-kicker">{COPY.sectionFoot} ↘</p>
    </div>
  );
}

function EventTile({ event, past, n, total }: { event: ExpoEvent; past: boolean; n: number; total: number }) {
  const d = eventDate(event);
  const city = cityOf(event);
  return (
    <div className={`xf-event${past ? " is-past" : ""}`}>
      <div className="xf-event__media">
        <img src={event.image_url || FALLBACK_IMAGE} alt="" loading="lazy" decoding="async" draggable={false} />
        <span className="xf-chip">
          {!past && <span className="xf-dot" />}
          {past ? COPY.chipArchive : COPY.chipUpcoming}
        </span>
        <span className="xf-chip xf-chip--n">
          {pad2(n)}/{pad2(total)}
        </span>
      </div>
      <div className="xf-event__cap">
        <div className="xf-event__row">
          <span className="xf-event__title">{city?.name ?? event.name}</span>
          <span className="xf-event__date">
            {d ? format(d, past ? "MMM yyyy" : "d MMM") : "TBA"} <b>↗</b>
          </span>
        </div>
        <div className="xf-event__sub">{event.venue || city?.country || "Venue TBA"}</div>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="xf-event xf-skeleton">
      <div className="xf-event__media" />
      <div className="xf-event__cap">
        <span className="xf-skeleton__bar" />
        <span className="xf-skeleton__bar xf-skeleton__bar--short" />
      </div>
    </div>
  );
}

function Regions() {
  return (
    <div className="xf-card xf-card--dark">
      <p className="xf-kicker">
        {COPY.regionsKicker} · {pad2(COPY.regions.length)}
      </p>
      <ol className="xf-list">
        {COPY.regions.map((r, i) => (
          <li key={r}>
            <span>{pad2(i + 1)}</span>
            {r}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Partners() {
  return (
    <div className="xf-card xf-card--paper">
      <div>
        <p className="xf-kicker">
          {COPY.partnersKicker} · {pad2(PARTNERS.length)}
        </p>
        <div className="xf-title xf-title--sm">
          {COPY.partnersLine1} <em className="xf-serif">{COPY.partnersLine2}</em>
        </div>
      </div>
      <div className="xf-partners">
        {PARTNERS.map((p) => (
          <img key={p.logo} src={p.logo} alt="" loading="lazy" draggable={false} />
        ))}
      </div>
    </div>
  );
}

function Portal() {
  return (
    <div className="xf-card xf-card--signal">
      <p className="xf-kicker">{COPY.portalKicker}</p>
      <div className="xf-title">
        {COPY.portalLine1}
        <br />
        <em className="xf-serif">{COPY.portalLine2}</em>
      </div>
      <div className="xf-row xf-row--center">
        <span className="xf-cta-text">{COPY.portalFoot}</span>
        <span className="xf-arrow">↗</span>
      </div>
    </div>
  );
}

function Contact({ touch }: { touch: boolean }) {
  return (
    <div className="xf-card xf-card--paper">
      <p className="xf-kicker">{COPY.contactKicker}</p>
      <div className="xf-title">
        {COPY.contactLine1}
        <br />
        <em className="xf-serif">{COPY.contactLine2}</em>
      </div>
      <div className="xf-row xf-row--center">
        <span className="xf-kicker">{touch ? COPY.contactHint : COPY.labelContact}</span>
        <span className="xf-arrow xf-arrow--ink">↗</span>
      </div>
    </div>
  );
}

function Countdown({ event }: { event: ExpoEvent }) {
  const now = useNow(1000);
  const d = eventDate(event);
  const city = cityOf(event);
  const parts = d ? countdownParts(d.getTime() - now) : null;
  return (
    <div className="xf-card xf-card--dark">
      <p className="xf-kicker">
        <span className="xf-dot" />
        {COPY.countdownKicker} · {shortTitle(event)}
      </p>
      <div className="xf-countdown">
        {!parts ? (
          "TBA"
        ) : parts.done ? (
          "Now on"
        ) : (
          <>
            {parts.days}
            <small>d</small> {parts.hms}
          </>
        )}
      </div>
      <p className="xf-kicker">
        {d ? format(d, "EEE d MMM yyyy") : ""}
        {city ? ` · ${city.coords}` : ""}
      </p>
    </div>
  );
}

function Notice({ tone }: { tone: "error" | "empty" }) {
  const error = tone === "error";
  return (
    <div className="xf-card xf-card--outline">
      <p className="xf-kicker">{error ? COPY.errorKicker : COPY.emptyKicker}</p>
      <div className="xf-title xf-title--sm">{error ? COPY.errorTitle : COPY.emptyTitle}</div>
      <p className="xf-kicker">
        {error ? COPY.errorFoot : COPY.emptyFoot} {error ? "↻" : ""}
      </p>
    </div>
  );
}

const ARROWS = ["↖", "↑", "↗", "←", "", "→", "↙", "↓", "↘"];

function Filler({ variant }: { variant: FillerVariant }) {
  switch (variant) {
    case "further":
      return (
        <div className="xf-card xf-card--bare">
          <span />
          <div className="xf-title xf-title--lg">
            {COPY.fillerFurther1} <em className="xf-serif">{COPY.fillerFurther2}</em>
          </div>
        </div>
      );
    case "glyph":
      return (
        <div className="xf-card xf-card--dark xf-glyph">
          <em className="xf-serif">{COPY.wordAccent}</em>
        </div>
      );
    case "define":
      return (
        <div className="xf-card xf-card--paper">
          <p className="xf-kicker">{COPY.fillerDefineKicker}</p>
          <div className="xf-title">
            {COPY.fillerDefine1}
            <br />
            <em className="xf-serif">{COPY.fillerDefine2}</em>
          </div>
        </div>
      );
    case "compass":
      return (
        <div className="xf-card xf-card--outline xf-compass">
          <div className="xf-compass__grid">
            {ARROWS.map((a, i) => (
              <span key={i}>{a || <i className="xf-dot" />}</span>
            ))}
          </div>
          <p className="xf-kicker">{COPY.fillerCompass}</p>
        </div>
      );
    case "steps":
      return (
        <div className="xf-card xf-card--dark">
          <ol className="xf-list xf-list--big">
            {COPY.fillerSteps.map((s, i) => (
              <li key={s}>
                <span>{pad2(i + 1)}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      );
  }
}
