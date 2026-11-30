-- B-5 레시피의 만드는 법(조리 순서·메모). 칸을 더한다. 기존 레시피는 없음(null). 2,000자 이하(domain/recipe-input.ts RECIPE_STEPS_MAX_LENGTH).
ALTER TABLE "recipes" ADD COLUMN "steps" text;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_steps_length_check" CHECK (char_length("recipes"."steps") between 1 and 2000);