import { describe, it, expect } from "vitest";
import { parseToolArgs, correctRepeatedDistrictQuestion } from "../agent";

describe("parseToolArgs", () => {
  it("passes objects through", () => {
    expect(parseToolArgs({ orderId: "1" })).toEqual({ orderId: "1" });
  });

  it("parses JSON strings", () => {
    expect(parseToolArgs('{"reason":"urgent"}')).toEqual({ reason: "urgent" });
    expect(parseToolArgs('"just a string"')).toEqual({});
  });

  it("returns {} for garbage and undefined", () => {
    expect(parseToolArgs("not json")).toEqual({});
    expect(parseToolArgs(undefined)).toEqual({});
    expect(parseToolArgs(null)).toEqual({});
    expect(parseToolArgs(42)).toEqual({});
  });
});
describe("correctRepeatedDistrictQuestion", () => {
  it("advances to the exact address when the customer already gave Carabayllo", () => {
    const reply = "¿En qué distrito sería la instalación?";
    expect(correctRepeatedDistrictQuestion(
      reply,
      "Hola, sí, estoy interesado. Soy de Carabayllo, Lima. Quisiera saber qué planes de internet tienen disponibles.",
    )).toContain("Carabayllo, Lima");
    expect(correctRepeatedDistrictQuestion(
      reply,
      "Hola, sí, estoy interesado. Soy de Carabayllo, Lima. Quisiera saber qué planes de internet tienen disponibles.",
    )).toContain("calle, el número");
  });

  it("uses a district already supplied earlier in the conversation", () => {
    const thread = "[Previous messages]\\nCustomer: Vivo en Comas, Lima.\\nAgent: ¿Qué planes buscas?";
    expect(correctRepeatedDistrictQuestion(
      "¿En qué distrito sería la instalación?",
      "Quiero conocer los precios.",
      thread,
    )).toContain("Comas, Lima");
  });

  it("does not alter replies that do not repeat the district question", () => {
    const reply = "Los planes vigentes deben confirmarse en el catálogo.";
    expect(correctRepeatedDistrictQuestion(reply, "Soy de Carabayllo, Lima.")).toBe(reply);
  });
});
