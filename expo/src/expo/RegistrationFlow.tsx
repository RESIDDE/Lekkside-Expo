import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { supabase, publicSupabase, PUBLIC_FETCH_TIMEOUT_MS } from "../lib/supabase";
import RegistrationTicket from "../components/RegistrationTicket";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { FALLBACK_IMAGE, cityOf, eventDate, type ExpoEvent } from "./content";
import {
  BUDGET_RANGES,
  COUNTRIES_LIST,
  EDUCATION_LEVELS,
  FUNDING_SOURCES,
  SOURCES,
  STUDY_LEVELS,
  errorMessage,
  fieldsOf,
  isStudentForm,
  pickForms,
  prefill,
  startDates,
  studentFieldType,
  type CustomField,
  type EventForm,
  type FieldValue,
} from "./registrationOptions";

type Person = { firstName: string; lastName: string; email: string; phone: string; notes: string };
const EMPTY_PERSON: Person = { firstName: "", lastName: "", email: "", phone: "", notes: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function fetchForms(eventId: string) {
  const { data, error } = await publicSupabase
    .from("event_forms")
    .select("*")
    .eq("event_id", eventId)
    .eq("is_active", true)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .abortSignal(AbortSignal.timeout(PUBLIC_FETCH_TIMEOUT_MS));
  if (error) throw error;
  return pickForms((data as EventForm[]) ?? []);
}

async function fetchEventNames() {
  const { data, error } = await publicSupabase.from("events").select("id, name").order("date", { ascending: false });
  if (error) throw error;
  return ((data as { id: string; name: string }[]) ?? []).map((e) => e.name);
}

const STEPS = {
  basics: { label: "Preferences", title: "Registration preferences", sub: "Please provide your initial details." },
  plans: { label: "Study plans", title: "Educational plans", sub: "Help us understand your academic goals." },
  questions: { label: "Questions", title: "Registration preferences", sub: "Please provide your initial details." },
  contact: { label: "Your details", title: "Identity & contact", sub: "Final step! Secure your registration." },
};

interface Props {
  event: ExpoEvent;
  onClose: () => void;
  /** Back to the event preview, when the form was opened from it. */
  onBack?: () => void;
}

/**
 * The event registration flow, drawn as the body of a sheet: form picker → steps → email code
 * → ticket, plus the "already registered" sign-in path. The sheet around it is the caller's.
 */
export function RegistrationFlow({ event, onClose, onBack }: Props) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<EventForm | null>(null);
  const [availableForms, setAvailableForms] = useState<EventForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [formLoadError, setFormLoadError] = useState(false);
  const [eventNames, setEventNames] = useState<string[]>([]);

  const [currentStep, setCurrentStep] = useState(0);
  const [person, setPerson] = useState<Person>(EMPTY_PERSON);
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [stepError, setStepError] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null); // field id (or person key) to highlight
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // ticket
  const [confirmationNumber, setConfirmationNumber] = useState("");
  const [guestId, setGuestId] = useState("");
  const [registeredAt, setRegisteredAt] = useState("");
  const [submittedFields, setSubmittedFields] = useState<Record<string, FieldValue>>({});

  // email verification
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "verified" | "error">("idle");
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  // photo
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");

  // "already registered"
  const [isChecking, setIsChecking] = useState(false);
  const [checkEmail, setCheckEmail] = useState("");
  const [checkStatus, setCheckStatus] = useState<"idle" | "checking_email" | "sending_otp" | "otp_sent" | "error">("idle");
  const [checkError, setCheckError] = useState("");
  const [checkOtp, setCheckOtp] = useState("");
  const [checkOtpError, setCheckOtpError] = useState("");
  const [isVerifyingCheckOtp, setIsVerifyingCheckOtp] = useState(false);
  const [checkResendCountdown, setCheckResendCountdown] = useState(0);

  // ─── loading ───
  useEffect(() => {
    let cancelled = false;
    fetchForms(event.id)
      .then(({ available, chosen }) => {
        if (cancelled) return;
        setAvailableForms(available);
        setForm(chosen);
        setValues(prefill(chosen, event.name));
      })
      .catch((err) => {
        console.error("Error fetching form:", err);
        if (!cancelled) setFormLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    fetchEventNames()
      .then((names) => !cancelled && setEventNames(names))
      .catch((err) => console.error("Error fetching all events:", err));
    return () => {
      cancelled = true;
    };
  }, [event.id, event.name]);

  const retryLoad = () => {
    setLoading(true);
    setFormLoadError(false);
    fetchForms(event.id)
      .then(({ available, chosen }) => {
        setAvailableForms(available);
        setForm(chosen);
        setValues(prefill(chosen, event.name));
      })
      .catch((err) => {
        console.error("Error fetching form:", err);
        setFormLoadError(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const t = window.setTimeout(() => setResendCountdown((r) => r - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendCountdown]);

  useEffect(() => {
    if (checkResendCountdown <= 0) return;
    const t = window.setTimeout(() => setCheckResendCountdown((r) => r - 1), 1000);
    return () => window.clearTimeout(t);
  }, [checkResendCountdown]);

  // ─── steps ───
  const customFields = fieldsOf(form);
  const isStudent = isStudentForm(form);
  // A non-student form with no questions starts straight on the contact step.
  const firstStep = !isStudent && customFields.length === 0 ? 1 : 0;
  const step = Math.max(firstStep, currentStep);
  const lastStep = isStudent ? 2 : 1;
  const isLastStep = step >= lastStep;
  const totalSteps = lastStep - firstStep + 1;
  const stepNumber = step - firstStep + 1;

  const scrollToTop = () =>
    rootRef.current?.closest(".xf-sheet__panel")?.scrollTo({ top: 0, behavior: "smooth" });

  const missingIn = (fields: CustomField[]) => fields.find((f) => f.required && !values[f.id]);
  const flag = (id: string, message: string) => {
    setStepError(message);
    setInvalid(id);
    document.getElementById(`rg-${id}`)?.focus();
  };
  const flagMissing = (field: CustomField) => flag(field.id, `Please answer: ${field.label}`);

  const handleNext = () => {
    const fields = step === 0 ? customFields.slice(0, 4) : isStudent && step === 1 ? customFields.slice(4, 8) : [];
    const missing = missingIn(fields);
    if (missing) return flagMissing(missing);
    setStepError("");
    setInvalid(null);
    setCurrentStep(step + 1);
    scrollToTop();
  };

  const handleBack = () => {
    setStepError("");
    setInvalid(null);
    setCurrentStep(step - 1);
    scrollToTop();
  };

  const chooseForm = (f: EventForm | null) => {
    setForm(f);
    setValues(prefill(f, event.name));
    setPerson(EMPTY_PERSON);
    setEmailStatus("idle");
    setOtpCode("");
    setCurrentStep(0);
    setStepError("");
    setInvalid(null);
  };

  // ─── photo ───
  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Please choose an image under 5 MB.");
      return;
    }
    setPhotoError("");
    setSelectedImage(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  // ─── email code ───
  const sendOtp = async () => {
    const email = person.email.trim();
    if (!EMAIL_RE.test(email)) {
      setOtpError("Please enter a valid email address.");
      return;
    }
    setEmailStatus("sending");
    setOtpError("");
    setOtpCode("");
    try {
      const { error } = await supabase.functions.invoke("send-otp", {
        body: { email, formId: form?.id || "portal-signup", eventName: event.name },
      });
      if (error) {
        console.error("Send OTP error:", error);
        setEmailStatus("error");
        setOtpError(error.message || "Failed to send verification code.");
        return;
      }
      setEmailStatus("sent");
      setResendCountdown(60);
    } catch (err) {
      console.error("Error sending OTP:", err);
      setEmailStatus("error");
      setOtpError("Failed to send verification code.");
    }
  };

  const verifyOtp = async (code: string) => {
    if (code.length !== 6) return;
    setIsVerifyingOtp(true);
    setOtpError("");
    try {
      const { data, error } = await supabase.functions.invoke("verify-otp", {
        body: { email: person.email.trim(), code, formId: form?.id || "portal-signup" },
      });
      if (error || !data?.success) {
        console.error("Verify OTP error:", error || data?.error);
        setOtpError(error?.message || data?.error || "Failed to verify code.");
        setIsVerifyingOtp(false);
        return;
      }
      // Sign in with the password the edge function generated (non-fatal if it fails).
      if (data?.password) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: person.email.trim(),
          password: data.password,
        });
        if (signInError) console.error("Auto-login error after OTP:", signInError);
      }
      setEmailStatus("verified");
      setIsVerifyingOtp(false);
      await executeSubmission();
    } catch (err) {
      console.error("Error verifying OTP:", err);
      setOtpError("Failed to verify code.");
      setIsVerifyingOtp(false);
    }
  };

  const handleOtpChange = (value: string) => {
    const clean = value.replace(/[^0-9]/g, "").slice(0, 6);
    setOtpCode(clean);
    setOtpError("");
    if (clean.length === 6) void verifyOtp(clean);
  };

  const changeEmail = () => {
    setEmailStatus("idle");
    setOtpCode("");
    setOtpError("");
  };

  // ─── submit ───
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isLastStep) return handleNext();
    setSubmitError("");
    if (!person.firstName.trim()) return flag("firstName", "Please enter your first name.");
    if (!person.lastName.trim()) return flag("lastName", "Please enter your last name.");
    if (!person.phone.trim()) return flag("phone", "Please enter your phone number.");
    if (!EMAIL_RE.test(person.email.trim())) return flag("email", "Please enter a valid email address.");
    const missing = missingIn(customFields);
    if (missing) return flagMissing(missing);
    setStepError("");

    if (emailStatus !== "verified") {
      if (emailStatus === "idle" || emailStatus === "error") void sendOtp();
      return;
    }
    await executeSubmission();
  };

  const executeSubmission = async () => {
    if (!form) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      let photoUrl = "";
      if (selectedImage) {
        const ext = selectedImage.name.split(".").pop();
        const filePath = `attendees/${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from("event-images").upload(filePath, selectedImage);
        if (uploadError) throw uploadError;
        photoUrl = supabase.storage.from("event-images").getPublicUrl(filePath).data.publicUrl;
      }

      const fieldsData: Record<string, FieldValue> = {};
      if (photoUrl) fieldsData["Attendee Photo"] = photoUrl;
      for (const id in values) {
        const field = customFields.find((f) => f.id === id);
        if (field) fieldsData[field.label] = values[id];
      }

      const id = crypto.randomUUID();
      const at = new Date().toISOString();
      const confNum = `LEKK-${id.slice(0, 8).toUpperCase()}`;

      const { error } = await supabase.from("guests").insert([
        {
          id,
          event_id: event.id,
          first_name: person.firstName.trim(),
          last_name: person.lastName.trim(),
          email: person.email.trim() || null,
          phone: person.phone.trim() || null,
          notes: person.notes.trim() || null,
          registered_via: form.id,
          custom_fields: fieldsData,
          created_at: at,
        },
      ]);
      if (error) throw error;

      if (isStudent) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          await supabase
            .from("profiles")
            .update({
              full_name: `${person.firstName.trim()} ${person.lastName.trim()}`,
              role: "student",
              contact_email: person.email.trim() || null,
              contact_phone: person.phone.trim() || null,
              custom_fields: fieldsData,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", session.user.id);
        }
      }

      setConfirmationNumber(confNum);
      setGuestId(id);
      setRegisteredAt(at);
      setSubmittedFields(fieldsData);

      if (person.email.trim()) {
        try {
          await supabase.functions.invoke("send-confirmation-ticket", {
            body: {
              firstName: person.firstName.trim(),
              lastName: person.lastName.trim(),
              email: person.email.trim(),
              phone: person.phone.trim() || undefined,
              eventName: event.name,
              eventDate: event.date || undefined,
              eventVenue: event.venue || undefined,
              confirmationNumber: confNum,
              customFields: fieldsData,
              image_url: photoUrl,
            },
          });
        } catch (emailErr) {
          console.error("Failed to send confirmation email:", emailErr);
        }
      }
      setSubmitted(true);
      scrollToTop();
    } catch (err) {
      console.error("Error submitting registration:", err);
      setSubmitError(errorMessage(err, "Registration failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  // ─── already registered ───
  const handleCheckRegistration = async (e: FormEvent) => {
    e.preventDefault();
    setCheckError("");
    setCheckOtpError("");
    setCheckStatus("checking_email");
    try {
      const { data, error } = await supabase.rpc("check_guest_registered", {
        p_event_id: event.id,
        p_email: checkEmail.trim(),
      });
      if (error) throw error;
      if (!data) throw new Error("No registration found for this email at this event.");

      setCheckStatus("sending_otp");
      const { data: otpData, error: otpErr } = await supabase.functions.invoke("send-otp", {
        body: { email: checkEmail.trim(), formId: "portal-signup", eventName: event.name },
      });
      if (otpErr) throw otpErr;
      if (otpData?.error) throw new Error(otpData.error);
      setCheckStatus("otp_sent");
      setCheckResendCountdown(60);
    } catch (err) {
      console.error(err);
      setCheckError(errorMessage(err, "We couldn't check that email. Please try again."));
      setCheckStatus("error");
    }
  };

  const verifyCheckOtp = async (code: string) => {
    if (code.length !== 6) return;
    setIsVerifyingCheckOtp(true);
    setCheckOtpError("");
    try {
      const { data, error } = await supabase.functions.invoke("verify-otp", {
        body: { email: checkEmail.trim(), code, formId: "portal-signup" },
      });
      if (error || !data?.success) {
        setCheckOtpError(error?.message || data?.error || "Invalid or expired code. Please try again.");
        setIsVerifyingCheckOtp(false);
        return;
      }
      if (data?.password) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: checkEmail.trim(),
          password: data.password,
        });
        if (signInError) console.error("Auto-login error after check OTP:", signInError);
      }
      setIsVerifyingCheckOtp(false);
      onClose();
      navigate(`/student-dashboard?event=${event.id}&tab=exhibition-hall`);
    } catch (err) {
      console.error("Error verifying check OTP:", err);
      setCheckOtpError("Failed to verify code. Please try again.");
      setIsVerifyingCheckOtp(false);
    }
  };

  const handleCheckOtpChange = (value: string) => {
    const clean = value.replace(/[^0-9]/g, "").slice(0, 6);
    setCheckOtp(clean);
    setCheckOtpError("");
    if (clean.length === 6) void verifyCheckOtp(clean);
  };

  const resendCheckOtp = async () => {
    if (checkResendCountdown > 0) return;
    setCheckOtpError("");
    try {
      const { data, error } = await supabase.functions.invoke("send-otp", {
        body: { email: checkEmail.trim(), formId: "portal-signup", eventName: event.name },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setCheckResendCountdown(60);
    } catch (err) {
      console.error(err);
      setCheckOtpError(errorMessage(err, "Failed to resend code."));
    }
  };

  const leaveCheck = () => {
    setIsChecking(false);
    setCheckStatus("idle");
    setCheckError("");
    setCheckOtp("");
    setCheckOtpError("");
  };

  // ─── fields ───
  const optionsFor = (field: CustomField) => {
    const type = isStudent ? studentFieldType(field.label) : null;
    switch (type) {
      case "fair":
        return eventNames.includes(event.name) ? eventNames : [event.name, ...eventNames];
      case "education":
        return EDUCATION_LEVELS;
      case "country":
        return COUNTRIES_LIST;
      case "study_level":
        return STUDY_LEVELS;
      case "budget":
        return BUDGET_RANGES;
      case "funding":
        return FUNDING_SOURCES;
      case "start_date":
        return startDates();
      case "source":
        return SOURCES;
      default:
        return field.options ?? [];
    }
  };

  const setValue = (id: string, v: FieldValue) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    setStepError("");
    if (invalid === id) setInvalid(null);
  };

  const inputClass = (id: string, extra = "") => `rg-input${extra}${invalid === id ? " is-invalid" : ""}`;

  const renderField = (field: CustomField) => {
    const id = `rg-${field.id}`;
    if (field.type === "checkbox") {
      return (
        <label key={field.id} className="rg-check">
          <input id={id} type="checkbox" checked={!!values[field.id]} onChange={(e) => setValue(field.id, e.target.checked)} />
          <span className="rg-check__box" aria-hidden="true">
            <Check />
          </span>
          <span>{field.placeholder || field.label}</span>
        </label>
      );
    }
    const value = String(values[field.id] ?? "");
    return (
      <div key={field.id} className="rg-field">
        <label htmlFor={id} className="rg-label">
          {field.label}
          {field.required && <span className="rg-req"> *</span>}
        </label>
        {field.type === "select" ? (
          <select
            id={id}
            className={inputClass(field.id, ` rg-select${value ? "" : " is-empty"}`)}
            aria-invalid={invalid === field.id}
            value={value}
            onChange={(e) => setValue(field.id, e.target.value)}
          >
            <option value="">Select an option</option>
            {optionsFor(field).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : field.type === "textarea" ? (
          <textarea
            id={id}
            className={inputClass(field.id)}
            aria-invalid={invalid === field.id}
            rows={3}
            value={value}
            onChange={(e) => setValue(field.id, e.target.value)}
            placeholder={field.placeholder || `Enter your ${field.label.toLowerCase()}`}
          />
        ) : (
          <input
            id={id}
            className={inputClass(field.id)}
            aria-invalid={invalid === field.id}
            value={value}
            onChange={(e) => setValue(field.id, e.target.value)}
            placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
          />
        )}
      </div>
    );
  };

  const setP = (key: keyof Person) => (e: { target: { value: string } }) => {
    setPerson((p) => ({ ...p, [key]: e.target.value }));
    setStepError("");
    if (invalid === key) setInvalid(null);
  };

  const errorBox = (message: string) =>
    message ? (
      <p className="rg-alert" role="alert">
        <AlertCircle aria-hidden="true" />
        <span>{message}</span>
      </p>
    ) : null;

  // ─── views ───
  const d = eventDate(event);
  const city = cityOf(event);

  const header = (
    <header className="rg-head">
      <div className="rg-banner">
        <img src={event.image_url || FALLBACK_IMAGE} alt="" />
        {onBack && (
          <button type="button" className="rg-back" onClick={onBack}>
            <ArrowLeft aria-hidden="true" /> Event details
          </button>
        )}
      </div>
      <div className="rg-head__body">
        <span className="rg-pill">Registration{city ? ` · ${city.name}` : ""}</span>
        <h2 id="xf-sheet-title" className="rg-event">
          {event.name}
        </h2>
        <div className="rg-meta">
          <span>
            <Calendar aria-hidden="true" />
            {d ? format(d, "EEEE, d MMMM yyyy") : "Date to be announced"}
          </span>
          {event.venue && (
            <span>
              <MapPin aria-hidden="true" />
              {event.venue}
            </span>
          )}
        </div>
      </div>
    </header>
  );

  const codeInput = (value: string, onChange: (v: string) => void, hasError: boolean) => (
    <input
      className={`rg-code${hasError ? " is-invalid" : ""}`}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="••••••"
      aria-label="6-digit verification code"
      autoFocus
    />
  );

  let body: ReactNode;
  if (loading) {
    body = (
      <div className="rg-center rg-loading" role="status">
        <Loader2 className="rg-spin" aria-hidden="true" />
        <p>Loading the registration form…</p>
      </div>
    );
  } else if (submitted) {
    body = (
      <div className="rg-view">
        <div className="rg-done">
          <span className="rg-done__icon" aria-hidden="true">
            <Check />
          </span>
          <h3 className="rg-title">You're registered!</h3>
          <p className="rg-sub">{city ? `See you in ${city.name}.` : "See you at the fair."} Your ticket is below.</p>
        </div>
        <RegistrationTicket
          firstName={person.firstName}
          lastName={person.lastName}
          email={person.email}
          phone={person.phone}
          notes={person.notes}
          eventName={event.name}
          eventDate={event.date || undefined}
          eventVenue={event.venue || undefined}
          confirmationNumber={confirmationNumber}
          guestId={guestId}
          registeredAt={registeredAt}
          customFields={submittedFields}
          image_url={typeof submittedFields["Attendee Photo"] === "string" ? submittedFields["Attendee Photo"] : undefined}
        />
        <div className="rg-info">
          <div className="rg-info__row">
            <span className="rg-info__icon" aria-hidden="true">
              <Mail />
            </span>
            <div>
              <p className="rg-info__title">Check your email inbox</p>
              <p>
                A confirmation email with your ticket has been sent to <b>{person.email}</b>. Please check your inbox
                (and spam folder).
              </p>
            </div>
          </div>
          <p className="rg-info__title rg-info__title--sub">How to join the virtual event &amp; student portal</p>
          <ol className="rg-howto">
            <li>
              <span className="rg-howto__n">1</span>
              <span>
                Open this fair and click <b>"Already registered for this event?"</b>
              </span>
            </li>
            <li>
              <span className="rg-howto__n">2</span>
              <span>
                Enter your registered email address (<b>{person.email}</b>).
              </span>
            </li>
            <li>
              <span className="rg-howto__n">3</span>
              <span>
                Enter the 6-digit code sent to your email to open your <b>Student Portal</b>: live chats, meetings and
                the Virtual Exhibition Hall.
              </span>
            </li>
          </ol>
        </div>
        <button type="button" className="rg-btn rg-btn--ghost rg-btn--block" onClick={onClose}>
          Back to the fairs
        </button>
      </div>
    );
  } else if (isChecking) {
    const codeSent = checkStatus === "otp_sent";
    const busy = checkStatus === "checking_email" || checkStatus === "sending_otp";
    body = (
      <div className="rg-view">
        <div className="rg-center">
          <span className="rg-badge" aria-hidden="true">
            <ShieldCheck />
          </span>
          <h3 className="rg-title">{codeSent ? "Enter verification code" : "Verify your registration"}</h3>
          <p className="rg-sub">
            {codeSent ? (
              <>
                A 6-digit code has been sent to <b>{checkEmail}</b>.
              </>
            ) : (
              "Enter the email you registered with to access the Event Exhibition Hall."
            )}
          </p>
        </div>
        {codeSent ? (
          <>
            {codeInput(checkOtp, handleCheckOtpChange, !!checkOtpError)}
            {errorBox(checkOtpError)}
            {isVerifyingCheckOtp && (
              <p className="rg-status">
                <Loader2 className="rg-spin" aria-hidden="true" /> Verifying…
              </p>
            )}
            <div className="rg-links">
              <button type="button" disabled={checkResendCountdown > 0} onClick={() => void resendCheckOtp()}>
                {checkResendCountdown > 0 ? `Resend in ${checkResendCountdown}s` : "Resend code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCheckStatus("idle");
                  setCheckOtp("");
                  setCheckOtpError("");
                }}
              >
                Use a different email
              </button>
            </div>
          </>
        ) : (
          <form className="rg-stack" onSubmit={handleCheckRegistration} noValidate>
            <div className="rg-field">
              <label htmlFor="rg-check-email" className="rg-label">
                Email address
              </label>
              <input
                id="rg-check-email"
                className="rg-input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={checkEmail}
                onChange={(e) => {
                  setCheckEmail(e.target.value);
                  setCheckError("");
                  setCheckStatus("idle");
                }}
              />
            </div>
            {errorBox(checkError)}
            <button type="submit" className="rg-btn rg-btn--primary rg-btn--block" disabled={busy || !EMAIL_RE.test(checkEmail.trim())}>
              {busy ? (
                <>
                  <Loader2 className="rg-spin" aria-hidden="true" /> Checking…
                </>
              ) : (
                "Send verification code"
              )}
            </button>
          </form>
        )}
        <button type="button" className="rg-text-btn" onClick={leaveCheck}>
          Wait, I need to register first
        </button>
      </div>
    );
  } else if (emailStatus === "sent") {
    body = (
      <div className="rg-view">
        <div className="rg-center">
          <span className="rg-badge" aria-hidden="true">
            <ShieldCheck />
          </span>
          <h3 className="rg-title">Check your email</h3>
          <p className="rg-sub">
            We sent a 6-digit code to <b>{person.email}</b>. Enter it below to confirm your registration.
          </p>
        </div>
        {codeInput(otpCode, handleOtpChange, !!otpError)}
        {errorBox(otpError)}
        {isVerifyingOtp && (
          <p className="rg-status">
            <Loader2 className="rg-spin" aria-hidden="true" /> Verifying…
          </p>
        )}
        <div className="rg-links">
          <button type="button" disabled={resendCountdown > 0} onClick={() => void sendOtp()}>
            {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend code"}
          </button>
          <button type="button" onClick={changeEmail}>
            Change email
          </button>
        </div>
      </div>
    );
  } else if (!form) {
    body = formLoadError ? (
      <div className="rg-center rg-view" role="alert">
        <span className="rg-badge rg-badge--warn" aria-hidden="true">
          <AlertCircle />
        </span>
        <h3 className="rg-title">We couldn't load the form</h3>
        <p className="rg-sub">Check your connection and try again.</p>
        <button type="button" className="rg-btn rg-btn--primary" onClick={retryLoad}>
          Try again
        </button>
      </div>
    ) : availableForms.length === 0 ? (
      <div className="rg-center rg-view">
        <h3 className="rg-title">Registration isn't open</h3>
        <p className="rg-sub">Registration for this event is not yet available or has been closed.</p>
        <button type="button" className="rg-btn rg-btn--ghost" onClick={onBack ?? onClose}>
          Go back
        </button>
      </div>
    ) : (
      <div className="rg-view">
        <div className="rg-center">
          <h3 className="rg-title">Select registration type</h3>
          <p className="rg-sub">Please choose a form below.</p>
        </div>
        <div className="rg-options">
          {availableForms.map((f) => (
            <button key={f.id} type="button" className="rg-option" onClick={() => chooseForm(f)}>
              <span>
                <span className="rg-option__name">{f.name}</span>
                <span className="rg-option__sub">Register as {f.name}</span>
              </span>
              <span className="rg-option__go" aria-hidden="true">
                <ArrowRight />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  } else {
    const stepFields =
      step === 0 ? customFields.slice(0, 4) : isStudent && step === 1 ? customFields.slice(4, 8) : [];
    const extraFields = isStudent ? customFields.slice(8) : customFields.slice(4);
    const sendingCode = emailStatus === "sending";
    const stepKeys = (isStudent ? ["basics", "plans", "contact"] : ["questions", "contact"]).slice(firstStep) as (keyof typeof STEPS)[];
    const current = STEPS[stepKeys[stepNumber - 1]];
    body = (
      <form className="rg-form" onSubmit={handleSubmit} noValidate>
        {availableForms.length > 1 && (
          <button type="button" className="rg-text-btn rg-text-btn--start" onClick={() => chooseForm(null)}>
            <ArrowLeft aria-hidden="true" /> Back to form selection
          </button>
        )}
        {totalSteps > 1 && (
          <ol className="rg-stepper" aria-label={`Step ${stepNumber} of ${totalSteps}`}>
            {stepKeys.map((k, i) => (
              <li
                key={k}
                className={i < stepNumber - 1 ? "is-done" : i === stepNumber - 1 ? "is-current" : ""}
                aria-current={i === stepNumber - 1 ? "step" : undefined}
              >
                <span className="rg-stepper__dot">{i < stepNumber - 1 ? <Check aria-hidden="true" /> : i + 1}</span>
                <span className="rg-stepper__label">{STEPS[k].label}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="rg-section" key={step}>
          <h3 className="rg-title">{current.title}</h3>
          <p className="rg-sub">{current.sub}</p>

          <div className="rg-fields">
            {step < lastStep ? (
              stepFields.map(renderField)
            ) : (
              <>
                <div className="rg-photo">
                  <label className={`rg-photo__drop${imagePreview ? " has-photo" : ""}`}>
                    {imagePreview ? <img src={imagePreview} alt="Your photo" /> : <Upload aria-hidden="true" />}
                    <input type="file" accept="image/*" onChange={handleImageChange} />
                    <span className="rg-sr">{imagePreview ? "Change profile photo" : "Upload a profile photo"}</span>
                  </label>
                  <div className="rg-photo__text">
                    <p className="rg-photo__title">Profile photo</p>
                    <p className="rg-hint">Your face must be clearly visible. JPG or PNG, up to 5 MB.</p>
                    {imagePreview ? (
                      <button
                        type="button"
                        className="rg-text-btn"
                        onClick={() => {
                          setSelectedImage(null);
                          setImagePreview(null);
                        }}
                      >
                        Remove photo
                      </button>
                    ) : (
                      <span className="rg-photo__cta">Tap the circle to upload</span>
                    )}
                    {photoError && <p className="rg-field-error">{photoError}</p>}
                  </div>
                </div>

                <div className="rg-row">
                  <div className="rg-field">
                    <label htmlFor="rg-firstName" className="rg-label">
                      First name<span className="rg-req"> *</span>
                    </label>
                    <input
                      id="rg-firstName"
                      className={inputClass("firstName")}
                      aria-invalid={invalid === "firstName"}
                      autoComplete="given-name"
                      placeholder="John"
                      value={person.firstName}
                      onChange={setP("firstName")}
                    />
                  </div>
                  <div className="rg-field">
                    <label htmlFor="rg-lastName" className="rg-label">
                      Last name<span className="rg-req"> *</span>
                    </label>
                    <input
                      id="rg-lastName"
                      className={inputClass("lastName")}
                      aria-invalid={invalid === "lastName"}
                      autoComplete="family-name"
                      placeholder="Doe"
                      value={person.lastName}
                      onChange={setP("lastName")}
                    />
                  </div>
                </div>
                <div className="rg-field">
                  <label htmlFor="rg-phone" className="rg-label">
                    Phone number<span className="rg-req"> *</span>
                  </label>
                  <input
                    id="rg-phone"
                    className={inputClass("phone")}
                    aria-invalid={invalid === "phone"}
                    type="tel"
                    autoComplete="tel"
                    placeholder="+234 800 000 0000"
                    value={person.phone}
                    onChange={setP("phone")}
                  />
                </div>
                <div className="rg-field">
                  <label htmlFor="rg-email" className="rg-label">
                    Email address<span className="rg-req"> *</span>
                  </label>
                  <div className="rg-email">
                    <input
                      id="rg-email"
                      className={inputClass("email", emailStatus === "verified" ? " is-verified" : "")}
                      aria-invalid={invalid === "email"}
                      type="email"
                      autoComplete="email"
                      placeholder="john@example.com"
                      value={person.email}
                      disabled={emailStatus === "verified" || sendingCode}
                      onChange={(e) => {
                        setP("email")(e);
                        if (emailStatus !== "idle") changeEmail();
                      }}
                    />
                    {emailStatus === "verified" && (
                      <span className="rg-email__ok">
                        <CheckCircle2 aria-hidden="true" /> Verified
                      </span>
                    )}
                  </div>
                  <p className="rg-hint">We'll send a 6-digit code to confirm it's you.</p>
                  {otpError && <p className="rg-field-error">{otpError}</p>}
                </div>
                {extraFields.map(renderField)}
                <div className="rg-field">
                  <label htmlFor="rg-notes" className="rg-label">
                    Additional notes <span className="rg-optional">(optional)</span>
                  </label>
                  <textarea
                    id="rg-notes"
                    className="rg-input"
                    rows={3}
                    placeholder="Tell us anything else you'd like us to know…"
                    value={person.notes}
                    onChange={setP("notes")}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {errorBox(stepError || submitError)}

        <div className="rg-actions">
          {step > firstStep && (
            <button type="button" className="rg-btn rg-btn--ghost" onClick={handleBack}>
              <ArrowLeft aria-hidden="true" /> Back
            </button>
          )}
          {isLastStep ? (
            <button type="submit" className="rg-btn rg-btn--primary rg-btn--grow" disabled={submitting || sendingCode}>
              {submitting || sendingCode ? (
                <>
                  <Loader2 className="rg-spin" aria-hidden="true" />
                  {submitting ? "Processing…" : "Sending code…"}
                </>
              ) : (
                <>
                  Complete registration <ArrowRight aria-hidden="true" />
                </>
              )}
            </button>
          ) : (
            <button type="button" className="rg-btn rg-btn--primary rg-btn--grow" onClick={handleNext}>
              Continue <ArrowRight aria-hidden="true" />
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="rg" ref={rootRef}>
      {!submitted && header}
      {!loading && !submitted && !isChecking && emailStatus !== "sent" && (
        <div className="rg-already-wrap">
          <button type="button" className="rg-already" onClick={() => setIsChecking(true)}>
            <CheckCircle2 aria-hidden="true" />
            Already registered for this event?
          </button>
        </div>
      )}
      <div className="rg-body" key={`${submitted}-${isChecking}-${emailStatus === "sent"}-${!!form}`}>
        {body}
      </div>
    </div>
  );
}
