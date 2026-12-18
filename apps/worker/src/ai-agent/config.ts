import { createDb, eq, agentConfigs, workspaces } from "@workspace/db";
import type { AgentConfig, AgentEnv } from "./types";
import { TtlCache } from "../ttl-cache";

// Defaults, aligned with the repo's existing embedding choice (bge-m3,
// 1024-dim — the same model the message-search index wa-messages uses), so
// a single embedding model serves both indexes and multilingual support is
// retained. The generator is only invoked for grounded, in-scope messages.
export const ACTIVE_GENERATOR_MODEL = "openai/gpt-oss-120b";

/** Map legacy generator model ids to the active Groq model. */
export function normalizeModelId(model: string): string {
  // Keep unrelated model identifiers (including embeddings) unchanged.
  // Only migrate the deprecated Llama 3.1 ids used by older workspaces.
  if (
    model === "@cf/meta/infire-llama-3.1-8b-instruct" ||
    model === "@cf/meta/llama-3.1-8b-instruct" ||
    model === "@cf/google/gemma-4-26b-a4b-it"
  ) {
    return ACTIVE_GENERATOR_MODEL;
  }
  return model;
}

export function normalizeClassifierModelId(_model: string): string {
  // SURGO runs intent classification on Groq GPT-OSS 20B.
  return "openai/gpt-oss-20b";
}
export const defaultConfig = {
  models: {
    // Fast, lower-cost model for the per-message intent gate. Cheap
    // enough to run on every message; overridable per workspace.
    classifier: "openai/gpt-oss-20b",
    // Main reply model — higher-capability GPT-OSS model for sales reasoning and tool use.
    generator: ACTIVE_GENERATOR_MODEL,
    embedding: "@cf/baai/bge-m3",
  },
  maxContextChunks: 4,
  similarityThreshold: 0.72,
  cacheTtlSeconds: 3600,
  replyInGroups: false,
} as const;

const CONFIG_CACHE_PREFIX = "agent:cfg:";
// Config is tiny and changes rarely — a short KV cache dodges a D1 read on
// every single inbound message (the hot per-message cost).
const CONFIG_CACHE_TTL = 60;

export const cachePrefixes = {
  replies: "agent:reply:",
} as const;

export function isAgentEnabled(config: AgentConfig): boolean {
  return config.enabled;
}

/**
 * Loads + merges a workspace's agent config with defaults. Cached in KV for
 * `CONFIG_CACHE_TTL` seconds; PUT /agent/config invalidates the entry.
 * Never throws for a bad row — worst case you get defaults with enabled=false,
 * which is the safe (do-nothing) posture.
 */
// In-isolate layer in front of KV. Disabled configs are cached too: the
// agent is off for most workspaces, and every inbound message without a
// keyword match used to cost 2 D1 reads (agent_configs + workspace name)
// because only *enabled* configs were ever cached.
const memoryConfigCache = new TtlCache<AgentConfig>(60_000);

export async function loadAgentConfig(env: AgentEnv, workspaceId: string): Promise<AgentConfig> {
  return memoryConfigCache.get(workspaceId, () => loadAgentConfigUncached(env, workspaceId));
}

async function loadAgentConfigUncached(env: AgentEnv, workspaceId: string): Promise<AgentConfig> {
  const key = `${CONFIG_CACHE_PREFIX}${workspaceId}`;
  try {
    const cached = await env.REPLY_CACHE.get(key);
    if (cached) {
      const parsed = JSON.parse(cached) as AgentConfig;
      return {
        ...parsed,
        models: {
          classifier: normalizeClassifierModelId(parsed.models.classifier),
          generator: ACTIVE_GENERATOR_MODEL,
          embedding: normalizeModelId(parsed.models.embedding),
        },
      };
    }
  } catch {
    // stale/garbled cache entry — fall through and rebuild
  }
  const config = await buildAgentConfig(env, workspaceId);
  if (config.enabled) {
    await env.REPLY_CACHE
      .put(key, JSON.stringify(config), { expirationTtl: CONFIG_CACHE_TTL })
      .catch(() => {});
  }
  return config;
}

export function invalidateConfigCache(env: AgentEnv, workspaceId: string): Promise<unknown> {
  memoryConfigCache.invalidate(workspaceId);
  return env.REPLY_CACHE.delete(`${CONFIG_CACHE_PREFIX}${workspaceId}`).catch(() => {});
}

async function buildAgentConfig(env: AgentEnv, workspaceId: string): Promise<AgentConfig> {
  const db = createDb(env.DB);
  try {
    const row = await db
      .select()
      .from(agentConfigs)
      .where(eq(agentConfigs.workspaceId, workspaceId))
      .get();

    let businessName = row?.businessName ?? null;
    if (!businessName) {
      const ws = await db
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .get();
      businessName = ws?.name ?? null;
    }

    return {
      workspaceId,
      enabled: row?.enabled ?? false,
      businessName: businessName ?? "this business",
      scopeDescription: row?.scopeDescription ?? "",
      systemPrompt: row?.systemPrompt ?? "",
      replyInGroups: row?.replyInGroups ?? defaultConfig.replyInGroups,
      models: {
        classifier: normalizeClassifierModelId(row?.classifierModel ?? defaultConfig.models.classifier),
        generator: ACTIVE_GENERATOR_MODEL,
        embedding: normalizeModelId(row?.embeddingModel ?? defaultConfig.models.embedding),
      },
      maxContextChunks: row?.maxContextChunks ?? defaultConfig.maxContextChunks,
      similarityThreshold: row?.similarityThreshold ?? defaultConfig.similarityThreshold,
      cacheTtlSeconds: row?.cacheTtlSeconds ?? defaultConfig.cacheTtlSeconds,
    };
  } catch {
    return { ...defaults(workspaceId), enabled: false };
  }
}

function defaults(workspaceId: string): AgentConfig {
  return {
    workspaceId,
    enabled: false,
    businessName: "this business",
    scopeDescription: "",
    systemPrompt: "",
    replyInGroups: defaultConfig.replyInGroups,
    models: { ...defaultConfig.models },
    maxContextChunks: defaultConfig.maxContextChunks,
    similarityThreshold: defaultConfig.similarityThreshold,
    cacheTtlSeconds: defaultConfig.cacheTtlSeconds,
  };
}
