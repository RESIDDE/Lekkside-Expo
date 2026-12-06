import { useState } from "react";
import { SheetShell } from "../expo/panels";
import { RegistrationFlow } from "../expo/RegistrationFlow";
import type { ExpoEvent } from "../expo/content";
import "../expo/expo.css";

interface RegistrationModalProps {
  event: ExpoEvent | null;
  onClose: () => void;
}

/**
 * Event registration in the Expo sheet, for pages outside the Expo field (e.g. /all-events).
 * The Expo page itself shows the same flow inside its event preview sheet.
 */
export function RegistrationModal({ event, onClose }: RegistrationModalProps) {
  // Keep the last event so the panel keeps its content while it slides away,
  // and start a fresh flow every time the sheet opens.
  const [session, setSession] = useState({ event, n: 0, open: !!event });
  const open = !!event;
  if (open !== session.open || (event && event !== session.event)) {
    const fresh = open && (!session.open || event !== session.event);
    setSession({ event: event ?? session.event, n: fresh ? session.n + 1 : session.n, open });
  }
  const shown = session.event;

  return (
    <div className="xf-theme">
      <SheetShell open={open} onClose={onClose} variant="register" resetKey={`${session.n}`}>
        {shown && <RegistrationFlow key={`${shown.id}-${session.n}`} event={shown} onClose={onClose} />}
      </SheetShell>
    </div>
  );
}
