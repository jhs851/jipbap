-- v2 A3 먹은 뒤 평가 (B2-13, v2 Q12·Q37·Q38). 평가 표를 더한다. 데이터는 바꾸지 않는다.
CREATE TABLE "meal_ratings" (
	"plan_id" integer NOT NULL,
	"date" date NOT NULL,
	"slot" text NOT NULL,
	"recipe_id" integer NOT NULL,
	"rating" text NOT NULL,
	"rated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meal_ratings_pk" PRIMARY KEY("plan_id","date","slot"),
	CONSTRAINT "meal_ratings_slot_check" CHECK ("meal_ratings"."slot" in ('lunch', 'dinner')),
	CONSTRAINT "meal_ratings_rating_check" CHECK ("meal_ratings"."rating" in ('again', 'meh'))
);
--> statement-breakpoint
ALTER TABLE "meal_ratings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "meal_ratings" ADD CONSTRAINT "meal_ratings_plan_id_weekly_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."weekly_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_ratings" ADD CONSTRAINT "meal_ratings_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE restrict ON UPDATE no action;