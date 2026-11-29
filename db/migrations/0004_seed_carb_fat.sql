-- v2 A4 시드 탄수·지방 추정치 (B2-11 1번, 2026-11-29 심바 결정).
-- 1번 문: 레시피에 "추정치인가" 칸(carb_fat_estimated)을 더한다. 이미 있는 레시피는 false(추정 아님)가 된다.
-- 2번 문부터(데이터): 이미 시드가 들어간 DB의 시드 19개에 PO2-01 조사값(docs/v2-plan.md 7.5.1, 반올림한 정수 g)을 넣고 추정으로 표시한다.
--   값은 db/seed/recipe-carb-fat.ts와 같다 (db/seed-carb-fat-migration.test.ts가 본다).
--   끼니와 이름이 시드와 같고 탄수·지방이 둘 다 비어 있는 줄만 바꾼다. 심바가 직접 추가한 레시피, 이름을 고친 시드 레시피,
--   앱에서 값을 넣은 레시피는 건드리지 않는다. 다시 실행해도 결과가 같다.
--   시드를 넣기 전의 빈 DB에서는 바뀌는 줄이 없고, 그 뒤에 넣는 시드가 같은 값으로 들어간다.
ALTER TABLE "recipes" ADD COLUMN "carb_fat_estimated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 49, "fat_g" = 41, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '소고기 등심 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 39, "fat_g" = 33, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '소고기 안심 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 49, "fat_g" = 23, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '제육볶음 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 57, "fat_g" = 9, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '오징어볶음 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 66, "fat_g" = 44, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '차돌박이 숙주볶음 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 55, "fat_g" = 32, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '두부 김치찌개 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 49, "fat_g" = 26, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '돼지 목살 구이 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 42, "fat_g" = 9, "carb_fat_estimated" = true WHERE "slot" = 'lunch' AND "name" = '새우 볶음 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 42, "fat_g" = 37, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '연어 구이 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 42, "fat_g" = 14, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '새우 + 두부 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 42, "fat_g" = 14, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '대구 구이 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 52, "fat_g" = 33, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '돼지 목살 구이 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 42, "fat_g" = 18, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '닭가슴살 스테이크 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 66, "fat_g" = 44, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '차돌박이 숙주볶음 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 50, "fat_g" = 46, "carb_fat_estimated" = true WHERE "slot" = 'dinner' AND "name" = '소고기 등심 + 밥' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 31, "fat_g" = 1, "carb_fat_estimated" = true WHERE "slot" = 'snack' AND "name" = '셰이크 2스쿱 + 바나나' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 29, "fat_g" = 1, "carb_fat_estimated" = true WHERE "slot" = 'snack' AND "name" = '셰이크 2스쿱 + 사과' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 29, "fat_g" = 1, "carb_fat_estimated" = true WHERE "slot" = 'snack' AND "name" = '셰이크 1스쿱 + 바나나' AND "carb_g" IS NULL AND "fat_g" IS NULL;--> statement-breakpoint
UPDATE "recipes" SET "carb_g" = 2, "fat_g" = 5, "carb_fat_estimated" = true WHERE "slot" = 'snack' AND "name" = '셰이크 1스쿱 + 삶은 계란' AND "carb_g" IS NULL AND "fat_g" IS NULL;
