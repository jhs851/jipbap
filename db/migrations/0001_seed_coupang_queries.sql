-- 데이터 마이그레이션: 시드의 쿠팡 검색어 두 개를 바꾼다 (2026-11-28 심바 결정, docs/tickets.md B-03 5번).
--   대구(또는 광어): "대구(또는 광어)" -> "대구"
--   현미밥:          "현미밥"          -> "즉석 현미밥"
-- 이미 시드가 들어간 DB의 줄을 고치기 위한 것이다. 시드는 "없는 것만 넣는다"라서 시드 파일만 고쳐서는 바뀌지 않는다.
-- 검색어가 예전 시드 값 그대로인 줄만 바꾼다. 앱에서 이미 다른 검색어로 고친 줄은 건드리지 않는다.
-- 시드를 넣기 전의 빈 DB에서는 바뀌는 줄이 없고, 그 뒤에 넣는 시드가 새 검색어로 들어간다.
UPDATE "ingredients" SET "coupang_query" = '대구' WHERE "name" = '대구(또는 광어)' AND "coupang_query" = '대구(또는 광어)';--> statement-breakpoint
UPDATE "ingredients" SET "coupang_query" = '즉석 현미밥' WHERE "name" = '현미밥' AND "coupang_query" = '현미밥';
