CREATE TABLE "conversation_turns" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conversation_turns_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"conversation_id" integer NOT NULL,
	"turn_no" integer NOT NULL,
	"user_text" text NOT NULL,
	"reply_kind" text,
	"reply_text" text,
	"reply_lines" jsonb,
	"applied_lines" jsonb,
	"applied_at" timestamp with time zone,
	"idempotency_key" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "conversation_turns_turn_no_unique" UNIQUE("conversation_id","turn_no"),
	CONSTRAINT "conversation_turns_idempotency_key_unique" UNIQUE("conversation_id","idempotency_key"),
	CONSTRAINT "conversation_turns_turn_no_check" CHECK ("conversation_turns"."turn_no" between 1 and 10),
	CONSTRAINT "conversation_turns_status_check" CHECK ("conversation_turns"."status" in ('pending', 'done')),
	CONSTRAINT "conversation_turns_reply_kind_check" CHECK ("conversation_turns"."reply_kind" in ('clarification', 'proposal', 'answer', 'recipe_draft')),
	CONSTRAINT "conversation_turns_done_check" CHECK (("conversation_turns"."status" = 'done') = ("conversation_turns"."reply_kind" is not null and "conversation_turns"."completed_at" is not null)),
	CONSTRAINT "conversation_turns_applied_check" CHECK (("conversation_turns"."applied_lines" is null) = ("conversation_turns"."applied_at" is null))
);
--> statement-breakpoint
ALTER TABLE "conversation_turns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conversations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone NOT NULL,
	"turn_count" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "conversations_state_check" CHECK ("conversations"."state" in ('open', 'applied', 'abandoned', 'turn_limit', 'superseded')),
	CONSTRAINT "conversations_turn_count_check" CHECK ("conversations"."turn_count" between 0 and 10),
	CONSTRAINT "conversations_ended_check" CHECK (("conversations"."state" = 'open') = ("conversations"."ended_at" is null))
);
--> statement-breakpoint
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "personal_data_erasures" (
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"conversation_id" integer,
	"erased_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_data_erasures_unique" UNIQUE NULLS NOT DISTINCT("user_id","kind","conversation_id","erased_at"),
	CONSTRAINT "personal_data_erasures_kind_check" CHECK ("personal_data_erasures"."kind" in ('body_info', 'conversation', 'all_conversations')),
	CONSTRAINT "personal_data_erasures_conversation_check" CHECK (("personal_data_erasures"."kind" = 'conversation') = ("personal_data_erasures"."conversation_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "personal_data_erasures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD CONSTRAINT "conversation_turns_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversations_user_id_last_activity_idx" ON "conversations" USING btree ("user_id","last_activity_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "conversations_last_activity_idx" ON "conversations" USING btree ("last_activity_at");--> statement-breakpoint
CREATE INDEX "personal_data_erasures_user_id_idx" ON "personal_data_erasures" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "personal_data_erasures_erased_at_idx" ON "personal_data_erasures" USING btree ("erased_at");