-- 묶음 라 B3-49 (docs/api-v3.md 10.2): 확장 토큰이 어느 확장 것인지(pc·safari).
-- 기존 줄은 모두 PC 확장 것이라 default 'pc'로 채운 뒤 같은 파일에서 default를 지운다(코드가 늘 client를 정해 넣게, 잊으면 DB가 거절).
-- 기존 줄을 지우지 않으므로 지금 연결된 PC 확장은 그대로 이어진다(10.5).
ALTER TABLE "extension_tokens" ADD COLUMN "client" text DEFAULT 'pc' NOT NULL;--> statement-breakpoint
ALTER TABLE "extension_tokens" ALTER COLUMN "client" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "extension_tokens" ADD CONSTRAINT "extension_tokens_client_check" CHECK ("extension_tokens"."client" in ('pc', 'safari'));
