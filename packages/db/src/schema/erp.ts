import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { workspaces, users } from "./tenancy";

const timestamps = () => ({
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const erpDepartments = sqliteTable("erp_departments", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  code: text("code"),
  parentId: text("parent_id"),
  managerEmployeeId: text("manager_employee_id"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  ...timestamps(),
}, (t) => [
  index("erp_departments_workspace_idx").on(t.workspaceId),
  uniqueIndex("erp_departments_workspace_code_idx").on(t.workspaceId, t.code),
]);

export const erpEmployees = sqliteTable("erp_employees", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  employeeCode: text("employee_code").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  documentType: text("document_type"),
  documentNumber: text("document_number"),
  email: text("email"),
  phone: text("phone"),
  jobTitle: text("job_title"),
  departmentId: text("department_id").references(() => erpDepartments.id, { onDelete: "set null" }),
  employmentStatus: text("employment_status", { enum: ["active", "on_leave", "suspended", "terminated"] }).notNull().default("active"),
  hireDate: text("hire_date").notNull(),
  terminationDate: text("termination_date"),
  compensationAmount: integer("compensation_amount"),
  compensationCurrency: text("compensation_currency").notNull().default("PEN"),
  bankName: text("bank_name"),
  bankAccountLast4: text("bank_account_last4"),
  notes: text("notes"),
  ...timestamps(),
}, (t) => [
  uniqueIndex("erp_employees_workspace_code_idx").on(t.workspaceId, t.employeeCode),
  index("erp_employees_workspace_status_idx").on(t.workspaceId, t.employmentStatus),
  index("erp_employees_department_idx").on(t.departmentId),
  uniqueIndex("erp_employees_workspace_document_idx").on(t.workspaceId, t.documentType, t.documentNumber),
]);

export const erpContracts = sqliteTable("erp_contracts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  employeeId: text("employee_id").notNull().references(() => erpEmployees.id, { onDelete: "cascade" }),
  contractType: text("contract_type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  status: text("status", { enum: ["draft", "active", "expired", "terminated"] }).notNull().default("draft"),
  documentUrl: text("document_url"),
  ...timestamps(),
}, (t) => [index("erp_contracts_employee_idx").on(t.employeeId), index("erp_contracts_workspace_status_idx").on(t.workspaceId, t.status)]);

export const erpAttendance = sqliteTable("erp_attendance", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  employeeId: text("employee_id").notNull().references(() => erpEmployees.id, { onDelete: "cascade" }),
  workDate: text("work_date").notNull(),
  checkInAt: integer("check_in_at", { mode: "timestamp" }),
  checkOutAt: integer("check_out_at", { mode: "timestamp" }),
  status: text("status", { enum: ["present", "late", "absent", "excused", "remote"] }).notNull().default("present"),
  minutesLate: integer("minutes_late").notNull().default(0),
  notes: text("notes"),
  ...timestamps(),
}, (t) => [
  uniqueIndex("erp_attendance_employee_day_idx").on(t.employeeId, t.workDate),
  index("erp_attendance_workspace_day_idx").on(t.workspaceId, t.workDate),
]);

export const erpLeaveRequests = sqliteTable("erp_leave_requests", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  employeeId: text("employee_id").notNull().references(() => erpEmployees.id, { onDelete: "cascade" }),
  leaveType: text("leave_type").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  daysRequested: real("days_requested").notNull(),
  reason: text("reason"),
  status: text("status", { enum: ["pending", "approved", "rejected", "cancelled"] }).notNull().default("pending"),
  reviewedBy: text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: integer("reviewed_at", { mode: "timestamp" }),
  ...timestamps(),
}, (t) => [index("erp_leave_workspace_status_idx").on(t.workspaceId, t.status), index("erp_leave_employee_idx").on(t.employeeId)]);

export const erpPayrollPeriods = sqliteTable("erp_payroll_periods", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  period: text("period").notNull(),
  status: text("status", { enum: ["draft", "calculated", "approved", "paid", "closed"] }).notNull().default("draft"),
  currency: text("currency").notNull().default("PEN"),
  totalGross: integer("total_gross").notNull().default(0),
  totalDeductions: integer("total_deductions").notNull().default(0),
  totalNet: integer("total_net").notNull().default(0),
  approvedBy: text("approved_by").references(() => users.id, { onDelete: "set null" }),
  paidAt: integer("paid_at", { mode: "timestamp" }),
  ...timestamps(),
}, (t) => [uniqueIndex("erp_payroll_workspace_period_idx").on(t.workspaceId, t.period)]);

export const erpPayrollItems = sqliteTable("erp_payroll_items", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  periodId: text("period_id").notNull().references(() => erpPayrollPeriods.id, { onDelete: "cascade" }),
  employeeId: text("employee_id").notNull().references(() => erpEmployees.id, { onDelete: "restrict" }),
  concept: text("concept").notNull(),
  conceptType: text("concept_type", { enum: ["earning", "deduction", "employer_cost"] }).notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("PEN"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (t) => [index("erp_payroll_items_period_idx").on(t.periodId), index("erp_payroll_items_employee_idx").on(t.employeeId)]);

export const erpChartOfAccounts = sqliteTable("erp_chart_of_accounts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  name: text("name").notNull(),
  accountType: text("account_type", { enum: ["asset", "liability", "equity", "income", "expense", "cost"] }).notNull(),
  parentId: text("parent_id"),
  isPosting: integer("is_posting", { mode: "boolean" }).notNull().default(true),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  ...timestamps(),
}, (t) => [uniqueIndex("erp_coa_workspace_code_idx").on(t.workspaceId, t.code), index("erp_coa_workspace_type_idx").on(t.workspaceId, t.accountType)]);

export const erpAccountingEntries = sqliteTable("erp_accounting_entries", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  entryNumber: text("entry_number").notNull(),
  entryDate: text("entry_date").notNull(),
  description: text("description").notNull(),
  sourceModule: text("source_module", { enum: ["manual", "payroll", "receivable", "payable", "treasury"] }).notNull().default("manual"),
  sourceId: text("source_id"),
  status: text("status", { enum: ["draft", "posted", "void"] }).notNull().default("draft"),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  postedAt: integer("posted_at", { mode: "timestamp" }),
  ...timestamps(),
}, (t) => [uniqueIndex("erp_entries_workspace_number_idx").on(t.workspaceId, t.entryNumber), index("erp_entries_workspace_date_idx").on(t.workspaceId, t.entryDate)]);

export const erpAccountingLines = sqliteTable("erp_accounting_lines", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  entryId: text("entry_id").notNull().references(() => erpAccountingEntries.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull().references(() => erpChartOfAccounts.id, { onDelete: "restrict" }),
  description: text("description"),
  debit: integer("debit").notNull().default(0),
  credit: integer("credit").notNull().default(0),
  currency: text("currency").notNull().default("PEN"),
}, (t) => [index("erp_accounting_lines_entry_idx").on(t.entryId), index("erp_accounting_lines_account_idx").on(t.accountId)]);

export const erpFinancialAccounts = sqliteTable("erp_financial_accounts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  institution: text("institution"),
  accountType: text("account_type", { enum: ["cash", "checking", "savings", "credit_card", "other"] }).notNull().default("checking"),
  currency: text("currency").notNull().default("PEN"),
  openingBalance: integer("opening_balance").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  ...timestamps(),
}, (t) => [index("erp_financial_accounts_workspace_idx").on(t.workspaceId)]);

export const erpCashTransactions = sqliteTable("erp_cash_transactions", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  financialAccountId: text("financial_account_id").notNull().references(() => erpFinancialAccounts.id, { onDelete: "restrict" }),
  transactionDate: text("transaction_date").notNull(),
  direction: text("direction", { enum: ["inflow", "outflow", "transfer"] }).notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("PEN"),
  reference: text("reference"),
  status: text("status", { enum: ["planned", "pending", "cleared", "void"] }).notNull().default("pending"),
  accountingEntryId: text("accounting_entry_id").references(() => erpAccountingEntries.id, { onDelete: "set null" }),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
}, (t) => [index("erp_cash_workspace_date_idx").on(t.workspaceId, t.transactionDate), index("erp_cash_account_idx").on(t.financialAccountId)]);

export const erpBudgets = sqliteTable("erp_budgets", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  fiscalYear: integer("fiscal_year").notNull(),
  period: text("period").notNull().default("annual"),
  departmentId: text("department_id").references(() => erpDepartments.id, { onDelete: "set null" }),
  accountId: text("account_id").references(() => erpChartOfAccounts.id, { onDelete: "set null" }),
  plannedAmount: integer("planned_amount").notNull(),
  currency: text("currency").notNull().default("PEN"),
  status: text("status", { enum: ["draft", "submitted", "approved", "closed"] }).notNull().default("draft"),
  approvedBy: text("approved_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
}, (t) => [index("erp_budgets_workspace_year_idx").on(t.workspaceId, t.fiscalYear)]);

export const erpAuditLogs = sqliteTable("erp_audit_logs", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  module: text("module").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
}, (t) => [index("erp_audit_workspace_created_idx").on(t.workspaceId, t.createdAt)]);
