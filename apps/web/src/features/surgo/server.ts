import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { createDb, and, eq, desc, isNull, surgoLeads, surgoEvaluations } from "@workspace/db"
import { getCurrentUser, requireCurrentWorkspaceId, requireCurrentPermission } from "@/lib/auth"
import { withSafeErrors } from "@/lib/errors"

function db() { return createDb(env.DB) }

export const getSurgoWorkspace = createServerFn().handler(withSafeErrors(async () => {
  const workspaceId = await requireCurrentWorkspaceId()
  const database = db()
  const leads = await database.select().from(surgoLeads).where(eq(surgoLeads.workspaceId, workspaceId)).orderBy(desc(surgoLeads.createdAt)).limit(500).all()
  const evaluations = await database.select().from(surgoEvaluations).where(eq(surgoEvaluations.workspaceId, workspaceId)).orderBy(desc(surgoEvaluations.createdAt)).limit(1500).all()
  return { leads, evaluations }
}))

export const importSurgoLeads = createServerFn({ method: "POST" }).validator((data: {
  rows: { name?: string; phone: string; sourceOperator: "CLARO" | "WIN" | "MIFIBRA"; district?: string; address?: string; monthlySpend?: number }[]
  sourceFile?: string
}) => {
  if (!Array.isArray(data.rows) || data.rows.length > 1000) throw new Error("Importa un máximo de 1.000 filas por lote.")
  for (const row of data.rows) {
    if (typeof row.phone !== "string" || !/^\+?[0-9\s()-]{7,20}$/.test(row.phone) || row.phone.replace(/\D/g, "").length < 8 || row.phone.replace(/\D/g, "").length > 15) throw new Error("Hay un teléfono inválido. Usa entre 8 y 15 dígitos con código de país cuando corresponda.")
    if (!["CLARO", "WIN", "MIFIBRA"].includes(row.sourceOperator)) throw new Error("OPERADOR_PROSPECTO debe ser CLARO, WIN o MIFIBRA.")
    if (row.monthlySpend !== undefined && (!Number.isFinite(row.monthlySpend) || row.monthlySpend < 0)) throw new Error("GASTO_MENSUAL debe ser un importe numérico igual o mayor que cero.")
  }
  return data
}).handler(withSafeErrors(async ({ data }) => {
  const workspaceId = await requireCurrentPermission("manage_contacts")
  const database = db()
  let created = 0, duplicates = 0
  for (const row of data.rows) {
    const phone = row.phone.replace(/\D/g, "")
    const existing = await database.select({ id: surgoLeads.id }).from(surgoLeads).where(and(eq(surgoLeads.workspaceId, workspaceId), eq(surgoLeads.phone, phone))).get()
    let leadId = existing?.id
    if (existing) {
      duplicates++
    } else {
      leadId = crypto.randomUUID()
      await database.insert(surgoLeads).values({
        id: leadId, workspaceId, phone, name: row.name?.trim() || null,
        sourceOperator: row.sourceOperator, district: row.district || null,
        address: row.address || null, monthlySpend: row.monthlySpend ?? null,
        sourceFile: data.sourceFile || null, status: "new_lead",
      }).run()
      created++
    }
    // A lead may have several properties. Keep one evaluation per operator
    // and address; repeated imports do not create duplicate checks.
    const addressCondition = row.address
      ? eq(surgoEvaluations.address, row.address)
      : isNull(surgoEvaluations.address)
    const priorEvaluation = await database.select({ id: surgoEvaluations.id })
      .from(surgoEvaluations)
      .where(and(
        eq(surgoEvaluations.workspaceId, workspaceId),
        eq(surgoEvaluations.leadId, leadId),
        eq(surgoEvaluations.operator, row.sourceOperator),
        addressCondition,
      )).get()
    if (!priorEvaluation) {
      await database.insert(surgoEvaluations).values({
        id: crypto.randomUUID(), workspaceId, leadId, operator: row.sourceOperator,
        address: row.address || null,
      }).run()
    }
  }
  return { created, duplicates, total: data.rows.length }
}))

export const updateSurgoEvaluation = createServerFn({ method: "POST" }).validator((data: {
  evaluationId: string
  commercialResult?: string
  coverageResult?: string
  productResult?: string
  installationResult?: string
  reason?: string
  evidence?: string
}) => data).handler(withSafeErrors(async ({ data }) => {
  const workspaceId = await requireCurrentPermission("manage_contacts")
  const database = db()
  const row = await database.select({ id: surgoEvaluations.id }).from(surgoEvaluations)
    .where(and(eq(surgoEvaluations.id, data.evaluationId), eq(surgoEvaluations.workspaceId, workspaceId))).get()
  if (!row) throw new Error("Evaluación no encontrada.")
  const current = await getCurrentUser()
  await database.update(surgoEvaluations).set({
    ...(data.commercialResult !== undefined ? { commercialResult: data.commercialResult } : {}),
    ...(data.coverageResult !== undefined ? { coverageResult: data.coverageResult } : {}),
    ...(data.productResult !== undefined ? { productResult: data.productResult } : {}),
    ...(data.installationResult !== undefined ? { installationResult: data.installationResult } : {}),
    ...(data.reason !== undefined ? { reason: data.reason } : {}),
    ...(data.evidence !== undefined ? { evidence: data.evidence } : {}),
    evaluatedBy: current?.user?.id ?? null,
    evaluatedAt: new Date(), updatedAt: new Date(),
  }).where(and(eq(surgoEvaluations.id, data.evaluationId), eq(surgoEvaluations.workspaceId, workspaceId))).run()
  return { ok: true }
}))
