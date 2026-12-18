import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { workspaces } from "./tenancy";

// SURGO Peru campaign leads. Source campaign is context, not eligibility.
export const surgoLeads = sqliteTable("surgo_leads", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  phone: text("phone").notNull(),
  name: text("name"),
  sourceOperator: text("source_operator", { enum: ["CLARO", "WIN", "MIFIBRA"] }).notNull(),
  district: text("district"),
  address: text("address"),
  monthlySpend: real("monthly_spend"),
  status: text("status").notNull().default("new_lead"),
  sourceFile: text("source_file"),
  consentSource: text("consent_source"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (t) => [index("surgo_leads_workspace_created_idx").on(t.workspaceId, t.createdAt), index("surgo_leads_workspace_phone_idx").on(t.workspaceId, t.phone)]);

// Independent operator + property evaluation; never infer coverage from score.
export const surgoEvaluations = sqliteTable("surgo_evaluations", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  leadId: text("lead_id").notNull().references(() => surgoLeads.id, { onDelete: "cascade" }),
  operator: text("operator", { enum: ["CLARO", "WIN", "MIFIBRA"] }).notNull(),
  address: text("address"),
  commercialResult: text("commercial_result").notNull().default("pending"),
  coverageResult: text("coverage_result").notNull().default("pending"),
  productResult: text("product_result").notNull().default("pending"),
  installationResult: text("installation_result").notNull().default("pending"),
  reason: text("reason"),
  evidence: text("evidence"),
  evaluatedBy: text("evaluated_by"),
  evaluatedAt: integer("evaluated_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (t) => [index("surgo_evaluations_lead_idx").on(t.workspaceId, t.leadId), index("surgo_evaluations_operator_idx").on(t.workspaceId, t.operator, t.commercialResult)]);