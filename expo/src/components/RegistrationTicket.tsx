import { format } from "date-fns";
import { QRCodeCanvas } from "qrcode.react";

interface RegistrationTicketProps {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  notes?: string;
  customFields?: Record<string, string | boolean>;
  eventName: string;
  eventDate?: string;
  eventVenue?: string;
  image_url?: string;
  confirmationNumber: string;
  guestId?: string;
  registeredAt: string;
}

const safeDate = (value?: string) => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

/** The confirmation ticket: a dark stub with a tear line, styled for the Expo sheet (.rt-*). */
export default function RegistrationTicket({
  firstName,
  lastName,
  email,
  phone,
  notes,
  customFields,
  eventName,
  eventDate,
  eventVenue,
  image_url,
  confirmationNumber,
  guestId,
  registeredAt,
}: RegistrationTicketProps) {
  const date = safeDate(eventDate);
  const at = safeDate(registeredAt);
  const answers = Object.entries(customFields ?? {}).filter(([label]) => label !== "Attendee Photo");

  return (
    <div id="printable-ticket" className="rt">
      <div className="rt__top">
        <div className="rt__row">
          <span className="rt__chip">
            <span className="rt__dot" /> Confirmed
          </span>
          <span className="rt__mono">Admit one</span>
        </div>
        <p className="rt__event">{eventName}</p>
        <dl className="rt__facts">
          {date && (
            <div>
              <dt>Date</dt>
              <dd>{format(date, "EEE d MMM yyyy")}</dd>
            </div>
          )}
          {eventVenue && (
            <div>
              <dt>Venue</dt>
              <dd>{eventVenue}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="rt__tear" aria-hidden="true" />

      <div className="rt__bottom">
        <div className="rt__who">
          {image_url && <img src={image_url} alt="Attendee" />}
          <div>
            <p className="rt__label">Attendee</p>
            <p className="rt__name">
              {firstName} {lastName}
            </p>
            <p className="rt__contact">{[email, phone].filter(Boolean).join(" · ")}</p>
          </div>
        </div>

        <div className="rt__code">
          <div className="rt__qr">
            <QRCodeCanvas value={guestId || confirmationNumber} size={104} level="H" includeMargin={false} />
          </div>
          <div>
            <p className="rt__label">Confirmation</p>
            <p className="rt__conf">{confirmationNumber}</p>
            {at && <p className="rt__mono">Registered {format(at, "d MMM yyyy · h:mm a")}</p>}
          </div>
        </div>

        {answers.length > 0 && (
          <dl className="rt__answers">
            {answers.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{typeof value === "boolean" ? (value ? "Yes" : "No") : value}</dd>
              </div>
            ))}
          </dl>
        )}

        {notes && <p className="rt__notes">“{notes}”</p>}
      </div>
    </div>
  );
}
