-- v2 D1 싫어하는 재료 문장 (B2-12, v2 Q21). 설정에 자유 문장 한 칸을 더한다.
-- 1~2번 문: 칸과 길이 검사(500자, domain/disliked-ingredients.ts와 같은 값)를 더한다. 이미 있는 설정 줄은 빈 문장이 된다.
-- 3번 문(데이터): 이미 시드가 들어간 DB의 설정 줄에 심바의 문장(SPEC 3장, db/seed/settings.ts의 SEED_DISLIKED_INGREDIENTS)을 넣는다.
--   빈 문장인 줄만 바꾼다. 시드를 넣기 전의 빈 DB에서는 바뀌는 줄이 없고, 그 뒤에 넣는 시드가 같은 문장으로 들어간다.
ALTER TABLE "settings" ADD COLUMN "disliked_ingredients" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_disliked_ingredients_length_check" CHECK (char_length("settings"."disliked_ingredients") <= 500);--> statement-breakpoint
UPDATE "settings" SET "disliked_ingredients" = '김치·양파·마늘·김을 제외한 대부분의 채소. 풀에 새 레시피를 추가할 때 이 조건을 지킨다. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외) 앱이 막지는 않고, 레시피 폼에 안내 문구만 둔다.' WHERE "disliked_ingredients" = '';
