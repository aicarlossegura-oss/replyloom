import { matchesStopKeyword } from "@workspace/db";

/**
 * Optional bridge from Replyloom's WhatsApp inbox to SURGO's existing CRM D1.
 *
 * This bridge is deliberately one-way: it syncs contact activity and consented message history.
 * It never enables consent, AI, campaigns, or outbound sends. Message text is
 * inspected for opt-outs and stored only in crm_messages for opted-in contacts.
 */
export interface SurgoMessageInput {
  remoteJid: string;
  fromMe: boolean;
  body?: string;
  waMessageId: string;
  timestampMs: number;
  pushName?: string;
}

/**
 * Shared fail-closed eligibility check for non-WhatsApp agent entry points.
 * A contact must be active, opted in, AI-enabled and not opted out.
 */
export async function isSurgoContactAiEligible(
  database: D1Database | undefined,
  phone: string | undefined,
): Promise<boolean> {
  if (!database || !phone || !/^\d{8,15}$/.test(phone)) return false;
  const contact = await database
    .prepare("SELECT active, whatsapp_opt_in, ai_enabled, do_not_contact FROM crm_contacts WHERE phone = ? LIMIT 1")
    .bind(phone)
    .first<{ active: number | null; whatsapp_opt_in: number | null; ai_enabled: number | null; do_not_contact: number | null }>();
  return !!contact &&
    contact.active === 1 &&
    contact.whatsapp_opt_in === 1 &&
    contact.ai_enabled === 1 &&
    contact.do_not_contact !== 1;
}

export async function syncSurgoCrmMessage(
  database: D1Database | undefined,
  input: SurgoMessageInput,
): Promise<boolean> {
  // Only canonical phone JIDs are safe to associate. Skip groups, LIDs,
  // broadcasts and other address formats rather than guessing a phone number.
  if (!database || !input.remoteJid.endsWith("@s.whatsapp.net")) return !input.fromMe;

  const phone = input.remoteJid.replace(/@s\.whatsapp\.net$/i, "");
  if (!/^\d{8,15}$/.test(phone) || !input.waMessageId) return !input.fromMe;
  if (!Number.isFinite(input.timestampMs) || input.timestampMs <= 0) return !input.fromMe;

  const now = new Date(input.timestampMs).toISOString();
  const isOptOut = !input.fromMe && matchesStopKeyword(input.body);
  const existing = await database
    .prepare("SELECT id, do_not_contact, whatsapp_opt_in, ai_enabled, active FROM crm_contacts WHERE phone = ? LIMIT 1")
    .bind(phone)
    .first<{ id: string; do_not_contact: number | null; whatsapp_opt_in: number | null; ai_enabled: number | null; active: number | null }>();

  const contactId = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await database
      .prepare(`UPDATE crm_contacts
        SET name = CASE WHEN name IS NULL OR name = '' THEN ? ELSE name END,
            last_message_at = ?,
            last_inbound_at = CASE WHEN ? = 0 THEN ? ELSE last_inbound_at END,
            last_outbound_at = CASE WHEN ? = 1 THEN ? ELSE last_outbound_at END,
            do_not_contact = CASE WHEN ? = 1 THEN 1 ELSE do_not_contact END,
            updated_at = ?
        WHERE id = ?`)
      .bind(
        input.pushName ?? "",
        now,
        input.fromMe ? 1 : 0,
        now,
        input.fromMe ? 1 : 0,
        now,
        isOptOut ? 1 : 0,
        now,
        contactId,
      )
      .run();
  } else {
    // Consent and AI flags intentionally remain at their database defaults (off).
    await database
      .prepare(`INSERT INTO crm_contacts
        (id, name, phone, campaign, source, stage, created_at, updated_at,
         last_message_at, last_inbound_at, last_outbound_at, do_not_contact)
        VALUES (?, ?, ?, '', 'whatsapp', 'nuevo', ?, ?, ?, ?, ?, ?)`)
      .bind(
        contactId,
        input.pushName ?? "",
        phone,
        now,
        now,
        now,
        input.fromMe ? null : now,
        input.fromMe ? now : null,
        isOptOut ? 1 : 0,
      )
      .run();
  }

  // Keep conversation text in the dedicated message table only when the
  // contact has explicitly opted in and has not opted out. Never duplicate
  // message bodies in the generic AI event log.
  const mayPersistMessage = existing?.active === 1 && existing.whatsapp_opt_in === 1 && existing.do_not_contact !== 1 && !isOptOut;
  if (mayPersistMessage && input.body) {
    const direction = input.fromMe ? "out" : "in";
    const messageId = `replyloom:${contactId}:${input.waMessageId}:${direction}`;
    await database
      .prepare(`INSERT OR IGNORE INTO crm_messages
        (id, contact_id, wa_message_id, direction, body, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(
        messageId,
        contactId,
        input.waMessageId,
        direction,
        input.body,
        input.fromMe ? "sent" : "received",
        now,
      )
      .run();
  }

  const eventType = input.fromMe ? "whatsapp_message_out" : isOptOut ? "whatsapp_opt_out" : "whatsapp_message_in";
  // Store message metadata, not message text: avoid duplicating customer PII
  // into the generic AI event log. Deterministic ID makes history replays safe.
  const eventId = `replyloom:${contactId}:${input.waMessageId}:${eventType}`;
  const details = JSON.stringify({
    wa_message_id: input.waMessageId,
    direction: input.fromMe ? "out" : "in",
    opted_out: isOptOut,
    occurred_at: now,
    source: "replyloom",
  });

  await database
    .prepare("INSERT OR IGNORE INTO crm_ai_events (id, contact_id, event_type, details) VALUES (?, ?, ?, ?)")
    .bind(eventId, contactId, eventType, details)
    .run();

  return !input.fromMe && (
    isOptOut ||
    !existing ||
    existing.do_not_contact === 1 ||
    existing.whatsapp_opt_in !== 1 ||
    existing.ai_enabled !== 1 ||
    existing.active !== 1
  );
}
