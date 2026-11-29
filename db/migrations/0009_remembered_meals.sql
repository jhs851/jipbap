-- v2 4-B 기억해 둔 일정 (B2-31, v2 Q30 B). 표를 더한다. 데이터는 바꾸지 않는다.
CREATE TABLE "remembered_meals" (
	"date" date NOT NULL,
	"slot" text NOT NULL,
	"week_start" date NOT NULL,
	"kind" text NOT NULL,
	"unapplied_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "remembered_meals_pk" PRIMARY KEY("date","slot"),
	CONSTRAINT "remembered_meals_slot_check" CHECK ("remembered_meals"."slot" in ('lunch', 'dinner', 'snack')),
	CONSTRAINT "remembered_meals_kind_check" CHECK ("remembered_meals"."kind" in ('eat_out', 'skip')),
	CONSTRAINT "remembered_meals_unapplied_reason_check" CHECK ("remembered_meals"."unapplied_reason" in ('cheat_cell'))
);
--> statement-breakpoint
ALTER TABLE "remembered_meals" ENABLE ROW LEVEL SECURITY;