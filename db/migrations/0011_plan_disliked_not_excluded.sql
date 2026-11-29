-- v2 일요일 초안이 싫어하는 재료를 빼지 못한 이유 (B2-15 9·10번). 칸을 더한다. 기존 식단은 값 없음(null)이다.
ALTER TABLE "weekly_plans" ADD COLUMN "disliked_not_excluded" text;--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD CONSTRAINT "weekly_plans_disliked_not_excluded_check" CHECK ("weekly_plans"."disliked_not_excluded" in ('judge_failed', 'too_few_recipes'));