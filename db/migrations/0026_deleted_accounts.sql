-- B3-15 지운 계정 번호 (docs/v3-auth-design.md 6장). 새 표를 더한다. 기존 표와 데이터는 바꾸지 않는다.
CREATE TABLE "deleted_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deleted_accounts" ENABLE ROW LEVEL SECURITY;