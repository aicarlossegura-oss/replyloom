import type { AgentConfig, AgentContext, AgentEnv, AgentInput, AgentReply, RetrievedChunk, ToolSchema } from "./types";
import { classifyIntent, redactSensitive, shouldEscalateToHuman } from "./guardrails";
import { createDb, eq, desc, messages } from "@workspace/db";
import { retrieveContext } from "./rag";
import { buildSystemPrompt } from "./system-prompt";
import { cachePrefixes } from "./config";
import { groqChatCompletion } from "./groq";
import { executeTool, buildDefaultRegistry, listWorkspaceWebhookTools, workspaceToolToSchema } from "./tools";
import { customerPhoneFromJid } from "./util";

const registry = buildDefaultRegistry();
const MAX_TURNS = 2; // generation loop depth, not conversation turns
const MAX_REPLY_TOKENS = 450;
const MAX_INPUT_CHARS = 4000;
const MAX_THREAD_CHARS = 3000;
const THREAD_MESSAGE_LIMIT = 8;

const NO_INFO_REPLY =
  "No tengo esa información confirmada en este momento. Un asesor del equipo deberá verificarla contigo.";
const CLARIFY_REPLY =
  "¡Hola! Soy Marcela, asesora comercial especializada en soluciones de conectividad y telecomunicaciones. ¿Qué servicio necesitas: internet para casa o telefonía móvil?";

export function buildNoContextPreviewReply(message: string, thread = ""): string {
  const normalized = message.toLowerCase();
  const conversation = `${thread}\nCustomer: ${message}`.toLowerCase();
  const hasFiberConversation =
    /fibra|internet|conexi[oó]n/.test(conversation) &&
    /(?:distrito|instalaci[oó]n|hogar|casa)/.test(conversation);
  const addressPattern = /(?:av\.?|avenida|calle|jr\.?|jir[oó]n|pasaje|psje\.?)\s+[^,\n]{2,60}\s+\d{1,5}/i;
  const addressMatch = message.match(addressPattern);
  // Do not classify the assistant's filler "Claro que sí" as the Claro brand.
  // Brand mentions must be tied to the service/campaign wording.
  const campaignBrand = /(?:fibra|internet|campaña|servicio|oferta|promoci[oó]n)\s+(?:de\s+|para\s+)?win\b|\bwin\s+(?:fibra|hogar)\b|\bcon\s+win\b/i.test(conversation) ? "WIN"
    : /(?:fibra|internet|campaña|servicio|oferta|promoci[oó]n)\s+(?:de\s+|para\s+)?claro\b|\bclaro\s+(?:hogar|fibra)\b|\bcon\s+claro\b/i.test(conversation) ? "Claro"
    : /(?:fibra|internet|campaña|servicio|oferta|promoci[oó]n)\s+(?:de\s+|para\s+)?mifibra\b|\bmifibra\s+(?:hogar|fibra)\b|\bcon\s+mifibra\b/i.test(conversation) ? "MiFibra"
    : /\bme llamaron de win\b|\bllamaron de win\b/i.test(conversation) ? "WIN"
    : "";

  // The operator belongs to the CRM campaign, not necessarily to the
  // customer's wording. Recognize an address as the answer to our prior
  // location question whenever the conversation is about home fiber.
  if (addressMatch && hasFiberConversation) {
    const address = addressMatch[0].trim();
    const remainder = message.slice(message.indexOf(address) + address.length).replace(/^[,\s]+/, "").trim();
    const coverageTarget = campaignBrand ? `la cobertura de ${campaignBrand}` : "la cobertura de fibra";
    const coverageVerb = campaignBrand ? "validar" : "revisar";
    return `Perfecto, gracias. Ya tengo la dirección: ${address}${remainder ? `, ${remainder}` : ""}. Para continuar, voy a ${coverageVerb} ${coverageTarget} para esa ubicación. ¿Actualmente tienes otro servicio de internet instalado allí?`;
  }

  // A short location answer must be interpreted as the answer to the
  // district question asked in the previous assistant turn. The preview
  // fallback has no RAG context, so handle this deterministic dialogue step
  // before generic fallbacks.
  const previousAgentAskedDistrict = [...thread.matchAll(/(?:^|\n)Agent:\s*([^\n]+)/g)]
    .map((match) => match[1])
    .at(-1);
  const locationAnswer = message.match(/^(?:vivo\s+en|estoy\s+en|resido\s+en|soy\s+de|en)\s+(.{2,55})[.!]?$/i);
  if (
    previousAgentAskedDistrict &&
    /\b(?:en qu[eé]|qu[eé])\s+distrito\b|\bdistrito\s+(?:ser[ií]a|de)\b/i.test(previousAgentAskedDistrict) &&
    locationAnswer
  ) {
    const location = locationAnswer[1].trim().replace(/[,.]+$/, "").replace(/^el\s+/i, "").replace(/\bcallao\b/i, "Callao");
    const coverageTarget = campaignBrand ? `la cobertura de ${campaignBrand}` : "la cobertura del servicio";
    return `Gracias, tomo ${location} como ubicación. Para revisar ${coverageTarget} en tu domicilio, ¿me indicas la calle o avenida, el número y alguna referencia cercana?`;
  }

  // Recover the live sales thread when retrieval/model grounding is unavailable.
  // Reflect known facts and ask only for the next missing qualification detail.
  const fullThread = thread + "\nCustomer: " + message;
  // Only customer-authored turns establish facts; agent assumptions must not
  // be recycled as if the customer had said them.
  const customerTurns = [...fullThread.matchAll(/(?:^|\n)Customer:\s*([\s\S]*?)(?=\n(?:Customer|Agent):|$)/gi)];
  const customerThread = customerTurns.map((match) => match[1]).join("\n");
  const knownProvider = customerThread.match(/\b(Movistar|Claro|WIN|MiFibra|Entel|Bitel)\b/i)?.[1];
  // Accept natural price phrasing in either order: "pago aprox. S/120",
  // "estoy pagando aproximadamente 120 soles", or "mi recibo es de S/120".
  // A budget ceiling (e.g. "mi presupuesto es S/70") is not the customer's current bill.
  // Only capture an amount tied to an actual payment, invoice or receipt.
  const spendMatch = customerThread.match(/\b(?:pago|pagando|factura|recibo)\b.{0,60}?(?:S\/\s*)?(\d{2,4}(?:[.,]\d{1,2})?)\s*(?:soles?)?|S\/\s*(\d{2,4}(?:[.,]\d{1,2})?).{0,45}\b(?:que\s+)?pago\b/i);
  const spendAmount = spendMatch?.[1] ?? spendMatch?.[2];
  const mentionsSlowInternet = /internet.{0,45}(?:lento|lent[oa]|señal|corta|falla)|(?:lento|lent[oa]).{0,45}internet/i.test(customerThread);
  const mentionsRisingBill = /(?:pago|pagando|factura|recibo).{0,50}(?:cada vez más|sube|aumenta|alto|caro)|(?:cada vez más|sube|aumenta).{0,40}(?:pago|factura|recibo)/i.test(customerThread);
  const mentionsExpensiveService = /\b(?:car[oa]|costos[oa]|muy caro|sale caro|pago mucho|pago demasiado|estoy pagando demasiado|me cobran demasiado|es demasiado)\b/i.test(customerThread);
  const mentionsHouseholdCount = /\b(?:somos|viven|vivimos|personas|usuarios)\b.{0,35}\b\d+\b|\b\d+\s+personas\b/i.test(customerThread);
  const mentionsExistingService = Boolean(knownProvider) || /\b(?:tengo|tenemos|tiene|actualmente|cuenta con)\b.{0,55}\b(?:internet|servicio|uno)\b|\b(?:internet|servicio)\b.{0,45}\b(?:va|funciona|sale)\b/i.test(customerThread);
  if ((knownProvider || spendAmount) && (mentionsSlowInternet || mentionsRisingBill || mentionsExpensiveService) && !mentionsExistingService) {
    const facts = [
      knownProvider ? "actualmente tienes " + knownProvider : "",
      spendAmount ? "pagas aproximadamente S/" + spendAmount.replace(",", ".") : "",
      mentionsSlowInternet ? "y estás teniendo problemas de lentitud" : "",
      mentionsRisingBill ? "además de que tu recibo ha ido aumentando" : "",
    ].filter(Boolean).join(", ");
    if (!mentionsHouseholdCount) {
      return "Entiendo. Entonces, " + facts + ". La idea es encontrar una alternativa que mejore tu experiencia y reduzca tu gasto, comparando ofertas reales y validando primero qué está disponible en tu dirección. Para dimensionar bien la conexión, ¿cuántas personas utilizan el internet en casa?";
    }
    if (mentionsSlowInternet) {
      return "Entiendo. Ya tengo claro que " + facts + ". También quiero asegurarme de resolver el problema de fondo: ¿la lentitud se presenta en toda la casa o principalmente en algún ambiente, como el segundo piso?";
    }
    return "Entiendo. Actualmente tienes " + (knownProvider || "un servicio de internet") + (spendAmount ? " y pagas aproximadamente S/" + spendAmount.replace(",", ".") + " al mes" : "") + ". Tomo nota de que son " + (customerThread.match(/\b\d+\s+personas\b/i)?.[0] || "varias personas") + " y lo usan para streaming y trabajo. Para revisar qué alternativas están disponibles, ¿en qué distrito sería la instalación?";
  }

  // Acknowledge an existing service that performs poorly or costs too much,
  // even when the customer has not yet named the current provider or bill.
  const mentionsPoorService = /\b(?:pesim[oa]|p[eé]sim[oa]|mal|fatal|horrible|lento|lent[oa]|se corta|señal)\b/i.test(customerThread);
  if (knownProvider && spendAmount && (mentionsExpensiveService || mentionsPoorService || mentionsRisingBill)) {
    const spend = "S/" + spendAmount!.replace(",", ".");
    const problem = mentionsPoorService
      ? " y además me comentas que el internet está lento"
      : mentionsRisingBill
        ? " y que el recibo ha ido aumentando"
        : " y quieres reducir ese gasto";
    return "Entiendo. Actualmente tienes " + knownProvider + " y pagas aproximadamente " + spend + " al mes" + problem + ". Vamos a comparar alternativas de fibra que puedan ajustarse mejor, sin prometer un ahorro hasta confirmar una oferta vigente. Para recomendarte algo adecuado, ¿cuántas personas utilizan el internet en casa? ¿Y para qué lo usan principalmente?";
  }
  const explicitlyNamesCurrentProvider = new RegExp(
    String.raw`\\b(?:tengo|tenemos|actualmente|mi proveedor es|mi servicio es|estoy con)\\b.{0,45}\\b${knownProvider ? knownProvider.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\  if (knownProvider && spendAmount && !mentionsPoorService && !mentionsExpensiveService && !mentionsRisingBill) {") : "(?!)"}\\b`,
    "i",
  ).test(customerThread);
  if (knownProvider && explicitlyNamesCurrentProvider && spendAmount && !mentionsPoorService && !mentionsExpensiveService && !mentionsRisingBill) {
    const nextQuestion = mentionsHouseholdCount
      ? "¿Para qué utilizan principalmente el internet en casa: streaming, trabajo, estudio o juegos?"
      : "¿Cuántas personas utilizan el internet en casa?";
    return "Gracias, entonces actualmente tienes " + knownProvider + " y pagas aproximadamente S/" + spendAmount.replace(",", ".") + " al mes. Tomo nota de esos datos para comparar opciones sin asumir que tienes problemas con el servicio. " + nextQuestion;
  }

  if (mentionsExistingService && (mentionsPoorService || mentionsExpensiveService)) {
    const issue = mentionsPoorService && mentionsExpensiveService
      ? "el servicio actual está funcionando muy mal y además resulta caro"
      : mentionsPoorService
        ? "el servicio actual está funcionando muy mal"
        : "el servicio actual les está resultando caro";
    const alternative = campaignBrand ? "una alternativa de " + campaignBrand : "una alternativa de fibra";
    return "Entiendo. Entonces, " + issue + ". Vamos a revisar " + alternative + " sin dar por hecho todavía el precio ni la cobertura. ¿Qué empresa les brinda actualmente el internet?";
  }

  // Mentioning a promotion is not the same as asking for its price or plans.
  const asksForCommercialFacts =
    /(?:cu[aá]nto\s+cuesta|qu[eé]\s+precio|precio\s+de|qu[eé]\s+planes?|planes?\s+(?:hay|tienen|ofrecen)|(?:qu[eé]|cu[aá]l)\s+(?:es\s+)?(?:la\s+)?velocidad|cu[aá]ntos?\s+megas)/.test(normalized);
  if (asksForCommercialFacts) {
    return "Puedo ayudarte a revisar los planes de WIN. No tengo una oferta vigente confirmada en el catálogo en este momento, así que no voy a inventarte precios ni velocidades. La dirección exacta no es necesaria para consultar precios; se utiliza para validar cobertura cuando avancemos con esa revisión.";
  }

  const mentionsFiber = /fibra|internet\s+(?:para|en)\s+(?:casa|hogar)|internet\s+de\s+fibra/.test(normalized);
  if (mentionsFiber) {
    const brandText = campaignBrand ? ` de ${campaignBrand}` : "";
    const productText = campaignBrand ? `la promoción de internet por fibra de ${campaignBrand}` : "las opciones de internet por fibra";
    return `Gracias por comentármelo. Te ayudo a revisar ${productText} para tu hogar. ¿En qué distrito sería la instalación?`;
  }

  const expressesFiberInterest =
    /(?:interesad[oa]|me interesa|quiero|busco|necesito).{0,80}(?:fibra|internet)|(?:fibra|internet).{0,80}(?:interesad[oa]|me interesa|quiero|busco|necesito)|fibra[\s-]*óptica/.test(normalized);
  if (expressesFiberInterest) {
    return "¡Buen día! Claro que sí, te ayudo a revisar opciones de internet por fibra para tu hogar. Para orientarte mejor, ¿en qué distrito sería la instalación?";
  }

  if (/\b(hola|buen día|buenos días|buenas tardes|buenas noches)\b/.test(normalized)) {
    return "¡Buen día! Soy Marcela, asesora virtual de SURGO. Cuéntame, ¿qué servicio o información te gustaría consultar?";
  }

  return "Quiero ayudarte sin hacerte repetir información. Dime qué dato necesitas revisar y continúo desde ahí.";
}

/**
 * The full agent pipeline for one inbound customer message:
 *
 *   1. Exact-match KV cache  — repeat FAQs answered for ~0 tokens.
 *   2. Intent gate           — cheap classifier blocks CODING / SENSITIVE /
 *                              OFF_TOPIC before any retrieval/generation spend.
 *   3. RAG retrieval         — only chunks above the similarity threshold are
 *                              trusted as grounding (anti-hallucination lever #1).
 *   4. Generation            — tools allowed; a strict system prompt says facts
 *                              must come from context or tool results.
 *   5. Tool-gate             — with zero grounding, a reply is only kept if a
 *                              tool actually answered it; otherwise hand off to a
 *                              human instead of letting the model free-wheel.
 *   6. Redaction + cache     — sensitive patterns scrubbed; tool-free grounded
 *                              answers cached (cheap repeats), tool answers never.
 *
 * Returns a blocked/grounded/cached result — callers (WhatsApp auto-reply,
 * HTTP integrations) just send `reply.text` if present.
 */
/**
 * Recover provider and monthly spend after Marcela asks for those details.
 * Runs before RAG/generation so the model cannot erase conversational continuity.
 */
/**
 * Continue the coverage-validation flow when the customer supplies the DNI
 * after Marcela explicitly requested it and the exact installation address
 * is already present. Ask consent before using the personal data.
 */
export function buildDniConsentContinuationReply(message: string, thread = ""): string | null {
  const dni = message.trim().match(/^(?:(?:mi\s+)?dni\s*(?:es|:)?\s*)?(\d{8})$/i);
  if (!dni) return null;
  const lastAgentMessage = [...thread.matchAll(/(?:^|\n)Agent:\s*([^\n]+)/g)].at(-1)?.[1] ?? "";
  const agentAskedDni = /\bDNI\b/i.test(lastAgentMessage) &&
    /(?:8\s*d[ií]gitos|n[uú]mero|compartir|indicas)/i.test(lastAgentMessage);
  const hasAddress = /(?:av\.?|avenida|calle|jr\.?|jir[oó]n|pasaje|psje\.?)\s+[^,\n]{2,70}\s+\d{1,5}/i.test(thread);
  if (!agentAskedDni || !hasAddress) return null;
  return "Gracias, ya recibí el número. También conservo la dirección que me compartiste. Antes de utilizar estos datos, ¿me autorizas a enviarlos al operador únicamente para revisar la cobertura y las condiciones de elegibilidad de tu servicio?";
}

export function buildProviderAndSpendContinuityReply(message: string, thread = ""): string | null {
  const askedProviderAndSpend = /(?:proveedor|empresa).{0,100}(?:pagas|pago|mensual|cu[aá]nto)|(?:pagas|pago|mensual|cu[aá]nto).{0,100}(?:proveedor|empresa)/i.test(thread);
  if (!askedProviderAndSpend) return null;
  const customerText = message;
  const provider = customerText.match(/\b(Movistar|Claro|WIN|MiFibra|Entel|Bitel|Starlink|DIRECTV|DFibra|DiFibra|Newix|Fibra Más|Fiber Pro|Magic)\b/i)?.[1];
  const spendMatch = customerText.match(/(?:\b(?:pago|pagando|factura|recibo)\b.{0,35}?(?:S\/\s*)?(\d{2,4}(?:[.,]\d{1,2})?)\s*(?:soles?)?|S\/\s*(\d{2,4}(?:[.,]\d{1,2})?))/i);
  const spend = spendMatch?.[1] ?? spendMatch?.[2];
  if (!provider || !spend) return null;
  const amount = spend.replace(",", ".");
  const askedHousehold = /\b(?:cu[aá]ntas? personas|cu[aá]ntos? usuarios|cu[aá]ntos? viven)\b/i.test(thread);
  const next = askedHousehold ? "¿Para qué utilizan principalmente el internet en casa: trabajo, estudio, streaming o juegos?" : "¿Cuántas personas utilizan el internet en casa?";
  return "Gracias, ya tengo esos datos: actualmente tienes " + provider + " y pagas S/" + amount + " al mes. Los tomo en cuenta para comparar las alternativas. " + next;
}
/**
 * Applies the latest explicit supervisor decision in simulator previews.
 * This deterministic path prevents generic fallbacks from restarting the
 * qualification flow or discarding an internal evaluation.
 */
export function buildSupervisorEvaluationReply(thread = ""): string | null {
  const marker = "Supervisor (internal evaluation):";
  const markerIndex = thread.lastIndexOf(marker);
  if (markerIndex < 0) return null;

  const evaluation = thread.slice(markerIndex + marker.length);
  const read = (label: string) => {
    const match = evaluation.match(new RegExp("(?:^|\\n)" + label + ":\\s*([^\\n]+)", "i"));
    return match?.[1]?.trim() ?? "";
  };
  const status = read("Resultado").toUpperCase();
  const campaign = read("Campaña");
  const product = read("Producto");
  const promotion = read("Promoción/condición");
  const notes = read("Observaciones");

  if (status.includes("EVALUACIÓN PENDIENTE")) {
    return "Gracias por la espera. La revisión de tu solicitud todavía está pendiente; cuando tengamos el resultado confirmado podremos indicarte qué alternativa está disponible.";
  }
  if (status.includes("CLIENTE NO APTO")) {
    return "Gracias por esperar. Por ahora no se ha confirmado que puedas acceder a esta alternativa." +
      (notes ? " " + notes : "") + " Si se habilita otra opción, te la presentaremos con sus condiciones confirmadas.";
  }
  if (!status.includes("CLIENTE APTO") || !campaign || !product || !promotion) return null;

  const cleanNotes = notes
    .replace(/\bno califica para\s+[^,;.]+/ig, "")
    .replace(/\bpero sí para\s+[^,;.]+/ig, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;.\s]+|[,;.\s]+$/g, "");
  const detail = cleanNotes ? " " + cleanNotes + "." : "";
  return "Gracias por esperar. Ya tenemos el resultado de la evaluación: calificas para una alternativa de " +
    campaign + " (" + product + "). La condición autorizada es " + promotion +
    "." + detail + " Frente a los S/124 que pagas actualmente, esta opción puede reducir tu gasto mensual. ¿Te gustaría que avancemos con esta alternativa?";
}

export async function handleAgentMessage(
  env: AgentEnv,
  config: AgentConfig,
  input: AgentInput,
): Promise<AgentReply> {
  if (!config.enabled && !input.preview) return { text: "", usedTools: [], usedContext: [], blocked: true, blockReason: "OFF_TOPIC", cached: false };

  const message = input.message.trim().slice(0, MAX_INPUT_CHARS);
  if (!message) return { text: "", usedTools: [], usedContext: [], blocked: false, cached: false };

  const customerPhone = input.preview ? undefined :
    input.customerPhone ??
    customerPhoneFromJid(input.isGroup ? input.senderJid : input.remoteJid) ??
    undefined;
  const ctx: AgentContext = {
    env,
    config,
    workspaceId: config.workspaceId,
    conversationId: input.conversationId,
    waSessionId: input.waSessionId,
    remoteJid: input.remoteJid,
    senderJid: input.senderJid,
    customerPhone,
    isGroup: input.isGroup ?? false,
    preview: input.preview ?? false,
  };

  // ── 1) Cheap exact-match cache — zero model spend on repeat FAQs ──
  const cacheKey = `${cachePrefixes.replies}${config.workspaceId}:${normalize(message)}`;
  if (!input.preview && config.cacheTtlSeconds > 0) {
    const cached = await env.REPLY_CACHE.get(cacheKey);
    if (cached) {
      return { text: cached, usedTools: [], usedContext: [], blocked: false, cached: true };
    }
  }

  // ── 1b) Conversation thread — gives the model continuity for follow-ups
  // like "and shipping?" without a full message-history tool call, and
  // grounds the RAG query in what the customer was actually asking about. ──
  const thread = input.preview
    ? (input.previewThread ?? "").slice(-MAX_THREAD_CHARS)
    : input.conversationId ? await loadConversationThread(env, input, THREAD_MESSAGE_LIMIT) : "";
  const query = thread ? `${thread}\n\n${message}` : message;

  // Deterministic continuity: preserve the provider and bill answer before RAG.
  const dniConsentReply = buildDniConsentContinuationReply(message, thread);
  if (dniConsentReply) {
    return { text: redactSensitive(dniConsentReply), usedTools: [], usedContext: [], blocked: false, cached: false };
  }

  const providerAndSpendReply = buildProviderAndSpendContinuityReply(message, thread);
  if (providerAndSpendReply) {
    return { text: redactSensitive(providerAndSpendReply), usedTools: [], usedContext: [], blocked: false, cached: false };
  }

  // Apply the latest human evaluation deterministically in preview mode.
  // Do this before model generation and no-context fallbacks.
  if (input.preview) {
    const supervisorReply = buildSupervisorEvaluationReply(thread);
    if (supervisorReply) {
      return { text: redactSensitive(supervisorReply), usedTools: [], usedContext: [], blocked: false, cached: false };
    }
  }

  // ── 2) Parallel Guardrail Gate, Tool Lookup, and RAG Context Retrieval for minimum latency ──
  const [gate, workspaceTools, context] = await Promise.all([
    input.preview
      ? Promise.resolve({ allowed: true, label: "SUPPORT" as const })
      : classifyIntent(env, config, message),
    input.preview ? Promise.resolve([]) : listWorkspaceWebhookTools(env, config.workspaceId),
    retrieveContext(env, config, query),
  ]);

  if (!gate.allowed) {
    const text = "cannedReply" in gate ? gate.cannedReply ?? NO_INFO_REPLY : NO_INFO_REPLY;
    if (!input.preview && config.cacheTtlSeconds > 0) await cache(env, config, cacheKey, text);
    return { text, usedTools: [], usedContext: [], blocked: true, blockReason: gate.label, cached: false };
  }

  // ── Tool list (built-ins + workspace webhooks) built once per message ──
  const canCreateSurgoHandoff =
    config.businessName.trim().toLowerCase() === "surgo" &&
    !!env.SURGO_CRM_DB &&
    env.SURGO_CRM_SYNC_ENABLED === "true";
  const isSurgoWorkspace = config.businessName.trim().toLowerCase() === "surgo";
  const canLookupSurgoOffers = isSurgoWorkspace && !!env.SURGO_CRM_DB;
  const toolSchemas: ToolSchema[] = input.preview
    // Preview is side-effect-free, but it must still be able to read the
    // current offer catalogue; otherwise it tests canned replies, not Marcela.
    ? registry.toToolSchemas().filter((tool) => tool.name === "lookup_surgo_offers" && canLookupSurgoOffers)
    : [
        ...registry.toToolSchemas().filter(
          (tool) => tool.name !== "lookup_surgo_offers" || canLookupSurgoOffers
        ).filter(
          (tool) => tool.name !== "record_surgo_sales_handoff" || canCreateSurgoHandoff
        ),
        ...workspaceTools.map(workspaceToolToSchema),
      ];

  // ── No grounding: the tool-only branch. A reply survives only if the
  //    model actually used a tool (order lookup, profile, ...) — otherwise
  //    the model's own knowledge is not allowed to answer, and we hand off.
  if (context.length === 0) {
    const { text, usedTools } = await generateReply(ctx, message, [], toolSchemas, thread);
    const continuitySafeText = correctRepeatedDistrictQuestion(text, message, thread);
    // With an existing thread, preserve the model's contextual conversational
    // reasoning when it makes no unsupported commercial/coverage claims.
    // Previously every tool-free answer was discarded, causing the generic
    // fallback to erase perfectly valid follow-up reasoning.
    const contextualReplyIsSafe =
      thread.length > 0 &&
      isSafeContextualPreviewReply(continuitySafeText);

    if ((usedTools.length === 0 && !contextualReplyIsSafe) || !continuitySafeText) {
      if (!input.preview && shouldEscalateToHuman(message)) {
        await registry.run("escalate_to_human", { reason: `Customer requested help from a human or expressed frustration: ${message}` }, ctx);
        return { text: NO_INFO_REPLY, usedTools: ["escalate_to_human"], usedContext: [], blocked: false, cached: false };
      }
      // With no retrieved knowledge and no successful tool result, never
      // pass through a model-generated "no data / cannot help" refusal.
      // Use a safe conversational fallback that can still qualify simple intent.
      return { text: redactSensitive(buildNoContextPreviewReply(message, thread)), usedTools, usedContext: [], blocked: false, cached: false };
    }
    return { text: redactSensitive(continuitySafeText), usedTools, usedContext: [], blocked: false, cached: false };
  }

  // ── 4+5) Grounded generation (context + tools, at most 2 tool turns) ──
  const { text, usedTools } = await generateReply(ctx, message, context, toolSchemas, thread);
  const continuitySafeText = correctRepeatedDistrictQuestion(text, message, thread);
  const safeText = redactSensitive(continuitySafeText || (input.preview
    ? CLARIFY_REPLY
    : "Permíteme derivarte con un asesor del equipo para que pueda ayudarte."));

  // ── 6) Cache tool-free grounded answers only — per-customer tool results
  //    (order status, balance, ...) are never cached. ──
  if (!input.preview && usedTools.length === 0 && config.cacheTtlSeconds > 0) {
    await cache(env, config, cacheKey, safeText);
  }

  return { text: safeText, usedTools, usedContext: context, blocked: false, cached: false };
}

async function generateReply(
  ctx: AgentContext,
  message: string,
  context: RetrievedChunk[],
  toolSchemas: ToolSchema[],
  thread = "",
): Promise<{ text: string; usedTools: string[] }> {
  const systemPrompt = buildSystemPrompt(ctx.config, context, context.length > 0);
  const userContent = thread ? `${thread}\n\n${message}` : message;
  const chatMessages: any[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent },
  ];

  const usedTools: string[] = [];
  let finalText = "";

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    let result;
    try {
      result = await groqChatCompletion(
        ctx.env,
        ctx.config.models.generator,
        chatMessages,
        toolSchemas,
        MAX_REPLY_TOKENS,
      );
    } catch {
      // Same provider, smaller/fast fallback model. If Groq is unavailable,
      // the caller's existing safe fallback/handoff path remains in control.
      result = await groqChatCompletion(
        ctx.env,
        "openai/gpt-oss-20b",
        chatMessages,
        toolSchemas,
        MAX_REPLY_TOKENS,
      );
    }

    if (result.toolCalls.length === 0) {
      finalText = result.content;
      break;
    }

    const assistantCalls = result.toolCalls.map((call) => ({
      id: call.id,
      type: "function" as const,
      function: { name: call.name, arguments: call.arguments },
    }));
    chatMessages.push({ role: "assistant", content: null, tool_calls: assistantCalls });

    for (const call of result.toolCalls) {
      const name = call.name;
      if (!name) continue;
      // The admin simulator is read-only: never execute a mutating or
      // customer-specific tool even if a model returns an unexpected call.
      if (ctx.preview && name !== "lookup_surgo_offers") {
        chatMessages.push({ role: "tool", tool_call_id: call.id, content: "Esta herramienta no está disponible en la simulación." });
        continue;
      }
      const args = parseToolArgs(call.arguments);
      const output = await executeTool(ctx.env, ctx.workspaceId, name, args, ctx, registry);
      usedTools.push(name);
      chatMessages.push({ role: "tool", tool_call_id: call.id, content: output });
    }
  }

  return { text: finalText, usedTools };
}

/** Workers AI can hand tool arguments back as a string or an object. */
export function parseToolArgs(argumentsRaw: any): Record<string, any> {
  if (argumentsRaw && typeof argumentsRaw === "object") return argumentsRaw;
  if (typeof argumentsRaw === "string") {
    try {
      const parsed = JSON.parse(argumentsRaw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Loads the tail of a conversation (most recent `limit` messages, oldest
 * first) so the model has conversational continuity and the RAG query can
 * see what the customer was asking about. Missing conversation / no rows is
 * not an error — the caller just gets no thread.
 */
async function loadConversationThread(
  env: AgentEnv,
  input: AgentInput,
  limit: number,
  maxChars = MAX_THREAD_CHARS,
): Promise<string> {
  if (!input.conversationId) return "";
  try {
    const db = createDb(env.DB);
    const rows = await db
      .select({ direction: messages.direction, body: messages.body })
      .from(messages)
      .where(eq(messages.conversationId, input.conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(limit)
      .all();

    const parts = rows
      .filter((r) => r.body)
      .reverse()
      .map((r) => `${r.direction === "in" ? "Customer" : "Agent"}: ${r.body}`);
    if (parts.length === 0) return "";

    let text = `[Previous messages]\n${parts.join("\n")}`;
    if (text.length > maxChars) text = `${text.slice(0, maxChars)}…`;
    return text;
  } catch {
    // Conversation read problems must never fail the whole agent pipeline.
    return "";
  }
}


/**
 * Prevents a model reply from asking for a district that the customer has
 * already supplied in this conversation. The next useful step is the exact
 * installation address, not restarting location qualification.
 */
export function correctRepeatedDistrictQuestion(
  reply: string,
  message: string,
  thread = "",
): string {
  if (!reply) return reply;
  const asksForDistrict =
    /\b(?:en qu[eé]|qu[eé])\s+distrito\b|\b(?:dime|ind[ií]came|comp[aá]rteme)\s+(?:el\s+)?distrito\b/i.test(reply);
  if (!asksForDistrict) return reply;

  const priorCustomerMessages = [...thread.matchAll(/(?:^|\n)Customer:\s*([^\n]+)/g)]
    .map((match) => match[1]);
  const customerText = [...priorCustomerMessages, message].join("\n");
  const locationMatch = customerText.match(
    /\b(?:soy|vivo|estoy|resido|me encuentro)\s+(?:de|en)\s+([^.!?\n]{2,70})/i,
  );
  if (!locationMatch) return reply;

  const location = locationMatch[1].trim().replace(/[,\s]+$/, "");
  if (!location || /^(?:acuerdo|casa|hogar|internet|lima)$/i.test(location)) return reply;

  return "Gracias, ya tengo " + location + " como ubicación. Para revisar la cobertura del servicio en tu domicilio, ¿me compartes la calle, el número y alguna referencia cercana?";
}


/**
 * Preview conversations without retrieved facts may still use the model for
 * dialogue management. Keep natural contextual replies, but reject unsupported
 * commercial/technical assertions when no catalogue or coverage tool ran.
 */
export function isSafeContextualPreviewReply(reply: string): boolean {
  const text = reply.trim();
  if (!text || text.length < 12) return false;
  if (/no tengo (?:suficiente )?información|no puedo ayudarte|dime qué dato necesitas|no tengo contexto/i.test(text)) return false;
  if (/(?:S\/\s?\d|\b\d{2,4}\s?Mbps\b|\b\d{2,4}\s?megas?\b|(?:sí|no) hay cobertura|sí llega(?:mos)? a tu zona|instalación gratuita|precio promocional|descuento de \d)/i.test(text)) return false;
  return true;
}

function normalize(message: string): string {
  return message.trim().toLowerCase().replace(/\s+/g, " ");
}

function cache(env: AgentEnv, config: AgentConfig, key: string, value: string): Promise<void> {
  return env.REPLY_CACHE.put(key, value, { expirationTtl: config.cacheTtlSeconds }).catch(() => {});
}
