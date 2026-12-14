import type { AgentConfig, AgentContext, AgentEnv, AgentInput, AgentReply, RetrievedChunk, ToolSchema } from "./types";
import { classifyIntent, redactSensitive, shouldEscalateToHuman } from "./guardrails";
import { createDb, eq, desc, messages } from "@workspace/db";
import { retrieveContext } from "./rag";
import { buildSystemPrompt } from "./system-prompt";
import { cachePrefixes } from "./config";
import { gatewayRunOptions, FALLBACK_GENERATOR } from "./gateway";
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

function buildNoContextPreviewReply(message: string): string {
  const normalized = message.toLowerCase();
  const intro = "¡Claro! Puedo orientarte.";
  const asksForOffer = /promoci[oó]n|oferta|descuento|precio|cu[aá]nto cuesta/.test(normalized);
  const challengesUnverifiedData =
    /de d[oó]nde|de d[oó]nde sacas|no te he indicado|no te dije|no he indicado|corresponde a una promoci[oó]n|est[aá] vigente|precio vigente|confirmad[oa]/.test(normalized);
  const mentionsHomeInternet = /fibra|internet|wifi|wi-fi|hogar|megas/.test(normalized);
  const asksLocalAvailability =
    /opciones? disponibles|disponibilidad|por mi zona|en mi zona|cerca de|por esta zona|en esta zona/.test(normalized);
  const hasLocationReference =
    /\b(en|cerca de|por)\s+(?:los\s+)?[a-záéíóúñ]+(?:\s+[a-záéíóúñ]+){0,3}/i.test(message) ||
    /avenida|av\.|jir[oó]n|calle|urbanizaci[oó]n|asentamiento/.test(normalized);
  const hasExactStreetAddress =
    /\b(?:avenida|av\.?|jir[oó]n|calle|pasaje|psje\.?|prolongaci[oó]n)\s+[a-záéíóúñ0-9 .'-]{2,60}\s+(?:n(?:ú|u)mero\s*)?\d{1,5}\b/i.test(message) ||
    /\b(?:n(?:ú|u)mero\s*)\d{1,5}\b/i.test(message) && /avenida|av\.|jir[oó]n|calle|pasaje/i.test(message);
  const alreadyProvidedDni =
    /\b(?:dni|documento|identidad)\b.{0,20}\b\d{8}\b|\b\d{8}\b.{0,20}\b(?:dni|documento)\b/i.test(message);

  // A customer asking which services are available around a named area has
  // already supplied a location cue. Continue qualification with the exact
  // installation address instead of restarting the operator/service question.
  if (asksLocalAvailability && hasLocationReference) {
    return `${intro} Para revisar qué alternativas tienen cobertura en esa zona, ¿me compartes la dirección exacta de instalación, incluyendo número o referencia?`;
  }

  // A complete address advances qualification; DNI is requested only
  // after the customer has chosen an offer and agreed to continue.
  if (mentionsHomeInternet && hasExactStreetAddress) {
    return `${intro} Gracias, ya tengo la dirección de referencia. Para comparar opciones equivalentes, ¿buscas solo internet o también televisión o telefonía?`;
  }

  const alreadyNamedLocation =
    /\ben\s+(?:los\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?/.test(message);

  if (challengesUnverifiedData) {
    return "Tienes razón: no me has indicado ese importe ni esa velocidad, así que no debo asumirlos. Tampoco tengo una promoción confirmada en este momento; el equipo debe verificar la tarifa vigente antes de ofrecértela. ¿En qué distrito necesitas el servicio?";
  }
  if (asksForOffer && mentionsHomeInternet) {
    return alreadyNamedLocation
      ? `Gracias, ya tengo la ubicación que indicaste. Los planes y precios vigentes deben confirmarse en el catálogo de WIN y la disponibilidad depende de tu domicilio. ¿Me compartes la calle, el número y alguna referencia para revisar cobertura?`
      : `¡Gracias por tu interés en internet para tu hogar! Voy a revisar las opciones vigentes de WIN. ¿En qué distrito sería la instalación?`;
  }
  if (mentionsHomeInternet) {
    return alreadyNamedLocation
      ? `Gracias, ya tengo el distrito. Para comprobar cobertura y confirmar las condiciones de la promoción solicitada, ¿me compartes la dirección exacta de instalación, con número o referencia?`
      : `¡Perfecto! Te ayudo con la solicitud de internet para tu hogar. Para avanzar con la promoción que consultaste y comprobar cobertura, ¿en qué distrito sería la instalación?`;
  }
  if (asksForOffer) {
    return `${intro} Con gusto reviso las alternativas vigentes. ¿Estás buscando internet para casa o una línea móvil?`;
  }
  if (/cobertura|direcci[oó]n|distrito/.test(normalized)) {
    return `${intro} Para orientar la evaluación de cobertura, dime el distrito y la dirección de instalación. La disponibilidad exacta deberá validarse con el operador.`;
  }
  if (/contrat|quiero adquirir|me interesa/.test(normalized)) {
    return `${intro} Claro, te acompaño con el proceso. ¿Qué servicio necesitas contratar: internet para casa o telefonía móvil?`;
  }
  return CLARIFY_REPLY;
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
    if (usedTools.length === 0 || !continuitySafeText) {
      if (!input.preview && shouldEscalateToHuman(message)) {
        await registry.run("escalate_to_human", { reason: `Customer requested help from a human or expressed frustration: ${message}` }, ctx);
        return { text: NO_INFO_REPLY, usedTools: ["escalate_to_human"], usedContext: [], blocked: false, cached: false };
      }
      return { text: continuitySafeText || (input.preview ? buildNoContextPreviewReply(query) : CLARIFY_REPLY), usedTools, usedContext: [], blocked: false, cached: false };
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
    const body = {
      messages: chatMessages,
      tools: toolSchemas,
      max_tokens: MAX_REPLY_TOKENS,
    };
    const runOptions = gatewayRunOptions(ctx.env, ctx.workspaceId, "generator");

    let result: any;
    try {
      result = await ctx.env.AI.run(ctx.config.models.generator, body, runOptions);
    } catch {
      // Primary model failed (after the gateway's own retries) — fail down to
      // a lighter model rather than letting the reply die for the customer.
      result = await ctx.env.AI.run(FALLBACK_GENERATOR, body, runOptions);
    }

    // Preview may call read-only tools explicitly exposed by its restricted schema.
    // Customer-side mutations remain unavailable in preview mode.
    if (toolCalls.length === 0) {
      finalText = String(result?.response ?? "").trim();
      break;
    }

    for (const call of toolCalls) {
      const name = String(call?.name ?? "");
      if (!name) continue;
      const args = parseToolArgs(call?.arguments);
      const output = await executeTool(ctx.env, ctx.workspaceId, name, args, ctx, registry);
      usedTools.push(name);
      chatMessages.push({ role: "assistant", content: null, tool_calls: [call] });
      chatMessages.push({ role: "tool", name, content: output });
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

function normalize(message: string): string {
  return message.trim().toLowerCase().replace(/\s+/g, " ");
}

function cache(env: AgentEnv, config: AgentConfig, key: string, value: string): Promise<void> {
  return env.REPLY_CACHE.put(key, value, { expirationTtl: config.cacheTtlSeconds }).catch(() => {});
}
