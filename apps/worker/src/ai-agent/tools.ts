import {
  assertSafeOutboundUrlWithDns,
  createDb,
  eq,
  and,
  or,
  desc,
  inArray,
  contacts,
  messages,
  conversations,
  deals,
  pipelineStages,
  notes,
  agentEscalations,
  agentWebhookTools,
} from "@workspace/db";
import type { AgentContext, AgentEnv, ToolDefinition, ToolSchema } from "./types";

/**
 * Central place to register shipped tools. Each tool is self-contained
 * (schema + handler together), so adding capability later is "write a file,
 * register it here" — nothing else in the agent needs to change.
 *
 * In addition to these in-code tools, a workspace can register its own
 * webhook-backed tools in D1 (agent_webhook_tools): those are merged into
 * the model's tool list at call time and executed server-side via
 * `executeTool`, so wiring up a new integration needs zero code changes.
 */
export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>();

  register(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  list(): ToolDefinition[] {
    return [...this.tools.values()];
  }

  /** Shape Workers AI function-calling expects. */
  toToolSchemas(): ToolSchema[] {
    return this.list().map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  async run(name: string, args: Record<string, any>, ctx: AgentContext): Promise<string> {
    const tool = this.tools.get(name);
    if (!tool) return `Tool "${name}" is not available.`;
    try {
      return await tool.handler(args, ctx);
    } catch (err) {
      return `Tool "${name}" failed: ${(err as Error).message}`;
    }
  }
}

export function buildDefaultRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(lookupCustomerTool);
  registry.register(recentConversationTool);
  registry.register(lookupDealsTool);
  registry.register(escalateToHumanTool);
  registry.register(lookupSurgoOffersTool);
  registry.register(recordSurgoSalesHandoffTool);
  return registry;
}

// ── Webhook-backed (per-workspace) tools ─────────────────────────────────

export interface WorkspaceWebhookTool {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  parametersJson: string;
  url: string;
  method: "GET" | "POST";
  authToken: string | null;
  enabled: boolean;
}

/** Fetches the workspace's enabled webhook tools (small table — one query). */
export async function listWorkspaceWebhookTools(
  env: AgentEnv,
  workspaceId: string,
): Promise<WorkspaceWebhookTool[]> {
  const db = createDb(env.DB);
  const rows = await db
    .select()
    .from(agentWebhookTools)
    .where(and(eq(agentWebhookTools.workspaceId, workspaceId), eq(agentWebhookTools.enabled, true)))
    .all();
  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspaceId,
    name: r.name,
    description: r.description,
    parametersJson: r.parametersJson,
    url: r.url,
    method: r.method,
    authToken: r.authToken ?? null,
    enabled: !!r.enabled,
  }));
}

export function workspaceToolToSchema(tool: WorkspaceWebhookTool): ToolSchema {
  let parameters: ToolSchema["parameters"] = { type: "object", properties: {} };
  try {
    const parsed = JSON.parse(tool.parametersJson);
    if (parsed && typeof parsed === "object") {
      parameters = {
        type: "object",
        properties: parsed.properties ?? {},
        required: Array.isArray(parsed.required) ? parsed.required : undefined,
      };
    }
  } catch {
    // malformed parameters_json — expose an empty object schema instead
  }
  return { name: tool.name, description: tool.description, parameters };
}

const MAX_TOOL_RESPONSE_CHARS = 2000;
const TOOL_TIMEOUT_MS = 5000;

/**
 * Executes a tool by name: built-in registry first, then the workspace's
 * webhook tools. The auth token is applied server-side and never returned in
 * the handler output. Whatever the endpoint replies comes back as the tool
 * result (a fact the model is then allowed to cite), truncated so a runaway
 * endpoint can't blow the context budget.
 */
export async function executeTool(
  env: AgentEnv,
  workspaceId: string,
  name: string,
  args: Record<string, any>,
  ctx: AgentContext,
  registry: ToolRegistry = buildDefaultRegistry(),
): Promise<string> {
  if (registry.list().some((t) => t.name === name)) return registry.run(name, args, ctx);

  const tools = await listWorkspaceWebhookTools(env, workspaceId);
  const tool = tools.find((t) => t.name === name);
  if (!tool) return `Tool "${name}" is not available for this workspace.`;

  // SSRF: validated at save time too, re-checked here via DoH (reduces DNS
  // rebinding); never follow redirects.
  const safeUrl = await assertSafeOutboundUrlWithDns(tool.url);
  if (!safeUrl.ok) {
    return safeUrl.retryable
      ? `Tool "${name}" could not be reached right now (DNS lookup failed).`
      : `Tool "${name}" has an unsafe URL and was skipped.`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TOOL_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (tool.method === "GET") {
      const qs = argsToQuery(args);
      const res = await fetch(tool.url + (qs ? `?${qs}` : ""), {
        method: "GET",
        headers,
        redirect: "manual",
        signal: controller.signal,
      });
      return await readToolResponse(res);
    }
    headers["Content-Type"] = "application/json";
    if (tool.authToken) headers["Authorization"] = `Bearer ${tool.authToken}`;
    const res = await fetch(tool.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ args }),
      redirect: "manual",
      signal: controller.signal,
    });
    return await readToolResponse(res);
  } catch (err: any) {
    const why = err?.name === "AbortError" ? `timed out after ${TOOL_TIMEOUT_MS / 1000}s` : (err?.message ?? String(err));
    return `Tool "${name}" failed: ${why}`;
  } finally {
    clearTimeout(timer);
  }
}

async function readToolResponse(res: Response): Promise<string> {
  if (!res.ok) return `Tool endpoint returned HTTP ${res.status}.`;
  const text = (await res.text()).trim();
  if (!text) return "(empty response)";
  return text.slice(0, MAX_TOOL_RESPONSE_CHARS);
}

function argsToQuery(args: Record<string, any>): string {
  try {
    return Object.entries(args)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
  } catch {
    return "";
  }
}

// ── Shipped tools (work against the existing CRM schema) ────────────────

/** The CRM contact for the current customer, scoped to their own data. */
async function findCustomerContact(ctx: AgentContext) {
  // For group messages, use the sender's JID (participant) to look up the contact.
  // For direct messages, use the remoteJid as before.
  const lookupJid = ctx.isGroup ? ctx.senderJid : ctx.remoteJid;
  const hasIdentifier = !!ctx.customerPhone || (!!lookupJid && !lookupJid.endsWith("@g.us"));
  if (!hasIdentifier) return undefined;

  const db = createDb(ctx.env.DB);
  const conds = [];
  if (ctx.customerPhone) conds.push(eq(contacts.phoneNumber, ctx.customerPhone));
  if (lookupJid && !lookupJid.endsWith("@g.us")) conds.push(eq(contacts.jid, lookupJid));
  // No phone and no JID: nothing identifies the customer, so don't match an
  // arbitrary contact of the workspace.
  if (conds.length === 0) return undefined;
  const matchCond = conds.length === 1 ? conds[0] : or(...conds);
  const where = and(eq(contacts.workspaceId, ctx.workspaceId), matchCond);
  return db.select().from(contacts).where(where).limit(1).get();
}

const lookupCustomerTool: ToolDefinition = {
  name: "lookup_customer",
  description:
    "Look up the current customer's profile in the CRM (name, lifecycle stage, notes). Call this when the customer asks anything account-related.",
  parameters: { type: "object", properties: {}, required: [] },
  handler: async (_args, ctx) => {
    const contact = await findCustomerContact(ctx);
    if (!contact) return "No customer profile found for this number in the CRM.";

    const db = createDb(ctx.env.DB);
    const noteRows = await db
      .select({ body: notes.body })
      .from(notes)
      .where(eq(notes.contactId, contact.id))
      .orderBy(desc(notes.createdAt))
      .limit(1)
      .all();

    const note = noteRows[0]?.body ?? "-";
    return [
      `Customer: ${contact.name ?? "Unknown name"}`,
      `Phone: ${contact.phoneNumber ?? ctx.customerPhone ?? ""}`,
      `Lifecycle stage: ${contact.lifecycleStage}`,
      `About: ${contact.about ?? "-"}`,
      `Latest note: ${note}`,
    ].join("\n");
  },
};

const recentConversationTool: ToolDefinition = {
  name: "recent_conversation",
  description:
    "Fetch the last few messages exchanged with this customer so you have conversation context before answering. Call this when the customer references a previous message or thread.",
  parameters: {
    type: "object",
    properties: { limit: { type: "integer", description: "How many recent messages (max 12)" } },
    required: [],
  },
  handler: async (args, ctx) => {
    const limit = Math.min(12, Math.max(1, Number(args.limit) || 5));
    const db = createDb(ctx.env.DB);

    let conversationId = ctx.conversationId;
    if (!conversationId) {
      // For groups, look up by group JID; for direct, look up by contact
      if (ctx.isGroup && ctx.remoteJid) {
        const { groups } = await import("@workspace/db");
        const group = await db
          .select({ id: groups.id })
          .from(groups)
          .where(and(eq(groups.workspaceId, ctx.workspaceId), eq(groups.jid, ctx.remoteJid)))
          .get();
        if (group) {
          const conv = await db
            .select({ id: conversations.id })
            .from(conversations)
            .where(
              and(
                eq(conversations.workspaceId, ctx.workspaceId),
                eq(conversations.groupId, group.id),
                ...(ctx.waSessionId ? [eq(conversations.waSessionId, ctx.waSessionId)] : []),
              ),
            )
            .orderBy(desc(conversations.lastMessageAt))
            .limit(1)
            .get();
          conversationId = conv?.id;
        }
      } else {
        const contact = await findCustomerContact(ctx);
        if (contact) {
          const conv = await db
            .select({ id: conversations.id })
            .from(conversations)
            .where(
              and(
                eq(conversations.workspaceId, ctx.workspaceId),
                eq(conversations.contactId, contact.id),
                ...(ctx.waSessionId ? [eq(conversations.waSessionId, ctx.waSessionId)] : []),
              ),
            )
            .orderBy(desc(conversations.lastMessageAt))
            .limit(1)
            .get();
          conversationId = conv?.id;
        }
      }
    }
    if (!conversationId) return "No previous conversation found.";

    const rows = await db
      .select({ direction: messages.direction, body: messages.body, senderJid: messages.senderJid })
      .from(messages)
      .where(and(eq(messages.workspaceId, ctx.workspaceId), eq(messages.conversationId, conversationId)))
      .orderBy(desc(messages.createdAt))
      .limit(limit)
      .all();

    const text = rows
      .filter((r) => r.body)
      .reverse()
      .map((r) => {
        const label = ctx.isGroup
          ? (r.direction === "out" ? "Agent" : (r.senderJid?.split("@")[0] ?? "Unknown"))
          : (r.direction === "in" ? "Customer" : "Agent");
        return `${label}: ${r.body}`;
      })
      .join("\n");
    return text ? text.slice(0, 2000) : "No previous messages found.";
  },
};

const lookupDealsTool: ToolDefinition = {
  name: "lookup_deals",
  description:
    "Look up this customer's deals/opportunities in the pipeline (title, stage, value). Call this when the customer asks about a purchase, deal, or order status.",
  parameters: { type: "object", properties: {}, required: [] },
  handler: async (_args, ctx) => {
    const db = createDb(ctx.env.DB);
    const contact = await findCustomerContact(ctx);
    if (!contact) return "No customer profile found for this number in the CRM.";

    const dealRows = await db
      .select({ id: deals.id, title: deals.title, stageId: deals.stageId, valueCents: deals.valueCents, currency: deals.currency })
      .from(deals)
      .where(and(eq(deals.workspaceId, ctx.workspaceId), eq(deals.contactId, contact.id)))
      .all();
    if (dealRows.length === 0) return "No deals found for this customer.";

    const stageIds = dealRows.map((d) => d.stageId);
    const stageRows = await db
      .select({ id: pipelineStages.id, name: pipelineStages.name })
      .from(pipelineStages)
      .where(inArray(pipelineStages.id, stageIds))
      .all();
    const stageName = new Map(stageRows.map((s) => [s.id, s.name]));

    return dealRows
      .map((d) => `${d.title} — stage: ${stageName.get(d.stageId) ?? "unknown"}, value: ${d.currency} ${(d.valueCents / 100).toFixed(2)}`)
      .join("\n");
  },
};

const lookupSurgoOffersTool: ToolDefinition = {
  name: "lookup_surgo_offers",
  description:
    "Look up currently active SURGO telecom offers in the structured commercial catalogue. Always call this before quoting a price or recommending a specific plan. Keep campaign results separate.",
  parameters: {
    type: "object",
    properties: {
      campaign: { type: "string", description: "Exact campaign name, e.g. Claro Hogar, Claro Postpago, MiFibra or WIN" },
    },
    required: [],
  },
  handler: async (args, ctx) => {
    const crm = ctx.env.SURGO_CRM_DB;
    if (
      ctx.config.businessName.trim().toLowerCase() !== "surgo" ||
      !crm ||
      ctx.env.SURGO_CRM_SYNC_ENABLED !== "true"
    ) {
      return "SURGO structured offer catalogue is not enabled.";
    }

    const campaign = String(args.campaign ?? "").trim().slice(0, 80);
    if (!campaign) {
      return "Indica primero la campaña exacta (Claro Hogar, Claro Postpago, MiFibra o WIN). No se consultaron ni mezclaron ofertas.";
    }
    const rows = await crm
      .prepare(`SELECT id, operator, name, monthly_price, details, campaign, currency,
                      installation, permanence, eligibility, valid_until
               FROM crm_products
               WHERE active = 1
                 AND (valid_until IS NULL OR date(valid_until) >= date('now'))
                 AND campaign = ?
               ORDER BY name
               LIMIT 20`)
      .bind(campaign)
      .all<{
        id: string;
        operator: string;
        name: string;
        monthly_price: number | null;
        details: string | null;
        campaign: string | null;
        currency: string | null;
        installation: string | null;
        permanence: string | null;
        eligibility: string | null;
        valid_until: string | null;
      }>();

    if (!rows.results.length) {
      return campaign
        ? `No hay ofertas activas y vigentes registradas para la campaña ${campaign}. No cotices; solicita validación a un asesor.`
        : "No hay ofertas activas y vigentes registradas en el catálogo SURGO. No cotices; solicita validación a un asesor.";
    }

    return JSON.stringify(rows.results.map((offer) => ({
      id: offer.id,
      operator: offer.operator,
      name: offer.name,
      campaign: offer.campaign,
      monthly_price: offer.monthly_price,
      currency: offer.currency ?? "moneda no especificada",
      details: offer.details ?? "sin detalle registrado",
      installation: offer.installation ?? "pendiente de confirmar",
      permanence: offer.permanence ?? "pendiente de confirmar",
      eligibility: offer.eligibility ?? "pendiente de confirmar",
      valid_until: offer.valid_until ?? "vigencia no configurada; confirmar antes de cotizar",
    })));
  },
};

function normalizeAcceptanceText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isExplicitHumanAcceptance(value: string): boolean {
  const normalized = normalizeAcceptanceText(value);
  if (!normalized || /\b(no|nunca|jamas)\b/.test(normalized)) {
    return false;
  }
  return /^(si|de acuerdo|acepto|confirmo|adelante|ok|okay|por supuesto|claro)(?:\b|$)/.test(normalized) ||
    /\b(quiero que me contacten|pueden contactarme|pueden llamarme|quiero hablar con un asesor|quiero un asesor|necesito un asesor|hablar con un asesor|que me contacte un asesor|autorizo que me contacten)\b/.test(normalized);
}

const recordSurgoSalesHandoffTool: ToolDefinition = {
  name: "record_surgo_sales_handoff",
  description:
    "Create a SURGO CRM handoff for human validation ONLY after the customer explicitly accepts human follow-up. The customer's exact latest message must be supplied as customer_acceptance. This records a pending validation, never a completed sale.",
  parameters: {
    type: "object",
    properties: {
      offer_name: { type: "string", description: "Exact offer name grounded in the current approved catalogue" },
      campaign: { type: "string", description: "Exact campaign owning this offer; required for a specific product" },
      offer_id: { type: "string", description: "Optional existing SURGO product ID; omit if not available" },
      customer_acceptance: { type: "string", description: "Exact text of the customer's latest inbound message accepting human follow-up" },
      reason: { type: "string", description: "Brief qualification summary and what the human advisor must validate" },
    },
    required: ["offer_name", "customer_acceptance", "reason"],
  },
  handler: async (args, ctx) => {
    const crm = ctx.env.SURGO_CRM_DB;
    if (
      ctx.config.businessName.trim().toLowerCase() !== "surgo" ||
      !crm ||
      ctx.env.SURGO_CRM_SYNC_ENABLED !== "true"
    ) {
      return "SURGO handoff is not enabled for this workspace.";
    }
    if (!ctx.customerPhone || !ctx.conversationId) {
      return "Cannot create the handoff: customer phone or conversation is unavailable.";
    }

    const acceptance = String(args.customer_acceptance ?? "").trim().slice(0, 300);
    const offerName = String(args.offer_name ?? "").trim().slice(0, 160);
    const campaign = String(args.campaign ?? "").trim().slice(0, 80);
    const reason = String(args.reason ?? "").trim().slice(0, 500);
    if (!acceptance || !offerName || !reason) {
      return "Cannot create the handoff: offer, customer acceptance and validation notes are required.";
    }

    const replyloomDb = createDb(ctx.env.DB);
    const latestInbound = await replyloomDb
      .select({ id: messages.id, body: messages.body })
      .from(messages)
      .where(and(eq(messages.conversationId, ctx.conversationId), eq(messages.direction, "in")))
      .orderBy(desc(messages.createdAt))
      .limit(1)
      .get();
    if (
      !latestInbound?.body ||
      normalizeAcceptanceText(acceptance) !== normalizeAcceptanceText(latestInbound.body) ||
      !isExplicitHumanAcceptance(latestInbound.body)
    ) {
      return "Handoff not created: the latest customer message does not contain a verifiable explicit acceptance of human follow-up.";
    }

    const contact = await crm
      .prepare("SELECT id, whatsapp_opt_in, ai_enabled, do_not_contact, active FROM crm_contacts WHERE phone = ? LIMIT 1")
      .bind(ctx.customerPhone)
      .first<{ id: string; whatsapp_opt_in: number | null; ai_enabled: number | null; do_not_contact: number | null; active: number | null }>();
    if (!contact || contact.whatsapp_opt_in !== 1 || contact.ai_enabled !== 1 || contact.do_not_contact === 1 || contact.active !== 1) {
      return "Handoff not created: the SURGO contact is missing, has not opted in, has AI disabled, or has opted out.";
    }

    let offerId = args.offer_id ? String(args.offer_id).trim().slice(0, 128) : null;
    if (offerId) {
      const product = await crm
        .prepare("SELECT id, name, campaign FROM crm_products WHERE id = ? AND active = 1 AND (valid_until IS NULL OR date(valid_until) >= date('now')) LIMIT 1")
        .bind(offerId)
        .first<{ id: string; name: string; campaign: string | null }>();
      if (
        !product ||
        normalizeAcceptanceText(product.name) !== normalizeAcceptanceText(offerName) ||
        normalizeAcceptanceText(product.campaign ?? "") !== normalizeAcceptanceText(campaign)
      ) {
        return "Handoff not created: the supplied offer ID does not match an active SURGO product in that campaign.";
      }
    } else if (offerName !== "Consulta comercial") {
      if (!campaign) return "Handoff not created: the exact campaign is required for a specific offer.";
      const product = await crm
        .prepare("SELECT id, name, campaign FROM crm_products WHERE name = ? AND campaign = ? AND active = 1 AND (valid_until IS NULL OR date(valid_until) >= date('now')) LIMIT 1")
        .bind(offerName, campaign)
        .first<{ id: string; name: string; campaign: string | null }>();
      if (
        !product ||
        normalizeAcceptanceText(product.campaign ?? "") !== normalizeAcceptanceText(campaign)
      ) {
        return "Handoff not created: the named offer is not registered as an active, current product in that campaign.";
      }
      offerId = product.id;
    }

    const now = new Date().toISOString();
    const handoffId = `replyloom:${contact.id}:${latestInbound.id}`;
    const details = JSON.stringify({
      handoff_id: handoffId,
      offer_name: offerName,
      status: "pendiente_validacion",
      source: "replyloom",
    });

    const contactUpdate = offerName === "Consulta comercial"
      ? crm.prepare("UPDATE crm_contacts SET updated_at = ? WHERE id = ?").bind(now, contact.id)
      : crm.prepare(`UPDATE crm_contacts
          SET accepted_offer_id = ?, accepted_offer_name = ?, accepted_at = ?, updated_at = ?
          WHERE id = ?`).bind(offerId, offerName, now, now, contact.id);

    await crm.batch([
      crm.prepare(`INSERT OR IGNORE INTO crm_sales_handoffs
        (id, contact_id, offer_id, offer_name, customer_acceptance, status, validation_notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pendiente_validacion', ?, ?, ?)`)
        .bind(handoffId, contact.id, offerId, offerName, acceptance, reason, now, now),
      contactUpdate,
      crm.prepare("INSERT OR IGNORE INTO crm_ai_events (id, contact_id, event_type, details) VALUES (?, ?, ?, ?)")
        .bind(`${handoffId}:event`, contact.id, "sales_handoff_created", details),
    ]);

    return "Solicitud registrada en SURGO como pendiente de validación humana. No es una contratación confirmada; un asesor debe verificar oferta, titularidad, cobertura, precio final y condiciones.";
  },
};

const escalateToHumanTool: ToolDefinition = {
  name: "escalate_to_human",
  description:
    "Flag this conversation for a human agent when you cannot resolve the request (missing data, policy too complex, customer is upset, or asked for a human).",
  parameters: {
    type: "object",
    properties: { reason: { type: "string", description: "Why this needs a human" } },
    required: ["reason"],
  },
  handler: async (args, ctx) => {
    const reason = String(args.reason ?? "No reason given").slice(0, 500);
    const db = createDb(ctx.env.DB);
    await db.insert(agentEscalations).values({
      workspaceId: ctx.workspaceId,
      conversationId: ctx.conversationId ?? null,
      remoteJid: ctx.remoteJid ?? null,
      reason,
    });

    // When the customer explicitly asks for an advisor, mirror that request
    // into SURGO's validation queue if the consent-gated bridge is enabled.
    if (
      ctx.config.businessName.trim().toLowerCase() === "surgo" &&
      ctx.env.SURGO_CRM_DB &&
      ctx.env.SURGO_CRM_SYNC_ENABLED === "true" &&
      ctx.conversationId
    ) {
      const latestInbound = await db
        .select({ body: messages.body })
        .from(messages)
        .where(and(eq(messages.conversationId, ctx.conversationId), eq(messages.direction, "in")))
        .orderBy(desc(messages.createdAt))
        .limit(1)
        .get();
      if (latestInbound?.body && isExplicitHumanAcceptance(latestInbound.body)) {
        const handoff = await recordSurgoSalesHandoffTool.handler({
          offer_name: "Consulta comercial",
          customer_acceptance: latestInbound.body,
          reason,
        }, ctx);
        if (handoff.startsWith("Solicitud registrada en SURGO")) return handoff;
      }
    }

    return ctx.config.businessName.trim().toLowerCase() === "surgo"
      ? "He marcado la conversación para revisión de un asesor. No se ha confirmado ni registrado una contratación."
      : "Escalated to a human agent — they will follow up.";
  },
};