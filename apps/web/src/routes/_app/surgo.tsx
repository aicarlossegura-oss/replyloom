import { createFileRoute } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Upload, Search, Clock3, CheckCircle2, FileSpreadsheet } from "lucide-react"
import { toast } from "sonner"
import { getSurgoWorkspace, importSurgoLeads, updateSurgoEvaluation } from "@/features/surgo/server"

export const Route = createFileRoute("/_app/surgo")({ staticData: { title: "SURGO · Centro comercial" }, component: SurgoWorkspace })
function parseCsv(text: string) {
  // RFC-4180 compatible enough for spreadsheet exports: quoted fields,
  // escaped quotes, commas and line breaks inside quoted cells.
  const records: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const input = text.replace(/^\uFEFF/, "")
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell.length === 0) quoted = true
    else if (ch === ",") { row.push(cell.trim()); cell = "" }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++
      row.push(cell.trim()); cell = ""
      if (row.some(value => value.length > 0)) records.push(row)
      row = []
    } else cell += ch
  }
  if (quoted) throw new Error("El CSV contiene un campo entre comillas sin cerrar.")
  row.push(cell.trim())
  if (row.some(value => value.length > 0)) records.push(row)
  if (records.length < 2) throw new Error("El archivo no contiene filas para importar.")
  const headers = records.shift()!.map(x => x.trim().toUpperCase().replace(/^"|"$/g, ""))
  const at = (...names: string[]) => headers.findIndex(h => names.includes(h))
  const phone = at("TELEFONO","TELÉFONO","PHONE","NUMERO","NÚMERO")
  const name = at("NOMBRE","NAME","CLIENTE")
  const operator = at("OPERADOR_PROSPECTO")
  const district = at("DISTRITO")
  const address = at("DIRECCION","DIRECCIÓN","DOMICILIO")
  const spend = at("GASTO_MENSUAL","PAGO_MENSUAL")
  if (phone < 0 || operator < 0) throw new Error("El CSV debe incluir TELEFONO y OPERADOR_PROSPECTO.")
  return records.map(row => ({
    phone: row[phone] ?? "", name: name >= 0 ? row[name] : undefined,
    sourceOperator: (row[operator] ?? "").trim().toUpperCase() as "CLARO"|"WIN"|"MIFIBRA",
    district: district >= 0 ? row[district] : undefined, address: address >= 0 ? row[address] : undefined,
    monthlySpend: spend >= 0 && row[spend] ? Number(row[spend].replace("S/","").trim()) : undefined,
  })).filter(row => row.phone)
}

async function readXlsx(file: File) {
  const bytes = await file.arrayBuffer()
  const view = new DataView(bytes)
  const decoder = new TextDecoder()
  const findEnd = () => {
    for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) return i
    }
    throw new Error("El archivo no parece ser un Excel .xlsx válido.")
  }
  const end = findEnd()
  const count = view.getUint16(end + 10, true)
  const centralOffset = view.getUint32(end + 16, true)
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  let cursor = centralOffset
  for (let i = 0; i < count; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Estructura XLSX dañada.")
    const method = view.getUint16(cursor + 10, true)
    const size = view.getUint32(cursor + 20, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)
    const name = decoder.decode(new Uint8Array(bytes, cursor + 46, nameLength))
    entries.set(name, { method, size, offset: localOffset })
    cursor += 46 + nameLength + extraLength + commentLength
  }
  async function readEntry(name: string) {
    const entry = entries.get(name)
    if (!entry) return ""
    const offset = entry.offset
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const start = offset + 30 + nameLength + extraLength
    const compressed = bytes.slice(start, start + entry.size)
    if (entry.method === 0) return decoder.decode(compressed)
    if (entry.method !== 8) throw new Error("El Excel usa un método de compresión no compatible.")
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
    return decoder.decode(await new Response(stream).arrayBuffer())
  }
  const sharedXml = await readEntry("xl/sharedStrings.xml")
  const sharedDoc = sharedXml ? new DOMParser().parseFromString(sharedXml, "application/xml") : null
  const shared = sharedDoc ? Array.from(sharedDoc.getElementsByTagName("si")).map(si =>
    Array.from(si.getElementsByTagName("t")).map(t => t.textContent ?? "").join("")
  ) : []
  const workbookXml = await readEntry("xl/workbook.xml")
  const relsXml = await readEntry("xl/_rels/workbook.xml.rels")
  let sheetPath = "xl/worksheets/sheet1.xml"
  if (workbookXml && relsXml) {
    const wb = new DOMParser().parseFromString(workbookXml, "application/xml")
    const rels = new DOMParser().parseFromString(relsXml, "application/xml")
    const firstSheet = wb.getElementsByTagName("sheet")[0]
    const relationId = firstSheet?.getAttribute("r:id")
    const relation = Array.from(rels.getElementsByTagName("Relationship")).find(r => r.getAttribute("Id") === relationId)
    const target = relation?.getAttribute("Target")
    if (target) {
      const parts = (target.startsWith("/") ? target.slice(1) : "xl/" + target).split("/")
      const normalized: string[] = []
      for (const part of parts) {
        if (!part || part === ".") continue
        if (part === "..") normalized.pop()
        else normalized.push(part)
      }
      sheetPath = normalized.join("/")
    }
  }
  const sheetXml = await readEntry(sheetPath)
  if (!sheetXml) throw new Error("No se encontró la primera hoja del Excel.")
  const doc = new DOMParser().parseFromString(sheetXml, "application/xml")
  if (doc.getElementsByTagName("parsererror").length) throw new Error("No se pudo interpretar la hoja Excel.")
  const rows = Array.from(doc.getElementsByTagName("row")).map(row => {
    const cells: string[] = []
    for (const cell of Array.from(row.getElementsByTagName("c"))) {
      const ref = cell.getAttribute("r") ?? ""
      const letters = ref.replace(/[0-9]/g, "")
      let column = 0
      for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64
      column--
      const type = cell.getAttribute("t")
      const value = cell.getElementsByTagName("v")[0]?.textContent ?? ""
      const inline = Array.from(cell.getElementsByTagName("t")).map(t => t.textContent ?? "").join("")
      cells[column] = type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? inline : value
    }
    return cells.map(value => value ?? "")
  })
  const nonempty = rows.filter(row => row.some(value => value.trim()))
  if (nonempty.length < 2) throw new Error("La primera hoja del Excel no contiene registros.")
  return parseGrid(nonempty)
}
function parseGrid(records: string[][]) {
  const headers = records.shift()!.map(x => x.trim().toUpperCase())
  const at = (...names: string[]) => headers.findIndex(h => names.includes(h))
  const phone = at("TELEFONO","TELÉFONO","PHONE","NUMERO","NÚMERO")
  const name = at("NOMBRE","NAME","CLIENTE")
  const operator = at("OPERADOR_PROSPECTO")
  const district = at("DISTRITO")
  const address = at("DIRECCION","DIRECCIÓN","DOMICILIO")
  const spend = at("GASTO_MENSUAL","PAGO_MENSUAL")
  if (phone < 0 || operator < 0) throw new Error("El archivo debe incluir TELEFONO y OPERADOR_PROSPECTO.")
  return records.map(row => ({
    phone: row[phone] ?? "", name: name >= 0 ? row[name] : undefined,
    sourceOperator: (row[operator] ?? "").trim().toUpperCase() as "CLARO"|"WIN"|"MIFIBRA",
    district: district >= 0 ? row[district] : undefined, address: address >= 0 ? row[address] : undefined,
    monthlySpend: spend >= 0 && row[spend] ? Number(row[spend].replace("S/","").trim()) : undefined,
  })).filter(row => row.phone)
}
function whatsappUrl(phone: string) {
  const digits = phone.replace(/\D/g, "")
  const international = digits.length === 9 ? "51" + digits : digits
  return "https://wa.me/" + international
}
function SurgoWorkspace() {
  const qc = useQueryClient()
  const [tab,setTab] = useState<"leads"|"evaluations">("leads")
  const [query,setQuery] = useState("")
  const workspace = useQuery({ queryKey:["surgo-workspace"], queryFn:()=>getSurgoWorkspace(), staleTime:5000 })
  const importMutation = useMutation({ mutationFn:(input:{rows:ReturnType<typeof parseCsv>;sourceFile:string})=>importSurgoLeads({data:input}), onSuccess:r=>{toast.success("Importación guardada", {description:r.created+" nuevos · "+r.duplicates+" duplicados omitidos"});qc.invalidateQueries({queryKey:["surgo-workspace"]})}, onError:e=>toast.error(e.message) })
  const evalMutation = useMutation({ mutationFn:(data:{evaluationId:string;commercialResult:string})=>updateSurgoEvaluation({data}), onSuccess:()=>{toast.success("Evaluación actualizada");qc.invalidateQueries({queryKey:["surgo-workspace"]})}, onError:e=>toast.error(e.message) })
  const leads = workspace.data?.leads ?? []
  const evaluations = workspace.data?.evaluations ?? []
  const visible = useMemo(()=>leads.filter(l=>[l.name,l.phone,l.id,l.district,l.sourceOperator].join(" ").toLowerCase().includes(query.toLowerCase())),[leads,query])
  const pending = evaluations.filter(e=>e.commercialResult==="pending").length
  async function importFile(file?:File) {
    if(!file)return
    try {
      const rows=file.name.toLowerCase().endsWith(".xlsx") ? await readXlsx(file) : parseCsv(await file.text())
      if(rows.some(r=>!["CLARO","WIN","MIFIBRA"].includes(r.sourceOperator))) throw new Error("OPERADOR_PROSPECTO solo admite CLARO, WIN o MIFIBRA.")
      await importMutation.mutateAsync({rows,sourceFile:file.name})
    } catch(e) { toast.error(e instanceof Error?e.message:"No se pudo leer el archivo.") }
  }
  return <main className="flex flex-1 flex-col gap-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-cyan-700"><span className="h-2 w-2 rounded-full bg-cyan-500"/> SURGO · Perú</div><h1 className="mt-1 text-2xl font-semibold tracking-tight">Centro de operaciones comerciales</h1><p className="mt-1 text-sm text-muted-foreground">Leads persistentes, campañas y evaluaciones independientes por operador.</p></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"><Upload className="h-4 w-4"/>{importMutation.isPending?"Importando…":"Importar Excel"}<input className="hidden" type="file" accept=".xlsx,.csv" disabled={importMutation.isPending} onChange={e=>importFile(e.target.files?.[0])}/></label></div>
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Importación real en base de datos.</strong> Se recomienda Excel .xlsx. También se admite CSV. Encabezados obligatorios: TELEFONO y OPERADOR_PROSPECTO. La importación no envía WhatsApp automáticamente.</div>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Leads guardados" value={String(leads.length)} detail="Registros persistentes del espacio" icon={<FileSpreadsheet/>}/>
      <Metric label="Evaluaciones pendientes" value={String(pending)} detail="Por operador, independientes" icon={<Clock3/>}/>
      <Metric label="Califican comercialmente" value={String(evaluations.filter(e=>e.commercialResult==="qualified").length)} detail="No equivale a cobertura confirmada" icon={<CheckCircle2/>}/>
      <Metric label="Requieren revisión" value={String(evaluations.filter(e=>e.commercialResult==="manual_review").length)} detail="Pendientes de decisión humana" icon={<Clock3/>}/>
    </section>
    <section className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="font-semibold">Gestión de oportunidades</h2><p className="text-xs text-muted-foreground">La campaña indica el origen; la evaluación define las opciones válidas.</p></div><div className="flex items-center gap-2 rounded-lg border px-3 py-2"><Search className="h-4 w-4 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar lead, teléfono, distrito…" className="w-56 bg-transparent text-sm outline-none"/></div></div>
      <div className="flex gap-1 border-b px-4 pt-3"><button onClick={()=>setTab("leads")} className={tab==="leads"?"border-b-2 border-primary px-3 pb-3 text-sm font-semibold":"px-3 pb-3 text-sm text-muted-foreground"}>Leads</button><button onClick={()=>setTab("evaluations")} className={tab==="evaluations"?"border-b-2 border-primary px-3 pb-3 text-sm font-semibold":"px-3 pb-3 text-sm text-muted-foreground"}>Evaluaciones</button></div>
      {workspace.isLoading?<div className="p-10 text-center text-sm text-muted-foreground">Cargando información…</div>:workspace.isError?<div className="p-10 text-center text-sm text-red-700">No se pudo cargar el CRM: {String(workspace.error)}</div>:tab==="leads"?<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/40 text-xs text-muted-foreground"><tr>{["Cliente","Teléfono","WhatsApp","Campaña origen","Distrito","Estado","Evaluaciones"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody>{visible.map(l=><tr key={l.id} className="border-t"><td className="px-4 py-3"><div className="font-medium">{l.name||"Sin nombre"}</div><div className="text-xs text-muted-foreground">{l.id}</div></td><td className="px-4 py-3 tabular-nums">{l.phone}</td><td className="px-4 py-3"><a href={whatsappUrl(l.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-md border px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50">Abrir WhatsApp</a></td><td className="px-4 py-3"><span className="rounded-md bg-cyan-50 px-2 py-1 text-xs font-semibold text-cyan-800">{l.sourceOperator}</span></td><td className="px-4 py-3">{l.district||"—"}</td><td className="px-4 py-3">{l.status}</td><td className="px-4 py-3">{evaluations.filter(e=>e.leadId===l.id).length}</td></tr>)}</tbody></table>{visible.length===0&&<div className="p-10 text-center text-sm text-muted-foreground">No hay leads importados o no hay coincidencias.</div>}</div>:<div className="divide-y">{evaluations.filter(e=>visible.some(l=>l.id===e.leadId)).map(e=>{const lead=leads.find(l=>l.id===e.leadId);return <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><div className="font-medium">{lead?.name||lead?.phone||"Lead"} <span className="ml-2 text-xs text-muted-foreground">{lead?.sourceOperator} · origen</span></div><div className="text-xs text-muted-foreground">{e.operator} · {e.address||lead?.address||"Dirección pendiente"} · Comercial: {e.commercialResult} · Cobertura: {e.coverageResult}</div></div><div className="flex flex-wrap gap-2">
      <FieldSelect label="Comercial" value={e.commercialResult} options={[["pending","Pendiente"],["qualified","Califica"],["not_qualified","No califica"],["manual_review","Revisión manual"]]} disabled={evalMutation.isPending} onChange={value=>evalMutation.mutate({evaluationId:e.id,commercialResult:value})}/>
      <FieldSelect label="Cobertura" value={e.coverageResult} options={[["pending","Pendiente"],["available","Disponible"],["unavailable","Sin cobertura"],["manual_review","Verificar"]]} disabled={evalMutation.isPending} onChange={value=>updateSurgoEvaluation({data:{evaluationId:e.id,coverageResult:value}}).then(()=>qc.invalidateQueries({queryKey:["surgo-workspace"]})).catch(err=>toast.error(err.message))}/>
      <FieldSelect label="Producto" value={e.productResult} options={[["pending","Pendiente"],["eligible","Elegible"],["ineligible","No elegible"],["manual_review","Verificar"]]} disabled={evalMutation.isPending} onChange={value=>updateSurgoEvaluation({data:{evaluationId:e.id,productResult:value}}).then(()=>qc.invalidateQueries({queryKey:["surgo-workspace"]})).catch(err=>toast.error(err.message))}/>
      <FieldSelect label="Instalación" value={e.installationResult} options={[["pending","Pendiente"],["viable","Viable"],["not_viable","No viable"],["manual_review","Verificar"]]} disabled={evalMutation.isPending} onChange={value=>updateSurgoEvaluation({data:{evaluationId:e.id,installationResult:value}}).then(()=>qc.invalidateQueries({queryKey:["surgo-workspace"]})).catch(err=>toast.error(err.message))}/>
    </div></div>})}{evaluations.length===0&&<div className="p-10 text-center text-sm text-muted-foreground">Todavía no hay evaluaciones.</div>}</div>}
    </section>
    <section className="grid gap-3 lg:grid-cols-3"><Info title="Origen de campaña" body="OPERADOR_PROSPECTO se conserva como contexto original. No supone aprobación comercial ni cobertura."/><Info title="Evaluaciones separadas" body="Cada operador mantiene su propio resultado comercial. Cobertura, producto e instalación no se aprueban automáticamente."/><Info title="Siguiente etapa" body="Conectar sondeo conversacional, comparación de ofertas verificadas y validación humana antes de contrato."/></section>
  </main>
}
function Metric({label,value,detail,icon}:{label:string;value:string;detail:string;icon:React.ReactNode}) {return <div className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between text-sm text-muted-foreground"><span>{label}</span><span className="text-primary">{icon}</span></div><div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>}
function Info({title,body}:{title:string;body:string}) {return <div className="rounded-xl border bg-card p-4"><div className="mb-2 flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-cyan-600"/>{title}</div><p className="text-sm leading-6 text-muted-foreground">{body}</p></div>}

function FieldSelect({label,value,options,disabled,onChange}:{label:string;value:string;options:[string,string][];disabled:boolean;onChange:(value:string)=>void}) { return <label className="flex flex-col gap-1 text-[10px] text-muted-foreground">{label}<select aria-label={label} className="rounded-md border bg-background px-2 py-1.5 text-xs text-foreground" value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label> }
