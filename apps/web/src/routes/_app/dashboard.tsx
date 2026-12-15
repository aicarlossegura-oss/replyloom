import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { UsersIcon, MessagesSquareIcon, MessageCircleWarningIcon, ChartNoAxesCombinedIcon, ArrowRightIcon } from "lucide-react"
import { Panel } from "@workspace/ui/components/panel"
import { getContactsPage } from "@/features/contacts/hooks/use-contacts"
import { getConversationCounts } from "@/features/inbox/hooks/use-conversations"
import { getPipeline } from "@/features/pipeline/hooks/use-pipeline"

export const Route = createFileRoute("/_app/dashboard")({
  staticData: { title: "Panel de control" },
  component: DashboardPage,
})

function Metric({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: typeof UsersIcon }) {
  return (
    <Panel className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{title}</span>
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <div className="text-3xl font-semibold tabular-nums">{value}</div>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </Panel>
  )
}

function DashboardPage() {
  const { workspaceId } = useRouteContext({ from: "/_app" })
  const contacts = useQuery({
    queryKey: ["dashboard-contact-count", workspaceId],
    queryFn: () => getContactsPage({ data: { workspaceId, limit: 1 } }),
    staleTime: 30_000,
  })
  const conversations = useQuery({
    queryKey: ["dashboard-conversation-counts", workspaceId],
    queryFn: () => getConversationCounts({ data: { workspaceId } }),
    staleTime: 30_000,
  })
  const pipeline = useQuery({
    queryKey: ["dashboard-pipeline", workspaceId],
    queryFn: () => getPipeline({ data: { workspaceId } }),
    staleTime: 30_000,
  })
  const loading = contacts.isLoading || conversations.isLoading || pipeline.isLoading
  const dealCount = pipeline.data?.stages.reduce((sum, stage) => sum + stage.dealCount, 0) ?? 0
  const dealValue = pipeline.data?.stages.reduce((sum, stage) => sum + stage.valueCents, 0) ?? 0
  const money = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 })
  const number = (value: number | null | undefined) => loading ? "—" : (value ?? 0).toLocaleString("es-PE")

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-col gap-2 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary">CENTRO DE OPERACIONES</span>
            <span className="text-xs text-muted-foreground">SURGO CRM</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tu operación comercial, en un solo lugar.</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Supervisa conversaciones, prospectos y oportunidades. Marcela y las herramientas del CRM trabajan desde este mismo entorno.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title="Contactos registrados" value={number(contacts.data?.total)} detail="Total de contactos del espacio de trabajo" icon={UsersIcon} />
        <Metric title="Conversaciones activas" value={number(conversations.data?.all)} detail="Chats no archivados" icon={MessagesSquareIcon} />
        <Metric title="Conversaciones sin leer" value={number(conversations.data?.unread)} detail="Pendientes de atención" icon={MessageCircleWarningIcon} />
        <Metric title="Oportunidades comerciales" value={number(dealCount)} detail="Registros actuales del embudo" icon={ChartNoAxesCombinedIcon} />
      </div>
      <Panel className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Valor de oportunidades</h2>
          <span className="text-lg font-semibold tabular-nums">{loading ? "—" : money.format(dealValue / 100)}</span>
        </div>
        <p className="text-sm text-muted-foreground">Suma del valor estimado de las oportunidades registradas en el embudo. No equivale a ventas cobradas.</p>
      </Panel>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/inbox" className="rounded-xl border bg-card p-4 hover:bg-accent/40"><div className="flex items-center justify-between"><span className="font-medium">Bandeja de entrada</span><ArrowRightIcon className="size-4" /></div><p className="mt-1 text-sm text-muted-foreground">Gestionar conversaciones y seguimiento.</p></Link>
        <Link to="/contacts" className="rounded-xl border bg-card p-4 hover:bg-accent/40"><div className="flex items-center justify-between"><span className="font-medium">Contactos</span><ArrowRightIcon className="size-4" /></div><p className="mt-1 text-sm text-muted-foreground">Consultar, importar y organizar prospectos.</p></Link>
        <Link to="/pipeline" className="rounded-xl border bg-card p-4 hover:bg-accent/40"><div className="flex items-center justify-between"><span className="font-medium">Embudo comercial</span><ArrowRightIcon className="size-4" /></div><p className="mt-1 text-sm text-muted-foreground">Revisar el avance de oportunidades.</p></Link>
        <Link to="/surgo" className="rounded-xl border bg-card p-4 hover:bg-accent/40"><div className="flex items-center justify-between"><span className="font-medium">Operaciones SURGO</span><ArrowRightIcon className="size-4" /></div><p className="mt-1 text-sm text-muted-foreground">Importación y evaluación de prospectos.</p></Link>
      </div>
      <Panel className="p-4">
        <h2 className="font-semibold">Indicadores avanzados y reportes</h2>
        <p className="mt-1 text-sm text-muted-foreground">La tasa de contacto, efectividad por asesor, conversión por campaña, ventas validadas, motivos de pérdida, productividad por hora y exportación de reportes requieren registrar eventos comerciales y resultados de forma uniforme. Se incorporarán sobre datos reales; no mostraremos porcentajes estimados ni cifras inventadas.</p>
      </Panel>
    </div>
  )
}
