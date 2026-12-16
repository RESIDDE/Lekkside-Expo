import type { Database } from "../../../lekkside-admin/src/integrations/supabase/types";

export type ExpoEvent = Database["public"]["Tables"]["events"]["Row"];

// Student account sign-up on the landing page. While false, Register opens the list of
// upcoming fairs, and the sign-up tile and Index button are hidden. Set to true to restore.
export const STUDENT_SIGNUP_ENABLED: boolean = false;

// Every visible string on the Expo field lives here, so copy edits never touch layout code.
export const COPY = {
  wordAccent: "lekk",
  wordRest: "side",
  wordTag: "Expo",

  heroKicker: "International education fair",
  heroLine1: "Where global institutions meet",
  heroLine2: "Africa's best students.",
  heroHint: "Drag · fling · tap",
  heroHintTouch: "Swipe · tap",

  introKicker: "About the fair",
  introBody:
    "Meet universities from the USA, Canada, the UK, Australia, Europe and the Caribbean, in person, in your city.",
  introAccent: "Come curious. Leave with a plan.",
  introFoot: "Meet · Ask · Apply · Enrol",

  upcomingKicker: "Upcoming",
  upcomingLine1: "Where we're",
  upcomingLine2: "headed next.",
  pastKicker: "Archive",
  pastLine1: "Where we've",
  pastLine2: "already been.",
  sectionFoot: "Tap to see them all",

  regionsKicker: "Students from",
  regions: [
    "West Africa",
    "East Africa",
    "South Africa",
    "North Africa",
    "Middle East",
    "South Asia",
    "Central Asia",
    "Eurasia",
    "North & Central America",
  ],

  partnersKicker: "Partners",
  partnersLine1: "In good",
  partnersLine2: "company.",

  portalKicker: "Student & university portal",
  portalLine1: "Your seat",
  portalLine2: "is waiting.",
  portalFoot: "Create an account",

  contactKicker: "Contact",
  contactLine1: "Questions before",
  contactLine2: "you register?",
  contactHint: "Tap to write to us",

  countdownKicker: "Next fair",

  errorKicker: "Connection",
  errorTitle: "We couldn't load the fairs.",
  errorFoot: "Tap to try again",
  emptyKicker: "Upcoming",
  emptyTitle: "No fairs scheduled yet.",
  emptyFoot: "Check back soon",

  fillerFurther1: "Look",
  fillerFurther2: "further.",
  fillerDefineKicker: "expo (n.)",
  fillerDefine1: "A room full",
  fillerDefine2: "of open doors.",
  fillerCompass: "No borders",
  fillerSteps: ["Discover", "Meet", "Apply", "Enrol"],

  chipUpcoming: "Upcoming",
  chipArchive: "Archive",

  // HUD
  navEvents: "Events",
  navArchive: "Archive",
  navContact: "Contact",
  navIndex: "Index",
  navRegister: "Register",
  hint: "Drag · arrows · ↵ open",
  hintTouch: "Swipe to explore",
  clockNext: "Next",
  clockLocal: "Local",

  // cursor label tails
  tagRegister: "· Register",
  tagView: "· View",
  labelContact: "Write to us",
  labelPortal: "Create an account",
  labelRetry: "Try again",

  // sheet
  sheetClose: "Close",
  sheetEventKicker: "Upcoming · {n} / {total}",
  sheetArchiveKicker: "Archive · {when}",
  sheetDate: "Date",
  sheetVenue: "Venue",
  sheetCity: "City",
  sheetCapacity: "Capacity",
  sheetCta: "Register for this event",
  sheetPastNote: "This fair has ended. The next ones are already on the map.",
  sheetPastCta: "See upcoming fairs",
  contactSheetTitle: "Questions before you register?",
  contactSheetSmall:
    "Have questions or feedback? Drop us a message and we'll get back to you shortly.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSentTitle: "Message sent.",
  contactSentBody: "Thank you for reaching out. Our team will reply to {email} soon.",
  contactAnother: "Send another",

  // plain index
  indexTitle: "Index",
  indexLede: "Where global institutions meet Africa's best students.",
  indexRegister: "Register",
  indexView: "Details",
};

export function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ""));
}

// Cities the fair visits, with coordinates for the HUD-style captions.
// Matched against an event's name first, then its venue; unknown cities just show no coordinates.
const CITIES: [name: string, lat: number, lng: number, country: string][] = [
  ["Lagos", 6.45, 3.39, "Nigeria"],
  ["Abuja", 9.06, 7.49, "Nigeria"],
  ["Port Harcourt", 4.82, 7.03, "Nigeria"],
  ["Ibadan", 7.38, 3.95, "Nigeria"],
  ["Kano", 12.0, 8.52, "Nigeria"],
  ["Enugu", 6.45, 7.51, "Nigeria"],
  ["Accra", 5.6, -0.19, "Ghana"],
  ["Kumasi", 6.69, -1.62, "Ghana"],
  ["Lusaka", -15.39, 28.32, "Zambia"],
  ["Harare", -17.83, 31.05, "Zimbabwe"],
  ["Nairobi", -1.29, 36.82, "Kenya"],
  ["Kampala", 0.35, 32.58, "Uganda"],
  ["Kigali", -1.95, 30.06, "Rwanda"],
  ["Dar es Salaam", -6.79, 39.21, "Tanzania"],
  ["Addis Ababa", 9.03, 38.74, "Ethiopia"],
  ["Johannesburg", -26.2, 28.05, "South Africa"],
  ["Cape Town", -33.92, 18.42, "South Africa"],
  ["Cairo", 30.04, 31.24, "Egypt"],
  ["Dakar", 14.72, -17.47, "Senegal"],
  ["Douala", 4.05, 9.77, "Cameroon"],
  ["Abidjan", 5.36, -4.01, "Côte d'Ivoire"],
  ["Freetown", 8.48, -13.23, "Sierra Leone"],
  ["Monrovia", 6.3, -10.8, "Liberia"],
];

export interface City {
  name: string;
  country: string;
  coords: string;
}

function findCity(text: string): City | null {
  let best: { at: number; city: City } | null = null;
  for (const [name, lat, lng, country] of CITIES) {
    const m = new RegExp(`\\b${name}\\b`, "i").exec(text);
    if (m && (!best || m.index < best.at)) {
      best = { at: m.index, city: { name, country, coords: formatCoords(lat, lng) } };
    }
  }
  return best?.city ?? null;
}

export function cityOf(event: ExpoEvent): City | null {
  return findCity(event.name) ?? findCity(event.venue ?? "");
}

export function formatCoords(lat: number, lng: number) {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}  ${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? "E" : "W"}`;
}

/** Short title for captions and labels: the city when we know it, else the event name. */
export function shortTitle(event: ExpoEvent) {
  return cityOf(event)?.name ?? event.name;
}

export function eventDate(event: ExpoEvent): Date | null {
  if (!event.date) return null;
  const d = new Date(event.date);
  return isNaN(d.getTime()) ? null : d;
}

export const PARTNERS = [
  { logo: "/partner1.jpg", name: "Partner 1" },
  { logo: "/partner2.webp", name: "Partner 2" },
  { logo: "/partner3.webp", name: "Partner 3" },
  { logo: "/partner4.webp", name: "Partner 4" },
  { logo: "/partner5.webp", name: "Partner 5" },
  { logo: "/partner7.webp", name: "Partner 7" },
  { logo: "/partner8.webp", name: "Partner 8" },
];

export const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80";

export const pad2 = (n: number) => String(n).padStart(2, "0");
