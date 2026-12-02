ALTER TABLE "ingredients" DROP CONSTRAINT "ingredients_unitless_is_staple_check";--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "is_fixed_staple" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_fixed_staple_check" CHECK (not "ingredients"."is_fixed_staple" or ("ingredients"."unit" is null and "ingredients"."is_staple"));