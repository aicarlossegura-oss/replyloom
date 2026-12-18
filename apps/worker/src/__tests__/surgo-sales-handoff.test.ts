import { describe, expect, it } from "vitest";
import { isExplicitHumanAcceptance } from "../ai-agent/tools";

describe("SURGO human follow-up acceptance", () => {
  it.each([
    "Sí",
    "Si, de acuerdo.",
    "Acepto",
    "Confirmo",
    "Adelante",
    "Claro",
    "Quiero que me contacten",
    "Pueden llamarme",
    "Quiero hablar con un asesor",
    "Necesito un asesor",
    "Quiero un asesor",
    "Que me contacte un asesor",
    "Autorizo que me contacten",
  ])("accepts explicit affirmative: %s", (message) => {
    expect(isExplicitHumanAcceptance(message)).toBe(true);
  });

  it.each([
    "",
    "Tal vez",
    "Quiero más información",
    "No",
    "No quiero que me contacten",
    "No me llamen",
    "No acepto",
    "Claro que no",
    "No tengo problema en hablar con un asesor",
    "Gracias",
  ])("rejects ambiguous or negative response: %s", (message) => {
    expect(isExplicitHumanAcceptance(message)).toBe(false);
  });
});
