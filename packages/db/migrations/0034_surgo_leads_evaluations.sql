CREATE TABLE `surgo_leads` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `workspaces`(`id`) ON DELETE CASCADE,
  `phone` text NOT NULL,
  `name` text,
  `source_operator` text NOT NULL,
  `district` text,
  `address` text,
  `monthly_spend` real,
  `status` text DEFAULT 'new_lead' NOT NULL,
  `source_file` text,
  `consent_source` text,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `surgo_leads_workspace_created_idx` ON `surgo_leads` (`workspace_id`, `created_at`);
--> statement-breakpoint
CREATE INDEX `surgo_leads_workspace_phone_idx` ON `surgo_leads` (`workspace_id`, `phone`);
--> statement-breakpoint
CREATE TABLE `surgo_evaluations` (
  `id` text PRIMARY KEY NOT NULL,
  `workspace_id` text NOT NULL REFERENCES `workspaces`(`id`) ON DELETE CASCADE,
  `lead_id` text NOT NULL REFERENCES `surgo_leads`(`id`) ON DELETE CASCADE,
  `operator` text NOT NULL,
  `address` text,
  `commercial_result` text DEFAULT 'pending' NOT NULL,
  `coverage_result` text DEFAULT 'pending' NOT NULL,
  `product_result` text DEFAULT 'pending' NOT NULL,
  `installation_result` text DEFAULT 'pending' NOT NULL,
  `reason` text,
  `evidence` text,
  `evaluated_by` text,
  `evaluated_at` integer,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL,
  `updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `surgo_evaluations_lead_idx` ON `surgo_evaluations` (`workspace_id`, `lead_id`);
--> statement-breakpoint
CREATE INDEX `surgo_evaluations_operator_idx` ON `surgo_evaluations` (`workspace_id`, `operator`, `commercial_result`);
