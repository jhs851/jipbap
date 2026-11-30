-- v2 끼니 뒤 평가 요청 알림의 켜짐과 시각 (B2-35, v2 Q39 B). 설정에 칸을 더한다. 기존 줄은 처음 값(점심 14:00, 저녁 21:00, 켜짐)이다.
ALTER TABLE "settings" ADD COLUMN "lunch_rating_reminder_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "lunch_rating_reminder_time" text DEFAULT '14:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "dinner_rating_reminder_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "dinner_rating_reminder_time" text DEFAULT '21:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_lunch_rating_reminder_time_check" CHECK ("settings"."lunch_rating_reminder_time" ~ '^[0-2][0-9]:(00|30)$' and "settings"."lunch_rating_reminder_time" between '11:00' and '16:00');--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_dinner_rating_reminder_time_check" CHECK ("settings"."dinner_rating_reminder_time" ~ '^[0-2][0-9]:(00|30)$' and "settings"."dinner_rating_reminder_time" between '18:00' and '23:30');