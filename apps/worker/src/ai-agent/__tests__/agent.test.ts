import { describe, it, expect } from "vitest";
import { parseToolArgs, correctRepeatedDistrictQuestion, buildNoContextPreviewReply, buildDniConsentContinuationReply, isSafeContextualPreviewReply } from "../agent";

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
    const thread = "[Previous messages]\nCustomer: Vivo en Comas, Lima.\nAgent: ¿Qué planes buscas?";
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

describe("buildDniConsentContinuationReply", () => {
  it("acknowledges an 8-digit DNI after it was requested and asks consent without restarting", () => {
    const thread = [
      "[Previous messages]",
      "Customer: Tengo Movistar y pago S/124; somos 4 y lo usamos para estudios y trabajo.",
      "Agent: ¿En qué distrito sería la instalación?",
      "Customer: Vivo en Los Olivos.",
      "Agent: ¿Me indicas la avenida y el número exactos?",
      "Customer: Avenida Angélica Gamarra 1245.",
      "Agent: Para validar cobertura y elegibilidad, necesito tu DNI de 8 dígitos. ¿Me autorizas a utilizarlo para esa evaluación?",
    ].join("\n");
    const reply = buildDniConsentContinuationReply("12478569", thread);
    expect(reply).toContain("ya recibí el número");
    expect(reply).toContain("dirección que me compartiste");
    expect(reply).toMatch(/¿me autorizas/i);
    expect(reply).not.toContain("¿cuántas personas");
    expect(reply).not.toContain("Movistar y pagas");
    expect(reply).not.toContain("cobertura confirmada");
  });

  it("does not treat an eight-digit number as DNI unless Marcela requested it and an address exists", () => {
    expect(buildDniConsentContinuationReply("12478569", "Customer: Hola")).toBeNull();
    expect(buildDniConsentContinuationReply(
      "12478569",
      "Agent: ¿Me compartes tu DNI de 8 dígitos?"
    )).toBeNull();
  });
});

describe("buildNoContextPreviewReply", () => {
  it("recognizes Callao as the answer to the previous district question and advances to exact address", () => {
    const thread = [
      "[Previous messages]",
      "Customer: hola si quisiera informacion de fibra para mi casa me llamaron de win y quiero saber sobre las promociones",
      "Agent: Gracias por comentármelo. Te ayudo a revisar las opciones de internet por fibra para tu hogar. ¿En qué distrito sería la instalación?"
    ].join("\n");
    const reply = buildNoContextPreviewReply("vivo en el callao", thread);
    expect(reply).toContain("Callao como ubicación");
    expect(reply).toContain("cobertura de WIN");
    expect(reply).toContain("calle o avenida");
    expect(reply).not.toContain("Dime qué dato necesitas revisar");
    expect(reply).not.toContain("¿En qué distrito");
  });

  it("does not request an address to answer commercial catalogue questions", () => {
    const reply = buildNoContextPreviewReply(
      "Vivo en Carabayllo. Mi presupuesto es S/70 y quiero más de 300 Mbps. ¿Qué planes WIN tienen?"
    );
    expect(reply.toLowerCase()).toContain("no tengo una oferta vigente confirmada en el catálogo");
    expect(reply).toContain("La dirección exacta no es necesaria para consultar precios");
    expect(reply).not.toContain("¿me compartes la dirección");
  });

  it("welcomes a customer who expresses interest in fiber even without retrieved context", () => {
    const reply = buildNoContextPreviewReply("Hola, buen día, estoy interesado en fibra.");
    expect(reply).toContain("opciones de internet por fibra");
    expect(reply.toLowerCase()).toContain("¿en qué distrito sería la instalación?");
    expect(reply).not.toContain("no tengo suficiente información");
    expect(reply).not.toContain("no puedo atenderte");
  });

  it("answers a greeting naturally instead of claiming it has no customer data", () => {
    const reply = buildNoContextPreviewReply("Hola, buen día");
    expect(reply).toContain("Soy Marcela");
    expect(reply).not.toContain("no tengo suficiente información");
  });

  it("recognizes an already stated home-internet need without asking the service again", () => {
    const reply = buildNoContextPreviewReply("Ya te dije que quiero internet para casa");
    expect(reply).toContain("opciones de internet por fibra");
    expect(reply).not.toContain("¿Qué servicio necesitas?");
  });
  it("does not mistake a WIN promotion mention for a price request", () => {
    const reply = buildNoContextPreviewReply(
      "Hola buen dia si me llamaron para decirme que hay una promocion para internet de fibra con win"
    );
    expect(reply).toContain("promoción de internet por fibra de WIN");
    expect(reply).toContain("¿En qué distrito sería la instalación?");
    expect(reply).not.toContain("no tengo una oferta vigente confirmada");
  });

  it("continues qualification when the customer says the existing service is poor and expensive without naming the provider", () => {
    const thread = [
      "[Previous messages]",
      "Customer: Hola, me llamaron para ofrecerme una promoción en MiFibra.",
      "Agent: Te ayudo a revisar la promoción de internet por fibra de MiFibra. ¿En qué distrito sería la instalación?",
      "Customer: En Los Olivos, av. Universitaria 2345.",
      "Agent: Gracias, ya tengo la dirección. ¿Actualmente tienen otro servicio de internet instalado allí?"
    ].join("\\n");
    const reply = buildNoContextPreviewReply(
      "Sí tenemos uno que va pésimo y me sale muy caro.",
      thread,
    );
    expect(reply).toContain("funcionando muy mal");
    expect(reply).toContain("resulta caro");
    expect(reply).toContain("alternativa de MiFibra");
    expect(reply).toMatch(/¿qué empresa les brinda actualmente el internet\?/i);
    expect(reply).not.toContain("Dime qué dato necesitas revisar");
    expect(reply).not.toContain("Movistar");
  });

  it("continues the sales diagnosis when the customer shares provider, bill and pain points", () => {
    const thread = [
      "[Previous messages]",
      "Customer: Hola, me llamaron para ofrecerme fibra para mi hogar.",
      "Agent: Gracias por comentármelo. Te ayudo a revisar las opciones de internet por fibra para tu hogar. ¿En qué distrito sería la instalación?",
      "Customer: En la avenida La Paz 2678, La Perla, Callao.",
      "Agent: Perfecto, ya tengo la dirección. ¿Actualmente tienes otro servicio de internet instalado allí?"
    ].join("\n");
    const reply = buildNoContextPreviewReply(
      "Sí, tengo actualmente servicio de Movistar, pero me va muy mal el internet, lento y pago cada vez más. Estoy buscando pagar menos de los S/124 que pago actualmente.",
      thread,
    );
    expect(reply).toContain("Movistar");
    expect(reply).toContain("S/124");
    expect(reply).toMatch(/lentitud|lent[oa]/i);
    expect(reply).toMatch(/¿cuántas personas utilizan el internet en casa\?/i);
    expect(reply).not.toContain("Dime qué dato necesitas revisar");
    expect(reply).not.toMatch(/¿en qué distrito|¿cuál es tu operador|¿cuánto pagas/i);
  });

  it("recognizes an address after asking for the district even when the customer never says the operator", () => {
    const thread = [
      "[Previous messages]",
      "Customer: Hola, buenos días. Me llamaron y me dijeron que tenía ofertas de fibra para mi hogar. Quiero información",
      "Agent: ¡Buen día! Claro que sí, te ayudo a revisar opciones de internet por fibra para tu hogar. Para orientarte mejor, ¿en qué distrito sería la instalación?"
    ].join("\n");
    const reply = buildNoContextPreviewReply(
      "en la av. la paz 2678 la perla callao",
      thread,
    );
    expect(reply.toLowerCase()).toContain("av. la paz 2678");
    expect(reply.toLowerCase()).toContain("la perla callao");
    expect(reply).toContain("revisar la cobertura de fibra");
    expect(reply).not.toContain("Quiero ayudarte sin hacerte repetir información");
  });

  it("acknowledges the exact address in a WIN fiber follow-up instead of repeating the catalogue fallback", () => {
    const thread = [
      "[Previous messages]",
      "Customer: hola buen dia si me llamaron para decirme que hay una promocion para internet de fibra con win",
      "Agent: Gracias por comentármelo. Revisamos la promoción de internet por fibra de WIN para tu hogar. ¿En qué distrito sería la instalación?"
    ].join("\n");
    const reply = buildNoContextPreviewReply(
      "ok vivo en av. la paz 2779 la perla callao",
      thread,
    );
    expect(reply).toContain("av. la paz 2779");
    expect(reply).toContain("la perla callao");
    expect(reply).toContain("validar la cobertura de WIN");
    expect(reply).not.toContain("no tengo una oferta vigente confirmada");
  });

});


describe("isSafeContextualPreviewReply", () => {
  it("preserves natural contextual dialogue that advances the conversation", () => {
    expect(isSafeContextualPreviewReply(
      "¡Perfecto! La Perla, Callao. Para comprobar la cobertura en tu domicilio, ¿me compartes la avenida y el número?"
    )).toBe(true);
  });

  it("rejects unsupported prices, speeds and coverage claims without verified context", () => {
    expect(isSafeContextualPreviewReply("Tenemos fibra de 600 Mbps por S/69.90 y sí llega a tu zona.")).toBe(false);
    expect(isSafeContextualPreviewReply("No tengo suficiente información. Dime qué dato necesitas revisar.")).toBe(false);
  });
});
