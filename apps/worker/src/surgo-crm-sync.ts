/**
 * Optional bridge from Replyloom's WhatsApp inbox to SURGO's existing CRM D1.
 *
 * This bridge is deliberately one-way: it records messages and contact activity
 * in the existing CRM. It never enables consent, AI, campaigns, or outbound sends.
 * The binding is optional so existing Replyloom deployments remain unchanged.
 */
export interface SurgoMessageInput {
  remoteJid: string;
  fromMe: boolean;
  body?: string;
  waMessageId: string;
  timestampMs: number;
  pushName?: string;
}

export async function syncSurgoCrmMessage(
  database: D1Database | undefined,
  input: SurgoMessageInput,
): Promise<void> {
  if (!database || input.remoteJid.endsWith("@g.us")) return;

  const phone = input.remoteJid
    .replace(/@s\.whatsapp\.net$/i, "")
    .replace(/\D/g, "");
  if (phone.length < 8 || phone.length > 15) return;

  const now = new Date(input.timestampMs).toISOString();
  const existing = await database
    .prepare("SELECT id FROM crm_contacts WHERE phone = ? LIMIT 1")
    .bind(phone)
    .first<{ id: string }>();

  const contactId = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await database
      .prepare("UPDATE crm_contacts SET name = CASE WHEN name = '' THEN ? ELSE name END, last_message_at = ?, updated_at = ? WHERE id = ?")
      .bind(input.pushName ?? "", now, now, contactId)
      .run();
  } else {
    // Consent and AI flags intentionally remain at their database defaults (off).
    await database
      .prepare("INSERT INTO crm_contacts (id, name, phone, campaign, source, stage, created_at, updated_at, last_message_at) VALUES (?, ?, ?, '', 'whatsapp', 'nuevo', ?, ?, ?)")
      .bind(contactId, input.pushName ?? "", phone, now, now, now)
      .run();
  }

  const eventType = input.fromMe ? "whatsapp_message_out" : "whatsapp_message_in";
  const details = JSON.stringify({
    wa_message_id: input.waMessageId,
    phone,
    direction: input.fromMe ? "out" : "in",
    body: input.body ?? "",
    occurred_at: now,
    source: "replyloom",
  });

  // Details equality provides idempotency for reconnect/history replays.
  const duplicate = await database
    .prepare("SELECT id FROM crm_ai_events WHERE contact_id = ? AND event_type = ? AND details = ? LIMIT 1")
    .bind(contactId, eventType, details)
    .first<{ id: string }>();
  if (!duplicate) {
    await database
      .prepare("INSERT INTO crm_ai_events (id, contact_id, event_type, details) VALUES (?, ?, ?, ?)")
      .bind(crypto.randomUUID(), contactId, eventType, details)
      .run();
  }
}
