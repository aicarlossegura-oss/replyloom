import { describe, expect, it } from "vitest";
import { SURGO_PERU_CATALOGUE } from "../prompts/surgo-catalogue";
import { SURGO_PERU_SYSTEM_PROMPT } from "../prompts/surgo-peru";
import { buildSystemPrompt } from "../system-prompt";

describe("SURGO Peru commercial knowledge", () => {
  it("keeps each supplied campaign as a separate catalogue section", () => {
    for (const campaign of [
      "CAMPAÑA: CLARO HOGAR",
      "CAMPAÑA: CLARO POSTPAGO — PLANES MAX",
      "CAMPAÑA: CLARO POSTPAGO — LÍNEA ADICIONAL CON DESCUENTO",
      "CAMPAÑA: MIFIBRA",
      "CAMPAÑA: WIN",
    ]) {
      expect(SURGO_PERU_CATALOGUE).toContain(campaign);
    }
  });

  it("marks stale or incomplete tariffs as non-quotable", () => {
    expect(SURGO_PERU_CATALOGUE).toContain("julio 2025");
    expect(SURGO_PERU_CATALOGUE).toContain("vigencia pendiente de confirmar");
    expect(SURGO_PERU_CATALOGUE).toContain("No inventar ni cotizar precio/velocidad de plan");
  });


  it("injects SURGO commercial instructions only into the SURGO workspace prompt", () => {
    const base = { workspaceId: "ws", enabled: true, scopeDescription: "telecom sales", replyInGroups: false, models: { classifier: "c", generator: "g", embedding: "e" }, maxContextChunks: 4, similarityThreshold: 0.72, cacheTtlSeconds: 0 };
    const surgo = buildSystemPrompt({ ...base, businessName: "SURGO" }, [], false);
    const other = buildSystemPrompt({ ...base, businessName: "Other business" }, [], false);
    expect(surgo).toContain("You are Marcela, SURGO's commercial WhatsApp sales advisor");
    expect(other).not.toContain("You are Marcela, SURGO's commercial WhatsApp sales advisor");
  });

  it("instructs the agent not to mix campaigns or invent prices", () => {
    expect(SURGO_PERU_SYSTEM_PROMPT).toContain("or transfer a price");
    expect(SURGO_PERU_SYSTEM_PROMPT).toContain("do not quote or infer it");
    expect(SURGO_PERU_SYSTEM_PROMPT).toContain("Respect opt-out immediately");
  });
});
