ALTER TABLE "players" ADD COLUMN IF NOT EXISTS "phone_number" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN IF NOT EXISTS "sms_opt_in" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "sms_reminders_enabled" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "sms_reminders_day_of_week" integer DEFAULT 3;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "sms_reminders_time" text DEFAULT '12:00';--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "sms_last_reminder_week" text;
