CREATE TABLE `cycle_cache` (
	`owner_uid` text NOT NULL,
	`key` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`owner_uid`, `key`)
);
