-- v2 A4 탄수화물·지방 (B2-10, v2 Q10·Q40).
-- 레시피에 carb_g·fat_g 칸을 더한다. 모르면 null("값 없음")이고 이미 있는 레시피는 모두 null이 된다. 시드 19개의 값은 B2-11(PO2-01 조사 뒤)에서 넣는다.
-- 설정에 하루 탄수·지방 기준 칸을 더한다. 이미 있는 설정 줄은 기본값 150 g / 50 g(SPEC 2장)이 된다.
-- 식단 생성·하루 판정은 이 칸들을 읽지 않는다 (보여 주기만, v2 Q10).
ALTER TABLE "recipes" ADD COLUMN "carb_g" integer;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "fat_g" integer;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "daily_carb_g" integer DEFAULT 150 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "daily_fat_g" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_carb_g_check" CHECK ("recipes"."carb_g" >= 0);--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_fat_g_check" CHECK ("recipes"."fat_g" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_daily_carb_g_check" CHECK ("settings"."daily_carb_g" > 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_daily_fat_g_check" CHECK ("settings"."daily_fat_g" > 0);