-- B3-08 마이그레이션 C: 빈 주인 금지와 계정별 고유 조건 (docs/v3-auth-design.md 2·4장). B(0019)와 같은 배포·같은 트랜잭션으로 나간다.
-- - ingredients·recipes·weekly_plans의 user_id를 not null로 (settings·remembered_meals·recipe_idempotency_keys는 0021에서 했다)
-- - 재료 이름 고유: name → (user_id, name). 다른 사람은 같은 이름을 따로 가진다
-- - weekly_plans의 (user_id, week_start)는 0020에서 했다. ai_unlock_failures 삭제는 AI 잠금을 걷어내는 B3-13과 함께 한다
-- 빈 주인이 하나라도 있으면(B가 덜 됨) 이유를 남기고 실패한다. 자동화는 대기 중 마이그레이션 전부를 한 트랜잭션으로 적용하므로 아무것도 바뀌지 않는다.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ingredients WHERE user_id IS NULL)
     OR EXISTS (SELECT 1 FROM recipes WHERE user_id IS NULL)
     OR EXISTS (SELECT 1 FROM weekly_plans WHERE user_id IS NULL) THEN
    RAISE EXCEPTION '[마이그레이션 C] 주인이 빈 줄이 있습니다(재료·레시피·식단). 마이그레이션 B가 먼저 돌아야 합니다. 아무것도 바꾸지 않았습니다';
  END IF;
END
$$;--> statement-breakpoint
ALTER TABLE "ingredients" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "weekly_plans" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "ingredients" DROP CONSTRAINT "ingredients_name_unique";--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_user_name_unique" UNIQUE("user_id","name");
