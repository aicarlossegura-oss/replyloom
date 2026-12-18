import { useEffect, useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"
import { Switch } from "@workspace/ui/components/switch"
import { Panel } from "@workspace/ui/components/panel"
import { Badge } from "@workspace/ui/components/badge"
import { Loader2Icon, SparklesIcon, SaveIcon } from "lucide-react"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  getAgentConfig,
  updateAgentConfig,
} from "@/features/agent/hooks/use-agent"

export function AgentConfigPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient()

  const configQuery = useQuery({
    queryKey: ["agent-config", workspaceId],
    queryFn: () => getAgentConfig({ data: { workspaceId } }),
    staleTime: 30_000,
  })

  const config = configQuery.data

  const [enabled, setEnabled] = useState(false)
  const [businessName, setBusinessName] = useState("")
  const [scopeDescription, setScopeDescription] = useState("")
  const [systemPrompt, setSystemPrompt] = useState("")
  const [replyInGroups, setReplyInGroups] = useState(false)
  const [formLoadedFor, setFormLoadedFor] = useState<string | undefined>()
  const isSurgoWorkspace = businessName.trim().toLowerCase() === "surgo"

  const saveMutation = useMutation({
    mutationFn: (data: {
      workspaceId: string
      enabled: boolean
      businessName: string
      scopeDescription: string
      systemPrompt: string
      replyInGroups: boolean
    }) => updateAgentConfig({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-config", workspaceId] })
      toast.success("Configuración de Marcela guardada")
    },
    onError: () => toast.error("No se pudo guardar la configuración. Inténtalo nuevamente."),
  })

  if (configQuery.isLoading) {
    return (
      <Panel className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-6 w-10 rounded-full" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
        <Skeleton className="h-9 w-28 self-end rounded-md" />
      </Panel>
    )
  }

  useEffect(() => {
    if (!config || formLoadedFor === workspaceId) return
    setEnabled(config.enabled)
    setBusinessName(config.businessName)
    setScopeDescription(config.scopeDescription)
    setSystemPrompt(config.systemPrompt ?? "")
    setReplyInGroups(config.replyInGroups)
    setFormLoadedFor(workspaceId)
  }, [config, formLoadedFor, workspaceId])

  const dirty =
    !formLoadedFor || !config
      ? false
      : enabled !== config.enabled ||
        businessName !== config.businessName ||
        scopeDescription !== config.scopeDescription ||
        systemPrompt !== (config.systemPrompt ?? "") ||
        replyInGroups !== config.replyInGroups

  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1 pr-2">
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-primary" />
              <h2 className="text-lg font-semibold">Asistente IA · Marcela</h2>
              <Badge variant={enabled ? "default" : "outline"}>
                {enabled ? "Activo" : "Pausado"}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Handles customer sales and service conversations using your knowledge base,
              with human handoff when verification or intervention is required.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Activar asistente IA" />
            <span className="text-xs text-muted-foreground">
              {enabled ? "En funcionamiento" : "En espera"}
            </span>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="agent-business-name">Nombre de la empresa</Label>
            <Input
              id="agent-business-name"
              placeholder="Ej. SURGO"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Nombre que utilizará el asistente al presentarse.</p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3">
            <div className="flex flex-col gap-0.5">
              <Label className="text-sm">Responder en grupos</Label>
              <p className="text-xs text-muted-foreground">Desactivado por defecto: responde únicamente chats privados.</p>
            </div>
            <Switch checked={replyInGroups} onCheckedChange={setReplyInGroups} aria-label="Responder en grupos" />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="agent-scope">Alcance comercial</Label>
          <Textarea
            id="agent-scope"
            className="min-h-24"
            placeholder="Ej. Ventas de telecomunicaciones en Perú: internet de fibra, telefonía móvil, portabilidad y seguimiento comercial."
            value={scopeDescription}
            onChange={(e) => setScopeDescription(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Define los productos y consultas que el asistente está autorizado a atender.
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="agent-system-prompt" className="text-sm font-semibold">
              Instrucciones comerciales del asistente
            </Label>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isSurgoWorkspace
                  ? "Las instrucciones oficiales de Marcela se mantienen en el motor del asistente y se despliegan desde el repositorio. Este campo no reemplaza el prompt oficial de SURGO."
                  : "Define el rol, proceso de venta, tono, preguntas de calificación y reglas de derivación. Estas instrucciones complementan la base de conocimiento y las reglas de seguridad."}
              </p>
              {isSurgoWorkspace && <Badge variant="secondary">Prompt oficial centralizado</Badge>}
            </div>
          </div>
          <Textarea
            id="agent-system-prompt"
            className="min-h-36 resize-y bg-background"
            placeholder={isSurgoWorkspace
              ? "Las instrucciones oficiales de Marcela se gestionan desde el motor central."
              : `Ejemplo:\n- Eres un asesor comercial consultivo.\n- Haz una pregunta por mensaje.\n- No inventes precios ni disponibilidad.\n- Deriva validaciones de identidad y elegibilidad a un asesor.`}
            value={systemPrompt}
            maxLength={20000}
            disabled={isSurgoWorkspace}
            onChange={(e) => setSystemPrompt(e.target.value)}
          />
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>{isSurgoWorkspace ? "Edición centralizada en el motor; este texto heredado no se utiliza." : "No incluyas claves API, contraseñas ni otros secretos."}</span>
            <span>{systemPrompt.length.toLocaleString()}/20,000</span>
          </div>
        </div>

        {dirty && (
          <div className="flex justify-end">
            <Button
              onClick={() =>
                saveMutation.mutate({
                  workspaceId,
                  enabled,
                  businessName: businessName.trim(),
                  scopeDescription: scopeDescription.trim(),
                  systemPrompt: systemPrompt.trim(),
                  replyInGroups,
                })
              }
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending && <Loader2Icon className="animate-spin" />}
              <SaveIcon />
              {saveMutation.isPending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
