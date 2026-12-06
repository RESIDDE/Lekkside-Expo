// Option lists and field matching for the student registration form.

export interface EventForm {
  id: string;
  event_id: string;
  name: string;
  custom_fields: unknown;
  is_active: boolean;
  is_default?: boolean; // may be missing in the DB
}

export interface CustomField {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "checkbox";
  required: boolean;
  options?: string[];
  placeholder?: string;
}

export type FieldValue = string | boolean;

export const COUNTRIES_LIST = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
  "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi",
  "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic",
  "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia",
  "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan",
  "Kazakhstan", "Kenya", "Kiribati", "Korea, North", "Korea, South", "Kosovo", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg",
  "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar",
  "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar",
  "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
  "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe",
].sort();

export const EDUCATION_LEVELS = ["O'Level", "A'level", "National Diploma", "Higher National Diploma", "B.Sc. Degree", "Masters", "PhD"];
export const STUDY_LEVELS = ["Certificate", "Diploma", "B.Sc. Degree", "Masters", "PhD", "Others"];
export const BUDGET_RANGES = ["< $10,000", "$10,000 - $20,000", "$20,000 - $30,000", "$30,000 - $40,000", "$40,000+"];
export const FUNDING_SOURCES = ["Self-Funded", "Parent/Guardian", "Sponsor", "Education Loan"];
export const SOURCES = ["Social Media", "Friend/Family", "Newspaper", "Radio/TV", "Email", "Web Search", "Other"];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const INTAKE_MONTHS = [0, 2, 4, 6, 8]; // January, March, May, July, September

/** "Immediately" plus the next seven intakes, so the list never offers a date in the past. */
export function startDates(now = new Date()) {
  const out = ["Immediately"];
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  while (out.length < 8) {
    if (m > 11) {
      m = 0;
      y++;
    }
    if (INTAKE_MONTHS.includes(m)) out.push(`${MONTHS[m]} ${y}`);
    m++;
  }
  return out;
}

export type StudentFieldType =
  | "fair"
  | "education"
  | "country"
  | "source"
  | "study_level"
  | "budget"
  | "funding"
  | "start_date";

export function studentFieldType(label: string): StudentFieldType | null {
  const l = label.toLowerCase();
  if (l.includes("education fair") || l.includes("which fair")) return "fair";
  if (l.includes("highest level of education") || l.includes("education level")) return "education";
  if (l.includes("preferred study country") || l.includes("country do you want to study")) return "country";
  if (l.includes("hear about us") || l.includes("source")) return "source";
  if (l.includes("level of study") || l.includes("level do you want to study")) return "study_level";
  if (l.includes("budget") || l.includes("tuition fees")) return "budget";
  if (l.includes("fund your studies") || l.includes("funding")) return "funding";
  if (l.includes("start your studies") || l.includes("plan to enroll")) return "start_date";
  return null;
}

export function fieldsOf(form: EventForm | null): CustomField[] {
  return (form?.custom_fields as CustomField[] | null) ?? [];
}

export function isStudentForm(form: EventForm | null) {
  if (!form) return false;
  return (
    !!form.is_default ||
    form.name.toLowerCase().includes("student") ||
    fieldsOf(form).some((f) => studentFieldType(f.label))
  );
}

/** Public registration only shows student forms; university/exhibitor forms are filtered out. */
export function pickForms(all: EventForm[]) {
  const student = all.filter(
    (f) => !f.name.toLowerCase().includes("university") && !f.name.toLowerCase().includes("exhibitor"),
  );
  const available = student.length > 0 ? student : all;
  const chosen = available.find((f) => f.is_default) ?? available[0] ?? null;
  return { available, chosen };
}

/** Pre-answer "Which fair?" with the event the visitor came from. */
export function prefill(form: EventForm | null, eventName: string): Record<string, FieldValue> {
  const values: Record<string, FieldValue> = {};
  if (!isStudentForm(form)) return values; // only student forms list the fairs as options
  for (const f of fieldsOf(form)) {
    if (f.type === "select" && studentFieldType(f.label) === "fair") values[f.id] = eventName;
  }
  return values;
}

export function errorMessage(err: unknown, fallback: string) {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err && "message" in err && typeof err.message === "string") return err.message;
  return fallback;
}
