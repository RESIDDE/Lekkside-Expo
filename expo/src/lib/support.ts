import { supabase } from "./supabase";

export interface SupportMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
}

/** Emails the support team, then stores the message for the admin inbox. */
export async function sendSupportMessage(message: SupportMessage) {
  const { error: invokeError } = await supabase.functions.invoke("send-support-email", {
    body: message,
  });
  if (invokeError) throw invokeError;

  const { error: dbError } = await supabase
    .from("contact_messages")
    .insert([{ ...message, source: "contact_form" }]);
  if (dbError) throw dbError;
}
