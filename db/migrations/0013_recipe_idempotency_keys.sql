-- 레시피 추가의 Idempotency-Key (api-v2 5.3). 표를 더한다. 데이터는 바꾸지 않는다.
CREATE TABLE "recipe_idempotency_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ADD CONSTRAINT "recipe_idempotency_keys_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;