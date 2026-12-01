-- B3-06 마이그레이션 A의 끝: 사용자별 데이터 표 여섯에 "누구의 것" 칸 user_id를 빈칸 허용으로 더한다. 있던 줄은 바뀌지 않는다(빈칸). B(B3-07)가 채우고 C(B3-08)가 not null로 바꾼다 (docs/v3-auth-design.md 2·4장).
ALTER TABLE "ingredients" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "remembered_meals" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ADD CONSTRAINT "recipe_idempotency_keys_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "remembered_meals" ADD CONSTRAINT "remembered_meals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD CONSTRAINT "weekly_plans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;