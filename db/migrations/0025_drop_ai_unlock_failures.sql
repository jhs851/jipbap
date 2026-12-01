-- B3-13 AI 잠금 걷어내기: v2 잠금 풀기의 틀린 시도 기록 표를 지운다 (docs/v3-auth-design.md 2장). 10분짜리 시도 기록뿐이라 보존할 데이터가 없다.
DROP TABLE "ai_unlock_failures" CASCADE;
