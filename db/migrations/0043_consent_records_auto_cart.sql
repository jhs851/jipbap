-- 묶음 라 B3-50 (docs/api-v3.md 10.4): 쿠팡 위험 안내 동의를 consent_records에 kind 'auto_cart'로 남긴다.
-- 검사를 지웠다가 다시 만든다(0041과 같은 방법). 기존 줄은 바뀌지 않는다.
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_kind_check";--> statement-breakpoint
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_kind_check" CHECK ("consent_records"."kind" in ('ai', 'body_storage', 'body_ai', 'auto_cart'));