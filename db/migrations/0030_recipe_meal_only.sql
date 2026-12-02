ALTER TABLE "recipes" DROP CONSTRAINT "recipes_slot_check";--> statement-breakpoint
ALTER TABLE "recipes" DROP CONSTRAINT "recipes_main_protein_by_slot_check";--> statement-breakpoint
ALTER TABLE "recipes" ALTER COLUMN "slot" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ALTER COLUMN "meal" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_meal_check" CHECK ("recipes"."meal" in ('lunch', 'dinner', 'lunch_dinner', 'snack'));--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_main_protein_by_meal_check" CHECK (("recipes"."meal" = 'snack') = ("recipes"."main_protein" is null));