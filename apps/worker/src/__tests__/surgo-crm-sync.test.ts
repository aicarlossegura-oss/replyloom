import { describe, expect, it } from "vitest";
import { isSurgoContactAiEligible, syncSurgoCrmMessage } from "../surgo-crm-sync";

function fakeD1(existingId: string | null = null, existingDoNotContact = 0, existingOptIn = 1, existingAiEnabled = 1, existingActive = 1) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = {
    prepare(sql: string) {
      const values: unknown[] = [];
      const statement = {
        bind(...args: unknown[]) {
          values.push(...args);
          return statement;
        },
        async first() {
          calls.push({ sql, values: [...values] });
          if (sql.startsWith("SELECT id, do_not_contact, whatsapp_opt_in, ai_enabled, active FROM crm_contacts")) {
            return existingId
              ? { id: existingId, do_not_contact: existingDoNotContact, whatsapp_opt_in: existingOptIn, ai_enabled: existingAiEnabled, active: existingActive }
              : null;
          }
          if (sql.startsWith("SELECT active, whatsapp_opt_in, ai_enabled, do_not_contact FROM crm_contacts")) {
            return existingId
              ? { active: existingActive, whatsapp_opt_in: existingOptIn, ai_enabled: existingAiEnabled, do_not_contact: existingDoNotContact }
              : null;
          }
          return null;
        },
        async run() {
          calls.push({ sql, values: [...values] });
          return { success: true };
        },
      };
      return statement;
    },
  };
  return { database: database as unknown as D1Database, calls };
}

const base = {
  remoteJid: "51987654321@s.whatsapp.net",
  fromMe: false,
  waMessageId: "wamid-123",
  timestampMs: Date.parse("2026-12-12T12:00:00.000Z"),
  pushName: "Cliente",
};

describe("SURGO CRM WhatsApp bridge", () => {
  it("allows only active contacts with consent and AI enabled", async () => {
    const { database } = fakeD1("contact-1", 0, 1, 1, 1);
    await expect(isSurgoContactAiEligible(database, "51987654321")).resolves.toBe(true);
  });

  it("rejects contacts without consent or with opt-out/inactive flags", async () => {
    const noConsent = fakeD1("contact-1", 0, 0, 1, 1);
    const optedOut = fakeD1("contact-2", 1, 1, 1, 1);
    const inactive = fakeD1("contact-3", 0, 1, 1, 0);
    await expect(isSurgoContactAiEligible(noConsent.database, "51987654321")).resolves.toBe(false);
    await expect(isSurgoContactAiEligible(optedOut.database, "51987654321")).resolves.toBe(false);
    await expect(isSurgoContactAiEligible(inactive.database, "51987654321")).resolves.toBe(false);
  });

  it.each([
    "120363012345678901@g.us",
    "123456789012345@lid",
    "status@broadcast",
    "not-a-phone@s.whatsapp.net",
  ])("ignores unsupported JID %s without touching D1", async (remoteJid) => {
    const { database, calls } = fakeD1();
    await expect(syncSurgoCrmMessage(database, { ...base, remoteJid })).resolves.toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("ignores invalid timestamps without touching D1", async () => {
    const { database, calls } = fakeD1();
    await expect(syncSurgoCrmMessage(database, { ...base, timestampMs: Number.NaN })).resolves.toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("does nothing when the optional binding is absent", async () => {
    await expect(syncSurgoCrmMessage(undefined, base)).resolves.toBe(true);
  });

  it("creates a contact without granting WhatsApp consent or enabling AI", async () => {
    const { database, calls } = fakeD1();
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "Hola" });

    const insert = calls.find((call) => call.sql.includes("INSERT INTO crm_contacts"));
    expect(insert).toBeDefined();
    expect(insert?.values).toContain("51987654321");
    expect(insert?.sql).not.toMatch(/whatsapp_opt_in|ai_enabled/i);
    expect(suppress).toBe(true);
    expect(calls.some((call) => call.sql.includes("INSERT OR IGNORE INTO crm_messages"))).toBe(false);

    const event = calls.find((call) => call.sql.includes("INSERT OR IGNORE INTO crm_ai_events"));
    expect(event).toBeDefined();
    expect(event?.values[2]).toBe("whatsapp_message_in");
    expect(String(event?.values[3])).not.toContain("body");
    expect(String(event?.values[3])).not.toContain("phone");
  });

  it("updates inbound activity on an existing contact", async () => {
    const { database, calls } = fakeD1("contact-1");
    await syncSurgoCrmMessage(database, base);

    const update = calls.find((call) => call.sql.includes("UPDATE crm_contacts"));
    expect(update).toBeDefined();
    expect(update?.sql).toContain("last_inbound_at");
    expect(update?.sql).toContain("last_outbound_at");
    expect(update?.values).toContain(0);
    expect(update?.values).toContain("contact-1");
  });

  it("records outbound activity without changing inbound timestamp", async () => {
    const { database, calls } = fakeD1("contact-1");
    await syncSurgoCrmMessage(database, { ...base, fromMe: true });

    const update = calls.find((call) => call.sql.includes("UPDATE crm_contacts"));
    expect(update?.values).toContain(1);
    const event = calls.find((call) => call.sql.includes("INSERT OR IGNORE INTO crm_ai_events"));
    expect(event?.values[2]).toBe("whatsapp_message_out");
  });

  it("persists an inbound opt-out and returns a suppression signal", async () => {
    const { database, calls } = fakeD1();
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "No me escriban" });

    expect(suppress).toBe(true);
    const insert = calls.find((call) => call.sql.includes("INSERT INTO crm_contacts"));
    expect(insert?.sql).toContain("do_not_contact");
    expect(insert?.values[insert.values.length - 1]).toBe(1);
    const event = calls.find((call) => call.sql.includes("INSERT OR IGNORE INTO crm_ai_events"));
    expect(event?.values[2]).toBe("whatsapp_opt_out");
  });

  it("stores message text in crm_messages only for opted-in contacts", async () => {
    const { database, calls } = fakeD1("contact-1", 0, 1, 0);
    await syncSurgoCrmMessage(database, { ...base, body: "Necesito información" });

    const message = calls.find((call) => call.sql.includes("INSERT OR IGNORE INTO crm_messages"));
    expect(message).toBeDefined();
    expect(message?.values).toContain("Necesito información");
    expect(message?.values).toContain("in");
    expect(message?.values).toContain("received");
  });

  it("allows automatic replies only for explicitly opted-in and AI-enabled contacts", async () => {
    const { database } = fakeD1("contact-1", 0, 1, 1);
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "Quiero información" });
    expect(suppress).toBe(false);
  });

  it("suppresses automatic replies when consent or AI enablement is missing", async () => {
    const { database } = fakeD1("contact-1", 0, 0, 0);
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "Hola" });
    expect(suppress).toBe(true);
  });

  it("suppresses automatic replies and message persistence for inactive CRM contacts", async () => {
    const { database, calls } = fakeD1("contact-1", 0, 1, 1, 0);
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "Hola" });
    expect(suppress).toBe(true);
    expect(calls.some((call) => call.sql.includes("INSERT OR IGNORE INTO crm_messages"))).toBe(false);
  });

  it("keeps suppressing automatic replies for an opted-out contact", async () => {
    const { database } = fakeD1("contact-1", 1);
    const suppress = await syncSurgoCrmMessage(database, { ...base, body: "Hola" });
    expect(suppress).toBe(true);
  });

  it("uses deterministic event IDs so history replays are idempotent", async () => {
    const { database, calls } = fakeD1("contact-1");
    await syncSurgoCrmMessage(database, base);

    const event = calls.find((call) => call.sql.includes("INSERT OR IGNORE INTO crm_ai_events"));
    expect(event?.values[0]).toBe("replyloom:contact-1:wamid-123:whatsapp_message_in");
  });
});
