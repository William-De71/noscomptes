ALTER TABLE `accounts` ADD `bank_ref` text;--> statement-breakpoint
ALTER TABLE `imports` ADD `linked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `imports` ADD `balance_before` integer;--> statement-breakpoint
ALTER TABLE `imports` ADD `initial_date_before` text;