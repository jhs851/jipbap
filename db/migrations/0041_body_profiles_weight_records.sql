CREATE TABLE "body_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"birth_year" integer NOT NULL,
	"sex" text,
	"height_cm" numeric(4, 1),
	"height_source" text,
	"activity" text NOT NULL,
	"strength_training" boolean NOT NULL,
	"goal_kind" text NOT NULL,
	"goal_amount_kg" numeric(3, 1),
	"goal_weeks" integer,
	"goal_set_on" date NOT NULL,
	"goal_target_weight_kg" numeric(4, 1),
	"goal_target_date" date,
	"bmr_kcal" integer,
	"bmr_measured_on" date,
	"bmr_weight_kg" numeric(4, 1),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "body_profiles_sex_check" CHECK ("body_profiles"."sex" in ('male', 'female')),
	CONSTRAINT "body_profiles_height_source_check" CHECK ("body_profiles"."height_source" in ('manual', 'health')),
	CONSTRAINT "body_profiles_activity_check" CHECK ("body_profiles"."activity" in ('sedentary', 'active', 'very_active')),
	CONSTRAINT "body_profiles_goal_kind_check" CHECK ("body_profiles"."goal_kind" in ('maintain', 'lose', 'gain')),
	CONSTRAINT "body_profiles_height_source_pair_check" CHECK (("body_profiles"."height_cm" is null) = ("body_profiles"."height_source" is null)),
	CONSTRAINT "body_profiles_bmr_check" CHECK (("body_profiles"."bmr_kcal" is null) = ("body_profiles"."bmr_measured_on" is null) and ("body_profiles"."bmr_kcal" is null) = ("body_profiles"."bmr_weight_kg" is null)),
	CONSTRAINT "body_profiles_bmr_or_formula_check" CHECK ("body_profiles"."bmr_kcal" is not null or ("body_profiles"."sex" is not null and "body_profiles"."height_cm" is not null)),
	CONSTRAINT "body_profiles_goal_check" CHECK (("body_profiles"."goal_kind" = 'maintain') = ("body_profiles"."goal_amount_kg" is null)
        and ("body_profiles"."goal_kind" = 'maintain') = ("body_profiles"."goal_weeks" is null)
        and ("body_profiles"."goal_kind" = 'maintain') = ("body_profiles"."goal_target_weight_kg" is null)
        and ("body_profiles"."goal_kind" = 'maintain') = ("body_profiles"."goal_target_date" is null))
);
--> statement-breakpoint
ALTER TABLE "body_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "weight_records" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"weight_kg" numeric(4, 1),
	"skeletal_muscle_kg" numeric(4, 1),
	"body_fat_pct" numeric(3, 1),
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weight_records_pk" PRIMARY KEY("user_id","date"),
	CONSTRAINT "weight_records_source_check" CHECK ("weight_records"."source" in ('manual', 'health')),
	CONSTRAINT "weight_records_values_check" CHECK (("weight_records"."source" = 'manual' and "weight_records"."weight_kg" is not null)
        or ("weight_records"."source" = 'health' and ("weight_records"."weight_kg" is not null or "weight_records"."body_fat_pct" is not null)))
);
--> statement-breakpoint
ALTER TABLE "weight_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_kind_check";--> statement-breakpoint
ALTER TABLE "body_profiles" ADD CONSTRAINT "body_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weight_records" ADD CONSTRAINT "weight_records_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_kind_check" CHECK ("consent_records"."kind" in ('ai', 'body_storage', 'body_ai'));