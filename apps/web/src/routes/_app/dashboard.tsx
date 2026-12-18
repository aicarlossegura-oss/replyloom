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
  const stages = pipeline.data?.stages ?? []
  const dealCount = stages.reduce((sum, stage) => sum + stage.dealCount, 0)
  const dealValue = stages.reduce((sum, stage) => sum + stage.valueCents, 0)
  const money = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 })
  const number = (value: number | null | undefined) => loading ? "—" : (value ?? 0).toLocaleString("es-PE")
  const unread = conversations.data?.unread ?? 0
  const activeChats = conversations.data?.all ?? 0
  const unreadRate = activeChats > 0 ? (unread / activeChats) * 100 : null
  const stageMax = Math.max(1, ...stages.map((stage) => stage.dealCount))
  const totalContacts = contacts.data?.total ?? 0
  const averageDeal = dealCount > 0 ? dealValue / dealCount / 100 : null

  return (
    <div className="flex flex-col gap-5">
      <section className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#0b2038] via-[#123e63] to-[#176b98] p-6 text-white shadow-lg sm:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[.18em] text-sky-100">SURGO · CONTROL COMERCIAL</span>
              <span className="text-xs text-sky-100/70">Panel ejecutivo</span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Inteligencia de operaciones</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-sky-100/80">Supervisa el volumen de contactos, la atención por WhatsApp y el valor de tu cartera comercial desde una vista gerencial.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/pipeline" className="rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">Ver oportunidades ↗</Link>
            <Link to="/inbox" className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#123e63] transition hover:bg-sky-50">Abrir bandeja</Link>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-16 -top-40 size-96 rounded-full border border-white/10 shadow-[0_0_0_35px_rgba(255,255,255,.04),0_0_0_75px_rgba(255,255,255,.025)]" />
      </section>

      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <Panel className="relative overflow-hidden p-5">
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Contactos registrados</span><UsersIcon className="size-4" /></div>
          <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{number(totalContacts)}</div>
          <p className="mt-1 text-xs text-muted-foreground">Base total del espacio de trabajo</p>
          <div className="mt-4 h-1.5 rounded-full bg-muted"><div className="h-full w-full rounded-full bg-sky-600" /></div>
        </Panel>
        <Panel className="relative overflow-hidden p-5">
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Conversaciones activas</span><MessagesSquareIcon className="size-4" /></div>
          <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{number(activeChats)}</div>
          <p className="mt-1 text-xs text-muted-foreground">Chats no archivados</p>
          <div className="mt-4 h-1.5 rounded-full bg-muted"><div className="h-full w-full rounded-full bg-indigo-500" /></div>
        </Panel>
        <Panel className="relative overflow-hidden p-5">
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Sin leer</span><MessageCircleWarningIcon className="size-4" /></div>
          <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{number(unread)}</div>
          <p className="mt-1 text-xs text-muted-foreground">Pendientes de atención</p>
          <div className="mt-4 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, unreadRate ?? 0)}%` }} /></div>
        </Panel>
        <Panel className="relative overflow-hidden p-5">
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>Oportunidades</span><ChartNoAxesCombinedIcon className="size-4" /></div>
          <div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{number(dealCount)}</div>
          <p className="mt-1 text-xs text-muted-foreground">Registros actuales del embudo</p>
          <div className="mt-4 h-1.5 rounded-full bg-muted"><div className="h-full w-full rounded-full bg-emerald-600" /></div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_.85fr]">
        <Panel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-[10px] font-bold tracking-[.18em] text-primary">01 / PIPELINE COMERCIAL</p><h2 className="mt-1 text-lg font-semibold">Distribución por etapa</h2><p className="mt-1 text-xs text-muted-foreground">Cantidad y valor de oportunidades en cada etapa.</p></div>
            <Link to="/pipeline" className="text-xs font-semibold text-primary hover:underline">Abrir pipeline →</Link>
          </div>
          <div className="mt-6 space-y-5">
            {stages.length ? stages.map((stage) => (
              <div key={stage.id ?? stage.name} className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{stage.name}</span><span className="tabular-nums text-muted-foreground">{number(stage.dealCount)} <span className="text-xs">· {money.format(stage.valueCents / 100)}</span></span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-sky-700 to-cyan-400 transition-all" style={{ width: `${Math.max(1, (stage.dealCount / stageMax) * 100)}%` }} /></div>
              </div>
            )) : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay etapas u oportunidades para mostrar todavía.</div>}
          </div>
          <div className="mt-6 grid gap-3 border-t pt-4 sm:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">Valor total del pipeline</p><p className="mt-1 text-xl font-semibold tabular-nums">{loading ? "—" : money.format(dealValue / 100)}</p></div>
            <div><p className="text-xs text-muted-foreground">Oportunidades registradas</p><p className="mt-1 text-xl font-semibold tabular-nums">{number(dealCount)}</p></div>
            <div><p className="text-xs text-muted-foreground">Valor medio por oportunidad</p><p className="mt-1 text-xl font-semibold tabular-nums">{averageDeal === null || loading ? "N/D" : money.format(averageDeal)}</p></div>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <p className="text-[10px] font-bold tracking-[.18em] text-primary">02 / CALIDAD DE ATENCIÓN</p>
          <h2 className="mt-1 text-lg font-semibold">Carga de conversaciones</h2>
          <p className="mt-1 text-xs text-muted-foreground">Control de chats activos y pendientes de respuesta.</p>
          <div className="mt-7 flex items-center justify-center">
            <div className="relative grid size-44 place-items-center rounded-full" style={{ background: `conic-gradient(#f59e0b ${unreadRate ?? 0}%, hsl(var(--muted)) 0)` }}>
              <div className="grid size-36 place-content-center rounded-full bg-card text-center shadow-inner"><strong className="text-3xl tabular-nums">{loading ? "—" : unreadRate === null ? "N/D" : `${unreadRate.toFixed(1)}%`}</strong><span className="mt-1 text-[10px] text-muted-foreground">Tasa sin leer</span></div>
            </div>
          </div>
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-muted-foreground"><i className="size-2 rounded-full bg-indigo-500" />Conversaciones activas</span><b className="tabular-nums">{number(activeChats)}</b></div>
            <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-muted-foreground"><i className="size-2 rounded-full bg-amber-500" />Pendientes sin leer</span><b className="tabular-nums">{number(unread)}</b></div>
          </div>
          <Link to="/inbox" className="mt-6 flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-medium transition hover:bg-accent/40">Ir a bandeja de entrada <ArrowRightIcon className="size-4" /></Link>
        </Panel>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/inbox" className="group rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex items-center justify-between"><span className="font-medium">Bandeja de entrada</span><ArrowRightIcon className="size-4 transition group-hover:translate-x-1" /></div><p className="mt-1 text-sm text-muted-foreground">Gestionar conversaciones y seguimiento.</p></Link>
        <Link to="/contacts" className="group rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex items-center justify-between"><span className="font-medium">Contactos</span><ArrowRightIcon className="size-4 transition group-hover:translate-x-1" /></div><p className="mt-1 text-sm text-muted-foreground">Consultar, importar y organizar prospectos.</p></Link>
        <Link to="/pipeline" className="group rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex items-center justify-between"><span className="font-medium">Embudo comercial</span><ArrowRightIcon className="size-4 transition group-hover:translate-x-1" /></div><p className="mt-1 text-sm text-muted-foreground">Revisar el avance de oportunidades.</p></Link>
        <Link to="/surgo" className="group rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><div className="flex items-center justify-between"><span className="font-medium">Operaciones SURGO</span><ArrowRightIcon className="size-4 transition group-hover:translate-x-1" /></div><p className="mt-1 text-sm text-muted-foreground">Importación y evaluación de prospectos.</p></Link>
      </div>
      <Panel className="border-dashed p-5">
        <h2 className="font-semibold">Indicadores comerciales pendientes de instrumentación</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">La tasa de contacto, efectividad por asesor, conversión por campaña, ventas validadas, motivos de pérdida y productividad por hora requieren registrar eventos comerciales y resultados de forma uniforme. El panel no inventa estas cifras: deben conectarse a los eventos de operación para mostrarlas con precisión.</p>
      </Panel>
    </div>
  )
}
