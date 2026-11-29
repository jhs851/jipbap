-- v2 K1 AI 잠금 (B2-16 7번). 잠금 풀기의 틀린 시도 시각을 남기는 표를 더한다. 받은 코드는 남기지 않는다.
CREATE TABLE "ai_unlock_failures" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_unlock_failures_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"failed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_unlock_failures" ENABLE ROW LEVEL SECURITY;