ALTER TABLE "plan_items" ADD COLUMN "leftover_of_date" date;--> statement-breakpoint
ALTER TABLE "plan_items" ADD COLUMN "leftover_of_slot" text;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_leftover_of_check" CHECK (("plan_items"."leftover_of_date" is null) = ("plan_items"."leftover_of_slot" is null) and ("plan_items"."leftover_of_date" is null or "plan_items"."kind" = 'recipe'));--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_leftover_of_slot_check" CHECK ("plan_items"."leftover_of_slot" in ('lunch', 'dinner'));