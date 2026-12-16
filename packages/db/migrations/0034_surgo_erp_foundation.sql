-- SURGO ERP foundation: tenant-scoped HR, accounting and finance entities.
-- Monetary values are stored as integer minor units (céntimos) to avoid floating-point rounding.
PRAGMA foreign_keys=ON;

CREATE TABLE erp_departments (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 name TEXT NOT NULL, code TEXT, parent_id TEXT, manager_employee_id TEXT,
 is_active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_departments_workspace_idx ON erp_departments(workspace_id);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_departments_workspace_code_idx ON erp_departments(workspace_id,code);

CREATE TABLE erp_employees (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 employee_code TEXT NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL, document_type TEXT, document_number TEXT,
 email TEXT, phone TEXT, job_title TEXT, department_id TEXT REFERENCES erp_departments(id) ON DELETE SET NULL,
 employment_status TEXT NOT NULL DEFAULT 'active' CHECK(employment_status IN ('active','on_leave','suspended','terminated')),
 hire_date TEXT NOT NULL, termination_date TEXT, compensation_amount INTEGER, compensation_currency TEXT NOT NULL DEFAULT 'PEN',
 bank_name TEXT, bank_account_last4 TEXT, notes TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_employees_workspace_code_idx ON erp_employees(workspace_id,employee_code);
--> statement-breakpoint
CREATE INDEX erp_employees_workspace_status_idx ON erp_employees(workspace_id,employment_status);
--> statement-breakpoint
CREATE INDEX erp_employees_department_idx ON erp_employees(department_id);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_employees_workspace_document_idx ON erp_employees(workspace_id,document_type,document_number);

CREATE TABLE erp_contracts (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES erp_employees(id) ON DELETE CASCADE, contract_type TEXT NOT NULL,
 start_date TEXT NOT NULL, end_date TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','expired','terminated')),
 document_url TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_contracts_employee_idx ON erp_contracts(employee_id);
--> statement-breakpoint
CREATE INDEX erp_contracts_workspace_status_idx ON erp_contracts(workspace_id,status);

CREATE TABLE erp_attendance (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES erp_employees(id) ON DELETE CASCADE, work_date TEXT NOT NULL,
 check_in_at INTEGER, check_out_at INTEGER, status TEXT NOT NULL DEFAULT 'present' CHECK(status IN ('present','late','absent','excused','remote')),
 minutes_late INTEGER NOT NULL DEFAULT 0, notes TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_attendance_employee_day_idx ON erp_attendance(employee_id,work_date);
--> statement-breakpoint
CREATE INDEX erp_attendance_workspace_day_idx ON erp_attendance(workspace_id,work_date);

CREATE TABLE erp_leave_requests (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES erp_employees(id) ON DELETE CASCADE, leave_type TEXT NOT NULL,
 start_date TEXT NOT NULL, end_date TEXT NOT NULL, days_requested REAL NOT NULL, reason TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
 reviewed_by TEXT REFERENCES user(id) ON DELETE SET NULL, reviewed_at INTEGER,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_leave_workspace_status_idx ON erp_leave_requests(workspace_id,status);
--> statement-breakpoint
CREATE INDEX erp_leave_employee_idx ON erp_leave_requests(employee_id);

CREATE TABLE erp_payroll_periods (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 period TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','calculated','approved','paid','closed')),
 currency TEXT NOT NULL DEFAULT 'PEN', total_gross INTEGER NOT NULL DEFAULT 0, total_deductions INTEGER NOT NULL DEFAULT 0,
 total_net INTEGER NOT NULL DEFAULT 0, approved_by TEXT REFERENCES user(id) ON DELETE SET NULL, paid_at INTEGER,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_payroll_workspace_period_idx ON erp_payroll_periods(workspace_id,period);

CREATE TABLE erp_payroll_items (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 period_id TEXT NOT NULL REFERENCES erp_payroll_periods(id) ON DELETE CASCADE,
 employee_id TEXT NOT NULL REFERENCES erp_employees(id) ON DELETE RESTRICT, concept TEXT NOT NULL,
 concept_type TEXT NOT NULL CHECK(concept_type IN ('earning','deduction','employer_cost')), amount INTEGER NOT NULL,
 currency TEXT NOT NULL DEFAULT 'PEN', created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_payroll_items_period_idx ON erp_payroll_items(period_id);
--> statement-breakpoint
CREATE INDEX erp_payroll_items_employee_idx ON erp_payroll_items(employee_id);

CREATE TABLE erp_chart_of_accounts (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 code TEXT NOT NULL, name TEXT NOT NULL, account_type TEXT NOT NULL CHECK(account_type IN ('asset','liability','equity','income','expense','cost')),
 parent_id TEXT, is_posting INTEGER NOT NULL DEFAULT 1, is_active INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_coa_workspace_code_idx ON erp_chart_of_accounts(workspace_id,code);
--> statement-breakpoint
CREATE INDEX erp_coa_workspace_type_idx ON erp_chart_of_accounts(workspace_id,account_type);

CREATE TABLE erp_accounting_entries (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 entry_number TEXT NOT NULL, entry_date TEXT NOT NULL, description TEXT NOT NULL,
 source_module TEXT NOT NULL DEFAULT 'manual' CHECK(source_module IN ('manual','payroll','receivable','payable','treasury')),
 source_id TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','void')),
 created_by TEXT REFERENCES user(id) ON DELETE SET NULL, posted_at INTEGER,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE UNIQUE INDEX erp_entries_workspace_number_idx ON erp_accounting_entries(workspace_id,entry_number);
--> statement-breakpoint
CREATE INDEX erp_entries_workspace_date_idx ON erp_accounting_entries(workspace_id,entry_date);

CREATE TABLE erp_accounting_lines (
 id TEXT PRIMARY KEY NOT NULL, entry_id TEXT NOT NULL REFERENCES erp_accounting_entries(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES erp_chart_of_accounts(id) ON DELETE RESTRICT, description TEXT,
 debit INTEGER NOT NULL DEFAULT 0, credit INTEGER NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'PEN'
);
--> statement-breakpoint
CREATE INDEX erp_accounting_lines_entry_idx ON erp_accounting_lines(entry_id);
--> statement-breakpoint
CREATE INDEX erp_accounting_lines_account_idx ON erp_accounting_lines(account_id);

CREATE TABLE erp_financial_accounts (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 name TEXT NOT NULL, institution TEXT, account_type TEXT NOT NULL DEFAULT 'checking' CHECK(account_type IN ('cash','checking','savings','credit_card','other')),
 currency TEXT NOT NULL DEFAULT 'PEN', opening_balance INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_financial_accounts_workspace_idx ON erp_financial_accounts(workspace_id);

CREATE TABLE erp_cash_transactions (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 financial_account_id TEXT NOT NULL REFERENCES erp_financial_accounts(id) ON DELETE RESTRICT, transaction_date TEXT NOT NULL,
 direction TEXT NOT NULL CHECK(direction IN ('inflow','outflow','transfer')), category TEXT NOT NULL, description TEXT NOT NULL,
 amount INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'PEN', reference TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('planned','pending','cleared','void')),
 accounting_entry_id TEXT REFERENCES erp_accounting_entries(id) ON DELETE SET NULL,
 created_by TEXT REFERENCES user(id) ON DELETE SET NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_cash_workspace_date_idx ON erp_cash_transactions(workspace_id,transaction_date);
--> statement-breakpoint
CREATE INDEX erp_cash_account_idx ON erp_cash_transactions(financial_account_id);

CREATE TABLE erp_budgets (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 name TEXT NOT NULL, fiscal_year INTEGER NOT NULL, period TEXT NOT NULL DEFAULT 'annual',
 department_id TEXT REFERENCES erp_departments(id) ON DELETE SET NULL, account_id TEXT REFERENCES erp_chart_of_accounts(id) ON DELETE SET NULL,
 planned_amount INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'PEN',
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','approved','closed')),
 approved_by TEXT REFERENCES user(id) ON DELETE SET NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_budgets_workspace_year_idx ON erp_budgets(workspace_id,fiscal_year);

CREATE TABLE erp_audit_logs (
 id TEXT PRIMARY KEY NOT NULL, workspace_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 actor_user_id TEXT REFERENCES user(id) ON DELETE SET NULL, module TEXT NOT NULL, action TEXT NOT NULL,
 entity_type TEXT NOT NULL, entity_id TEXT, metadata TEXT, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX erp_audit_workspace_created_idx ON erp_audit_logs(workspace_id,created_at);
