CREATE TABLE "assistant_logs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "assistant_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"path" text NOT NULL,
	"entry" text NOT NULL,
	"conversation_id" integer,
	"turn_no" integer,
	"idempotency_key" text,
	"user_text" text NOT NULL,
	"context" jsonb NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"draft" jsonb,
	"reply" jsonb,
	"answer_check" jsonb,
	"failure" text,
	"failure_detail" text,
	"duration_ms" integer NOT NULL,
	"ai_calls" integer DEFAULT 0 NOT NULL,
	"ai_usage_ids" integer[] DEFAULT '{}' NOT NULL,
	"prompt_ref" jsonb NOT NULL,
	"apply_state" text,
	"apply_result" jsonb,
	"applied_at" timestamp with time zone,
	CONSTRAINT "assistant_logs_path_check" CHECK ("assistant_logs"."path" in ('sentence', 'conversation', 'recipe_draft')),
	CONSTRAINT "assistant_logs_entry_check" CHECK ("assistant_logs"."entry" in ('first', 'continue')),
	CONSTRAINT "assistant_logs_failure_check" CHECK ("assistant_logs"."failure" in ('ai_failed', 'too_many_steps', 'body_ai_consent_required', 'server_error')),
	CONSTRAINT "assistant_logs_apply_state_check" CHECK ("assistant_logs"."apply_state" in ('not_applied', 'applied', 'rejected', 'unknown')),
	CONSTRAINT "assistant_logs_conversation_check" CHECK (("assistant_logs"."conversation_id" is null) = ("assistant_logs"."turn_no" is null)),
	CONSTRAINT "assistant_logs_turn_no_check" CHECK ("assistant_logs"."turn_no" between 1 and 10),
	CONSTRAINT "assistant_logs_duration_check" CHECK ("assistant_logs"."duration_ms" >= 0)
);
--> statement-breakpoint
ALTER TABLE "assistant_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_kind_check";--> statement-breakpoint
ALTER TABLE "personal_data_erasures" DROP CONSTRAINT "personal_data_erasures_kind_check";--> statement-breakpoint
ALTER TABLE "assistant_logs" ADD CONSTRAINT "assistant_logs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_logs" ADD CONSTRAINT "assistant_logs_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_logs_user_id_created_at_idx" ON "assistant_logs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "assistant_logs_created_at_idx" ON "assistant_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "assistant_logs_conversation_id_idx" ON "assistant_logs" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "assistant_logs_user_id_idempotency_key_idx" ON "assistant_logs" USING btree ("user_id","idempotency_key");--> statement-breakpoint
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_kind_check" CHECK ("consent_records"."kind" in ('ai', 'body_storage', 'body_ai', 'auto_cart', 'assistant_log'));--> statement-breakpoint
ALTER TABLE "personal_data_erasures" ADD CONSTRAINT "personal_data_erasures_kind_check" CHECK ("personal_data_erasures"."kind" in ('body_info', 'conversation', 'all_conversations', 'assistant_logs'));