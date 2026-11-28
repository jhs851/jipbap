CREATE TABLE "ingredients" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingredients_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"category" text NOT NULL,
	"unit" text,
	"is_staple" boolean DEFAULT false NOT NULL,
	"coupang_query" text NOT NULL,
	"pack_size" integer[],
	CONSTRAINT "ingredients_name_unique" UNIQUE("name"),
	CONSTRAINT "ingredients_category_check" CHECK ("ingredients"."category" in ('protein', 'carb', 'veg_seasoning')),
	CONSTRAINT "ingredients_unit_check" CHECK ("ingredients"."unit" in ('g', '개', '모', '봉', '스쿱', '쪽')),
	CONSTRAINT "ingredients_unitless_is_staple_check" CHECK ("ingredients"."unit" is not null or "ingredients"."is_staple"),
	CONSTRAINT "ingredients_pack_size_check" CHECK ("ingredients"."pack_size" is null or ("ingredients"."unit" is not null and cardinality("ingredients"."pack_size") > 0))
);
--> statement-breakpoint
ALTER TABLE "ingredients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_items" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "plan_items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"plan_id" integer NOT NULL,
	"date" date NOT NULL,
	"slot" text NOT NULL,
	"recipe_id" integer,
	"kind" text NOT NULL,
	CONSTRAINT "plan_items_plan_date_slot_unique" UNIQUE("plan_id","date","slot"),
	CONSTRAINT "plan_items_slot_check" CHECK ("plan_items"."slot" in ('lunch', 'dinner', 'snack')),
	CONSTRAINT "plan_items_kind_check" CHECK ("plan_items"."kind" in ('recipe', 'cheat', 'eat_out', 'skip')),
	CONSTRAINT "plan_items_recipe_by_kind_check" CHECK (("plan_items"."kind" = 'recipe') = ("plan_items"."recipe_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "plan_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"recipe_id" integer NOT NULL,
	"ingredient_id" integer NOT NULL,
	"amount" numeric(8, 2),
	CONSTRAINT "recipe_ingredients_pk" PRIMARY KEY("recipe_id","ingredient_id"),
	CONSTRAINT "recipe_ingredients_amount_check" CHECK ("recipe_ingredients"."amount" is null or "recipe_ingredients"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "recipes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"slot" text NOT NULL,
	"main_protein" text,
	"kcal" integer NOT NULL,
	"protein_g" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_slot_check" CHECK ("recipes"."slot" in ('lunch', 'dinner', 'snack')),
	CONSTRAINT "recipes_main_protein_check" CHECK ("recipes"."main_protein" in ('beef', 'pork', 'chicken', 'seafood', 'tofu')),
	CONSTRAINT "recipes_main_protein_by_slot_check" CHECK (("recipes"."slot" = 'snack') = ("recipes"."main_protein" is null)),
	CONSTRAINT "recipes_kcal_check" CHECK ("recipes"."kcal" > 0),
	CONSTRAINT "recipes_protein_g_check" CHECK ("recipes"."protein_g" >= 0)
);
--> statement-breakpoint
ALTER TABLE "recipes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"daily_kcal" integer NOT NULL,
	"daily_protein_g" integer NOT NULL,
	"cheat_weekday" text NOT NULL,
	"cheat_slot" text NOT NULL,
	CONSTRAINT "settings_single_row_check" CHECK ("settings"."id" = 1),
	CONSTRAINT "settings_daily_kcal_check" CHECK ("settings"."daily_kcal" > 0),
	CONSTRAINT "settings_daily_protein_g_check" CHECK ("settings"."daily_protein_g" > 0),
	CONSTRAINT "settings_cheat_weekday_check" CHECK ("settings"."cheat_weekday" in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')),
	CONSTRAINT "settings_cheat_slot_check" CHECK ("settings"."cheat_slot" in ('lunch', 'dinner'))
);
--> statement-breakpoint
ALTER TABLE "settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "shopping_checks" (
	"plan_id" integer NOT NULL,
	"ingredient_id" integer NOT NULL,
	"have_at_home" boolean NOT NULL,
	CONSTRAINT "shopping_checks_pk" PRIMARY KEY("plan_id","ingredient_id")
);
--> statement-breakpoint
ALTER TABLE "shopping_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "weekly_plans" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "weekly_plans_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"week_start" date NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_plans_week_start_unique" UNIQUE("week_start"),
	CONSTRAINT "weekly_plans_status_check" CHECK ("weekly_plans"."status" in ('draft', 'confirmed')),
	CONSTRAINT "weekly_plans_week_start_is_monday_check" CHECK (extract(isodow from "weekly_plans"."week_start") = 1)
);
--> statement-breakpoint
ALTER TABLE "weekly_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_plan_id_weekly_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."weekly_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_checks" ADD CONSTRAINT "shopping_checks_plan_id_weekly_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."weekly_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_checks" ADD CONSTRAINT "shopping_checks_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;