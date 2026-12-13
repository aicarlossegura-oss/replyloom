import { useState } from "react"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Panel } from "@workspace/ui/components/panel"
import { Badge } from "@workspace/ui/components/badge"
import { Loader2Icon, SendIcon, SparklesIcon } from "lucide-react"
import {
  getAgentConfig,
  testAgentReply
  
} from "@/features/agent/hooks/use-agent"
import type {AgentReplyResult} from "@/features/agent/hooks/use-agent";

export function AgentTestPanel({ workspaceId }: { workspaceId: string }) {
  const configQuery = useQuery({
    queryKey: ["agent-config", workspaceId],
    queryFn: () => getAgentConfig({ data: { workspaceId } }),
    staleTime: 30_000,
  })

  const [message, setMessage] = useState("")
  const testMutation = useMutation({
    mutationFn: (msg: string) =>
      testAgentReply({ data: { workspaceId, message: msg, preview: true } }),
  })

  const canRun = !!configQuery.data && message.trim().length > 0 && !testMutation.isPending

  function run() {
    if (!canRun) return
    testMutation.mutate(message.trim())
  }

  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <SparklesIcon className="size-4 text-primary" />
            <h2 className="text-lg font-semibold">Try it</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Envía un mensaje de prueba y revisa la respuesta de Marcela con la base de conocimiento.
          </p>
        </div>

        <div className="flex gap-2">
          <Input
            placeholder='Ej.: "Hola, ¿qué planes de internet tienen?"'
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") run()
            }}
          />
          <Button onClick={run} disabled={!canRun}>
            {testMutation.isPending ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <SendIcon />
            )}
            Probar
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">Modo simulación: puedes probar a Marcela con las respuestas automáticas de WhatsApp apagadas. No se envían mensajes ni se ejecutan herramientas o cambios en el CRM.</p>

        {testMutation.data && (
          <ReplyResult result={testMutation.data} />
        )}
        {testMutation.isError && (
          <p className="text-sm text-destructive">
            Error al probar la respuesta: {(testMutation.error).message}
          </p>
        )}
      </div>
    </Panel>
  )
}

function ReplyResult({ result }: { result: AgentReplyResult }) {
  // `result` is a `res as AgentReplyResult` cast on a raw worker-fetch
  // response (use-agent.ts) -- the interface's `usedTools`/`usedContext`
  // arrays are declared required, but nothing actually guarantees the
  // response shape matches at runtime, so keep the optional chains.
  /* eslint-disable @typescript-eslint/no-unnecessary-condition */
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {result.cached && <Badge variant="outline">Cached</Badge>}
        {result.blocked && (
          <Badge variant="secondary">Refused — {result.blockReason}</Badge>
        )}
        {result.usedTools?.length > 0 && (
          <Badge variant="outline">
            Tools: {result.usedTools.join(", ")}
          </Badge>
        )}
        {result.usedContext?.length > 0 && (
          <Badge variant="outline">
            {result.usedContext.length} source
            {result.usedContext.length === 1 ? "" : "s"}
          </Badge>
        )}
        {!result.blocked && !result.usedTools?.length && !result.usedContext?.length && (
          <Badge variant="outline">Sin contexto de la base</Badge>
        )}
      </div>
      {/* eslint-enable @typescript-eslint/no-unnecessary-condition */}
      <p className="whitespace-pre-wrap text-sm">{result.text || "(no reply)"}</p>
    </div>
  )
}