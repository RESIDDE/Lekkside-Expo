import { useEffect, useRef, type ReactNode } from "react";
import { format } from "date-fns";
import {
  COPY,
  FALLBACK_IMAGE,
  PARTNERS,
  cityOf,
  eventDate,
  fill,
  pad2,
  type ExpoEvent,
} from "./content";
import { Word } from "./tiles";
import { RegistrationFlow } from "./RegistrationFlow";

export type EventPreview = { kind: "event"; event: ExpoEvent; past: boolean; n: number; total: number };
export type SheetData = EventPreview | { kind: "register"; event: ExpoEvent; from: EventPreview | null };

// ─── SheetShell: the paper panel that slides in from the right (from the bottom on phones) ──
interface ShellProps {
  open: boolean;
  onClose: () => void;
  variant?: "register";
  /** Scrolls the panel back to the top whenever this changes. */
  resetKey?: string;
  children: ReactNode;
}

export function SheetShell({ open, onClose, variant, resetKey, children }: ShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Move focus into the panel while it's open (Tab reaches Close first), and hand it back afterwards.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [resetKey]);

  return (
    <aside
      className={`xf-sheet${open ? " is-open" : ""}${variant ? ` xf-sheet--${variant}` : ""}`}
      data-sheet
      inert={!open}
    >
      <div className="xf-sheet__backdrop" onClick={onClose} />
      <div
        className="xf-sheet__panel"
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="xf-sheet-title"
      >
        <button type="button" className="xf-sheet__close" onClick={onClose}>
          {COPY.sheetClose} <span aria-hidden="true">×</span>
        </button>
        <div className="xf-sheet__body">{children}</div>
      </div>
    </aside>
  );
}

// ─── Sheet: an event preview, or the registration flow ──
interface SheetProps {
  data: SheetData | null;
  open: boolean;
  onClose: () => void;
  /** Swap what the open sheet shows (preview → registration → back). */
  onOpen: (data: SheetData) => void;
  onSeeUpcoming: () => void;
}

export function Sheet({ data, open, onClose, onOpen, onSeeUpcoming }: SheetProps) {
  const key = data ? `${data.kind}-${data.event.id}` : "none";
  const variant = data?.kind === "register" ? "register" : undefined;
  return (
    <SheetShell open={open} onClose={onClose} variant={variant} resetKey={key}>
      <div className="xf-sheet__swap" key={key}>
        {data?.kind === "event" && (
          <EventSheet
            {...data}
            onRegister={() => onOpen({ kind: "register", event: data.event, from: data })}
            onSeeUpcoming={onSeeUpcoming}
          />
        )}
        {data?.kind === "register" && (
          <RegistrationFlow
            event={data.event}
            onClose={onClose}
            onBack={data.from ? () => onOpen(data.from as EventPreview) : undefined}
          />
        )}
      </div>
    </SheetShell>
  );
}

function EventSheet({
  event,
  past,
  n,
  total,
  onRegister,
  onSeeUpcoming,
}: {
  event: ExpoEvent;
  past: boolean;
  n: number;
  total: number;
  onRegister: () => void;
  onSeeUpcoming: () => void;
}) {
  const d = eventDate(event);
  const city = cityOf(event);
  const kicker = past
    ? fill(COPY.sheetArchiveKicker, { when: d ? format(d, "MMMM yyyy") : "TBA" })
    : fill(COPY.sheetEventKicker, { n: pad2(n), total: pad2(total) });

  return (
    <>
      <div className="xf-sheet__media">
        <img src={event.image_url || FALLBACK_IMAGE} alt={`${event.name} flyer`} />
      </div>
      <p className="xf-sheet__kicker">{kicker}</p>
      <h2 id="xf-sheet-title" className="xf-sheet__title">
        {event.name}
      </h2>
      {event.description && <p className="xf-sheet__desc">{event.description}</p>}
      <dl className="xf-sheet__facts">
        <dt>{COPY.sheetDate}</dt>
        <dd>{d ? format(d, "EEEE d MMMM yyyy") : "To be announced"}</dd>
        <dt>{COPY.sheetVenue}</dt>
        <dd>{event.venue || "To be announced"}</dd>
        {city && (
          <>
            <dt>{COPY.sheetCity}</dt>
            <dd>
              {city.name}, {city.country}
              <span className="xf-sheet__coords">{city.coords}</span>
            </dd>
          </>
        )}
        {event.capacity ? (
          <>
            <dt>{COPY.sheetCapacity}</dt>
            <dd>{event.capacity.toLocaleString()} seats</dd>
          </>
        ) : null}
      </dl>
      {past ? (
        <>
          <p className="xf-sheet__small">{COPY.sheetPastNote}</p>
          <button type="button" className="xf-sheet__cta" onClick={onSeeUpcoming}>
            {COPY.sheetPastCta} <span aria-hidden="true">↗</span>
          </button>
        </>
      ) : (
        <button type="button" className="xf-sheet__cta" onClick={onRegister}>
          {COPY.sheetCta} <span aria-hidden="true">↗</span>
        </button>
      )}
    </>
  );
}

// ─── Index: the whole field as a plain list (screen readers, keyboard, "Index" button) ──
interface IndexProps {
  open: boolean;
  /** Keyboard focus reached the hidden index: treat it as opened. */
  onRequestOpen: () => void;
  onClose: () => void;
  upcoming: ExpoEvent[];
  past: ExpoEvent[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenEvent: (event: ExpoEvent, past: boolean, n: number, total: number) => void;
  onContact: () => void;
  /** Omitted while student sign-up is hidden. */
  onPortal?: () => void;
}

export function IndexView({
  open,
  onRequestOpen,
  onClose,
  upcoming,
  past,
  loading,
  error,
  onRetry,
  onOpenEvent,
  onContact,
  onPortal,
}: IndexProps) {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (open && root && !root.contains(document.activeElement)) root.focus({ preventScroll: true });
  }, [open]);

  const list = (events: ExpoEvent[], isPast: boolean) => (
    <ul className="xf-index__events">
      {events.map((e, i) => {
        const d = eventDate(e);
        return (
          <li key={e.id}>
            <button type="button" className="xf-index__event" onClick={() => onOpenEvent(e, isPast, i + 1, events.length)}>
              <span className="xf-index__date">{d ? format(d, "d MMM yyyy") : "TBA"}</span>
              <span className="xf-index__name">{e.name}</span>
              <span className="xf-index__venue">{e.venue}</span>
              <span className="xf-index__go">
                {isPast ? COPY.indexView : COPY.indexRegister} ↗
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section
      ref={rootRef}
      tabIndex={-1}
      className={`xf-index${open ? " is-open" : ""}`}
      data-xf-index
      aria-label="Lekkside Expo index"
      onFocus={(e) => {
        if (!open && e.target !== e.currentTarget && e.target.matches(":focus-visible")) onRequestOpen();
      }}
    >
      <div className="xf-index__inner">
        <div className="xf-index__top">
          <p className="xf-index__label">{COPY.indexTitle}</p>
          <button type="button" className="xf-pill" onClick={onClose}>
            {COPY.sheetClose} <span aria-hidden="true">×</span>
          </button>
        </div>

        <h1 className="xf-index__word">
          <Word />
        </h1>
        <p className="xf-index__lede">{COPY.indexLede}</p>

        <h2>Upcoming fairs</h2>
        {loading ? (
          <p>Loading fairs…</p>
        ) : error ? (
          <p>
            {COPY.errorTitle}{" "}
            <button type="button" className="xf-index__link" onClick={onRetry}>
              {COPY.labelRetry}
            </button>
          </p>
        ) : upcoming.length === 0 ? (
          <p>{COPY.emptyTitle}</p>
        ) : (
          list(upcoming, false)
        )}

        {past.length > 0 && (
          <>
            <h2>Archive</h2>
            {list(past, true)}
          </>
        )}

        <h2>{COPY.introKicker}</h2>
        <p>
          {COPY.introBody} {COPY.introAccent}
        </p>

        <h2>{COPY.regionsKicker}</h2>
        <p>{COPY.regions.join(" · ")}</p>

        <h2>{COPY.partnersKicker}</h2>
        <div className="xf-index__partners">
          {PARTNERS.map((p) => (
            <img key={p.logo} src={p.logo} alt={p.name} loading="lazy" />
          ))}
        </div>

        <h2>{COPY.contactKicker}</h2>
        <div className="xf-index__actions">
          <button type="button" className="xf-pill" onClick={onContact}>
            {COPY.labelContact} <span aria-hidden="true">↗</span>
          </button>
          {onPortal && (
            <button type="button" className="xf-pill xf-pill--signal" onClick={onPortal}>
              {COPY.labelPortal} <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
