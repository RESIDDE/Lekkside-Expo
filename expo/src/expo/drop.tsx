import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { format } from "date-fns";
import { COPY, FALLBACK_IMAGE, cityOf, eventDate, pad2, type ExpoEvent } from "./content";

export type DropView = "upcoming" | "past" | "contact";

/** The panel that drops down from the top under the HUD (Events, Archive, Contact). */
export function DropShell({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Focus moves into the panel while it's open and back to where it was afterwards.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, [open]);

  return (
    <div className={`xf-drop${open ? " is-open" : ""}`} data-xf-drop inert={!open}>
      <div className="xf-drop__backdrop" onClick={onClose} />
      <div className="xf-drop__panel" ref={panelRef} tabIndex={-1} role="dialog" aria-label={label}>
        <div className="xf-drop__inner">{children}</div>
      </div>
    </div>
  );
}

interface EventsProps {
  open: boolean;
  tab: "upcoming" | "past";
  onTab: (tab: "upcoming" | "past") => void;
  upcoming: ExpoEvent[];
  past: ExpoEvent[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenEvent: (event: ExpoEvent, past: boolean, n: number, total: number) => void;
  vw: number;
}

/**
 * Every fair lined up at once, sized so the whole set fits the screen without scrolling.
 * Cards share the field's tile design.
 */
export function EventsDropBody({ open, tab, onTab, upcoming, past, loading, error, onRetry, onOpenEvent, vw }: EventsProps) {
  const up = tab === "upcoming";
  const list = up ? upcoming : past;
  const count = loading ? 6 : list.length;
  const cols = Math.max(1, Math.min(count, vw >= 1100 ? 6 : 3));
  const rows = Math.max(1, Math.ceil(count / cols));

  return (
    <>
      <div className="xf-drop__head">
        <div>
          <p className="xf-drop__kicker">
            <span className="xf-dot" />
            {up ? COPY.upcomingKicker : COPY.pastKicker}
            {!loading && ` · ${pad2(list.length)}`}
          </p>
          <h2 className="xf-drop__title">
            {up ? COPY.upcomingLine1 : COPY.pastLine1} <em className="xf-serif">{up ? COPY.upcomingLine2 : COPY.pastLine2}</em>
          </h2>
        </div>
        <div className="xf-drop__tabs" role="tablist" aria-label="Fairs">
          <button type="button" role="tab" aria-selected={up} className={up ? "is-active" : ""} onClick={() => onTab("upcoming")}>
            {COPY.upcomingKicker} <span>{pad2(upcoming.length)}</span>
          </button>
          {past.length > 0 && (
            <button type="button" role="tab" aria-selected={!up} className={!up ? "is-active" : ""} onClick={() => onTab("past")}>
              {COPY.pastKicker} <span>{pad2(past.length)}</span>
            </button>
          )}
        </div>
      </div>

      {error && up ? (
        <p className="xf-drop__empty">
          {COPY.errorTitle}{" "}
          <button type="button" onClick={onRetry}>
            {COPY.labelRetry} ↻
          </button>
        </p>
      ) : !loading && list.length === 0 ? (
        <p className="xf-drop__empty">{COPY.emptyTitle}</p>
      ) : (
        <ul
          className="xf-drop__grid"
          key={open ? tab : "closed"} /* remount on open so the cards drop in again */
          style={{ "--cols": cols, "--rows": rows } as CSSProperties}
        >
          {loading
            ? Array.from({ length: 6 }, (_, i) => (
                <li key={i} style={{ "--i": i } as CSSProperties}>
                  <span className="xf-drop__card is-skeleton">
                    <span className="xf-drop__media" />
                    <span className="xf-skeleton__bar" />
                  </span>
                </li>
              ))
            : list.map((event, i) => {
                const d = eventDate(event);
                const city = cityOf(event);
                return (
                  <li key={event.id} style={{ "--i": i } as CSSProperties}>
                    <button
                      type="button"
                      className={`xf-drop__card${up ? "" : " is-past"}`}
                      onClick={() => onOpenEvent(event, !up, i + 1, list.length)}
                    >
                      <span className="xf-drop__media">
                        <img src={event.image_url || FALLBACK_IMAGE} alt="" loading="lazy" decoding="async" />
                        <span className="xf-chip xf-chip--n">
                          {pad2(i + 1)}/{pad2(list.length)}
                        </span>
                      </span>
                      <span className="xf-drop__row">
                        <span className="xf-drop__city">{city?.name ?? event.name}</span>
                        <span className="xf-drop__date">
                          {d ? format(d, up ? "d MMM" : "MMM yyyy") : "TBA"} <b>↗</b>
                        </span>
                      </span>
                      <span className="xf-drop__venue">{event.venue || city?.country || ""}</span>
                    </button>
                  </li>
                );
              })}
        </ul>
      )}
    </>
  );
}
