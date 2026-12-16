CREATE TABLE `erp_crm_accounts` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `organization`(`id`) ON DELETE CASCADE,
  `name` text NOT NULL,
  `tax_id` text,
  `industry` text,
  `website` text,
  `phone` text,
  `email` text,
  `address` text,
  `status` text DEFAULT 'prospect' NOT NULL,
  `owner_id` text REFERENCES `user`(`id`) ON DELETE SET NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `erp_crm_accounts_workspace_idx` ON `erp_crm_accounts` (`workspace_id`, `status`);
--> statement-breakpoint
CREATE INDEX `erp_crm_accounts_owner_idx` ON `erp_crm_accounts` (`workspace_id`, `owner_id`);
--> statement-breakpoint
CREATE TABLE `erp_crm_contacts` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `organization`(`id`) ON DELETE CASCADE,
  `account_id` text REFERENCES `erp_crm_accounts`(`id`) ON DELETE SET NULL,
  `first_name` text NOT NULL,
  `last_name` text,
  `job_title` text,
  `email` text,
  `phone` text,
  `is_primary` integer DEFAULT 0 NOT NULL,
  `owner_id` text REFERENCES `user`(`id`) ON DELETE SET NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `erp_crm_contacts_workspace_idx` ON `erp_crm_contacts` (`workspace_id`);
--> statement-breakpoint
CREATE INDEX `erp_crm_contacts_account_idx` ON `erp_crm_contacts` (`workspace_id`, `account_id`);
--> statement-breakpoint
CREATE INDEX `erp_crm_contacts_owner_idx` ON `erp_crm_contacts` (`workspace_id`, `owner_id`);
--> statement-breakpoint
CREATE TABLE `erp_crm_opportunities` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `organization`(`id`) ON DELETE CASCADE,
  `account_id` text REFERENCES `erp_crm_accounts`(`id`) ON DELETE SET NULL,
  `contact_id` text REFERENCES `erp_crm_contacts`(`id`) ON DELETE SET NULL,
  `title` text NOT NULL,
  `stage` text DEFAULT 'new' NOT NULL,
  `amount_minor` integer DEFAULT 0 NOT NULL,
  `currency` text DEFAULT 'PEN' NOT NULL,
  `probability` integer DEFAULT 0 NOT NULL,
  `expected_close_date` text,
  `source` text,
  `owner_id` text REFERENCES `user`(`id`) ON DELETE SET NULL,
  `notes` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `erp_crm_opportunities_workspace_stage_idx` ON `erp_crm_opportunities` (`workspace_id`, `stage`);
--> statement-breakpoint
CREATE INDEX `erp_crm_opportunities_owner_idx` ON `erp_crm_opportunities` (`workspace_id`, `owner_id`);
--> statement-breakpoint
CREATE INDEX `erp_crm_opportunities_account_idx` ON `erp_crm_opportunities` (`workspace_id`, `account_id`);
--> statement-breakpoint
CREATE TABLE `erp_crm_activities` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `organization`(`id`) ON DELETE CASCADE,
  `account_id` text REFERENCES `erp_crm_accounts`(`id`) ON DELETE CASCADE,
  `contact_id` text REFERENCES `erp_crm_contacts`(`id`) ON DELETE CASCADE,
  `opportunity_id` text REFERENCES `erp_crm_opportunities`(`id`) ON DELETE CASCADE,
  `activity_type` text NOT NULL,
  `subject` text NOT NULL,
  `details` text,
  `due_at` integer,
  `completed_at` integer,
  `owner_id` text REFERENCES `user`(`id`) ON DELETE SET NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `erp_crm_activities_workspace_due_idx` ON `erp_crm_activities` (`workspace_id`, `due_at`);
--> statement-breakpoint
CREATE INDEX `erp_crm_activities_opportunity_idx` ON `erp_crm_activities` (`opportunity_id`);
--> statement-breakpoint
CREATE INDEX `erp_crm_activities_owner_idx` ON `erp_crm_activities` (`workspace_id`, `owner_id`);
