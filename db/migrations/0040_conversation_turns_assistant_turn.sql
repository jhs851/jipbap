ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_kind_check";--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD COLUMN "reply_recipe_draft" jsonb;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_kind_check" CHECK ("ai_usage"."kind" in ('assistant', 'recipe_draft', 'sunday_judge', 'disliked_check', 'assistant_turn'));