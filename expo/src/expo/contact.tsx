import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { sendSupportMessage, type SupportMessage } from "../lib/support";
import { COPY, fill } from "./content";
import { errorMessage } from "./registrationOptions";

const EMPTY: SupportMessage = { name: "", email: "", subject: "", message: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LABELS: Record<keyof SupportMessage, string> = {
  name: "your name",
  email: "your email",
  subject: "a subject",
  message: "a message",
};

/** The Contact drop-down: a short intro beside the support form, all in one view. */
export function ContactDropBody({ onEvents }: { onEvents: () => void }) {
  const [form, setForm] = useState<SupportMessage>(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<keyof SupportMessage | null>(null);
  const [sentTo, setSentTo] = useState("");

  const set = (key: keyof SupportMessage) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setError("");
    if (invalid === key) setInvalid(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const missing = (Object.keys(LABELS) as (keyof SupportMessage)[]).find((k) => !form[k].trim());
    const bad = missing ?? (!EMAIL_RE.test(form.email.trim()) ? "email" : null);
    if (bad) {
      setInvalid(bad);
      setError(missing ? `Please add ${LABELS[bad]}.` : "Please enter a valid email address.");
      document.getElementById(`xf-c-${bad}`)?.focus();
      return;
    }
    setStatus("sending");
    setError("");
    try {
      await sendSupportMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setSentTo(form.email.trim());
      setForm(EMPTY);
      setStatus("sent");
    } catch (err) {
      console.error("Error sending support email:", err);
      setError(errorMessage(err, "Failed to send message. Please try again."));
      setStatus("idle");
    }
  };

  const field = (key: keyof SupportMessage, label: string, props: Record<string, string>) => (
    <div className="xf-cfield">
      <label htmlFor={`xf-c-${key}`}>{label}</label>
      {key === "message" ? (
        <textarea
          id={`xf-c-${key}`}
          rows={4}
          className={invalid === key ? "is-invalid" : ""}
          aria-invalid={invalid === key}
          value={form[key]}
          onChange={set(key)}
          {...props}
        />
      ) : (
        <input
          id={`xf-c-${key}`}
          className={invalid === key ? "is-invalid" : ""}
          aria-invalid={invalid === key}
          value={form[key]}
          onChange={set(key)}
          {...props}
        />
      )}
    </div>
  );

  return (
    <div className="xf-contact">
      <div className="xf-contact__intro">
        <p className="xf-drop__kicker">
          <span className="xf-dot" />
          {COPY.contactKicker}
        </p>
        <h2 className="xf-drop__title">
          {COPY.contactLine1} <em className="xf-serif">{COPY.contactLine2}</em>
        </h2>
        <p className="xf-contact__lede">{COPY.contactSheetSmall}</p>
        <ul className="xf-contact__help">
          <li>
            <span>Registering for a fair?</span>
            <button type="button" onClick={onEvents}>
              See all upcoming fairs →
            </button>
          </li>
          <li>
            <span>Already registered?</span>
            Open your fair and click <b>"Already registered for this event?"</b>
          </li>
          <li>
            <span>A university or exhibitor?</span>
            <Link to="/register-university">Register your institution →</Link>
          </li>
        </ul>
      </div>

      <div className="xf-contact__panel">
        {status === "sent" ? (
          <div className="xf-csent" role="status">
            <CheckCircle2 aria-hidden="true" />
            <p className="xf-csent__title">{COPY.contactSentTitle}</p>
            <p>{fill(COPY.contactSentBody, { email: sentTo || "your email" })}</p>
            <button type="button" onClick={() => setStatus("idle")}>
              {COPY.contactAnother}
            </button>
          </div>
        ) : (
          <form className="xf-cform" onSubmit={submit} noValidate>
            <div className="xf-cform__row">
              {field("name", "Name", { autoComplete: "name", placeholder: "John Doe" })}
              {field("email", "Email", { type: "email", autoComplete: "email", placeholder: "john@example.com" })}
            </div>
            {field("subject", "Subject", { placeholder: "How can we help you?" })}
            {field("message", "Message", { placeholder: "Describe your question…" })}
            {error && (
              <p className="xf-cform__error" role="alert">
                <AlertCircle aria-hidden="true" />
                {error}
              </p>
            )}
            <div className="xf-cform__actions">
              <button type="submit" className="xf-cform__send" disabled={status === "sending"}>
                {status === "sending" ? (
                  <>
                    <Loader2 className="rg-spin" aria-hidden="true" /> {COPY.contactSending}
                  </>
                ) : (
                  <>
                    {COPY.contactSend} <Send aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
