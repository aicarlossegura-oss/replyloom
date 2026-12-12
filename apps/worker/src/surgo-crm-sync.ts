/**
 * Optional bridge from Replyloom's WhatsApp inbox to SURGO's existing CRM D1.
 *
 * This bridge is deliberately one-way: it records contact activity only.
 * It never enables consent, AI, campaigns, or outbound sends.
 */
export interface SurgoMessageInput {
  remoteJid: string;
  fromMe: boolean;
  waMessageId: string;
  timestampMs: number;
  pushName?: string;
}

export async function syncSurgoCrmMessage(
  database: D1Database | undefined,
  input: SurgoMessageInput,
): Promise<void> {
  // Only canonical phone JIDs are safe to associate. Skip groups, LIDs,
  // broadcasts and other address formats rather than guessing a phone number.
  if (!database || !input.remoteJid.endsWith("@s.whatsapp.net")) return;

  const phone = input.remoteJid.replace(/@s\.whatsapp\.net$/i, "");
  if (!/^\d{8,15}$/.test(phone) || !input.waMessageId) return;

  const now = new Date(input.timestampMs).toISOString();
  const existing = await database
    .prepare("SELECT id FROM crm_contacts WHERE phone = ? LIMIT 1")
    .bind(phone)
    .first<{ id: string }>();

  const contactId = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await database
      .prepare(`UPDATE crm_contacts
        SET name = CASE WHEN name IS NULL OR name = '' THEN ? ELSE name END,
            last_message_at = ?,
            last_inbound_at = CASE WHEN ? = 0 THEN ? ELSE last_inbound_at END,
            last_outbound_at = CASE WHEN ? = 1 THEN ? ELSE last_outbound_at END,
            updated_at = ?
        WHERE id = ?`)
      .bind(input.pushName ?? "", now, input.fromMe ? 1 : 0, now, input.fromMe ? 1 : 0, now, now, contactId)
      .run();
  } else {
    // Consent and AI flags intentionally remain at their database defaults (off).
    await database
      .prepare(`INSERT INTO crm_contacts
        (id, name, phone, campaign, source, stage, created_at, updated_at,
         last_message_at, last_inbound_at, last_outbound_at)
        VALUES (?, ?, ?, '', 'whatsapp', 'nuevo', ?, ?, ?, ?, ?)`)
      .bind(
        contactId,
        input.pushName ?? "",
        phone,
        now,
        now,
        now,
        input.fromMe ? null : now,
        input.fromMe ? now : null,
      )
      .run();
  }

  const eventType = input.fromMe ? "whatsapp_message_out" : "whatsapp_message_in";
  // Store message metadata, not message text: avoid duplicating customer PII
  // into the generic AI event log. Deterministic ID makes history replays safe.
  const eventId = `replyloom:${phone}:${input.waMessageId}:${eventType}`;
  const details = JSON.stringify({
    wa_message_id: input.waMessageId,
    phone,
    direction: input.fromMe ? "out" : "in",
    occurred_at: now,
    source: "replyloom",
  });

  await database
    .prepare("INSERT OR IGNORE INTO crm_ai_events (id, contact_id, event_type, details) VALUES (?, ?, ?, ?)")
    .bind(eventId, contactId, eventType, details)
    .run();
}
