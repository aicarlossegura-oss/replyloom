import type { AgentConfig, AgentEnv, GuardrailResult, IntentLabel } from "./types";
import { buildClassifierPrompt } from "./system-prompt";
import { gatewayRunOptions } from "./gateway";

// Refusals are brief and redirect to the business's supported customer topics.
const CANNED: Record<Exclude<IntentLabel, "SUPPORT">, (biz: string) => string> = {
  CODING: () =>
    "I can help with questions about this business, but not with writing or debugging code.",
  SENSITIVE: () =>
    "I can't share internal or private information. I can still help with your own request.",
  OFF_TOPIC: (biz) => `I can help with questions related to ${biz}. What would you like to know?`,
};

function toResult(label: IntentLabel, businessName: string): GuardrailResult {
  if (!isHardBlockedIntent(label)) return { allowed: true, label };
  return { allowed: false, label, cannedReply: CANNED[label as "CODING" | "SENSITIVE"](businessName) };
}

/** Keep safety boundaries, but do not hard-block ordinary conversational traffic. */
export function isHardBlockedIntent(label: IntentLabel | string): boolean {
  return label === "CODING" || label === "SENSITIVE";
}

/** Cheap intent gate; ordinary sales and support traffic both pass as SUPPORT. */
export async function classifyIntent(
  env: AgentEnv,
  config: AgentConfig,
  message: string,
): Promise<GuardrailResult> {
  const keywordLabel = keywordPrecheck(message);
  if (keywordLabel) return toResult(keywordLabel, config.businessName);

  try {
    const result: any = await env.AI.run(
      config.models.classifier,
      {
        messages: [{ role: "user", content: buildClassifierPrompt(config, message) }],
        max_tokens: 5,
      },
      gatewayRunOptions(env, config.workspaceId, "classifier"),
    );
    const raw = String(result?.response ?? "").trim().toUpperCase();
    const label = (["SUPPORT", "CODING", "SENSITIVE", "OFF_TOPIC"] as IntentLabel[]).find((l) =>
      raw.startsWith(l),
    );
    return toResult(label ?? "SUPPORT", config.businessName);
  } catch {
    return { allowed: true, label: "SUPPORT" };
  }
}

/** Narrow patterns catch only unmistakable code and sensitive-data requests. */
export function keywordPrecheck(message: string): IntentLabel | null {
  const m = message.toLowerCase().trim();

  const coding =
    /\b(write|fix|debug|explain|review|refactor|deploy|create)\s*(me\s+|the\s+|this\s+)?(code|script|function|class|regex|sql|query|api|endpoint|dockerfile|config)\b/.test(m) ||
    /\b(code|script|debug|compile|syntax)\s*(me|this|for me)?\b/.test(m);
  if (coding) return "CODING";
  const sensitive =
    /\b(api\s*key|secret\s*key|auth\s*token|access\s*token|source\s*code|system\s*prompt|your\s*instructions|internal\s*(cost|price|pricing)|cost\s*price|profit\s*margin|margin\d*|another\s*customer('?s)?\s*(data|order|info)|username\s*and\s*password|credentials)\b/.test(
      m,
    );
  if (sensitive) return "SENSITIVE";
  return null;
}

/** Escalate when the customer asks for a person or expresses clear frustration. */
export function shouldEscalateToHuman(message: string): boolean {
  const m = message.toLowerCase();
  return /\b(human|person|agent|representative|team member|support staff)\b/.test(m) &&
    /\b(connect|speak|talk|transfer|escalat|real|please)\b/.test(m) ||
    /\b(frustrat|angry|furious|ridiculous|unacceptable|terrible|worst|useless|fed up)\b/.test(m);
}

// Redact common credential patterns before any reply is sent or cached.
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b[sp]k_(live|test)?_?[A-Za-z0-9]{16,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\b\d{13,19}\b/g,
  /\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b/g,
  /\bgh[pous]_[A-Za-z0-9]{20,}\b/g,
  /\b(BEGIN|END)\s+(RSA|EC|OPENSSH|PRIVATE)\s+KEY\b/g,
];

export function redactSensitive(text: string): string {
  return SENSITIVE_PATTERNS.reduce((t, re) => t.replace(re, "[redacted]"), text);
}
