-- B3-11: 표 셋의 키에 주인을 넣는다 (docs/v3-auth-design.md 2장). B(0019)가 빈칸을 채운 뒤라 있던 줄은 그대로 남는다.
-- - settings: id = 1 한 줄 → 사람마다 한 줄 (user_id가 기본 키). id 칸과 settings_single_row_check를 지운다.
-- - remembered_meals: 기본 키 (date, slot) → (user_id, date, slot)
-- - recipe_idempotency_keys: 기본 키 key → (user_id, key) (B3-10에서 미룬 것)
-- 빈 user_id가 하나라도 있으면(B가 덜 됨) 이유를 남기고 실패한다. 자동화는 대기 중 마이그레이션 전부를 한 트랜잭션으로 적용하므로 아무것도 바뀌지 않는다.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM settings WHERE user_id IS NULL)
     OR EXISTS (SELECT 1 FROM remembered_meals WHERE user_id IS NULL)
     OR EXISTS (SELECT 1 FROM recipe_idempotency_keys WHERE user_id IS NULL) THEN
    RAISE EXCEPTION '[마이그레이션 0021] 주인이 빈 줄이 있습니다(설정·기억해 둔 일정·중복 방지 키). 마이그레이션 B가 먼저 돌아야 합니다. 아무것도 바꾸지 않았습니다';
  END IF;
END
$$;--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_single_row_check";--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_pkey";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_pkey" PRIMARY KEY("user_id");--> statement-breakpoint
ALTER TABLE "remembered_meals" DROP CONSTRAINT "remembered_meals_pk";--> statement-breakpoint
ALTER TABLE "remembered_meals" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "remembered_meals" ADD CONSTRAINT "remembered_meals_pk" PRIMARY KEY("user_id","date","slot");--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" DROP CONSTRAINT "recipe_idempotency_keys_pkey";--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_idempotency_keys" ADD CONSTRAINT "recipe_idempotency_keys_pk" PRIMARY KEY("user_id","key");
