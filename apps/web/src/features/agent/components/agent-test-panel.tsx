import { useState } from "react"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Panel } from "@workspace/ui/components/panel"
import { Badge } from "@workspace/ui/components/badge"
import { Loader2Icon, SendIcon, SparklesIcon, RotateCcwIcon } from "lucide-react"
import { getAgentConfig, testAgentReply } from "@/features/agent/hooks/use-agent"
import type { AgentReplyResult } from "@/features/agent/hooks/use-agent"

type PreviewTurn = { role: "customer" | "marcela"; text: string }

export function AgentTestPanel({ workspaceId }: { workspaceId: string }) {
  const configQuery = useQuery({
    queryKey: ["agent-config", workspaceId],
    queryFn: () => getAgentConfig({ data: { workspaceId } }),
    staleTime: 30_000,
  })
  const [message, setMessage] = useState("")
  const [turns, setTurns] = useState<PreviewTurn[]>([])
  const testMutation = useMutation({
    mutationFn: (input: { message: string; previewThread: string }) =>
      testAgentReply({ data: { workspaceId, message: input.message, preview: true, previewThread: input.previewThread } }),
    onSuccess: (result, variables) => {
      setTurns((current) => [
        ...current,
        { role: "customer", text: variables.message },
        { role: "marcela", text: result.text || "(sin respuesta)" },
      ])
      setMessage("")
    },
  })
  const canRun = !!configQuery.data && message.trim().length > 0 && !testMutation.isPending

  function run() {
    if (!canRun) return
    const transcript = turns.map((turn) => `${turn.role === "customer" ? "Customer" : "Agent"}: ${turn.text}`).join("\\n")
    testMutation.mutate({ message: message.trim(), previewThread: transcript })
  }

  function reset() {
    setTurns([])
    setMessage("")
    testMutation.reset()
  }

  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-primary" />
              <h2 className="text-lg font-semibold">Try it</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Prueba una conversación completa con Marcela y la base de conocimiento.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={reset} disabled={turns.length === 0 && !message}>
            <RotateCcwIcon className="size-4" /> Reiniciar
          </Button>
        </div>

        {turns.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
            {turns.map((turn, index) => (
              <div key={index} className={turn.role === "customer" ? "ml-8 rounded-lg bg-muted p-3" : "mr-8 rounded-lg border bg-background p-3"}>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">{turn.role === "customer" ? "Cliente" : "Marcela"}</p>
                <p className="whitespace-pre-wrap text-sm">{turn.text}</p>
              </div>
            ))}
            {testMutation.data && <ReplyMeta result={testMutation.data} />}
          </div>
        )}

        <div className="flex gap-2">
          <Input
            placeholder='Escribe el siguiente mensaje del cliente…'
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") run() }}
          />
          <Button onClick={run} disabled={!canRun}>
            {testMutation.isPending ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
            Enviar
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Modo simulación: conserva el hilo y puede consultar el catálogo comercial (solo lectura). No envía mensajes por WhatsApp ni registra ventas, deriva clientes o modifica el CRM.
        </p>

        {testMutation.isError && (
          <p className="text-sm text-destructive">Error al probar la respuesta: {(testMutation.error).message}</p>
        )}
        {turns.length === 0 && testMutation.data && <ReplyMeta result={testMutation.data} />}
      </div>
    </Panel>
  )
}

function ReplyMeta({ result }: { result: AgentReplyResult }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {result.cached && <Badge variant="outline">Cached</Badge>}
      {result.blocked && <Badge variant="secondary">Refused — {result.blockReason}</Badge>}
      {result.usedTools?.length > 0 && <Badge variant="outline">Tools: {result.usedTools.join(", ")}</Badge>}
      {result.usedContext?.length > 0 && <Badge variant="outline">{result.usedContext.length} fuentes</Badge>}
      {!result.blocked && !result.usedTools?.length && !result.usedContext?.length && <Badge variant="outline">Sin contexto de la base</Badge>}
    </div>
  )
}
