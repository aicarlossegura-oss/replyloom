import { createFileRoute } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { Upload, Search, Bot, ClipboardCheck, Clock3, CheckCircle2, FileSpreadsheet } from "lucide-react"

type Lead = { id: string; name: string; phone: string; campaign: "CLARO" | "WIN" | "MIFIBRA"; district: string; status: string; currentSpend: number; evaluations: { operator: string; result: string }[] }
const seed: Lead[] = [
  { id: "SUR-001", name: "María Fernanda Rojas", phone: "987654321", campaign: "WIN", district: "Carabayllo", status: "Evaluación pendiente", currentSpend: 124, evaluations: [{ operator: "WIN", result: "Pendiente" }, { operator: "MiFibra", result: "Pendiente" }] },
  { id: "SUR-002", name: "José Luis Mendoza", phone: "986321456", campaign: "CLARO", district: "San Miguel", status: "Datos completos", currentSpend: 109, evaluations: [{ operator: "Claro", result: "No califica" }, { operator: "WIN", result: "Califica" }] },
  { id: "SUR-003", name: "Ana Torres Salazar", phone: "955123456", campaign: "MIFIBRA", district: "Los Olivos", status: "Sondeo IA", currentSpend: 89, evaluations: [{ operator: "MiFibra", result: "Pendiente" }] },
  { id: "SUR-004", name: "Carlos Paredes", phone: "944222111", campaign: "WIN", district: "Comas", status: "Validación humana", currentSpend: 139, evaluations: [{ operator: "WIN", result: "Califica" }, { operator: "MiFibra", result: "Califica" }] },
]
export const Route = createFileRoute("/_app/surgo")({ staticData: { title: "SURGO · Centro comercial" }, component: SurgoWorkspace })
function SurgoWorkspace() {
  const [leads, setLeads] = useState(seed)
  const [tab, setTab] = useState<"leads" | "evaluations">("leads")
  const [query, setQuery] = useState("")
  const [notice, setNotice] = useState("Vista de prueba: los registros son demostrativos y todavía no se guardan en la base de datos.")
  const visible = useMemo(() => leads.filter(x => [x.name,x.phone,x.id,x.district,x.campaign].join(" ").toLowerCase().includes(query.toLowerCase())), [leads,query])
  const pending = leads.reduce((n,l)=>n+l.evaluations.filter(e=>e.result==="Pendiente").length,0)
  function importFile(file?: File) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const lines = String(reader.result ?? "").split(/\r?\n/).filter(Boolean)
      const headers = (lines.shift() ?? "").split(/[;,]/).map(x=>x.trim().toUpperCase())
      const phoneIndex = headers.findIndex(x=>["TELEFONO","TELÉFONO","PHONE","NUMERO","NÚMERO"].includes(x))
      const nameIndex = headers.findIndex(x=>["NOMBRE","NAME","CLIENTE"].includes(x))
      const campaignIndex = headers.indexOf("OPERADOR_PROSPECTO")
      if (phoneIndex < 0 || campaignIndex < 0) { setNotice("No se importó: el archivo debe incluir TELEFONO y OPERADOR_PROSPECTO. Añade CLARO, WIN o MIFIBRA."); return }
      const imported = lines.map((line,i)=>line.split(/[;,]/).map(x=>x.trim())).filter(row=>["CLARO","WIN","MIFIBRA"].includes((row[campaignIndex]??"").toUpperCase()) && row[phoneIndex]).map((row,i)=>({ id:"IMP-"+Date.now()+"-"+i, name:row[nameIndex]||"Lead sin nombre", phone:row[phoneIndex], campaign:row[campaignIndex].toUpperCase() as Lead["campaign"], district:"Por completar", status:"Nuevo lead", currentSpend:0, evaluations:[{operator:row[campaignIndex].toUpperCase(),result:"Pendiente"}] }))
      setLeads(old=>[...imported,...old]); setNotice(imported.length+" filas reconocidas en la vista previa. No se han enviado mensajes ni guardado en servidor.")
    }
    reader.readAsText(file)
  }
  function setResult(id:string, operator:string, result:string) {
    setLeads(old=>old.map(l=>l.id!==id?l:{...l,evaluations:l.evaluations.map(e=>e.operator!==operator?e:{...e,result}),status:"Evaluación actualizada"}))
  }
  return <main className="flex flex-1 flex-col gap-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-cyan-700"><span className="h-2 w-2 rounded-full bg-cyan-500"/> SURGO · Perú</div><h1 className="mt-1 text-2xl font-semibold tracking-tight">Centro de operaciones comerciales</h1><p className="mt-1 text-sm text-muted-foreground">Leads, sondeo con IA, evaluaciones por operador y validación de cierre.</p></div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"><Upload className="h-4 w-4"/> Importar Excel / CSV<input className="hidden" type="file" accept=".csv,.txt" onChange={e=>importFile(e.target.files?.[0])}/></label>
    </div>
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Modo de prueba.</strong> {notice} La importación de esta pantalla acepta CSV; Excel y persistencia se conectarán en la siguiente fase.</div>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Leads en vista" value={leads.length.toString()} detail="Registros de prueba + importación local" icon={<FileSpreadsheet/>}/>
      <Metric label="Evaluaciones pendientes" value={pending.toString()} detail="Por operador, sin mezclar resultados" icon={<Clock3/>}/>
      <Metric label="Sondeo / contacto IA" value={leads.filter(x=>x.status==="Sondeo IA").length.toString()} detail="Conversación y perfil del cliente" icon={<Bot/>}/>
      <Metric label="Validación humana" value={leads.filter(x=>x.status==="Validación humana").length.toString()} detail="Antes de lectura contractual" icon={<ClipboardCheck/>}/>
    </section>
    <section className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div><h2 className="font-semibold">Gestión de oportunidades</h2><p className="text-xs text-muted-foreground">La campaña identifica el punto de entrada; las evaluaciones determinan qué ofertas se pueden presentar.</p></div>
        <div className="flex items-center gap-2 rounded-lg border px-3 py-2"><Search className="h-4 w-4 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar lead, teléfono, distrito…" className="w-56 bg-transparent text-sm outline-none"/></div>
      </div>
      <div className="flex gap-1 border-b px-4 pt-3"><button onClick={()=>setTab("leads")} className={tab==="leads"?"border-b-2 border-primary px-3 pb-3 text-sm font-semibold":"px-3 pb-3 text-sm text-muted-foreground"}>Leads</button><button onClick={()=>setTab("evaluations")} className={tab==="evaluations"?"border-b-2 border-primary px-3 pb-3 text-sm font-semibold":"px-3 pb-3 text-sm text-muted-foreground"}>Evaluaciones de operadores</button></div>
      {tab==="leads" ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/40 text-xs text-muted-foreground"><tr>{["Lead / cliente","Teléfono","Campaña origen","Distrito","Estado","Evaluaciones"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody>{visible.map(l=><tr key={l.id} className="border-t"><td className="px-4 py-3"><div className="font-medium">{l.name}</div><div className="text-xs text-muted-foreground">{l.id}</div></td><td className="px-4 py-3 tabular-nums">{l.phone}</td><td className="px-4 py-3"><span className="rounded-md bg-cyan-50 px-2 py-1 text-xs font-semibold text-cyan-800">{l.campaign}</span></td><td className="px-4 py-3">{l.district}</td><td className="px-4 py-3">{l.status}</td><td className="px-4 py-3">{l.evaluations.filter(e=>e.result==="Califica").length} califican · {l.evaluations.filter(e=>e.result==="Pendiente").length} pendientes</td></tr>)}</tbody></table></div> :
      <div className="divide-y">{visible.flatMap(l=>l.evaluations.map(e=><div key={l.id+e.operator} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><div className="font-medium">{l.name} <span className="ml-2 text-xs text-muted-foreground">{l.id}</span></div><div className="text-xs text-muted-foreground">{l.campaign} · origen · {l.district} · {e.operator} · S/ {l.currentSpend || "—"} gasto actual</div></div><div className="flex items-center gap-2"><span className={"rounded-md px-2 py-1 text-xs "+(e.result==="Califica"?"bg-emerald-100 text-emerald-800":e.result==="No califica"?"bg-red-100 text-red-800":"bg-amber-100 text-amber-900")}>{e.result}</span><select aria-label={"Resultado "+e.operator+" "+l.name} className="rounded-md border bg-background px-2 py-1.5 text-xs" value={e.result} onChange={ev=>setResult(l.id,e.operator,ev.target.value)}><option>Pendiente</option><option>Califica</option><option>No califica</option><option>Sin cobertura</option><option>Revisión manual</option></select></div></div>))}</div>}
      {visible.length===0&&<div className="p-10 text-center text-sm text-muted-foreground">No hay coincidencias.</div>}
    </section>
    <section className="grid gap-3 lg:grid-cols-3">
      <Info title="1. Importación y campaña" body="El archivo debe incluir OPERADOR_PROSPECTO con CLARO, WIN o MIFIBRA. Se conserva la campaña original y se valida el teléfono antes de activar contactos."/>
      <Info title="2. Evaluación independiente" body="Cada operador y cada dirección se evalúan por separado. Calificación comercial no equivale a cobertura ni a viabilidad técnica."/>
      <Info title="3. Recomendación y cierre" body="La IA compara solo ofertas vigentes y verificadas. Tras la aceptación, el caso pasa a validación humana antes de la lectura contractual."/>
    </section>
  </main>
}
function Metric({label,value,detail,icon}:{label:string;value:string;detail:string;icon:ReactNode}) { return <div className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>{label}</span><span className="text-primary">{icon}</span></div><div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div> }
function Info({title,body}:{title:string;body:string}) { return <div className="rounded-xl border bg-card p-4"><div className="mb-2 flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-cyan-600"/>{title}</div><p className="text-sm leading-6 text-muted-foreground">{body}</p></div> }
