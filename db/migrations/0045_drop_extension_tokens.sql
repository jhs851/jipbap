-- 라-4 B3-53 (decisions 390행 ②·394행 ①, docs/api-v3.md 10.2): PC 확장 삭제와 함께 확장 연결 코드·토큰 표를 지운다.
-- PC 확장도 Safari 확장도 빌드에 없고, 앱 웹뷰는 앱 세션을 쓴다. 표를 쓰는 코드가 없어졌다(연결 코드·토큰 주소는 404 unknown_endpoint).
-- 남은 줄(심바의 PC 토큰 등)도 같이 없어져, 옛 PC 확장의 다음 요청은 401 unauthenticated다. 되돌리지 않는다(값은 해시뿐).
-- CASCADE를 쓰지 않는다: 이 표를 가리키는 것이 없어야 하고, 있으면 마이그레이션이 멈추게 한다.
DROP TABLE "extension_tokens";
