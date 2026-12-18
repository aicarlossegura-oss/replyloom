import { useState } from "react"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Panel } from "@workspace/ui/components/panel"
import { Badge } from "@workspace/ui/components/badge"
import { Loader2Icon, SendIcon, SparklesIcon, RotateCcwIcon, DownloadIcon } from "lucide-react"
import { getAgentConfig, testAgentReply } from "@/features/agent/hooks/use-agent"
import type { AgentReplyResult } from "@/features/agent/hooks/use-agent"

type PreviewTurn = { role: "customer" | "marcela" | "supervisor"; text: string }

type EvaluationStatus = "apto" | "no_apto" | "pendiente"

export function AgentTestPanel({ workspaceId }: { workspaceId: string }) {
  const configQuery = useQuery({
    queryKey: ["agent-config", workspaceId],
    queryFn: () => getAgentConfig({ data: { workspaceId } }),
    staleTime: 30_000,
  })
  const [message, setMessage] = useState("")
  const [turns, setTurns] = useState<PreviewTurn[]>([])
  const [evaluationStatus, setEvaluationStatus] = useState<EvaluationStatus>("pendiente")
  const [evaluationCampaign, setEvaluationCampaign] = useState("WIN")
  const [evaluationProduct, setEvaluationProduct] = useState("Internet hogar fibra")
  const [evaluationOffer, setEvaluationOffer] = useState("")
  const [evaluationNotes, setEvaluationNotes] = useState("")
  const testMutation = useMutation({
    mutationFn: (input: { message: string; previewThread: string }) =>
      testAgentReply({ data: { workspaceId, message: input.message, preview: true, previewThread: input.previewThread } }),
    onSuccess: (result, variables) => {
      setTurns((current) => [
        ...current,
        ...(variables.message.startsWith("Continúa la atención con la evaluación interna")
          ? []
          : [{ role: "customer" as const, text: variables.message }]),
        { role: "marcela", text: result.text || "(sin respuesta)" },
      ])
      setMessage("")
    },
  })
  const canRun = !!configQuery.data && message.trim().length > 0 && !testMutation.isPending

  function run() {
    if (!canRun) return
    const transcript = turns.map((turn) => `${turn.role === "customer" ? "Customer" : turn.role === "supervisor" ? "Supervisor (internal evaluation)" : "Agent"}: ${turn.text}`).join("\n")
    testMutation.mutate({ message: message.trim(), previewThread: transcript })
  }

  function reset() {
    setTurns([])
    setMessage("")
    testMutation.reset()
  }

  function exportTranscript() {
    const content = [
      "SURGO · REPORTE DE PRUEBA DE MARCELA",
      `Fecha: ${new Date().toLocaleString("es-PE")}`,
      `Campaña evaluada: ${evaluationCampaign}`,
      "",
      ...turns.map((turn) => {
        const role = turn.role === "customer" ? "CLIENTE" : turn.role === "supervisor" ? "EVALUACIÓN INTERNA SURGO" : "MARCELA";
        return `${role}:\n${turn.text}`;
      }),
      "",
      "Nota: simulación interna. No representa mensajes enviados por WhatsApp ni ventas registradas.",
    ].join("\n\n")
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `surgo-prueba-marcela-${new Date().toISOString().slice(0, 10)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-primary" />
              <h2 className="text-lg font-semibold">Simulador de Marcela</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Chat de prueba con intervención interna de evaluación SURGO.
            </p>
          </div>
          {turns.length > 0 && <Button variant="outline" size="sm" onClick={exportTranscript}><DownloadIcon className="size-4" /> Exportar prueba</Button>}
          <Button variant="outline" size="sm" onClick={reset} disabled={turns.length === 0 && !message}>
            <RotateCcwIcon className="size-4" /> Reiniciar
          </Button>
        </div>

        {turns.length > 0 && (
          <div className="flex min-h-[360px] flex-col gap-3 rounded-xl border border-border bg-muted/20 p-3">
            {turns.map((turn, index) => (
              <div key={index} className={turn.role === "customer" ? "ml-8 max-w-[85%] self-end rounded-2xl rounded-br-sm bg-primary/10 p-3" : turn.role === "supervisor" ? "mx-auto w-full max-w-[95%] rounded-lg border border-amber-500/40 bg-amber-500/10 p-3" : "mr-8 max-w-[85%] self-start rounded-2xl rounded-bl-sm border bg-background p-3"}>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">{turn.role === "customer" ? "Cliente" : turn.role === "supervisor" ? "Evaluación interna · SURGO (no visible al cliente)" : "Marcela"}</p>
                <p className="whitespace-pre-wrap text-sm">{turn.text}</p>
              </div>
            ))}
            {testMutation.data && <ReplyMeta result={testMutation.data} />}
          </div>
        )}

        <section className="rounded-xl border border-border p-3">
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Intervención del supervisor</h3><Badge variant="outline">Solo interno</Badge></div>
          <p className="mb-3 text-xs text-muted-foreground">Registra aquí el resultado que obtuviste del operador. Marcela lo recibirá como contexto interno y continuará el mismo chat.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium">Resultado de evaluación<select className="h-9 rounded-md border bg-background px-2 text-sm" value={evaluationStatus} onChange={(e) => setEvaluationStatus(e.target.value as EvaluationStatus)}><option value="pendiente">Pendiente de evaluación</option><option value="apto">Apto</option><option value="no_apto">No apto</option></select></label>
            <label className="flex flex-col gap-1 text-xs font-medium">Campaña / operador<select className="h-9 rounded-md border bg-background px-2 text-sm" value={evaluationCampaign} onChange={(e) => setEvaluationCampaign(e.target.value)}><option>WIN</option><option>MiFibra</option><option>Claro Hogar</option></select></label>
            <label className="flex flex-col gap-1 text-xs font-medium">Producto o plan<input className="h-9 rounded-md border bg-background px-2 text-sm" value={evaluationProduct} onChange={(e) => setEvaluationProduct(e.target.value)} placeholder="Ej. Fibra 600 Mbps" /></label>
            <label className="flex flex-col gap-1 text-xs font-medium">Promoción / condición autorizada<input className="h-9 rounded-md border bg-background px-2 text-sm" value={evaluationOffer} onChange={(e) => setEvaluationOffer(e.target.value)} placeholder="Ej. S/69.90 por 6 meses" /></label>
          </div>
          <label className="mt-2 flex flex-col gap-1 text-xs font-medium">Observaciones para Marcela<textarea className="min-h-16 rounded-md border bg-background p-2 text-sm" value={evaluationNotes} onChange={(e) => setEvaluationNotes(e.target.value)} placeholder="Motivo de rechazo, condiciones, cobertura, restricciones..." /></label>
          <Button className="mt-3" variant="secondary" disabled={testMutation.isPending || !evaluationProduct.trim()} onClick={() => {
            const statusText = evaluationStatus === "apto" ? "CLIENTE APTO" : evaluationStatus === "no_apto" ? "CLIENTE NO APTO" : "EVALUACIÓN PENDIENTE"
            const detail = [`Resultado: ${statusText}`, `Campaña: ${evaluationCampaign}`, `Producto: ${evaluationProduct}`, evaluationOffer ? `Promoción/condición: ${evaluationOffer}` : "", evaluationNotes ? `Observaciones: ${evaluationNotes}` : ""].filter(Boolean).join("\n")
            const internalMessage = `INSTRUCCIÓN INTERNA DEL SUPERVISOR — no mostrar literalmente al cliente. Usa este resultado para continuar el mismo hilo, explica al cliente únicamente la conclusión y condiciones autorizadas, y formula el siguiente paso comercial.\n${detail}`
            const transcript = turns.map((turn) => `${turn.role === "customer" ? "Customer" : turn.role === "supervisor" ? "Supervisor (internal evaluation)" : "Agent"}: ${turn.text}`).join("\n")
            testMutation.mutate({ message: "Continúa la atención con la evaluación interna registrada por el supervisor.", previewThread: [transcript, `Supervisor (internal evaluation): ${internalMessage}`].filter(Boolean).join("\n") })
            setTurns((current) => [...current, { role: "supervisor", text: detail }])
          }}><SendIcon className="size-4" /> Enviar evaluación a Marcela</Button>
        </section>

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
