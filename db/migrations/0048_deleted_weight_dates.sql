CREATE TABLE "deleted_weight_dates" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deleted_weight_dates_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
ALTER TABLE "deleted_weight_dates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deleted_weight_dates" ADD CONSTRAINT "deleted_weight_dates_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;