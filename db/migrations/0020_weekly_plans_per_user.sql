-- B3-09: "주 하나에 식단 하나"를 사용자마다로 바꾼다 (week_start → (user_id, week_start)). 원래 C(B3-08) 범위를 앞당겼다(리더십). 있던 줄은 바뀌지 않는다.
-- 지금 데이터는 week_start가 이미 고유하므로 (user_id, week_start)도 고유하다. user_id가 빈 줄(B 전)끼리는 Postgres에서 서로 다른 값으로 본다. C가 빈칸을 막는다.
ALTER TABLE "weekly_plans" DROP CONSTRAINT "weekly_plans_week_start_unique";--> statement-breakpoint
ALTER TABLE "weekly_plans" ADD CONSTRAINT "weekly_plans_user_week_start_unique" UNIQUE("user_id","week_start");