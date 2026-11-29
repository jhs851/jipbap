-- v2 1-D 재료 영양 칸과 출처 칸 (B2-26, decisions.md 158·164행). 칸과 검사만 더한다. 값은 0008(B2-28)이 넣는다.
ALTER TABLE "ingredients" ADD COLUMN "nutrition_kcal" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "nutrition_protein_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "nutrition_carb_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "nutrition_fat_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "nutrition_source" text;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_nutrition_all_or_none_check" CHECK (("ingredients"."nutrition_kcal" is null) = ("ingredients"."nutrition_protein_g" is null) and ("ingredients"."nutrition_kcal" is null) = ("ingredients"."nutrition_carb_g" is null) and ("ingredients"."nutrition_kcal" is null) = ("ingredients"."nutrition_fat_g" is null));--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_nutrition_unit_check" CHECK ("ingredients"."unit" is not null or "ingredients"."nutrition_kcal" is null);--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_nutrition_range_check" CHECK ("ingredients"."nutrition_kcal" is null or ("ingredients"."nutrition_kcal" between 0 and 10000 and "ingredients"."nutrition_protein_g" between 0 and 1000 and "ingredients"."nutrition_carb_g" between 0 and 1000 and "ingredients"."nutrition_fat_g" between 0 and 1000));--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_nutrition_source_length_check" CHECK (char_length("ingredients"."nutrition_source") <= 500);