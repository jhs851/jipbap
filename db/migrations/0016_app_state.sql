-- B3-02 서버 전체 상태 한 줄. multi_user_since가 비어 있으면 "전환 전 모드"(세션 없는 요청을 v2처럼 받음). 마이그레이션 B가 채운다 (docs/v3-auth-design.md 4장).
CREATE TABLE "app_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"multi_user_since" timestamp with time zone,
	CONSTRAINT "app_state_single_row_check" CHECK ("app_state"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "app_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO "app_state" ("id", "multi_user_since") VALUES (1, NULL);
