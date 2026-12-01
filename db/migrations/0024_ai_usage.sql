-- B3-14 AI 호출 기록 (docs/v3-auth-design.md 2장). 새 표를 더한다. 기존 표와 데이터는 바꾸지 않는다.
CREATE TABLE "ai_usage" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_usage_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"called_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"approx_usd" numeric(12, 6) NOT NULL,
	CONSTRAINT "ai_usage_kind_check" CHECK ("ai_usage"."kind" in ('assistant', 'recipe_draft', 'sunday_judge'))
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_user_id_called_at_idx" ON "ai_usage" USING btree ("user_id","called_at");--> statement-breakpoint
CREATE INDEX "ai_usage_called_at_idx" ON "ai_usage" USING btree ("called_at");