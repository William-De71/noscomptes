PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_recurring` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'depense' NOT NULL,
	`category_id` integer,
	`account_id` integer NOT NULL,
	`to_account_id` integer,
	`amount` integer NOT NULL,
	`day_of_month` integer NOT NULL,
	`frequency` text DEFAULT 'mensuel' NOT NULL,
	`start_month` text NOT NULL,
	`end_month` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_recurring`("id", "name", "kind", "category_id", "account_id", "to_account_id", "amount", "day_of_month", "frequency", "start_month", "end_month", "active", "created_at") SELECT "id", "name", 'depense', "category_id", "account_id", NULL, "amount", "day_of_month", "frequency", "start_month", "end_month", "active", "created_at" FROM `recurring`;--> statement-breakpoint
DROP TABLE `recurring`;--> statement-breakpoint
ALTER TABLE `__new_recurring` RENAME TO `recurring`;--> statement-breakpoint
PRAGMA foreign_keys=ON;