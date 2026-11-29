CREATE TABLE `links` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`icon` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `notes` ADD `x` real;--> statement-breakpoint
ALTER TABLE `notes` ADD `y` real;--> statement-breakpoint
ALTER TABLE `notes` ADD `background` text;--> statement-breakpoint
ALTER TABLE `notes` ADD `pattern` text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `shape` text DEFAULT 'rounded' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `rotation` integer DEFAULT 0 NOT NULL;