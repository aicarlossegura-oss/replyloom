import type { AgentEnv, ToolSchema } from "./types";

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
};

export interface GroqCompletion {
  content: string;
  toolCalls: Array<{ id: string; name: string; arguments: string }>;
}

/** OpenAI-compatible Groq Chat Completions client. API keys stay server-side. */
export async function groqChatCompletion(
  env: AgentEnv,
  model: string,
  messages: ChatMessage[],
  tools: ToolSchema[] = [],
  maxTokens = 450,
): Promise<GroqCompletion> {
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

  const payload: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature: 0.25,
  };
  if (tools.length > 0) {
    payload.tools = tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
    payload.tool_choice = "auto";
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Groq request failed (${response.status}): ${detail}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
  };
  const message = data.choices?.[0]?.message;
  if (!message) throw new Error("Groq returned an empty completion");

  return {
    content: message.content?.trim() ?? "",
    toolCalls: (message.tool_calls ?? []).flatMap((call) => {
      const name = call.function?.name;
      if (!name) return [];
      return [{
        id: call.id ?? crypto.randomUUID(),
        name,
        arguments: call.function?.arguments ?? "{}",
      }];
    }),
  };
}
