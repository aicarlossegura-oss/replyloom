import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { workspaces, users } from "./tenancy";

// CRM comercial propio del ERP. No depende de las tablas ni sesiones del CRM WhatsApp.
const timestamps = () => ({
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const erpCrmAccounts = sqliteTable("erp_crm_accounts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  taxId: text("tax_id"),
  industry: text("industry"),
  website: text("website"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  status: text("status", { enum: ["prospect", "customer", "inactive"] }).notNull().default("prospect"),
  ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
}, (t) => [
  index("erp_crm_accounts_workspace_idx").on(t.workspaceId, t.status),
  index("erp_crm_accounts_owner_idx").on(t.workspaceId, t.ownerId),
]);

export const erpCrmContacts = sqliteTable("erp_crm_contacts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  accountId: text("account_id").references(() => erpCrmAccounts.id, { onDelete: "set null" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  jobTitle: text("job_title"),
  email: text("email"),
  phone: text("phone"),
  isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
}, (t) => [
  index("erp_crm_contacts_workspace_idx").on(t.workspaceId),
  index("erp_crm_contacts_account_idx").on(t.workspaceId, t.accountId),
  index("erp_crm_contacts_owner_idx").on(t.workspaceId, t.ownerId),
]);

export const erpCrmOpportunities = sqliteTable("erp_crm_opportunities", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  accountId: text("account_id").references(() => erpCrmAccounts.id, { onDelete: "set null" }),
  contactId: text("contact_id").references(() => erpCrmContacts.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  stage: text("stage", { enum: ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"] }).notNull().default("new"),
  amountMinor: integer("amount_minor").notNull().default(0),
  currency: text("currency").notNull().default("PEN"),
  probability: integer("probability").notNull().default(0),
  expectedCloseDate: text("expected_close_date"),
  source: text("source"),
  ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
  notes: text("notes"),
  ...timestamps(),
}, (t) => [
  index("erp_crm_opportunities_workspace_stage_idx").on(t.workspaceId, t.stage),
  index("erp_crm_opportunities_owner_idx").on(t.workspaceId, t.ownerId),
  index("erp_crm_opportunities_account_idx").on(t.workspaceId, t.accountId),
]);

export const erpCrmActivities = sqliteTable("erp_crm_activities", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  accountId: text("account_id").references(() => erpCrmAccounts.id, { onDelete: "cascade" }),
  contactId: text("contact_id").references(() => erpCrmContacts.id, { onDelete: "cascade" }),
  opportunityId: text("opportunity_id").references(() => erpCrmOpportunities.id, { onDelete: "cascade" }),
  activityType: text("activity_type", { enum: ["call", "email", "meeting", "task", "note"] }).notNull(),
  subject: text("subject").notNull(),
  details: text("details"),
  dueAt: integer("due_at", { mode: "timestamp" }),
  completedAt: integer("completed_at", { mode: "timestamp" }),
  ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
}, (t) => [
  index("erp_crm_activities_workspace_due_idx").on(t.workspaceId, t.dueAt),
  index("erp_crm_activities_opportunity_idx").on(t.opportunityId),
  index("erp_crm_activities_owner_idx").on(t.workspaceId, t.ownerId),
]);
