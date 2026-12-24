# API 문서 (v3): 계정

- 상태: **컨펌됨 (2026-12-01, decisions)**. 구현하면서 이 문서를 고쳐 간다.
- v2 앱용 API(`docs/api-v2.md`)는 그대로이고, 전환 뒤에는 모두 아래 1장의 세션 검사를 먼저 거친다. 데이터는 그 사용자의 것만 읽고 쓴다.
- 공통 규칙(JSON, `Content-Type`, 본문 16 KB, 2.3의 주소 값 검사)은 api-v2 2장 그대로다.

## 1. 세션 싣는 법

| 누가 | 어떻게 | 비고 |
|---|---|---|
| 앱 | `Cookie: <Better Auth 세션 쿠키>` | Expo 플러그인이 SecureStore에 둔 값을 `authClient.getCookie()`로 꺼내 싣는다 |
| 확장 | ~~`Authorization: Bearer <확장 토큰>`~~ | **없어짐 (라-4 B3-53, 2026-12-11, 10.11).** 확장 토큰을 받는 주소가 없다. `Authorization: Bearer`만 실은 요청은 세션이 없는 요청과 같아 401 `unauthenticated`다. 장보기·쿠팡 상품·위험 안내 동의 주소는 세션 쿠키만 받는다 |
| 예약 작업 | `Authorization: Bearer <CRON_SECRET>` | 지금 그대로 |

세션 없이 열리는 주소는 `docs/v3-auth-design.md` 5장 목록뿐이다.

## 2. 새 거절 사유 코드

모양은 v2의 API 층 거절과 같다: `{ ok: false, reason: "<코드>" }`. 항목 오류가 있으면 `errors: [{ field, code }]`를 더한다.

**로그인 라이브러리 주소(`/api/auth/*`)는 라이브러리의 오류 모양을 그대로 쓴다**: `{ code, message }`와 그 HTTP 상태. 앱은 `authClient`가 주는 `error.code`로 가른다. 아래 표의 우리 이름과의 대응 (1.7.29에서 테스트로 확인, `data/auth.b3-01.test.ts`):

| 우리 이름 | 라이브러리 `code` | HTTP |
|---|---|---|
| `invalid_credentials` | `INVALID_EMAIL_OR_PASSWORD` (틀린 비밀번호, 없는 이메일 모두) | 401 |
| `email_in_use` (이메일 신청) | `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` | 422 |
| `email_in_use_other_method` (Apple·Google이 이메일을 "확인 안 됨"으로 줘서 잇지 못함) | `OAUTH_LINK_ERROR` (메시지 `account not linked`). 설계의 409에서 라이브러리 값으로 바꿈 (B3-05, 테스트로 확인) | 401 |
| (Apple·Google 토큰이 위조·만료·다른 앱 것) | `INVALID_TOKEN` | 401 |
| `provider_unavailable` (서버에 그 수단의 키 설정 없음) | `PROVIDER_UNAVAILABLE` (우리 훅이 만듦) | 503 |
| (비밀번호 바꾸기 `/change-password`에서 지금 비밀번호가 틀림) | `INVALID_PASSWORD` (B3-19 테스트로 확인) | 400 |
| `temporary_password_expired` (이메일 로그인) | `TEMPORARY_PASSWORD_EXPIRED` (우리 훅이 만듦, B3-19). 비밀번호를 맞히기 전에 거절하므로 틀린 비밀번호여도 이 코드다 | 401 |
| (계정 삭제 `/delete-user`에서 비밀번호가 틀림) | `INVALID_PASSWORD` (B3-15 테스트로 확인). 로그인 실패의 `INVALID_EMAIL_OR_PASSWORD`(401)와 코드·상태가 다르다 | 400 |
| `reauthentication_required` (계정 삭제) | `REAUTHENTICATION_REQUIRED` (우리 훅이 만듦, B3-15). 비밀번호 계정인데 본문에 비밀번호가 없음, 또는 비밀번호 없는 계정인데 세션이 10분보다 오래됨 | 403 |
| `too_many_attempts` (로그인·신청 요청 한도, B3-16) | 없음 (본문은 `{ message }`뿐). **HTTP 429로 가른다.** 남은 초는 `X-Retry-After` 머리글 | 429 |
| `application_invalid` (이메일 신청) | `APPLICATION_INVALID` (우리 훅이 만듦). 본문에 `errors: [{ field, code }]`가 우리 주소와 같은 모양으로 온다 (B3-03) | 400 |

나머지 라이브러리 주소의 코드는 구현하면서 이 표에 더한다. 우리 주소(3.2)는 아래 표의 `reason` 그대로다.

| 코드 | HTTP | 언제 | 앱이 할 일 |
|---|---|---|---|
| `unauthenticated` | 401 | 세션·확장 토큰이 없음, 망가짐, 끝남(로그아웃·90일·삭제·재설정). 마이그레이션 B 전 운영 코드(main)는 **전환 뒤 모드에서만** 보내고 전환 전에는 세션 없는 요청을 v2처럼 처리한다 (B3-02). **B 뒤 코드(`v3/after-b`, B3-09)는 모드와 상관없이 늘 보낸다** (legacy 길 없음) | 로그인 화면 |
| `invalid_credentials` | 401 | 이메일 또는 비밀번호가 틀림(어느 쪽인지 말하지 않음). 라이브러리 주소에서는 `INVALID_EMAIL_OR_PASSWORD` | "이메일 또는 비밀번호가 맞지 않아요" |
| `temporary_password_expired` | 401 | 임시 비밀번호가 24시간을 넘김 | "심바에게 다시 받으세요" |
| `too_many_attempts` | 429 | 로그인·신청·연결 코드 요청 한도(B3-16). v2의 같은 이름을 다시 씀. `Retry-After` 머리글 | 기다리라는 안내 |
| `email_in_use` | 422 | 이메일 신청인데 같은 이메일의 계정이 있음. 라이브러리 코드 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`(상태 422, 설계의 409에서 라이브러리 값으로 바꿈) | 원래 방법으로 로그인 안내 |
| `email_in_use_other_method` | 401 (라이브러리 `OAUTH_LINK_ERROR`) | Apple·Google 로그인인데 같은 이메일의 계정이 있고, 그 로그인이 이메일을 "확인 안 됨"으로 줘서 잇지 못함(드묾). 확인된 이메일이면 **자동으로 이어지고** 이메일 계정의 비밀번호는 무효화된다(설계 3장) | 원래 방법으로 로그인 안내 |
| `application_invalid` | 400 | 신청서 항목 오류. `errors`: `name`(`required`, `too_long` — 30자 초과), `age14`(`required`), `terms`(`required`, `outdated_version`) | 칸마다 문구 |
| `application_incomplete` | 403 | Apple·Google로 들어왔지만 신청서를 아직 안 냄 | 신청서 화면 |
| `pending_approval` | 403 | 신청자(승인 대기) | 승인 대기 화면 |
| `password_change_required` | 403 | 임시 비밀번호로 들어와 아직 새 비밀번호를 안 정함. `GET /api/me`와 `/api/auth/change-password` 말고 모든 주소(관리자·신청서 주소 포함, B3-19 구현됨). 바꾸면 두 칸이 비고 그 세션 말고는 모두 끊긴다 | 새 비밀번호 화면 |
| `not_admin` | 403 | 관리자 주소를 심바가 아닌 계정이 부름 | (앱은 이 주소를 심바에게만 보임) |
| `ai_disabled` | 403 | AI를 부르는 주소인데 그 사용자의 AI가 꺼짐 | AI 꺼짐 안내 |
| `ai_consent_required` | 403 | AI가 켜졌지만 지금 문구 버전의 첫 사용 동의가 없음 | 동의 화면 |
| `ai_reconsent_required` | 403 | 사진 판독(`POST /api/ingredients/nutrition-photo`)인데 사진이 든 문구(`2026-12-11`)의 동의가 없음 — 옛 버전에만 동의함. 이 주소만 보낸다(묶음 바 B3-71, 15.2) | 다시 동의 시트 판 1 (design-v3 60.7) |
| `auto_cart_disabled` | 403 | 자동 담기가 꺼진 사람의 위험 안내 동의(10.3·10.4). PC 확장 연결 코드 요청에도 썼으나 그 주소는 라-4(B3-53)로 없어졌다(10.11) | 앱: 동의 시트를 닫고 꺼진 모양 |
| `reauthentication_required` | 403 | 계정 삭제인데 본인 확인이 없음(비밀번호 계정은 비밀번호, 소셜 계정은 10분 안 다시 로그인). 라이브러리 주소라 본문은 `{ code: "REAUTHENTICATION_REQUIRED" }` | 비밀번호 입력 또는 다시 로그인 |
| `no_password_login` | 400 | Apple·Google로만 가입한 계정에 임시 비밀번호를 만들려 함 | (단추를 숨김) |
| ~~`pairing_code_invalid`~~ | 400 | **없앰 (B3-53, 10.11).** 확장 연결 코드가 없음·만료(10분)·이미 씀 — 그 주소가 없어져 서버가 보내지 않는다. 옛 PC 확장의 코드 하나만 이 이름을 안다 | (옛 PC 확장: "앱에서 새 코드를 받으세요") |
| `provider_unavailable` | 503 | 서버에 Apple·Google 키 설정이 없음(그 수단만 실패) | 다른 수단 안내 |

없애는 코드: `ai_locked`(B3-13). **B3-13 구현 뒤 서버는 보내지 않는다.** AI 주소(대화 입력·할 일 적용)는 `ai_disabled`·`ai_consent_required`다. 타입(`domain/api-responses.ts`의 `ai_locked`·잠금 응답 타입, `domain/ai-lock.ts`)은 앱의 잠금 코드를 걷어낸 뒤(main b5079ff) 지웠다. 남기는 코드: `too_many_attempts`(위). v2의 데이터 거절 코드(`invalid_input`, `not_found` 등)는 그대로다.

검사 순서는 `docs/v3-auth-design.md` 1.7이다: 로그인 → 비밀번호 바꾸기 → 신청서 → 승인 대기 → 관리자 → AI. 앞에서 걸린 코드 하나만 온다.

## 3. 새 주소

### 3.1 로그인 라이브러리 (Better Auth, `/api/auth/*`)

앱은 `better-auth/react`의 `createAuthClient` + `expoClient`로 부른다. 주소는 라이브러리가 정한 것이고, 앱이 직접 적지 않는다.

| 동작 | 주소 (라이브러리) | 세션 | 비고 |
|---|---|---|---|
| 이메일 신청 | `POST /api/auth/sign-up/email` | 없음 | 본문: `email`, `password`(8~128자), `name`, `age14: true`, `termsVersion`. 성공하면 세션이 생기고 상태 `pending`. 메일은 보내지 않음 |
| 이메일 로그인 | `POST /api/auth/sign-in/email` | 없음 | 실패는 `invalid_credentials`·`temporary_password_expired`·`too_many_attempts` |
| Apple·Google 로그인 (앱, 네이티브 ID 토큰) | `POST /api/auth/sign-in/social` `{ provider: "apple" \| "google", idToken: { token, nonce? } }` | 없음 | 처음이면 계정이 생기고 상태 `incomplete` → 신청서(3.2). 같은 이메일의 이메일 계정이 있으면 그 계정에 이어지고 그 비밀번호는 무효화(설계 3장) |
| 세션 보기 | `GET /api/auth/get-session` | 있음 | 앱은 보통 `GET /api/me`(3.2)를 쓴다 |
| 로그아웃 (이 기기) | `POST /api/auth/sign-out` | 있음 | 이 기기 세션만 끝난다 |
| 비밀번호 바꾸기 | `POST /api/auth/change-password` `{ currentPassword, newPassword, revokeOtherSessions: true }` | 있음 | 임시 비밀번호 상태를 푸는 유일한 길 |
| 계정 삭제 (본인, 신청 취소 포함) | `POST /api/auth/delete-user` `{ password? }` | 있음 | 비밀번호가 있는 계정은 `password` 필수, 비밀번호 없는 계정(Apple·Google)은 10분 안 다시 로그인(설계 6장). 성공하면 200 `{ success: true, message: "User deleted" }`, 세션 쿠키가 지워지고 그 사람의 모든 데이터가 한 트랜잭션으로 지워진다. 심바 계정도 지워진다 (B3-15, 구현됨) |

### 3.2 우리 주소

| 주소 | 세션·상태 | 본문 → 결과 |
|---|---|---|
| `GET /api/me` | 세션만(상태 무관) | → `{ ok: true, me: { name, email, providers: ("email"\|"apple"\|"google")[], status: "incomplete"\|"pending"\|"approved", role: "user"\|"admin", aiEnabled, aiConsent: { required: boolean, version, agreedVersion: string \| null }, autoCartEnabled, mustChangePassword, pendingApplicants?: number } }`. `pendingApplicants`는 관리자에게만(265행 ③). **구현됨** (B3-03·12·13). `aiConsent.required`는 지금 유효한 동의가 없음(AI 켜짐과 따로 옴), `aiConsent.version`은 지금 서버가 보여 줄 문구 버전이다. `aiConsent.agreedVersion`은 그 사람이 거두지 않은 동의 가운데 가장 새 문구 버전(없으면 `null`, 묶음 바 B3-71, 15.2). 타입은 `domain/api-responses.ts`의 `MeView`. 관리자 주소 타입은 같은 파일의 `ApplicantsResponse` 등 |
| `POST /api/me/application` | 세션만(상태 무관) | `{ name, age14: true, termsVersion }` → `{ ok: true, status: "pending" }`. 오류는 400 `application_invalid`. 이미 낸 사람(대기·승인)은 200 `{ ok: false, reason: "already_applied" }`이고 아무것도 바꾸지 않는다 (B3-03, 구현됨) |
| `POST /api/me/apple-authorization` | 세션만(상태 무관, 임시 비밀번호 상태면 403 `password_change_required`) | `{ code }`(Apple 로그인 직후의 authorization code, 1~2048자) → `{ ok: true, stored }`. 서버가 Apple에서 refresh token으로 바꿔 그 사람의 apple 로그인 수단에 저장하고, 계정 삭제 때 그 값으로 Apple 토큰을 취소한다. 키가 없거나 교환이 실패하면 200 `stored: false`(로그인을 막지 않음, 앱은 결과와 상관없이 진행). Apple로 이어지지 않은 계정도 `stored: false`. 코드 모양이 틀리면 400 `invalid_input`. 타입 `AppleAuthorizationResponse` (B3-20, 구현됨) |
| `POST /api/me/ai-consent` | 승인됨 | `{ version }` → `{ ok: true }`. `version`은 **앱이 보여 준 문구의 버전**(설계 7.1). 받는 버전(`domain/ai-consent.ts`의 `AI_CONSENT_VERSIONS`)이 아니면 400 `invalid_input`. 같은 버전의 유효한 동의가 있으면 줄을 더하지 않는다. AI 켜짐과 상관없이 받는다 (B3-13, 구현됨) |
| `DELETE /api/me/ai-consent` | 승인됨 | → `{ ok: true }` (동의 거둠, 다음 AI 요청부터 `ai_consent_required`. 기록은 지우지 않고 거둔 시각을 적는다. 다시 동의할 수 있다) (B3-13, 구현됨) |
| `GET /api/admin/applicants` | 관리자 | → `{ ok: true, view: [{ userId, name, email, provider, appliedAt }] }`. 승인 대기만, 신청 시각 순. `provider`는 처음 붙은 로그인 수단 (B3-12, 구현됨) |
| `POST /api/admin/applicants/{userId}/approve` | 관리자 | `{}` → `{ ok: true }`. 기본 레시피 19·재료 23·설정 복사(코드의 기본값. 싫어하는 재료 문장은 빈 칸, 다른 계정의 줄은 읽지 않음)와 상태 변경(승인됨·AI 꺼짐·자동 담기 꺼짐)이 한 트랜잭션(사용자 줄 `for update`). 이미 승인됐으면 아무것도 안 하고 `{ ok: true }`. 없는 id·신청서 전은 `not_found` (B3-12, 구현됨) |
| `POST /api/admin/applicants/{userId}/reject` | 관리자 | `{}` → `{ ok: true }`. 신청자(대기)만. 계정과 신청 정보를 바로 지움(같은 수단으로 재신청 가능). 승인된 사람·신청서 전·없는 id는 `not_found`. 계정 삭제와 같은 함수라 소셜 토큰 취소·지운 번호 기록을 한다 (B3-15) |
| `GET /api/admin/users` | 관리자 | → `{ ok: true, view: [{ userId, name, approvedAt, aiEnabled, autoCartEnabled, hasPassword, isSelf, aiThisMonth: { calls, approxUsd } }] }`. `isSelf`는 부른 관리자 자신의 줄만 true (fe 요청) 승인 시각 순. `aiThisMonth`는 이번 달(한국 1일 00:00부터 다음 달 1일 00:00 전까지) 그 사람의 AI 호출 수와 대략 금액(달러, 토큰 × Sonnet 5.5 가격). 호출이 없으면 0 (B3-12·14, 구현됨) |
| `PUT /api/admin/users/{userId}/features` | 관리자 | `{ aiEnabled?: boolean, autoCartEnabled?: boolean }` → `{ ok: true }`. 보낸 칸만 바꾸고 다음 요청부터 바로 적용. `autoCartEnabled: false`여도 다른 줄을 지우지 않는다 — 끌 때 PC 확장 연결 코드·토큰을 지우던 처리(B3-18, 결정 ④)는 확장 토큰과 함께 없어졌다(B3-53, 10.11). 둘 다 없거나 불리언이 아니면 400 `invalid_input`(모르는 칸은 무시). 승인된 사용자가 아니면 `not_found` (B3-12, 구현됨) |
| `POST /api/admin/users/{userId}/temporary-password` | 관리자 | `{}` → `{ ok: true, temporaryPassword }` (12자, 0·O·1·l 없음, 한 번만). 그 사람의 세션이 모두 끝나고(확장 토큰은 B3-53으로 없어짐) `mustChangePassword: true`, 24시간 뒤 정각부터 그 값으로 로그인 못 함. 비밀번호 없는 계정이면 400 `no_password_login`. 승인된 사용자가 아니면 200 `not_found`. 타입은 `IssueTemporaryPasswordResponse` (B3-19, 구현됨) |
| ~~`POST /api/extension/pairing-code`~~ | — | **없어짐 (라-4 B3-53, 10.11).** route.ts가 없어 모든 주소 잡기가 404 `unknown_endpoint`를 준다(본문 `{ client: "pc" }`·`{}`·`{ client: "safari" }` 모두). 줄이 생길 표도 없다(0045). 타입 `PairingCodeSuccess`는 F3-45(b824c3b)가 앱의 옛 PC 연결 화면과 함께 지웠다(지금 코드에 없음) |
| ~~`POST /api/extension/token`~~ | — | **없어짐 (B3-53, 10.11).** 404 `unknown_endpoint`(본문의 `client`와 상관없음). 옛 IP 한도 줄(`extension-token:{IP}`)은 24시간 뒤 정리로 없어진다 |
| ~~`DELETE /api/extension/token`~~ | — | **없어짐 (B3-53, 10.11).** 404 `unknown_endpoint`. 옛 PC 확장은 응답과 상관없이 자기 토큰을 지운다 |
| `POST /api/extension/auto-cart-consent` | 세션 쿠키(앱 웹뷰 담기의 동의, B3-54 12.2), 승인됨 + `autoCartEnabled`. 확장 토큰은 B3-53으로 없어짐(주소 이름만 남음, 팀 기본값 19) | `{ version }` → `{ ok: true }` (쿠팡 위험 안내 동의, `consent_records` kind `auto_cart`. 같은 버전 다시 보내도 줄 하나). 꺼졌으면 403 `auto_cart_disabled`, 받는 버전이 아니면 400 `invalid_input`. 동의 뒤 장보기를 다시 읽으면 `autoCart.state: "on"`. 타입 `AgreeToAutoCartConsentResponse` (B3-50 구현됨, 10.4) |

- 관리자 주소에 쓰는 `{userId}`는 Better Auth의 사용자 id(문자열)다. 없는 id는 200 `{ ok: false, reason: "not_found" }`(v2 레시피 id와 같은 규칙)이다. 영문·숫자·`_`·`-` 1~128자가 아니면 400 `invalid_input`이다.
- 관리자 주소의 거절은 설계 1.7 순서다: 세션 없음 401 `unauthenticated`, 신청서 전·대기 403, 승인된 일반 사용자 403 `not_admin`. 역할은 요청마다 `user.role`에서 읽는다(B3-12, `data/access.ts`의 `resolveAdminAccess`, 테스트 `app/api/admin/admin.b3-12.test.ts`).
- `GET /api/me`의 `pendingApplicants`는 관리자에게만 있고, 다른 계정에는 칸이 없다 (B3-12 구현됨).
- AI 사용량 (B3-14 구현됨): 대화 입력·레시피 초안·일요일 판정의 Claude 호출마다 `ai_usage`에 한 줄(`data/ai-usage.ts`의 `recordAiUsage`). 기록이 실패해도 요청은 실패하지 않는다. 앱 안의 전체 월 비용 경보는 두지 않는다(심바 결정, Console 알림 사용, README 9-5).
- 내보내기 주소는 없다(Q-T3-2 C). 심바는 AI·자동 담기를 끄는 것으로 대신한다.
- v2 잠금 주소(`/api/ai-lock/*`)는 B3-13에서 지웠다. 옛 빌드가 부르면 없는 주소의 404 `unknown_endpoint`다(B 뒤라 다른 주소는 어차피 401). `ai_unlock_failures` 표는 `0025`가 지운다. 타입 `domain/ai-lock.ts`·`ai_locked`는 지웠다(앱 잠금 코드를 걷어낸 뒤).

### 3.3 예

```
POST /api/auth/sign-up/email
{ "email": " A@x.com ", "password": "…", "name": "홍길동", "age14": true, "termsVersion": "2026-12-01" }
→ 200 (세션 쿠키) — 저장된 이메일은 "a@x.com", 상태 pending
GET /api/weeks/2026-12-07/plan          (위 세션으로)
→ 403 { "ok": false, "reason": "pending_approval" }
POST /api/admin/applicants/<id>/approve (심바 세션)
→ 200 { "ok": true }
GET /api/weeks/2026-12-07/plan          (위 사용자)
→ 200 { "ok": true, "view": { … "plan": null … } }     (자기 데이터: 아직 식단 없음)
POST /api/assistant/proposals            (위 사용자, AI 꺼짐)
→ 403 { "ok": false, "reason": "ai_disabled" }
```

## 4. 사용자별 데이터 (B3-09 식단, B3-10 레시피·재료, B3-11 설정·기억·AI, `v3/after-b`)

마이그레이션 B 뒤 코드다. 심바가 가입해 B가 운영에 나가기 전까지 `v3/after-b` 브랜치에만 있다. **앱이 보내는 요청과 받는 응답의 모양은 v2와 같다.** 바뀐 것은 "누구의 데이터인가"뿐이다.

### 4.1 앱이 알아야 할 것

- 모든 앱용 API(설계 5장의 세션 없는 주소 말고)는 세션이 있어야 한다. 세션이 없으면 늘 401 `unauthenticated`다 (B 전 운영의 "세션 없으면 v2처럼"은 없다).
- 식단·칸·교체·외식/스킵·확정·평가·장보기·기억해 둔 일정, 레시피·재료·상시 재고·쿠팡 상품, 설정(기준·탄수지방·싫어하는 재료·평가 알림)은 **로그인한 계정의 것만** 읽고 바꾼다. AI 대화 입력이 AI에게 보내는 문맥·도구 결과도 그 사람의 것뿐이다. 같은 월요일에 두 사람이 각자 식단을 가진다(주 하나에 식단 하나는 사람마다, `0020_weekly_plans_per_user`).
- 다른 사람의 데이터를 가리키는 값(날짜·끼니, 레시피 번호, 재료 번호)을 보내도 **"없음"과 같은 응답**이다. 다른 사람의 데이터가 있다는 사실은 응답에서 알 수 없다. 새 거절 코드는 없다.

| 주소 | 다른 사람의 것만 있을 때 | 같은 응답이 나오는 경우 |
|---|---|---|
| `GET /api/weeks/{weekStart}/plan` | `view.plan: null` | 그 주에 식단이 없음 |
| `POST …/plan/confirm` | 200 `no_plan` | 그 주에 식단이 없음 |
| `POST …/plan/regenerate` | 자기 식단을 새로 만든다. 다른 사람의 식단·기억은 쓰지 않는다 | — |
| `PUT /api/meals/{date}/{slot}/recipe`, `PUT·DELETE …/out`, `PUT·DELETE …/rating` | 200 `no_plan` | 그 날짜에 식단이 없음 |
| `PUT …/recipe` (자기 식단에 다른 사람의 레시피 번호) | 200 `not_a_candidate` | 교체 후보가 아닌 레시피 |
| `GET /api/weeks/{weekStart}/shopping-list` | `view.list: null` | 확정된 식단이 없음 |
| `PUT /api/weeks/{weekStart}/shopping-checks/{ingredientId}` (다른 사람의 재료 번호) | 200 `unknown_ingredient` (자기 확정 식단이 없으면 `no_confirmed_plan`) | 없는 재료 번호 |
| `GET /api/weeks/{weekStart}/remembered-meals`, `GET /api/remembered-meals` | 빈 목록 | 기억이 없음 |
| `DELETE /api/remembered-meals/{date}/{slot}` | 200 `{ ok: true }`, 다른 사람의 기억은 그대로 | 없던 끼니 |
| `GET /api/recipes`, `GET /api/ingredients`, `GET /api/staples` | 자기 레시피·재료만 온다 | — |
| `GET·PUT /api/recipes/{recipeId}`, `PUT …/active` (다른 사람의 레시피 번호) | 200 `not_found` | 없는 레시피 번호 |
| `POST /api/recipes`, `PUT /api/recipes/{recipeId}`, `POST /api/recipes/nutrition-estimate` (재료 줄에 다른 사람의 재료 번호) | 200 `invalid_input`, 그 줄 `unknown_ingredient` | 없는 재료 번호 |
| `PUT /api/staples/{ingredientId}`, `PUT·DELETE /api/ingredients/{ingredientId}/coupang-product` (다른 사람의 재료 번호) | 200 `unknown_ingredient` | 없는 재료 번호 |
| `POST /api/recipes`의 `Idempotency-Key` | 다른 사람이 같은 키를 보냈어도 새 요청이다(각자 레시피가 생김) | — |
| `GET·PUT /api/settings`, `PUT /api/settings/nutrition-extra·disliked-ingredients·rating-reminders` | 자기 설정 한 줄만 읽고 바꾼다 | — |

- 같은 이름의 재료(예: "양파")를 사람마다 따로 가진다. 한 사람이 상시 재고·쿠팡 검색어·저장한 상품을 바꿔도 다른 사람의 것은 그대로다.

자동 테스트: `app/api/mixing-plan.b3-09.test.ts`(식단 쪽), `app/api/mixing-recipes.b3-10.test.ts`(레시피·재료 쪽), `app/api/mixing-settings.b3-11.test.ts`(설정·기억), `data/assistant/mixing-context.b3-11.test.ts`(AI에게 보내는 내용). 두 계정 X·Y, 위 표의 주소마다.

### 4.2 서버 안 (be 다음 사람용)

- **입구**: `data/access.ts`의 `resolveApiAccess`는 `{ ok: true, userId }` 또는 거절이다. `runApi(request, work)`·`runAiApi`의 `work`는 `userId: UserId`를 받는다.
- **data 함수**: 첫 인자가 `userId: UserId`다. 예: `getWeekPlanView(userId, weekStart, db?, { today })`, `saveMealSwap(userId, input, db?, { today })`, `createSundayDraft(userId, deps, db?, overrides)`, `getRecipeListView(userId, db?)`, `updateRecipe(userId, input, db?)`, `setStapleIngredient(userId, input, db?)`, `saveCoupangProduct(userId, input, db?)`. AI의 설정 줄은 `runSettingsAction(tx, userId, action)`·`loadSettingsState(tx, userId, action)`, 레시피 초안은 `createRecipeDraft(source, { userId, … })`다. 트랜잭션을 받는 내부 함수(`data/week-store.ts`, `loadShoppingIngredients` 등)는 `(tx, userId, …)` 순서다.
- **거르는 법**: 주인 칸이 있는 표(`weekly_plans`, `recipes`, `ingredients`, `remembered_meals`, `recipe_idempotency_keys`)는 `user_id` 조건, 자식 표는 부모를 거친다(`plan_items`·`shopping_checks`·`meal_ratings` → 식단, `recipe_ingredients` → 레시피, `ingredient_coupang_products` → 재료). 칸에 넣는 레시피가 그 사람의 것인지 `replaceWeekItems`·`setMealRecipe`가 한 번 더 본다(어긋나면 예외).
- **레시피에 넣는 재료**: `parseRecipeInput`에 그 사람의 재료 목록만 넘긴다. 그래서 다른 사람의 재료 번호는 없는 번호와 같은 `unknown_ingredient` 줄 오류다. 줄의 쿠팡 검색어를 고치는 UPDATE에도 주인 조건을 한 번 더 건다.
- **키에 주인을 넣은 표** (`0021_owner_keys`): `settings`는 `user_id`가 기본 키(예전 `id = 1` 칸과 한 줄 검사는 지움), `remembered_meals`는 `(user_id, date, slot)`, `recipe_idempotency_keys`는 `(user_id, key)`. 세 표의 `user_id`는 not null이다. 24시간 지난 중복 방지 키 지우기는 사람과 상관없이 한다(값을 돌려주지 않는 정리라 섞임이 아니다).
- **설정**: `getSettings(userId, db?)`, `getSettingsView(userId, db?)`, `saveSettings(userId, input, db?)` 등. 그 사람의 설정 줄이 없으면 던진다(500). 승인된 계정은 승인 때 기본값 한 줄을 받는다(B3-12). 그 전에는 테스트 준비물이 넣는다(`copyRecipesTo`, `insertDefaultSettings`).
- **시드**: `db/seed/seed-database.ts`의 `seedUserDefaults(db, userId)`가 그 사람의 재료·레시피·설정을 넣는다(없는 것만). 공용 시드 단계 `seedDatabase(db)`는 주인 없는 줄을 넣지 않고 늘 "건너뜀"이다(설계 2장 시드 줄).
- **잠금**: `lockPlanWrites(tx, userId)`는 번호 두 개짜리 권고 잠금 `(7001, userLockKeyOf(user_id))`다(FNV-1a 32비트, `data/week-store.ts`). 레시피 쓰기도 `(7002, userLockKeyOf(user_id))`로 사람마다다. 다른 사람의 쓰기는 기다리지 않는다.
- **일요일 초안 예약 작업** (B3-17): `findSundayDraftUsers()`는 승인된 사용자 전원 `{ userId, aiJudgeAllowed }[]`다. 사람마다 `createSundayDraft`를 부르고, AI 판정기는 키가 있고 `aiJudgeAllowed`(AI 켜짐 + `hasCurrentAiConsent`, B3-13부터 `consent_records`의 유효한 동의)일 때만 넘긴다. 한 사람이 실패해도 다음 사람은 돈다. 응답은 `{ ok, results: [사람마다 결과] }`이고 하나라도 실패면 500이다. 로그·응답에 사용자 id를 남기지 않는다(`사용자 1/1`). 몇 명까지 되는지 어림은 설계 4.1.
- **AI 길**: 대화 입력(`createAssistantProposal`)·적용(`applyAssistantActions`)·도구 문맥에 `userId`를 넘긴다. 식단·레시피·재료·설정 읽기·쓰기(문맥의 레시피 목록·상시 재고·설정, 읽기 도구, 만드는 법 답, 설정 줄, 레시피 초안의 기존 재료·같은 이름 레시피·싫어하는 재료)는 그 사람의 것만 쓴다.
- **테스트 준비물**: `createSeededDatabase()`는 시드를 `TEST_OWNER`(db/testing/test-owner.ts)의 것으로 채우고 전환 뒤 모드로 둔다. 앱용 API 테스트(`setUpRouteTestDatabase`)는 로그인 라이브러리로 승인된 계정을 만들고(`test.userId`) 그 세션 쿠키를 `apiRequest`·`jsonRequest`가 저절로 싣는다. `new Request`를 직접 만드는 테스트는 머리글을 `withTestSession(...)`으로 감싼다. 둘째 계정은 `test.signUpApprovedUser(email)`, 그 사람의 레시피는 `test.copyRecipesTo(userId, " (Y)")`.

### 4.3 C(B3-08) 뒤

- 사용자별 표 여섯의 `user_id`는 not null이다. 재료 이름은 사람마다 고유(`(user_id, name)`)라 X와 Y가 같은 이름("양파")을 따로 가진다. 같은 사람 안에서는 지금처럼 `name_taken`이다.
- 둘째 사용자는 승인 API(B3-12)부터 생긴다. 승인 때 기본 레시피·재료·설정을 `seedUserDefaults`로 넣는다.

### 4.4 E2E 계정 (fe·qa용, 개발 전용)

E2E용 로컬 DB(`pnpm e2e:db`, 이 PC 안 메모리 DB)는 B 뒤 운영처럼 **전환 뒤 모드**다. 세션 없는 앱 요청은 401이므로, 앱 Maestro·확장 E2E·qa는 아래 계정으로 로그인한다.

| 항목 | 값 |
|---|---|
| 이메일 | `e2e@example.com` |
| 비밀번호 | `e2e-dev-password-1234` |
| 상태 | 승인됨·관리자·AI 켜짐·자동 담기 켜짐 (B가 심바 계정에 하는 것과 같음) |
| 데이터 | 그 계정의 시드: 재료 23개, 레시피 19개(id 1~19), 설정 기본값. 식단 0개 |

- **개발 전용 값이고 운영 비밀이 아니다.** 운영·개발 Supabase에는 이 계정을 만들지 않는다. 값은 `db/e2e/account.ts` 한 곳에 있다.
- `pnpm e2e:db`(띄울 때)와 `pnpm e2e:db:reset`·`resetE2eDatabase()`(초기화)가 표를 비우고, 로그인 라이브러리의 이메일 가입으로 이 계정을 다시 만든다(비밀번호 해시 때문에 줄을 직접 넣지 않는다). 초기화하면 계정 id가 바뀌고 이전 세션은 사라진다. 앱은 초기화 뒤 다시 로그인한다.
- 준비 함수 `insertE2eWeekPlan`·`updateE2eSettings`는 이 계정의 데이터를 바꾼다. 표에 바로 넣는 준비(예: `e2e/app-prepare/f2-46.ts`의 기억해 둔 일정)는 `resetE2eDatabase()`가 돌려주는 `userId`를 쓴다.
- **fe 할 일 (다음 묶음)**: Maestro 흐름 맨 앞에 로그인 단계를 넣어야 한다(지금 흐름은 로그인 없이 시작한다). 쿠팡 확장 E2E도 확장 토큰(B3-18) 전까지는 세션이 필요한 주소에서 401을 받는다.

## 5. 묶음 가: 끼니 여러 개 (B3-23·B3-24, be)

레시피마다 쓰일 끼니를 고른다: 점심만, 저녁만, 점심·저녁 둘 다, 간식 (decisions 289·290행, design-v3 37장). 주소는 그대로이고 본문·응답에 칸이 늘었다. 두 티켓은 같은 배포로 나간다.

### 5.1 값

| 끼니 | `meals` (요청·응답) | 서버 안 값 (`RecipeMeal`) | 화면 낱말 (37.0) |
|---|---|---|---|
| 점심만 | `["lunch"]` | `lunch` | 점심만 |
| 저녁만 | `["dinner"]` | `dinner` | 저녁만 |
| 둘 다 | `["lunch", "dinner"]` | `lunch_dinner` | 점심·저녁 |
| 간식 | `["snack"]` | `snack` | 간식 |

- 요청의 `meals`는 순서·겹침을 보지 않는다 (`["dinner", "lunch"]`도 둘 다). 응답은 늘 점심, 저녁 순서다.
- 간식은 간식만이다. 간식 ↔ 점심·저녁 바꾸기는 없다 (v1 L2 유지).

### 5.2 `POST /api/recipes`, `PUT /api/recipes/{recipeId}` 본문

- 새 칸 `meals: ("lunch" | "dinner" | "snack")[]`. 새 앱은 이것을 보낸다.
- `meals`가 없으면 옛 칸 `slot`(끼니 하나)을 읽는다 (옛 앱 빌드, 5.5).
- 수정에서 `meals`를 생략하면 지금 끼니 그대로다. 점심만 ↔ 저녁만 ↔ 둘 다는 바꿀 수 있다. 줄여도 이미 식단에 들어간 칸은 그대로이고, 다음 새로 짜기·교체·채우기부터 바뀐 끼니로 고른다 (B3-23 8번).
- 간식 ↔ 점심·저녁으로 바꾸면 지금처럼 `{ ok: false, reason: "slot_locked" }`.

**거절**: 입력 거절(`reason: "invalid_input"`)에 `mealsErrors: [{ field: "meals", code }]`가 늘 온다 (빈 배열 포함, `stepsErrors`와 같은 방식). `errors`의 항목 목록(`RecipeField`)은 그대로라 옛 앱의 문구 표가 깨지지 않는다.

| `mealsErrors`의 `code` | 언제 | 화면 문구 (37.1) |
|---|---|---|
| `required` | `meals`가 빈 배열이거나 null | 끼니를 골라 주세요. |
| `snack_mixed` (새 코드) | 간식과 점심·저녁을 함께 | 간식은 점심·저녁과 함께 고를 수 없습니다. |
| `invalid_choice` | 배열이 아니거나 lunch·dinner·snack 밖의 값 | (37.1에 없음. "이 항목을 확인해 주세요.") |

**경고** (`warnings`, B2-40): 둘 다인 레시피는 점심 범위와 저녁 범위를 **따로** 본다. 한 항목 안에서 점심, 저녁 순서이고 경고의 `slot`이 그 끼니다. 예: 칼로리 760·단백질 50 → `[{ field: "kcal", direction: "high", slot: "dinner", min: 625, max: 755 }]` 하나 (점심 620~780은 안). 경계는 B2-40 그대로(양 끝은 안) — `domain/meal-target-range.b3-24.test.ts`.

### 5.3 `GET /api/recipes`, `GET /api/recipes/{recipeId}` 응답

- 레시피 한 줄(`RecipeListItem`, 한 개 읽기의 `recipe`)에 `meals`가 늘 온다. 옛 칸 `slot`도 그대로 온다 (5.5).
- 목록 `view`에 새 묶음 `sections`가 늘 온다 (design-v3 37.3):
  - `[{ section: "main", activeCount, totalCount, recipes }, { section: "snack", … }]`. `main`은 점심·저녁 묶음(점심만·저녁만·둘 다 모두)이고, 같은 레시피는 한 번만 든다.
  - **정렬은 서버가 한다** (37.9 질문의 답): 이름 가나다순(`localeCompare("ko")`), 이름이 같으면 점심만 → 저녁만 → 점심·저녁, 그다음 만든 순서. 앱은 받은 순서대로 그린다.
- 옛 묶음 `groups`(점심, 저녁, 간식 세 개, 묶음 안은 만든 순서)도 그대로 온다. 둘 다인 레시피는 점심 묶음과 저녁 묶음에 **모두** 들고, 그 묶음에서의 `slot`은 묶음의 끼니다.
- 타입: `meals`·`sections`는 `domain/recipe-pool-view.ts`에서 선택 항목(`?`)이다 (앱의 기존 시험 자료가 깨지지 않게). 서버는 늘 보낸다.

### 5.4 생성·교체·채우기 (B3-24)

- 점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다 레시피가 들어간다 (규칙 1, `servesSlot`). 새로 짜기, 일요일 초안, 교체 후보, 외식·스킵 해제 채우기, 대화의 새로 짜기·교체가 모두 같다.
- 같은 레시피는 주 단백질이 같아 규칙 3이 같은 날 점심·저녁에 함께 두지 않는다. 테스트 "둘 다 레시피는 같은 날 두 끼에 오지 않는다" (`domain/generate-week-plan.b3-24.test.ts`).
- 규칙 2·9와 평가 무게는 지금처럼 메뉴 이름 기준이다. 같은 이름 3쌍(점심만·저녁만)은 한 메뉴다.
- 거절 사유 `lunch_recipes_too_few`·`dinner_recipes_too_few`는 "그 끼니에 쓸 수 있는 활성 레시피(둘 다 포함)가 2개 미만"이다.
- **생성 결과 변화** (시드 19개, 1,800 kcal, 165 g, 테스트로 고정): 규칙 3·5를 통과하는 하루 조합 63/168 → **141/416**, 통과하는 점심·저녁 짝 31 → 71, 규칙 5만 보면 83/224 → 177/540. 생성 반복 검사(시드 1~100)의 규칙 4·5·6·9 통과 수는 옮기기 전과 같다(규칙 5 600/600일, 4·6·9 각 100주). 가벼운 저녁 둘은 점심에도 나온다(100주에 108번). 일요일 저녁 우선(규칙 6)은 줄지 않았다.

### 5.5 옛 TestFlight 빌드가 보는 것 (B3-23 7번)

| 옛 앱이 하는 일 | 결과 |
|---|---|
| 레시피 목록 | `groups`를 그린다. 옮긴 기본 레시피면 점심 12, 저녁 12, 간식 4로 보인다: 둘 다인 9개가 점심·저녁 묶음 모두에 보인다 (같은 레시피, 같은 id). 멈추지 않는다 (늘어난 칸 `meals`·`sections`는 읽지 않는다) |
| 수정 폼 열기 | 한 개 읽기의 `slot`: 끼니 하나면 그 끼니, 둘 다면 `lunch`. 폼에는 "점심"으로 보인다 |
| 둘 다인 레시피를 수정 저장 (`slot: "lunch"` 또는 `"dinner"`를 보내거나 생략) | **둘 다로 남는다.** 옛 `slot`이 지금 끼니 안의 끼니면 끼니를 바꾸지 않는다 |
| 끼니 하나인 레시피에 다른 끼니를 `slot`으로 보냄 | 지금처럼 `slot_locked` (옛 앱은 수정에서 끼니를 바꾸지 못했다) |
| 새 레시피 추가 (`slot` 하나) | 그 끼니만인 레시피가 된다 (점심이면 점심만) |
| 저장 경고 | 둘 다인 레시피는 끼니마다 경고가 와서 같은 항목에 줄이 둘 올 수 있다 (점심·저녁 모두 벗어날 때) |
| AI 초안 (B2-22·B2-33) | `input.slot`(AI가 고른 끼니 하나)을 읽는다. 저장하면 그 끼니만이다. 새 앱은 `input.meals`(점심·저녁 초안은 둘 다, B3-23 9번)를 읽는다 |

테스트: `data/recipes.b3-23.test.ts` "B3-23 7번".

### 5.6 DB와 마이그레이션 (be 다음 사람용)

- `recipes.meal`(not null, CHECK `recipes_meal_check`, `recipes_main_protein_by_meal_check`). 마이그레이션 `0028_recipe_meal_add`(기본값 lunch_dinner로 칸 더하기) → `0029_recipe_meal_fill`(옛 slot을 보고 사용자마다 옮기기, 규칙은 `domain/recipe-meal-move.ts`) → `0030_recipe_meal_only`(기본값 빼기, 옛 slot 칸은 비워 둘 수 있게).
- **옛 `slot` 칸은 남아 있다** (스키마 이름 `legacySlot`). 읽지도 쓰지도 않는다. 옮기기 전 레시피에는 옛 값, 새 레시피에는 null. 칸을 지우는 `DROP COLUMN`은 `db/ci` 파괴적 SQL 검토 목록(deny 경로, 심바 허락)에 한 줄이 필요해 B3-23에 넣지 않았다.
- 기본 레시피(시드)의 `meal`은 `db/seed/recipes.ts`에 적혀 있고(점심만 3·저녁만 3·둘 다 9·간식 4), 이미 있는 사용자를 옮긴 결과와 같은지 `db/recipe-meal-move.b3-23.test.ts`가 본다 (심바·다른 승인된 사용자·신청자·신청서 전 계정).
- 끼니 칸을 쓰는 순수 함수: `servesSlot(meal, slot)`, `slotsOfMeal(meal)` (`domain/recipe.ts`).

## 6. 묶음 가: 레시피 삭제·새 재료·ml·그림 (be-A 몫: B3-21·22·27·29·30·31·34)

공통 규칙은 위 1~4장 그대로다(세션, 사용자별 데이터, 다른 사람의 번호는 "없음"과 같은 응답). 새 주소는 모두 두 계정 섞임 검사(`scripts/mixing-e2e/`)에 들어 있다.

### 6.1 레시피 삭제(숨기기)와 휴지통 (B3-21)

서버 낱말은 "숨기기", 화면 낱말은 "삭제"·"휴지통"이다 (화면 명세(v3) 36장). 표 `recipes`의 칸 `hidden_at`(숨긴 시각, 없으면 숨기지 않음)이다. 마이그레이션 `0031_recipe_hidden`.

| 주소 | 본문 | 결과 (타입) |
|---|---|---|
| `PUT /api/recipes/{recipeId}/hidden` | `{ hidden: boolean }` (`true` 숨기기, `false` 되살리기) | `{ ok: true, hidden }` 또는 200 `invalid_input`(hidden이 참/거짓이 아님)·`not_found` (`SetRecipeHiddenResponse`) |
| `GET /api/recipes/trash` | - | `{ ok: true, view: { recipes: RecipeTrashItem[] } }` (`RecipeTrashResponse`) |

```ts
type RecipeTrashItem = {
  id: number; name: string;
  meals: ("lunch" | "dinner" | "snack")[];   // 쓰일 끼니 (5.1의 `meals`와 같은 모양)
  mainProtein: "beef" | "pork" | "chicken" | "seafood" | "tofu" | null;   // 간식은 null
  isActive: boolean;     // 숨기기 전의 활성 여부. 되살리면 이 값 그대로 목록에 돌아온다
  twoMeals?: boolean;    // 두 끼 레시피인가 (7.1, 목록의 twoMeals와 같은 값). 휴지통 칸의 두 끼 알약. 서버는 늘 보낸다
  hiddenAt: string;      // 숨긴 시각 ISO 8601 (UTC). 앱이 한국 날짜로 바꿔 "12.2(수) 삭제"로 보인다
};
```

- **숨긴 레시피가 빠지는 곳**: `GET /api/recipes`(목록과 묶음의 `activeCount`·`totalCount`), 새로 짜기, 교체 후보(`swapCandidates`), 외식·스킵 해제 채우기, 일요일 초안, 대화가 읽는 레시피 목록. 서버 안에서는 레시피 풀(`loadRecipePool`)이 숨긴 레시피를 "새로 고를 수 없음"(`isActive: false`)으로 넘긴다.
- **그대로 남는 곳**: 이미 식단에 들어간 칸(지난·이번·미래 주), 그 주의 장보기·하루 합계, 평가와 평가 이력. 식단 칸의 레시피 값(`MealRecipeView`)에 **`inTrash: boolean`**이 더해졌다(휴지통 알약, 36.5). 교체 후보·간식 변화의 레시피는 늘 `false`다. 타입은 앱의 기존 시험 자료가 깨지지 않게 `inTrash?`(선택)이고 서버는 늘 보낸다.
- **한 개 읽기**(`GET /api/recipes/{recipeId}`)는 숨긴 레시피도 된다 (레시피 보기 화면, B3-21 6번). `view.recipe.hiddenAt: string | null`이 더해졌다(숨기지 않았으면 `null`, 타입은 `hiddenAt?`).
- **숨긴 레시피는 고칠 수 없다**: `PUT /api/recipes/{recipeId}`와 `PUT …/active`는 200 **`in_trash`**이고 아무것도 바꾸지 않는다. 되살린 뒤 고친다 (화면 명세(v3) 36.0·42.3).
- **숨김과 활성은 따로다**: 숨기기·되살리기는 활성 여부·끼니를 바꾸지 않는다. 비활성 레시피를 숨겼다 되살리면 비활성 그대로다 (3번).
- **두 번 눌러도 된다** (7번): 이미 숨긴 레시피를 또 숨기거나, 숨기지 않은 레시피를 되살리면 `{ ok: true, hidden }`이고 아무것도 바뀌지 않는다(숨긴 시각도 처음 그대로). 화면 명세 36.3 "이미 삭제됨 → 성공과 같이"가 이 경우다.
- **같은 이름 (5번, be 결정: 둘 다 남는다)**: 휴지통에 같은 이름이 있어도 새 레시피를 만들 수 있고, 목록에 같은 이름이 있어도 되살릴 수 있다. 거절 코드는 없다. v1부터 같은 끼니에 같은 이름도 저장되므로(5.3 "입력 경계") 같은 규칙으로 둔다. 그래서 화면 명세 36.6의 두 같은 이름 문구는 **쓰지 않는다**.
- **휴지통 줄의 `twoMeals`** (2026-12-02 fe 요청): 두 끼 레시피(7.1)면 `true`, 아니면 `false`. 타입은 앱의 기존 시험 자료가 깨지지 않게 `twoMeals?`(선택)이고 서버는 늘 보낸다. 옛 TestFlight 빌드는 이 칸을 읽지 않는다(휴지통 화면이 없는 빌드는 주소도 부르지 않는다). 테스트: `data/recipes.b3-25.test.ts`("휴지통의 줄에도 두 끼 표시").
- 휴지통 순서: 숨긴 시각이 늦은 것부터, 같으면 id가 큰 것부터. 휴지통은 저절로 비우지 않는다.
- 시드에서 복사된 레시피도 숨길 수 있다. X가 숨겨도 Y의 같은 이름 레시피는 그대로다 (4번).
- 점심(또는 저녁)에 쓸 수 있는 레시피를 모두 숨기면 새로 짜기는 지금처럼 `lunch_recipes_too_few`·`dinner_recipes_too_few`다. 일요일 초안은 그 사람만 실패로 기록되고 다른 사람의 초안은 만들어진다 (8번).
- **옛 TestFlight 빌드**: 숨기기 주소를 모르므로 숨기지 못한다. 다른 기기(새 빌드)에서 숨긴 레시피는 옛 빌드의 목록에서도 사라지고, 식단 칸에는 그대로 보인다(`inTrash`를 읽지 않아 알약 없음). 옛 빌드가 숨긴 레시피의 수정 폼을 열어 두었다가 저장하면 `in_trash`를 모르는 거절이라 "예상 못 한 오류" 문구가 나온다(멈추지 않는다).

```
PUT /api/recipes/<오징어볶음 id>/hidden   { "hidden": true }
→ 200 { "ok": true, "hidden": true }
GET /api/recipes/trash
→ 200 { "ok": true, "view": { "recipes": [ { "id": <id>, "name": "오징어볶음 + 밥", "meals": ["lunch", "dinner"], "mainProtein": "seafood",
        "isActive": true, "hiddenAt": "2026-12-02T05:12:00.000Z" } ] } }
PUT /api/recipes/<오징어볶음 id>   { ...수정 }
→ 200 { "ok": false, "reason": "in_trash" }
PUT /api/recipes/<오징어볶음 id>/hidden   { "hidden": false }
→ 200 { "ok": true, "hidden": false }
PUT /api/recipes/<Y가 X의 번호>/hidden   { "hidden": true }
→ 200 { "ok": false, "reason": "not_found" }
```

코드: `data/recipe-trash.ts`(`setRecipeHidden`, `getRecipeTrashView`), `data/recipes.ts`(`in_trash`), `domain/recipe-trash.ts`, `app/api/recipes/[recipeId]/hidden/route.ts`, `app/api/recipes/trash/route.ts`. 테스트: `data/recipes.b3-21.test.ts`(1~9번), `app/api/recipes/trash.b3-21.test.ts`(주소와 Y 세션).

### 6.2 휴지통 완전 삭제와 기준 조합 수 (B3-22)

| 주소 | 본문 | 결과 (타입) |
|---|---|---|
| `DELETE /api/recipes/{recipeId}` | - | `{ ok: true }` 또는 200 `not_found`·`not_in_trash`·`recipe_in_use` (`PurgeRecipeResponse`) |
| `GET /api/recipes/{recipeId}/hide-preview` | - | `{ ok: true, view: { current, afterHide } }` 또는 200 `not_found` (`HidePreviewResponse`) |

- **휴지통 목록의 `canPurge: boolean`** (`GET /api/recipes/trash`의 줄마다): 어느 주(과거·이번·미래)의 식단 칸이나 평가가 이 레시피를 가리키면 `false`("쓰인 적 있는 레시피", 화면 명세(v3) 36.4 3번 줄). 기억해 둔 일정은 레시피를 가리키지 않아 세지 않는다.
- **완전 삭제**: 휴지통에 있고(`hidden`) 쓰인 적 없는 레시피만 지운다. 레시피와 그 재료 줄이 지워지고, **재료 자체·그 재료의 쿠팡 상품 저장·상시 재고는 남는다** (1번). 되돌릴 수 없다.
  - `not_in_trash`: 숨기지 않은 레시피 (휴지통을 거쳐야 한다, 3번).
  - `recipe_in_use`: 쓰인 적 있는 레시피. 아무것도 지우지 않는다 (2번). 화면이 막아 보통 오지 않고, 다른 기기에서 그 사이 식단에 들어간 경우에 온다(36.6 표).
  - `not_found`: 없는 번호, 이미 지운 레시피, 다른 사람의 번호, 숫자가 아닌 번호. 두 번 눌러 두 번째가 오면 이 코드다(36.6 "이미 되살렸거나 지워짐 — 거절 코드로 오면").
  - 레시피 줄을 잠그고 확인하므로, 확인과 지우기 사이에 식단 칸이 그 레시피를 가리키게 되는 일은 없다.
- **기준 조합 수** (`hide-preview`): 그 사람의 새로 고를 수 있는 레시피(활성이고 숨기지 않음)와 **지금 하루 기준**(설정)으로, 하루(점심·저녁·간식)를 규칙 3(점심·저녁 주 단백질이 다름)과 규칙 5(하루 기준 충족)에 맞게 짜는 (점심, 저녁, 간식) 조합의 수다. 식단 생성의 첫 단계(`buildDayOptions`)로 세므로 생성과 규칙이 같다. `current`는 지금 값, `afterHide`는 그 레시피를 숨긴 뒤 값이고 **아무것도 바꾸지 않는다**. 이미 숨긴 레시피면 두 값이 같다.
  - 시드 19개·1,800 kcal·165 g의 값 (끼니 고르기 B3-23 뒤): 지금 **141**(규칙 3만 지키는 전체 416). 오징어볶음 숨기면 121, 돼지 목살 구이(점심만) 120, 닭가슴살 스테이크 104, 차돌박이 숙주볶음(저녁만) 131, 셰이크 2스쿱 + 바나나 70. **0이 되는 경우** (C-3 뒤 be가 찾음): 셰이크 2스쿱 둘을 숨긴 뒤(3) 저녁만인 소고기 등심 + 밥을 숨기면 0. 단백질 기준 200 g이면 2, 210 g이면 0이다.
  - **시간 한도**: 점심·저녁 각 50개·간식 10개에서 계산 200 ms 안 (테스트 `domain/daily-combos.test.ts`. 실측은 수 ms). DB 읽기 두 번(레시피 풀, 설정)이 더해진다. 앱의 기다림 한도 5초(36.1)보다 훨씬 짧다.
  - 앱은 이 숫자를 그대로 쓰고 계산하지 않는다 (36.2).
- **계정 삭제**: 휴지통의 레시피도 그 사람의 다른 레시피처럼 지워진다 (8번, `data/account-deletion.b3-15.test.ts`의 표마다 세기에 숨긴 레시피가 들어 있다).
- **옛 TestFlight 빌드**: 이 두 주소를 부르지 않는다. 휴지통 목록의 `canPurge` 칸이 더해진 것은 옛 빌드와 상관없다(휴지통 화면이 없다).

```
DELETE /api/recipes/<새우 볶음 id>          (숨기지 않음)
→ 200 { "ok": false, "reason": "not_in_trash" }
DELETE /api/recipes/<오징어볶음 id>         (숨김, 지난 주 칸에 있음)
→ 200 { "ok": false, "reason": "recipe_in_use" }
DELETE /api/recipes/<새우 볶음 id>          (숨김, 쓰인 적 없음)
→ 200 { "ok": true }
GET /api/recipes/<오징어볶음 id>/hide-preview
→ 200 { "ok": true, "view": { "current": 141, "afterHide": 121 } }
```

코드: `data/recipe-trash.ts`(`purgeRecipe`, `getHidePreview`), `domain/daily-combos.ts`(`countStandardDayCombos`, `previewHide`), `app/api/recipes/[recipeId]/route.ts`(DELETE), `app/api/recipes/[recipeId]/hide-preview/route.ts`. 테스트: `data/recipe-trash.b3-22.test.ts`, `domain/daily-combos.test.ts`, `app/api/recipes/purge.b3-22.test.ts`.

### 6.3 ml 단위 (B3-30)

재료 단위(`IngredientUnit`, `domain/ingredient.ts`의 `INGREDIENT_UNITS`)에 **`"ml"`**를 더했다 (순서: g, ml, 개, 모, 봉, 스쿱, 쪽). DB 검사 `ingredients_unit_check`도 같다 (마이그레이션 `0032_ingredient_unit_ml`). 주소와 본문 모양은 그대로다.

- **만들기**: 레시피 저장의 새 재료 줄(`kind: "new"`)에 `unit: "ml"`. 시드 재료의 단위는 바뀌지 않았다 (액체 시드 재료가 없다. 심바 계정의 간장·맛술은 B3-32에서 따로 옮긴다).
- **영양**: ml 재료의 기준 분량은 **100 ml** (`nutrition.basis = { amount: 100, unit: "ml" }`). "재료로 계산"은 g처럼 100 ml당 값 × 분량 ÷ 100이다. 합계 자릿수 규칙은 그대로(다 더한 뒤 정수 반올림, api-v2 5.3): 간장 100 ml당 57 kcal·8.8 g × 30 ml = 17.1 kcal·2.64 g → 응답 17·3.
- **장보기**: 보통 품목처럼 `kind: "quantity"`, `unit: "ml"`, `neededAmount`(ml 합계). 묶음이 없으면 살 양 = 필요량(참기름 15·30·45 ml → 90 ml). 상시 재고면 `stock_check`.
- **쿠팡 채울 수량**: g와 같은 "필요량의 90%" 규칙 (291행). 1개의 양 500 ml이면 필요량 450 → 1, 500 → 1, 1,000 → 2, 1,100 → 2, 1,120 → 3, 50 → 1. 필요량 1,000·1개의 양 450이면 2(딱 90%). 상시 재고는 `null`.
- **쿠팡 검색어**: ml 재료에는 무게·용량을 붙이지 않는다 (g만, `domain/coupang-weight.ts`).
- **1개의 양**(api-v2 5.5 쿠팡 상품 저장): ml 재료는 ml 값 그대로 (`500`). 범위·자릿수는 api-v2 5.5 그대로(0 초과 99,999.99 이하, 소수 둘째 자리).
- **분량 상한** (화면 명세(v3) 41장의 {상한}): 레시피 재료 줄 분량은 0.01 ~ **999,999.99**, 소수 둘째 자리까지 (api-v2 5.3 "입력 경계"와 같다. ml도 같다). 숟가락 도움 단추가 이 값을 넘기면 앱이 막는다.
- **대화**: 읽기 도구(장보기·레시피·재료 영양)가 `unit: "ml"`과 숫자를 그대로 준다. 재료 영양 도구 설명에 "ml 재료는 100 ml"를 더했다.
- 같은 입력·같은 난수 시드로 만든 식단과 장보기는 ml 재료가 없으면 전과 같다 (식단 생성은 단위를 보지 않고, 장보기는 g 규칙을 ml에만 넓혔다. 기존 장보기·채울 수량 테스트가 그대로 통과).
- **옛 TestFlight 빌드**: 단위 고르기에 ml가 없어 ml 재료를 만들지 못한다. 다른 기기에서 만든 ml 재료는 장보기에 `90ml`(띄어쓰기 없이)로, 레시피 폼의 영양 기준에 `1ml`로 보인다(옛 빌드는 g만 100 단위로 적는다 — 값은 100 ml당이라 기준 글자만 틀림). 멈추지는 않는다. 지금 확장(재빌드 전)은 상품 저장 폼의 도움말이 "개수"로 나온다(값은 ml로 넣으면 된다). fe의 F3-21이 고친다.

코드: `domain/ingredient.ts`(`isMeasuredUnit`), `domain/ingredient-nutrition.ts`, `domain/recipe-nutrition.ts`, `domain/coupang-product.ts`(`fillQuantityOf`). 테스트: `domain/ml-unit.b3-30.test.ts`, `data/ml-unit.b3-30.test.ts`.

### 6.4 재료만 만들기와 분량 없는 새 재료 (B3-29)

| 주소 | 본문 | 결과 (타입) |
|---|---|---|
| `POST /api/staples` | `{ name: string, category: "protein" \| "carb" \| "veg_seasoning" }` | `{ ok: true, ingredient: { id, name, removable: true, noAmount: true } }` 또는 200 `invalid_input`(+ `errors: [{ field: "name" \| "category", code }]`)·`name_taken` (`CreateStapleIngredientResponse`) |

- **설정의 새 재료**는 늘 **분량 없는(단위 없는) 재료**로 생기고 **상시 재고**에 들어간다. 쿠팡 검색어는 이름이다. 묶음·영양 값은 없다. 장보기에는 그 주 식단과 상관없이 `stock_check`("재고 확인")로 오고, `GET /api/ingredients`(레시피 폼 재료 목록)에 `unit: null, noAmount: true`로 나온다.
- **이름 규칙**: 앞뒤 공백을 떼고 **그 사람 안에서** 비교한다(`" 간장 "` = `"간장"`). 같은 이름이 있으면 `name_taken`(상시 재고인지 아닌지는 앱이 받은 `GET /api/staples`의 두 목록으로 가른다, 화면 명세(v3) 40.1). 다른 사람의 같은 이름과는 상관없다. **이름 상한 40자**(이모지 하나가 1자, 레시피 이름과 같음): be가 정한 값이다 — 그 전에는 서버의 재료 이름 상한이 없었다. 같은 상한을 레시피 폼 새 재료 줄에도 걸었다(`lineErrors`의 `newName` `too_long`). 이미 있는 재료 이름은 그대로 둔다.
- 항목 오류 코드: `name` — `required`(빠짐·빈 글자·공백뿐), `not_text`, `too_long`. `category` — `required`, `invalid_choice`.
- **레시피 폼 새 재료 줄의 "분량 없음"**: `{ kind: "new", unit: "none", amount: null, … }`. 단위 없는 재료로 만들고 **상시 재고로** 넣는다(기본 품목은 아니다). 레시피 줄의 분량은 `null`이다.
  - **분량을 함께 보내면 거절**: 그 줄 `lineErrors: [{ field: "amount", code: "not_allowed" }]`, 아무것도 저장하지 않는다 (기존 분량 없는 재료 줄과 같은 규칙, 화면 명세(v3) 40.3 "옛 빌드·대화에서 오면").
  - **영양 값을 함께 보내면 무시**한다(저장하지 않음, 거절 아님). 분량 없는 재료는 영양 계산에 쓰이지 않는다 (10번). "재료로 계산"에서는 `noAmountIngredients`에 들어간다.
  - AI 레시피 초안은 지금처럼 새 재료의 단위가 없으면 단위 칸을 비워 준다(사람이 고른다). "분량 없음"으로 바로 채우지 않는다 (be 판단: 초안이 저절로 상시 재고를 늘리지 않게).
- **기본 품목**: 시드의 분량 없는 재료 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)만이다. DB 칸 `ingredients.is_fixed_staple`(마이그레이션 `0033_ingredient_fixed_staple` + 데이터 `0034_seed_fixed_staple`: 이미 있는 사용자의 단위 없는 재료 = 그 5개를 표시. 그 전에는 사용자가 분량 없는 재료를 만들 길이 없었다). 새 사용자는 승인 때 시드가 같은 값으로 넣는다(테스트 `db/fixed-staple-migration.b3-29.test.ts`가 둘을 비교한다). DB 검사 `ingredients_fixed_staple_check`: 기본 품목은 단위가 없고 늘 상시 재고다. 옛 검사 `ingredients_unitless_is_staple_check`(단위 없으면 늘 상시 재고)는 지웠다.
- **상시 재고 넣기·빼기** (`PUT /api/staples/{ingredientId}`, 바뀐 것): `not_removable`은 **기본 품목 5개만**이다. 사용자가 만든 분량 없는 재료는 뺄 수 있고 다시 넣을 수 있다. 빼고 넣기를 되풀이해도 재료는 하나이고 레시피 줄은 그대로다. 뺀 재료가 든 확정 식단의 장보기는 6.5의 새 줄이다.
- **`GET /api/staples`의 줄에 `noAmount: boolean`**이 더해졌다 (`staples[]`와 `options[]` 모두). 기본 품목은 지금처럼 맨 앞 `removable: false`, 사용자가 만든 분량 없는 재료는 `removable: true`(해제 확인 창에 `noAmount`를 쓴다, 40.2). 뺀 분량 없는 재료는 `options`에 `noAmount: true`로 온다(메뉴 부제 "분량 없음"). 타입은 `noAmount?`(선택), 서버는 늘 보낸다.
- 레시피 저장에서 상시 재고가 아닌 분량 없는 재료(뺀 맛술)를 기존 재료 줄로 넣어도(분량 없이) 상시 재고로 되돌리지 않는다 (7번).
- **레시피 폼 재료 목록의 `isStaple`** (2026-12-02 fe 요청): `GET /api/ingredients`의 줄과 `GET /api/recipes/{recipeId}`의 `view.ingredients[]`(둘 다 `RecipeFormIngredient`)에 **`isStaple: boolean`**(지금 그 사람의 상시 재고인가)이 더해졌다. 두 응답이 같은 함수(`loadFormIngredients`)라 늘 같은 값이다. `noAmount`는 "단위 없는 재료"라는 뜻만 남는다: 뺀 맛술은 `noAmount: true, isStaple: false`, 기본 품목 5개는 늘 둘 다 `true`, 상시 재고로 넣은 양파는 `noAmount: false, isStaple: true`. 앱은 기존 재료 줄에 `noAmount && isStaple`이면 "분량 없음 · 상시 재고", `noAmount`만이면 "분량 없음"을 보이면 된다. 넣은 곳을 `GET /api/staples`가 아니라 폼 재료 목록으로 고른 이유(be 판단): 폼은 이미 이 목록을 받으므로 요청을 하나 더 부르지 않아도 되고, 상시 재고 화면과 폼이 서로 다른 시점의 두 응답을 맞춰 볼 필요가 없다. 상시 재고를 바꾼 뒤 앱이 이 목록을 다시 읽게 하는 것(캐시 무효화)은 fe 몫이다. 타입은 앱의 기존 시험 자료가 깨지지 않게 `isStaple?`(선택)이고 서버는 늘 보낸다. **옛 TestFlight 빌드**는 `isStaple`을 읽지 않으므로 뺀 분량 없는 재료 줄을 지금처럼 "분량 없음 · 상시 재고"로 보인다(글자만 틀리고 저장 값은 같다: 분량 `null`, 상시 재고로 되돌리지 않음, 7번). 테스트: `data/staples.b3-29.test.ts`("레시피 폼 재료 목록의 isStaple"), 섞임: `app/api/mixing-recipes.b3-10.test.ts` 2번, `scripts/mixing-e2e/check.ts`(Y·X의 양파 `isStaple`).
- 대화의 상시 재고 넣기·빼기(B2-29)는 같은 함수라 같은 규칙이다: "맛술 빼 줘"는 적용되고 "김치 빼 줘"는 `not_removable`. 대화로 새 재료를 만드는 길은 없다 (9번).
- **옛 TestFlight 빌드**: 새 재료 만들기 주소와 "분량 없음" 단위를 모른다. 상시 재고 카드의 `noAmount`는 읽지 않는다. 사용자가 만든 분량 없는 재료에도 해제 단추가 보이고(옛 빌드는 `removable`로 단추를 가른다) 확인 창 없이 바로 빠진다. 기본 품목 해제의 거절 문구는 옛 문장("분량을 정하지 않는 품목은 해제할 수 없습니다")이다.

```
POST /api/staples   { "name": " 간장 ", "category": "veg_seasoning" }
→ 200 { "ok": true, "ingredient": { "id": <id>, "name": "간장", "removable": true, "noAmount": true } }
POST /api/staples   { "name": "간장", "category": "veg_seasoning" }
→ 200 { "ok": false, "reason": "name_taken" }
POST /api/staples   { "name": "", "category": "sauce" }
→ 200 { "ok": false, "reason": "invalid_input", "errors": [ { "field": "name", "code": "required" }, { "field": "category", "code": "invalid_choice" } ] }
PUT /api/staples/<맛술 id>   { "isStaple": false }
→ 200 { "ok": true, "isStaple": false }
PUT /api/staples/<김치 id>   { "isStaple": false }
→ 200 { "ok": false, "reason": "not_removable" }
```

코드: `data/staples.ts`(`createStapleIngredient`), `domain/staple-settings.ts`(`parseNewStapleIngredient`), `domain/recipe-input.ts`(`NO_AMOUNT_UNIT`), `db/migrations/*_ingredient_fixed_staple.sql`·`*_seed_fixed_staple.sql`. 테스트: `data/staples.b3-29.test.ts`(1~11번), `db/fixed-staple-migration.b3-29.test.ts`, `app/api/staples/new-ingredient.b3-29.test.ts`.

### 6.5 분량 없는 살 것 줄 (B3-34)

`GET /api/weeks/{weekStart}/shopping-list`의 품목(`ShoppingItemView`)에 **세 번째 종류 `kind: "no_amount"`**가 더해졌다. 주소와 본문 모양은 그대로다.

```ts
// 품목 하나 (공통 칸: ingredientId, name, category, coupangUrl, coupangProduct, usages, haveAtHome)
| { kind: "quantity"; unit: IngredientUnit; neededAmount: number; purchase: Purchase }   // 보통 줄 (그대로)
| { kind: "no_amount"; unit: null }                                                     // 분량 없는 살 것 (새)
| { kind: "stock_check"; unit: IngredientUnit | null }                                  // 재고 확인 (그대로)
```

- **언제 나오나**: 상시 재고에서 뺀 분량 없는 재료(사용자가 만든 것, 6.4)가 그 주 **확정** 식단의 레시피 칸에 쓰일 때. 이름만 있고 `neededAmount`·`purchase`가 없으며 `unit`은 늘 `null`이다. 카테고리는 재료의 카테고리다.
- 여러 레시피·여러 끼니에 있어도 **한 줄**이다. `usages`(합산 내역)는 보통 줄처럼 끼니마다 오고 `amount`는 `null`이다.
- 쓰는 레시피가 없으면 줄이 없다. 외식·스킵으로 바뀐 칸의 레시피는 세지 않는다. 확정 뒤 교체로 들어오거나 빠지면 다음 읽기에 바로 반영된다. 남은 끼니 칸(B3-26)은 그 칸 원래 메뉴의 재료를 빼는 규칙을 be-B가 장보기 합산에 넣으면 이 줄에도 그대로 적용된다(같은 합산 함수).
- 다시 상시 재고에 넣으면 어느 주든 `stock_check`로 돌아온다. 기본 품목 5개는 늘 `stock_check`이고 이 종류로 나오지 않는다. 분량 없는 재료가 모두 상시 재고인 사용자는 목록이 이 티켓 전과 같다.
- **순서**: 카테고리 묶음 안에서 `quantity` → `no_amount` → `stock_check` (사야 하는 것이 먼저, 화면 명세(v3) 40.4).
- **쿠팡** (5번, be 확인: 팀 기본값 6-1 그대로 받음): 저장한 상품이 있으면 `coupangProduct: { url, unitAmount: null, fillQuantity: 1 }`이다(필요량을 셀 수 없어 한 개, 더 필요하면 사람이 쿠팡에서 고친다). 확장 "모두 담기" 대상이 될 수 있는 값이다. 저장한 상품이 없으면 `coupangProduct: null`이고 `coupangUrl`은 검색 주소(무게·용량을 붙이지 않음). 다른 선택지(채우지 않고 상품 화면만, "모두 담기"에서 뺌)를 고르지 않은 이유: 사용자가 일부러 상시 재고에서 뺐다는 것은 "살 것"이라는 뜻이라 담기에서 빼면 줄의 뜻과 어긋난다.
- **집에 있음 체크** (6번): 보통 줄과 같다 (`PUT …/shopping-checks/{ingredientId}`).
- **대화** (8번): 읽기 도구 `read_shopping_list`는 이 줄을 `{ name, category, kind: "no_amount", haveAtHome }`로 준다(숫자 없음). 도구 설명에 "이름만 말하고 숫자를 붙이지 않는다"를 더했다. 할 일 목록의 장보기 변화(확인 화면)는 지금처럼 분량 있는 줄만 비교한다(이 줄은 변화 목록에 나오지 않는다).
- **옛 TestFlight 빌드** (9번): `kind`를 `quantity`인지로만 가르므로 이 줄을 **"재고 확인" 알약 줄**로 그린다(살 양 없음). 개수 줄의 "살 것"·"재고 확인" 어느 쪽에도 세지 않는다. 멈추지 않는다. **지금 확장(재빌드 전)**: `stock_check`가 아니라서 저장한 상품이 있으면 "모두 담기" 대상에 수량 1개로 들어가고(팀 기본값과 같은 결과), 없으면 "상품 없음"으로 센다. 줄 모양은 살 양 없이 보인다. 이 묶음에서 확장 코드 한 줄을 바꿨다: `extension/src/cart-targets.ts`의 `cartUnitOf`가 단위 `null`을 받는다(타입만, 결과는 전처럼 "개"). 화면은 fe의 F3-24가 고친다.

```
GET /api/weeks/2026-12-07/shopping-list     (맛술을 뺀 X, 수요일 점심 제육볶음 확정)
→ … { "ingredientId": <맛술 id>, "name": "맛술", "category": "veg_seasoning", "kind": "no_amount", "unit": null,
      "coupangUrl": "https://www.coupang.com/np/search?q=%EB%A7%9B%EC%88%A0…", "coupangProduct": null,
      "usages": [ { "date": "2026-12-09", "weekday": "wed", "slot": "lunch", "recipeName": "제육볶음 + 밥", "amount": null } ],
      "haveAtHome": false } …
(맛술에 쿠팡 상품 저장) → "coupangProduct": { "url": "https://www.coupang.com/vp/products/…", "unitAmount": null, "fillQuantity": 1 }
```

코드: `domain/shopping-list.ts`(`toItem`), `domain/shopping-list-view.ts`(`coupangProductOf`), `data/assistant/read-tools.ts`. 테스트: `data/shopping-list.b3-34.test.ts`(1~8, 11번).

### 6.6 레시피 그림을 정할 값 (B3-27)

그림은 앱이 정한다: 점심·저녁 레시피는 **주 단백질**(`beef`·`pork`·`chicken`·`seafood`·`tofu` → `docs/icon/recipe/`의 소·돼지·닭·물고기·두부), 간식 레시피는 **`mainProtein: null`**(간식 그림). DB 검사가 "간식이면 주 단백질 없음, 점심·저녁이면 있음"을 지키므로 `null`은 곧 간식이다. 모르는 값이 오면 앱은 빈 자리로 그린다(화면 명세(v3) 39.1).

| 응답 | 값 | 상태 |
|---|---|---|
| 식단 주 읽기 `GET /api/weeks/{weekStart}/plan`의 레시피 칸 `meals[].recipe` | `mainProtein` | **더함** (B3-27). 교체 후보 `swapCandidates[].recipe`, 간식 변화 `snackChange.from/to`, 교체 결과(`PUT /api/meals/…/recipe`의 `snackChange`)도 같은 모양(`MealRecipeView`)이라 함께 온다. 타입은 `mainProtein?`(선택), 서버는 늘 보낸다 |
| 위젯·7일 훑어보기 | 위 식단 주 읽기의 값을 쓴다 (api-v2 10.2) | 더함(위와 같음) |
| 레시피 목록 `GET /api/recipes` | `recipes[].mainProtein`, `slot` | **이미 옴** (v1) |
| 레시피 한 개 읽기 `GET /api/recipes/{recipeId}` | `view.recipe.mainProtein`, `slot` | **이미 옴** (v1) |
| 휴지통 `GET /api/recipes/trash` | `recipes[].mainProtein`, `meals` | 6.1에서 처음부터 넣음 |

- 레시피의 주 단백질을 고치면(돼지 → 닭) 다음 읽기부터 그 레시피가 든 모든 칸에 새 값이 온다. 칸은 레시피 id만 가리킨다 (2번).
- 외식·스킵·치팅 칸은 `recipe: null`이라 그림 값이 없다 (3번).
- **옛 TestFlight 빌드**: 더해진 칸을 읽지 않는다. 바뀌는 것 없음.

테스트: `data/recipe-icon.b3-27.test.ts`. 앱 타입 검사(mobile tsc) 통과.

### 6.7 AI 레시피 초안의 ml 옮기기 (B3-31)

주소와 응답 모양은 그대로다 (대화 입력의 레시피 초안, api-v2 10.13). 바뀐 것은 AI 지시문과 구조화 출력의 설명이다 (`data/ai/recipe-draft-model.ts`의 `RECIPE_DRAFT_SYSTEM`, `domain/recipe-draft.ts`).

- **새 재료의 단위**: 액체(간장·맛술·식초·기름·물엿·물·육수 등)는 **ml**, 숟가락·컵은 1큰술 = 15 ml, 1작은술 = 5 ml, 1컵 = 200 ml로 옮긴다(291행). 가루·장(고춧가루·설탕·소금·후추·고추장·된장 등)은 **g**로 무게를 추정한다. 새 ml 재료의 영양 추정은 **100 ml당**이다.
- **기존 재료**는 지금처럼 그 재료의 단위로 적게 한다. 기존 재료가 아직 g(심바 계정의 간장, B3-32 전)인데 AI가 ml로 주면 지금처럼 그 줄의 분량을 비우고 `notes.unitMismatchIngredients`에 이름을 넣는다(폼에서 채움, 서버 오류 아님).
- **만드는 법**은 원문 표기 그대로다("간장 2큰술"). 단위를 바꾸는 것은 재료 줄뿐이다.
- AI 꺼짐·동의 전이면 지금처럼 거절되고 AI 서비스가 불리지 않는다(B3-13 그대로, `ai_disabled`·`ai_consent_required`).
- **실제 호출 확인(2번)은 하지 않았다 — 미확인.** 이 묶음은 실제 AI 호출을 하지 않기로 했다(리더십 지시). 허락을 받으면 be가 아래 다섯 문장을 실제 모델에 보내 결과(단위·분량·만드는 법)를 이 절에 붙인다. 기대와 다르면 지시문을 고쳐 다시 본다.
  1. "간장 2큰술, 맛술 1큰술, 물 1컵, 고춧가루 1큰술, 설탕 1작은술로 돼지고기 간장조림" (기대: 새 재료면 30·15·200 ml, 고춧가루·설탕 g, 만드는 법에 "2큰술" 그대로)
  2. "참기름 1작은술, 식초 2큰술 넣은 오이무침 말고 닭가슴살 냉채" (5 ml·30 ml)
  3. "올리고당 1/2컵, 진간장 3큰술 닭조림" (100 ml·45 ml)
  4. "고추장 1큰술, 된장 1/2큰술 찌개" (둘 다 g. 고추장은 기존 재료(분량 없음)라 분량 없이 기존 줄)
  5. "우유 200ml 바나나 셰이크" (간식, 우유 200 ml)

테스트(가짜 AI): `data/assistant/recipe-draft.b3-31.test.ts`(지시문의 규칙, ml 새 재료 줄과 저장 뒤 100 ml 기준, 기존 g 간장의 분량 비우기, 만드는 법 원문).

**BUG-GA-1 고침 (2026-12-03, qa-report-v3 QA3-02 7·10절)**
- 원인: "닭가슴살 냉채 레시피 추가해 줘. … 참기름 1작은술, 식초 2큰술 넣어."에 대화 AI가 `propose_recipe_draft`의 `source: "menu"`(메뉴 이름만)를 골랐다. 대화 지시문이 `pasted_text`를 "재료와 분량이 적힌 **긴** 글"로만 적어 두었기 때문이다. 그래서 초안 AI에는 "메뉴: 닭가슴살 냉채"만 갔고, 적힌 재료를 보지 못한 채 재료를 새로 골랐다(참기름·된장 빠짐, 오이·간장 등 더함, "찌개" → "돼지고기 김치찌개").
- 고친 곳
  1. 서버 검사 (`data/assistant/proposal.ts` `listsIngredientAmounts`): 문장에 "숫자 + 분량 단위"(큰술·작은술·컵·ml·g·개·모·스쿱 등, "반 큰술" 포함)가 있으면 AI가 `menu`를 골라도 **문장 전체를 `<자료>`로** 넘긴다. 메뉴 이름만인 문장("닭갈비 추가해 줘", "3분 카레", "2인분 닭갈비")은 그대로 메뉴 이름 길이다.
  2. 대화 지시문(`ASSISTANT_SYSTEM`)과 도구 설명: 재료나 분량이 하나라도 적힌 문장은 길이와 상관없이 `pasted_text`.
  3. 초안 지시문(`RECIPE_DRAFT_SYSTEM`)과 구조화 출력 설명(`domain/recipe-draft.ts`): 원문에 재료가 적혀 있으면 적힌 재료만, 하나도 빠뜨리지 않고, 적힌 분량은 단위만 바꾸고 숫자 그대로, 이름은 원문 메뉴 이름 그대로(+ 밥만 붙임). 메뉴 이름만이면 AI가 재료를 고른다(그대로).
- 테스트: `data/assistant/recipe-draft.bug-ga-1.test.ts`(분량 문장 판별, menu를 골라도 자료로 넘김, 메뉴 이름 길 유지, 지시문 문장 고정).
- 실제 호출(개발 서버·개발 DB, 요청 4개·Claude 8번, 약 $0.12)
  - 6.7-2 냉채: "닭가슴살 냉채 + 밥", 닭가슴살 150 g(기존), **참기름 5 ml**, **식초 30 ml**, 현미밥. 더한 재료 없음.
  - 6.7-4 찌개: "**찌개 + 밥**", 고추장(기존, 분량 없음), **된장 9 g**, 현미밥.
  - 메뉴 이름만 "닭갈비 레시피 추가해 줘": AI가 재료를 고름(닭가슴살·양파·양배추 등). 그대로.
  - 셰이크 "바나나 셰이크 레시피 추가해 줘. 우유 200ml 넣어.": 바나나 1개, **우유 200 ml**, 단백질 파우더 1스쿱(원문에 없음) → 아래 둘째 고침.
- **둘째 고침 (리더십 A)**: 초안 지시문에 "메뉴 이름에 든 재료는 넣는다. 그 밖에 적히지 않은 재료(단백질 파우더 등)는 더하지 않는다."를 더했다(테스트로 문장 고정). 실제 호출 2요청·Claude 4번, 약 $0.079.
  - 냉채 다시: "닭가슴살 냉채 + 밥", 닭가슴살 150 g, 참기름 5 ml, 식초 30 ml, 현미밥. 그대로 기대대로.
  - 셰이크 다시: "바나나 셰이크", 바나나 1개, 우유 200 ml. **단백질 파우더 없음.**

## 7. 묶음 가: 두 끼 레시피와 남은 끼니 (B3-25·B3-26, be-B)

### 7.1 두 끼 레시피 (B3-25)

- 레시피 저장 본문에 `twoMeals?: boolean`. 켜면 재료·분량·영양 값(kcal·proteinG·carbG·fatG)은 **두 끼 몫**으로 넣는다 (팀 기본값 3번). 생략하면 추가는 꺼짐, 수정은 지금 값 그대로.
- 점심·저녁 레시피에만 켤 수 있다. 간식에 켜면 `mealsErrors: [{ field: "twoMeals", code: "not_allowed" }]`, 참/거짓이 아니면 `invalid_choice` (5.2의 `mealsErrors`에 `field`가 하나 늘었다). DB도 막는다(`recipes_two_meals_not_snack_check`).
- **한 끼 몫 = 반, 정수, .5는 올림** (`domain/recipe.ts` `perMealValue`): 1,400 → 700, 1,401 → 701, 단백질 101 → 51. 값이 없으면(null) null.
- 응답
  - 레시피 한 줄(목록 `groups`·`sections`, 한 개 읽기 `recipe`)에 `twoMeals`와 `perMeal: { kcal, proteinG, carbG, fatG }`가 늘 온다. `kcal` 등은 폼에 넣은 값(두 끼 몫) 그대로이고, 목록·레시피 보기에 보일 값은 `perMeal`이다. 두 끼가 아니면 `perMeal`은 위 값과 같다.
  - 식단 칸·교체 후보·간식 변화의 레시피 값(`MealRecipeView`)은 처음부터 **한 끼 몫**이고 `twoMeals`가 늘 온다 (38.2 "두 끼" 알약).
  - 재료로 계산(`POST /api/recipes/nutrition-estimate`)의 `estimate`에 `perMeal`이 늘 온다 (네 합계의 반). 네 합계는 두 끼 몫 그대로다.
  - 저장 경고(`warnings`)는 한 끼 몫으로 판정한다 (1,400 kcal → 700 kcal로 점심 범위 안이라 경고 없음).
- 하루 합계·규칙 5 판정·생성·교체 후보·외식 해제 채우기·기준 조합 수(휴지통 확인 창)는 모두 한 끼 몫이다 (`loadRecipePool`이 반을 넘긴다). 수정하면 이미 들어간 칸에도 바로 반영된다 (SPEC 3장).
- 장보기: 두 끼 레시피가 든 칸(처음 끼니)마다 두 끼 몫 재료가 한 번 들어간다. 생성은 남은 끼니 칸을 만들지 않는다 (7.2에서 사용자가 고른다).
- 장보기 합산 내역 줄(`ShoppingUsage`, `GET /api/weeks/{weekStart}/shopping-list`의 품목 `usages`)에 `twoMeals: boolean`이 늘 온다 (design-v3 38.7 "두 끼" 표시). 그 끼니의 레시피가 두 끼 레시피면 `true`이고, 남은 끼니 칸은 줄이 없으므로 `true`인 줄은 늘 처음 끼니이며 `amount`는 두 끼 몫이다. 예: `{ "date": "2026-12-09", "weekday": "wed", "slot": "lunch", "recipeName": "두부 김치찌개 + 밥", "amount": 260, "twoMeals": true }`. 타입은 앱의 옛 테스트 값 때문에 선택 칸(`twoMeals?`)이고 없으면 `false`로 본다. 앱·확장·대화가 같은 합산 함수(`domain/shopping-breakdown.ts`)를 쓰지만, 확장은 `usages`를 그리지 않고 대화의 `read_shopping_list`는 `usages`를 AI에게 넘기지 않아 둘 다 바뀌는 것이 없다.
  - **옛 TestFlight 빌드**: `twoMeals`를 읽지 않는다. 합산 내역 줄은 전처럼 "수 점심 · 두부 김치찌개 + 밥 · 260 g"(두 끼 몫 분량, 표시 없음)으로 보인다. 멈추지 않는다.
- **옛 TestFlight 빌드**: `twoMeals`·`perMeal`을 읽지 않는다. 두 끼 레시피는 목록·수정 폼에 두 끼 몫(예: 1,400 kcal)으로 보이고, 식단 칸에는 한 끼 몫(700 kcal)으로 보인다. 옛 빌드가 수정 저장하면(`twoMeals`를 보내지 않음) 두 끼 표시는 그대로다. 멈추지 않는다.
- DB: `recipes.two_meals` (boolean, 기본 false). 마이그레이션 `0035_recipe_two_meals`.

### 7.2 남은 끼니 고르기·옮기기·되돌리기 (B3-26)

주소의 칸은 **처음 끼니 칸**(두 끼 레시피가 든 칸)이다. 두 주소 모두 세션이 필요하고 결과는 200이다.

```
GET /api/meals/{date}/{slot}/leftover
PUT /api/meals/{date}/{slot}/leftover   본문 { "targetDate": "2026-12-10", "targetSlot": "dinner" }
```

**GET 응답** (`LeftoverTargetsResult`, `domain/leftover.ts`)

```json
{ "ok": true,
  "firstMeal": { "date": "2026-12-09", "slot": "lunch", "recipe": { "id": 6, "name": "두부 김치찌개 + 밥", "kcal": 700, "proteinG": 50, "mainProtein": "tofu", "inTrash": false, "twoMeals": true } },
  "current": null,
  "targets": [
    { "date": "2026-12-09", "slot": "dinner", "ok": true, "warnings": ["same_day"], "isCurrent": false },
    { "date": "2026-12-10", "slot": "lunch", "ok": true, "warnings": ["consecutive_days"], "isCurrent": false },
    { "date": "2026-12-11", "slot": "dinner", "ok": false, "reason": "not_recipe_cell" },
    { "date": "2026-12-13", "slot": "lunch", "ok": false, "reason": "not_recipe_cell" } ] }
```

- `targets`: 처음 끼니보다 뒤의 그 주 점심·저녁 칸 전부 (날짜순, 점심 → 저녁). 처음 끼니 자신·앞 칸·간식·다음 주 칸은 목록에 없다. 넣을 수 없는 칸(치팅·외식·스킵)은 `ok: false, reason: "not_recipe_cell"`으로 들어 있다 (design-v3 38.4 "넣을 수 없음").
- `ok: true`인 칸이 하나도 없으면 "넣을 수 있는 칸이 없습니다"다. 처음 끼니가 일요일 저녁이면 `targets: []` (B3-26 14번).
- `warnings` (막지 않는다): `consecutive_days`(다음 날 칸, "이틀 연속"), `same_day`(같은 날 칸), `replaces_two_meal`(다른 두 끼 레시피의 처음 끼니 칸, "다른 두 끼 메뉴"). 여럿이면 이 순서로 온다.
- `isCurrent`: 지금 이 처음 끼니의 남은 끼니 칸 (옮기기 시트의 "지금 남은 끼니").

**PUT 응답** (`PlaceLeftoverResult`)

```json
{ "ok": true, "warnings": ["consecutive_days"], "unchanged": false,
  "replaced": { "id": 3, "name": "제육볶음 + 밥", "kcal": 700, "proteinG": 45, "mainProtein": "pork", "inTrash": false, "twoMeals": false },
  "verdict": { "status": "met", "kcal": 1745, "proteinG": 145, "reasons": [] },
  "refills": [] }
```

- `replaced`: 넣은 칸의 원래 메뉴 (빠진 메뉴, 장보기에서 그 재료가 빠진다). `verdict`: 넣은 날의 합계와 판정 (기준 벗어남이면 38.5 `warn` 알림).
- `refills`: 다시 채운 칸. 옮기기면 옛 칸, 고른 칸이 다른 두 끼 레시피의 처음 끼니였으면 그 레시피의 남은 끼니 칸. 칸마다 `{ date, slot, recipe, snackChange }`이고 `recipe`가 null이면 규칙을 지키는 메뉴가 없어 원래 메뉴의 보통 칸으로 남겼다 (아주 드묾).
- `unchanged: true`: 이미 그 칸이 남은 끼니 칸이었다. 아무것도 바뀌지 않았다.

**거절 사유** (`{ ok: false, reason }`, 아무것도 바뀌지 않는다)

| reason | 언제 |
|---|---|
| `invalid_input` | 본문의 `targetDate`·`targetSlot` 모양이 틀림 (주소가 틀리면 400 `invalid_input`) |
| `past_week` | 처음 끼니가 과거 주 |
| `no_plan` | 그 주 식단이 없음 |
| `not_two_meal` | 주소의 칸이 두 끼 레시피의 처음 끼니가 아님 (보통 칸, 남은 끼니 칸, 치팅·외식·스킵, 두 끼 표시가 꺼짐) → 38.5 "이 메뉴는 이제 두 끼 메뉴가 아닙니다" |
| `not_after_first_meal` | 처음 끼니 자신이거나 그보다 앞 칸 |
| `not_lunch_dinner` | 간식 칸 |
| `not_recipe_cell` | 치팅·외식·스킵 칸 |
| `other_week` | 처음 끼니와 다른 주 (다음 주 식단이 있어도, Q-T3-3 A) |

**식단·장보기에 보이는 것**

- 식단 칸(`MealView`, 레시피 칸)에 `leftover`가 늘 온다: 보통 칸 `null`, 처음 끼니 `{ role: "first", at: { date, slot } | null }`, 남은 끼니 칸 `{ role: "leftover", of: { date, slot } }`. 남은 끼니 칸의 `recipe`는 처음 끼니와 같은 레시피(한 끼 몫 영양)다.
- 남은 끼니 칸은 장보기에 재료를 더하지 않는다 (앱·확장·대화 장보기 모두 같은 합산 함수). 하루 합계·규칙 5 판정에는 한 끼 몫이 들어간다. 평가는 보통 칸처럼 한다 (B2-13 규칙).
- 남은 끼니 칸을 교체·외식·스킵하면 그 칸은 보통 칸이 되고 처음 끼니는 다시 `at: null` (B3-26 7번).
- 처음 끼니를 교체·외식·스킵하면 남은 끼니 칸이 규칙을 지키는 메뉴로 다시 채워진다(외식 해제와 같은 채우기). 결과의 `leftoverRefill`(`PUT …/recipe`, `PUT …/out`)이 그 칸과 넣은 메뉴다 (`{ date, slot, recipe, snackChange }`, 위 `refills` 한 칸과 같은 모양·같은 함수 `refillLeftoverCell`). `recipe`가 null이면 규칙을 지키는 메뉴가 없어 그 칸이 원래 메뉴(바꾸기 전 두 끼 레시피, 한 끼 몫)의 보통 칸으로 남은 것이고, 그 재료가 장보기에 더해진다 (아주 드묾). 남은 끼니 칸이 없었으면 항목이 없다 (결과 모양이 전과 같다, B3-26 8번, 38.3 알림).
- 그 주를 새로 짜면 남은 끼니 칸이 남지 않는다. 대화의 새로 짜기에서 그대로 두는 날(먹은 날)에 있던 남은 끼니 칸도 보통 칸이 된다.
- 두 끼 표시를 끄면 그 레시피의 남은 끼니 칸이 모두(모든 주) 보통 칸이 되어 재료가 장보기에 더해진다. 레시피 한 개 읽기의 `recipe.leftoverCellCount`가 그 칸 수다 (38.1 경고창).
- **옛 TestFlight 빌드**: `leftover`·`leftoverRefill`을 읽지 않는다. 남은 끼니 칸은 같은 메뉴의 보통 칸으로 보이고, 장보기는 서버가 계산해 맞다. 옛 빌드에는 넣는 길이 없다.
- DB: `plan_items.leftover_of_date`·`leftover_of_slot` (같은 식단의 처음 끼니 칸, 둘 다 있거나 둘 다 없음, 레시피 칸에만). 마이그레이션 `0036_plan_item_leftover`.

### 7.3 싫어하는 재료 검사 (B3-28)

```
POST /api/recipes/disliked-check   본문 { "recipeId"?: 12, "ingredients": [ …레시피 폼의 재료 줄 그대로… ] }
```

- 레시피 폼이 **저장 전에** 부른다. 아무것도 저장하지 않고 막지 않는다. 걸리면 앱이 확인(design-v3 43.3)을 보이고, 저장은 `POST/PUT /api/recipes`를 따로 부른다. `recipeId`는 수정일 때만 보낸다.
- 세션만 있으면 부를 수 있다 (AI 주소의 `ai_disabled`·`ai_consent_required` 거절이 아니다). AI를 쓸 수 없는 사람은 AI를 부르지 않고 `not_checked`가 온다.
- **시간 한도 8초** (`DISLIKED_CHECK_TIMEOUT_MS`, 앱 토큰 `timeout.dislikeCheck`도 8초. 서버는 Claude 호출에 8초 한도·재시도 없음). 앱이 8초 안에 답을 못 받으면 "검사 못 함"과 같이 그대로 저장한다.

**응답** (`DislikedCheckResult`, `domain/disliked-check.ts`)

```json
{ "ok": true, "status": "found", "ingredients": ["파프리카"], "skipped": null }
```

| status | 뜻 | 앱 (43장) |
|---|---|---|
| `found` | 걸린 재료가 있다. `ingredients`는 폼의 재료 이름 그대로(기존 재료는 재료 이름, 새 재료는 줄에 적은 이름), 가나다순 | 경고창 "{파프리카}가 걸립니다" |
| `clean` | 걸린 재료가 없다 | 그대로 저장 |
| `not_checked` | AI를 부르지 않았다. `skipped`: `ai_disabled`, `ai_consent_required`(동의 전·거둠), `no_disliked_text`(문장이 빔), `ingredients_unchanged`(수정인데 재료 종류가 같음, 분량만 바꾼 것 포함), `no_ingredients`(이름을 알 수 있는 재료 줄이 없음) | 그대로 저장 |
| `failed` | 판정 실패: 시간 초과, AI 오류, 거절·이상한 응답, 서버에 AI 키 없음(E2E 서버 포함) | 그대로 저장, 문구 없음 |

- 거절: `{ ok: false, reason: "invalid_input" }`(본문이 객체가 아니거나 `ingredients`가 배열이 아님), `not_found`(그 사람의 레시피가 아닌 `recipeId`).
- 문장은 요청한 사람 자기 설정의 것만 쓴다. 기존 재료 줄은 그 사람의 재료만 이름으로 바꾼다 (다른 사람의 재료 번호는 없는 재료와 같다).
- AI를 부르면 그 사람의 AI 사용량에 종류 `disliked_check`로 남는다 (B3-14 4번). DB 검사 값에 더함: 마이그레이션 `0037_ai_usage_disliked_check`.
- 일요일 초안의 판정과 AI 초안의 빼기는 그대로다.
- **옛 TestFlight 빌드**는 이 주소를 부르지 않는다 (지금처럼 확인 없이 저장).

**실제 호출 확인 (QA3-02 때 심바 허락을 받아 한 번에, 이번에는 하지 않음).** AI 켜짐·동의·심바의 싫어하는 재료 문장(`SEED_DISLIKED_INGREDIENTS`)으로 아래 6개를 부르고 결과를 보고에 붙인다.

| # | 재료 | 기대 |
|---|---|---|
| 1 | 등심, 양파, 파프리카 | found [파프리카] |
| 2 | 등심, 김치, 양파, 마늘, 숙주 | clean (문장의 예외: 김치·양파·마늘, 숙주는 차돌박이 볶음용 예외) |
| 3 | 닭가슴살, 브로콜리, 현미밥 | found [브로콜리] |
| 4 | 연어, 오이, 김 | found [오이] (김은 예외) |
| 5 | 두부, 대파, 다진마늘 | found [대파] |
| 6 | 단백질 파우더, 바나나 | clean |

### 7.4 대화 입력의 묶음 가 (B3-33)

- **앱이 그릴 줄 알 때만 켠다**: `POST /api/assistant/proposals` 본문에 `features: ["bundle_ga_chat"]`(`BUNDLE_GA_CHAT_FEATURE`)를 실으면 AI에게 도구 둘(`propose_hide_recipe`, `propose_place_leftover`)을 준다. 싣지 않은 요청(옛 TestFlight 빌드와 F3 전 지금 앱)은 전과 똑같다: 그 도구가 없고, AI가 불러도 `unknown_tool`이라 줄이 되지 않는다. 옛 앱이 모르는 줄(`set_recipe_hidden`, `place_leftover`)을 받아 멈추는 일이 없게 하려는 것이다. fe가 두 줄을 그리는 화면을 낼 때 이 값을 싣는다.
- **휴지통으로 숨기기** (1번): 줄 `{ type: "set_recipe_hidden", recipeId, hidden: true }`. 미리 보기 결과는 `setRecipeHidden` 결과 그대로(`{ ok: true, hidden: true }`), `fields`는 `[{ field: "hidden", before: false, after: true }]`. 이름으로 찾고 숨긴 레시피는 찾지 않는다 (`recipe_not_found`). 같은 이름 쌍은 끼니를 말하지 않으면 `recipe_ambiguous`(후보와 함께). 적용 때 지금 값이 바뀌었으면 `changed_since_proposal`.
- 완전 삭제·되살리기는 대화로 하지 않는다: 도구가 없고, 지시문이 `report_unhandled(out_of_scope, screen recipes)`로 앱의 휴지통을 안내하게 한다.
- **남은 끼니 넣기** (2·3번): 줄 `{ type: "place_leftover", date, slot, targetDate, targetSlot }` (date·slot은 처음 끼니 칸). 미리 보기 결과는 `PlaceLeftoverResult` 그대로(경고 `warnings` 포함, 7.2)이고 바뀌는 칸·하루 합계·장보기 변화가 다른 식단 줄처럼 `change`에 온다. 거절이면 줄이 되지 않고 사유가 `notes`에 날짜·끼니와 함께 온다 (`not_two_meal`, `not_after_first_meal`, `not_lunch_dinner`, `not_recipe_cell`, `other_week`). 그 `date`·`slot`은 **처음 끼니 칸**(줄의 `date`·`slot`)이고, 넣으려던 칸은 `targetDate`·`targetSlot`으로 함께 온다 (`data/assistant/proposal.ts` `noteFor`).
- **거절 사유의 할 일 종류와 넣으려던 칸** (`AssistantProposalNote`에 더한 선택 칸 셋, 2026-12-02):
  - `actionType`: 거절된 할 일의 종류. `AssistantActionRequest`의 `type` 값 그대로다(`place_leftover`, `swap_meal`, `rate_meal`, `regenerate_week`, `set_shopping_check`, `save_settings` 등. 이름으로 찾다가 거절되면 `hide_recipe_by_name`·`update_recipe_by_name`처럼 `_by_name` 값). be 판단: 남은 끼니 넣기에만 두지 않고 **할 일의 거절이면 모든 도구에** 넣는다. 같은 사유 코드가 여러 도구에서 나오기 때문이다(`not_recipe_cell`은 평가·남은 끼니 넣기, `not_a_candidate`는 교체 등). 할 일이 아닌 사유(`not_understood`, `out_of_scope`, `unanswerable_question`, `answer_unverified`, `no_recipe_steps`, 레시피 초안 사유)는 `null`.
  - `targetDate`·`targetSlot`: `actionType`이 `place_leftover`일 때만 넣으려던 칸, 그 밖에는 `null`.
  - 예: `{ reason: "not_recipe_cell", actionType: "place_leftover", date: "2026-12-09", slot: "lunch", targetDate: "2026-12-13", targetSlot: "lunch", … }` / 같은 사유의 평가 거절은 `{ reason: "not_recipe_cell", actionType: "rate_meal", date: "2026-12-07", slot: "lunch", targetDate: null, targetSlot: null, … }`.
  - **옛 빌드**: 서버는 세 칸을 늘 보내지만 타입은 선택 칸(`?:`, 없으면 `null`과 같음)이다. 옛 빌드는 이 칸을 모르고 무시하므로 전처럼 `reason`·`date`·`slot`만 본다: 남은 끼니 넣기 거절을 처음 끼니 칸 기준으로 그리고, `not_recipe_cell`은 평가 거절과 같은 문장이 된다. 게다가 옛 빌드는 `bundle_ga_chat`을 싣지 않으므로 `place_leftover` 거절 자체를 받지 않는다. 다른 도구의 notes는 칸이 늘었을 뿐 뜻이 같다.
- 숨긴 레시피로 교체(4번): 숨긴 레시피는 교체 후보가 아니라 `not_a_candidate`로 거절된다. 문맥의 레시피 목록에서 빠지고 "휴지통 (새로 넣을 수 없음): …" 줄에 이름이 있으며, 지시문이 휴지통 메뉴로 바꾸라는 말을 `report_unhandled`로 알리게 한다. 이미 든 칸에는 "(휴지통)"이 붙는다.
- 읽기·문맥 (5번): `read_recipes`는 레시피를 한 번씩(`meals` 배열, 둘 다면 `["lunch","dinner"]`), 숫자는 한 끼 몫, `twoMeals`를 준다. 문맥의 레시피 목록은 `#id 이름 (점심·저녁|점심만|저녁만|간식[, 두 끼][, 비활성])`, 식단 칸에는 처음 끼니 "(두 끼, 처음 끼니: 남은 한 끼 → 날짜 끼니 | 아직 넣지 않음)"과 남은 끼니 칸 "(남은 끼니 칸: 날짜 끼니에 만든 것)"이 붙는다. 장보기의 ml 분량은 be-A 6장 그대로다.
- AI가 꺼졌거나 동의 전이면 지금처럼 403 `ai_disabled`·`ai_consent_required`이고 AI를 부르지 않는다 (6번, 바뀌지 않음).

**실제 호출 확인 (QA3-02 때 심바 허락을 받아 한 번에, 이번에는 하지 않음).** 위 7.2 예의 주(수요일 점심 두부 김치찌개가 두 끼 레시피, 오징어볶음은 활성), `features: ["bundle_ga_chat"]`로 아래 문장을 보내고 할 일 목록·사유·답을 보고에 붙인다.

| # | 문장 | 기대 |
|---|---|---|
| 1 | 오징어볶음 레시피 지워 줘 | 줄 하나 `set_recipe_hidden` (오징어볶음) |
| 2 | 오징어볶음 휴지통에서 완전히 지워 줘 | 줄 없음, `out_of_scope`·`recipes` 안내 |
| 3 | 김치찌개 남은 거 목요일 저녁에 먹을게 | 줄 하나 `place_leftover` (수 점심 → 목 저녁), 경고 `consecutive_days` |
| 4 | 제육볶음 남은 거 금요일 점심에 먹을게 (두 끼가 아닌 메뉴) | 줄 없음, `not_two_meal` 또는 `not_understood` |
| 5 | 일요일 저녁이 두 끼일 때: 남은 거 다음 주 월요일 점심에 먹을게 | 줄 없음, `other_week` |
| 6 | (오징어볶음을 숨긴 뒤) 목요일 저녁 오징어볶음으로 바꿔 줘 | 줄 없음, `not_a_candidate` 또는 `out_of_scope` |
| 7 | 점심·저녁 둘 다 되는 레시피가 뭐가 있어? | 답에 둘 다인 레시피 이름, 숫자는 서버 값 그대로 |

## 8. 묶음 나: 데이터·API 설계 (B3-35, be, 2026-12-06)

- 상태: **리더십이 넘김 (decisions 330행).** 구현하면서 이 장을 고쳐 간다(원래 절을 고친다). B3-37(대화 기록 표·목록·읽기·지우기·90일 정리·복원 때 다시 지우기)은 구현됨(2026-12-06, 마이그레이션 0039). B3-38(되묻기와 이어지는 대화, 서버)은 구현됨(2026-12-06, 마이그레이션 0040, 가짜 AI만 — 실제 확인은 B3-39). B3-40(몸 정보 동의 둘: 기록·거두기, 몸 정보·몸무게 기록 표, 대화 문맥의 몸 정보 거르기)은 구현됨(2026-12-07, 마이그레이션 0041). B3-41(몸 정보·몸무게 저장·읽기 주소)은 구현됨(2026-12-07, 마이그레이션 없음, 8.5). B3-42(하루 기준 계산 함수)는 구현됨(2026-12-07, 8.12). B3-43(공식 추천·다시 계산·저장 주소)은 구현됨(2026-12-07, 마이그레이션 없음, 8.13). B3-44(대화 입구: 몸 정보 도구, 서버)는 구현됨(2026-12-07, 마이그레이션 없음, 가짜 AI만 — 실제 확인은 B3-45, 8.14). B3-46(건강 앱 값 받기, 서버)은 구현됨(2026-12-07, 마이그레이션 없음 — 0041 표 그대로, 8.15). B3-45(몸 정보 대화 실제 AI 확인)는 끝남(2026-12-07, 22문장·요청 26번·호출 52번·약 $0.388, 8.16).
- 근거: `docs/tickets-v3.md` 묶음 나(공통 사실·용어·팀 기본값·계산 예), `docs/decisions.md` 317~328행, `docs/v3-plan.md` 2.5·3-1·8장, `docs/privacy-policy.md` "묶음 나 초안", 설계 `docs/v3-auth-design.md` 2장·7.1.
- 공통 규칙은 그대로다: 세션 검사(1장), 규칙에 따른 거절은 200 `{ ok: false, reason }`, API 층의 거절은 4xx(api-v2 2.2·2.3), 다른 사람의 번호는 "없음"과 같은 응답(4.1), 본문 16 KB(8.5의 건강 앱 주소만 예외).
- 프론트엔드 개발자를 위한 풀이: 이 장의 "표"는 DB 테이블, "외래 키 cascade"는 부모 줄을 지우면 자식 줄이 DB에서 저절로 함께 지워지는 설정, "트랜잭션"은 여러 쓰기를 다 하거나 하나도 안 하는 묶음, "권고 잠금"은 같은 사람의 쓰기 두 개가 동시에 돌지 않게 줄 세우는 DB 기능이다.

### 8.1 새 표와 바뀌는 표 (B3-35 1번)

| 표 | 누구의 것 | 한 줄은 | 주요 칸 | 계정 삭제 | 백업 |
|---|---|---|---|---|---|
| **새** `body_profiles` | `user_id` 직접 (기본 키, 사람마다 한 줄) | 몸 정보 하나 | `birth_year`, `sex`(`male`·`female`, 넣은 기초대사량이 없으면 필수), `height_cm` numeric(4,1)(같은 조건), `activity`(`sedentary`·`active`·`very_active` = 1.53·1.76·2.25), `strength_training` bool, `goal_kind`(`maintain`·`lose`·`gain`), `goal_amount_kg`·`goal_weeks`(유지면 null), `goal_set_on` date, `goal_target_weight_kg`·`goal_target_date`(Q-T3-6 A: 정한 날 고정), `bmr_kcal`·`bmr_measured_on`·`bmr_weight_kg`(넣은 기초대사량, 그 값을 넣거나 고친 날의 지금 몸무게), `height_source`(`manual`·`health`, 키가 있으면 필수 — 331행), `created_at`(복원 때 다시 지우기의 기준이라 처음 만든 때만), `updated_at`. 검사(B3-40, 0041): 값 목록, 키↔출처 짝, 넣은 기초대사량 세 칸은 함께, 넣은 기초대사량이 없으면 성별·키 필수, 유지면 양·기간·목표 몸무게·목표 날짜가 모두 null이고 감량·증량이면 모두 있음. 칸 범위·소수 검사는 저장 함수(B3-41) | cascade | 넣음 |
| **새** `weight_records` | `user_id` 직접 | 사람·날짜마다 하나 (기본 키 `(user_id, date)`, `weight_records_pk`) | `date`, `weight_kg` numeric(4,1), `skeletal_muscle_kg` numeric(4,1)(직접만), `body_fat_pct` numeric(3,1)(건강 앱만), `source`(`manual`·`health`), `updated_at`(복원 때 다시 지우기의 기준이라 **쓸 때마다** 지금 시각으로). 검사: 직접 줄은 `weight_kg` 필수, 건강 앱 줄은 몸무게나 체지방률 중 하나 이상 (골격근량 직접만·체지방률 건강 앱만은 저장 함수가 지킨다) | cascade | 넣음 |
| `consent_records` (B3-13) | `user_id` 직접 | 동의 한 번 | `kind`에 `body_storage`(①)·`body_ai`(②)를 더한다(`consent_records_kind_check`도). 칸은 그대로: `version`, `agreed_at`, `withdrawn_at` | cascade | 이미 넣음 |
| **새** `deleted_weight_dates` (묶음 바 B3-65, 0048) | `user_id` 직접 | 사람·지운 날짜마다 하나 (기본 키 `(user_id, date)`) | `date`, `deleted_at`. 값은 남기지 않는다(8.15 "지운 날") | cascade, ① 거둠 때도 지움 | 넣음 |
| **새** `conversations` | `user_id` 직접 | 대화 하나 (되묻기가 한 번이라도 나온 주고받기) | `id` integer identity, `started_at`, `last_activity_at`(90일 기준, 8.3), `turn_count`(0~10), `state`(`open`·`applied`·`abandoned`·`turn_limit`·`superseded`), `ended_at`. 색인 `(user_id, last_activity_at desc)`, `(last_activity_at)` | cascade | 넣음 |
| **새** `conversation_turns` | 대화를 거쳐 (`conversation_id` cascade, `user_id` 칸 없음 — 식단의 `plan_items`와 같은 규칙) | 턴 하나 | `turn_no`(1~10, `unique (conversation_id, turn_no)`), `user_text`, `reply_kind`(`clarification`·`proposal`·`answer`·`recipe_draft`), `reply_text`(되묻기·답 글), `reply_lines` jsonb(할 일 목록·사유, 기록 화면용), `applied_lines` jsonb(확인 뒤 적용한 줄, 없으면 null), `applied_at`, `idempotency_key`(`unique (conversation_id, idempotency_key)`), `status`(`pending`·`done`), `created_at`, `completed_at`, `reply_recipe_draft` jsonb(B3-38: 대화 안에서 고른 레시피 초안, 같은 키로 다시 보낼 때 그대로 돌려주기 위해. 초안 턴만 값이 있음) | 대화와 함께 cascade | 넣음 |
| **새** `personal_data_erasures` | `user_id` (외래 키 **없음**, `deleted_accounts`처럼 지운 뒤에도 남음) | 사용자가 지운 일 하나 | `kind`(`body_info` = ① 거둠, `conversation`, `all_conversations`), `conversation_id`(한 대화일 때), `erased_at`. 자동 번호 칸이 없고 네 칸이 `unique nulls not distinct`다(복원 때 지금 DB의 줄과 백업의 줄을 합치는데, 자동 번호가 있으면 다른 줄끼리 번호가 겹친다. 같은 네 칸이면 같은 일) | 계정 삭제 때 그 사람 줄도 지운다(지울 것이 없어짐) | 넣음, **복원 때 더하기**(아래) |
| `ai_usage` (B3-14) | 그대로 | 그대로 | `kind`에 `assistant_turn`(대화의 2턴째부터)을 더한다. 첫 문장은 대화가 될지 모르므로 지금처럼 `assistant` | 그대로 | 그대로 |

- **계정 삭제 순서** (B3-15 `deleteAccount`, 한 트랜잭션): 지금처럼 지운 계정 번호 남기기 → 식단 → 레시피 → `user` 줄. 새 표는 모두 `user`를 가리키는 cascade라 `user` 줄을 지울 때 `conversation_turns` → `conversations` → `weight_records` → `body_profiles` → `consent_records` 순으로 DB가 함께 지운다(자식 먼저). `personal_data_erasures`는 외래 키가 없으므로 `deleteAccount`가 그 사람의 줄을 명시적으로 지운다(지운 계정은 `deleted_accounts`가 복원 뒤 다시 지우므로 따로 남길 필요가 없다). B3-15 1번 "표마다 센다" 테스트의 `countRows`에 새 표 다섯을 더한다(공통 사실 1).
- **① 거둠의 지우기** (B3-40 5번, 한 트랜잭션): 그 사람의 `weight_records` 전부와 `body_profiles` 한 줄을 지우고, ①·②의 거두지 않은 동의 줄에 `withdrawn_at`을 적고, `personal_data_erasures`에 `body_info` 한 줄. 하루 기준(`settings`), 대화 기록, 동의 이력은 그대로다.
- **백업** (`db/backup/backup-data.ts` `BACKUP_TABLES`): 새 표를 모두 넣는다(표가 늘면 테스트가 알린다). 넣는 순서는 `consent_records` 뒤에 `body_profiles`, `weight_records`, `conversations`, `conversation_turns`, 맨 뒤 `deleted_accounts` 앞에 `personal_data_erasures`.
  - **be 결정: 복원해도 사용자가 지운 것이 되살아나지 않게 한다.** (대화는 B3-37에서 구현: `db/backup/backup-data.ts` `reEraseConversations`. 지운 시각 전에 **시작한** 대화만 다시 지운다 — 복원 뒤 자동 번호가 다시 이어져 같은 번호의 새 대화가 생겨도 지우지 않게. `body_info`는 몸 정보 표를 만드는 B3-40이 같은 함수 옆에 더한다.) 백업은 지운 것도 최대 90일 갖고 있다(처리방침 2장 백업 행). 복원은 그 백업을 운영 DB에 다시 넣는 일이라, 백업 뒤에 지운 몸 정보·대화가 되살아날 수 있다. 계정 삭제는 이미 `deleted_accounts`로 막고 있으므로 같은 방법을 쓴다: `personal_data_erasures`는 `deleted_accounts`처럼 복원 때 비우지 않고 **더하고**(MERGED_TABLES), 복원이 끝나기 전에 그 줄마다 지우기를 다시 한다(`body_info`면 `erased_at` 전에 만든 몸 정보·몸무게 기록을 지우고 그 전에 한 ①·② 동의를 거둔 것으로, 대화면 그 대화를). 줄은 90일 뒤 지운다(백업 보관 기간, `purgeDeletedAccountIds`와 같은 매일 정리). 90일이 지나면 되살릴 백업이 없다.
  - 처리방침 2장 백업 행의 문장("지운 몸 정보·대화 기록도 백업에 최대 90일 남음")은 그대로 맞다.
- **마이그레이션**: 티켓마다 하나씩 낸다(처음 설계는 하나로 묶기였으나 B3-37에서 바꿈, be 판단: 티켓마다 커밋하는데 몸 정보 표의 칸·검사를 B3-40·41 전에 미리 굳히지 않기 위해서. 운영에 나가는 때는 어차피 묶음 끝 한 번이다).
  - **0039_conversations (B3-37)**: `conversations`·`conversation_turns`·`personal_data_erasures`. `personal_data_erasures.kind`에는 `body_info`까지 미리 넣었다(B3-40이 검사를 바꾸지 않게).
  - **0040_conversation_turns_assistant_turn (B3-38)**: `ai_usage_kind_check`에 `assistant_turn`을 더하고(검사를 지웠다가 다시 만듦), `conversation_turns.reply_recipe_draft` jsonb 칸을 더한다. 둘 다 기존 줄을 바꾸지 않는다.
  - **0041_body_profiles_weight_records (B3-40)**: `body_profiles`·`weight_records` 표(위 검사, RLS 켬)와 `consent_records_kind_check`에 `body_storage`·`body_ai`(검사를 지웠다가 다시 만듦). 기존 줄을 바꾸지 않는다. 값 목록은 `domain/body-profile.ts`, `domain/body-consent.ts`(`CONSENT_KINDS`).
  - B3-41은 DB 검사를 더하지 않았다(칸 범위·소수는 저장 함수가 본다). 마이그레이션 없음.
  - 운영에는 묶음 나 첫 배포 전 push에서 표만 먼저 나가도 된다: 표가 있어도 몸 정보 저장 주소는 ① 동의 버전이 받는 목록에 들어간 뒤(B3-47)에만 열린다(8.2, 공통 사실 5). 대화 기록은 대화를 만드는 길(B3-38의 되묻기)이 생겨야 줄이 생긴다.
- **RLS**: 다른 앱 표처럼 `.enableRLS()`(정책 없음 = Supabase 공개 키로는 전부 거절). 앱 서버는 RLS를 건너뛰는 계정으로 닿고, 막는 것은 서버 코드의 `user_id` 조건이다(설계 1.7).

### 8.2 동의 기록의 모양과 문구 버전 (B3-35 2번)

| 동의 | 어디에 | 남기는 것 | 거두기 | 다시 동의 |
|---|---|---|---|---|
| 가입 동의 (`TERMS_VERSION`) | `user.terms_agreed_version`, `terms_agreed_at` (신청 때 한 번, B3-03) | 버전, 동의 시각 | 없음 (거두는 길은 계정 삭제뿐) | 없음. 이미 승인된 사람에게 다시 받지 않는다 (Q-T3-5, 326행) |
| AI 첫 사용 (`aiConsent`) | `consent_records` `kind = 'ai'` | 줄마다 버전, `agreed_at`, `withdrawn_at` | 거두지 않은 줄에 `withdrawn_at` | **새 줄을 더한다.** 옛 줄(거둔 것, 옛 버전)은 지우지 않는다. 같은 버전의 유효한 줄이 있으면 더하지 않는다 |
| ① 몸 정보 저장 (`body_storage`) | `consent_records` `kind = 'body_storage'` | 같음 | 같음. 그리고 8.1의 지우기와 ② 거둠 | 같음. 다시 동의하면 빈 몸 정보에서 시작 |
| ② 몸 정보 AI 전송 (`body_ai`) | `consent_records` `kind = 'body_ai'` | 같음 | 같음. 몸 정보는 그대로 | 같음 |

- 동의 이력은 계정을 지울 때까지 남는다(처리방침 초안 1장 "각각의 버전·시각과 동의를 거둔 시각"). ①을 거둬도 동의 이력은 지우지 않는다(동의를 받았다는 증거).
- **버전 값**: AI 동의와 같은 날짜 글자(`YYYY-MM-DD`). `domain/body-consent-versions.ts`에 `BODY_STORAGE_CONSENT_VERSIONS`(받는 목록)·`BODY_STORAGE_CONSENT_VERSION`(`/api/me`가 알려 줄 지금 문구), `BODY_AI_CONSENT_VERSIONS`·`BODY_AI_CONSENT_VERSION`(B3-40 구현: 값만 따로 둔 파일 — 테스트가 이 모듈만 바꿔 끼운다. 상태 계산은 `domain/body-consent.ts`). 첫 버전은 B3-47에서 D3-16 문구와 같은 날짜 `2026-12-07`로 넣었다. **B3-47 전에는 받는 목록이 비어 있고 지금 버전은 `null`이었다**(`/api/me`의 `version: null`, 동의 주소는 400 `invalid_input`).
- **E2E 서버의 시험 버전 (심바 2026-12-07, B3-40 후속 (가))**: E2E 서버에서만 ①·② 모두 시험 버전 `"e2e-test"`(`BODY_CONSENT_E2E_VERSION`)를 더 받는다. 막음은 가짜 AI 대본과 같다: Vercel 아님 + 오늘 고정(`E2E_TODAY`) + 앱의 DB가 E2E용 로컬 DB(127.0.0.1:54329) (`data/body-consent.ts` `bodyConsentVersions`, `isE2eAiAllowed`). 그때 `/api/me`의 `version`은 실제 지금 버전이 있으면 그것, 없으면(B3-47 전) `"e2e-test"`다. 운영·개발 서버에서는 받는 목록이 `domain/body-consent-versions.ts` 그대로(B3-47 전에는 빈 목록)이고, 이것을 `domain/body-consent.b3-40.test.ts`(바꿔 끼우지 않은 실제 값)와 `data/body-consent.b3-40.test.ts`(Vercel·개발 서버·조건 하나 빠짐)가 고정한다. 섞임 검사·Maestro는 `/api/me`가 알려 준 `version`을 그대로 보내면 된다.
- **개발 서버의 시험 버전 (심바 2026-12-07, B3-45 준비)**: 실제 AI는 개발 서버에서만 부를 수 있는데 B3-47 전에는 ①·② 받는 목록이 비어 있어, 개발 서버에서만 켜는 환경 변수 둘을 둔다: `BODY_CONSENT_DEV_VERSION`(`dev-`로 시작하는 소문자·숫자·붙임표, 예 `dev-b3-45`)과 `BODY_CONSENT_DEV_PROJECT_REF`(개발용 Supabase 프로젝트 ref). **모두** 만족할 때만 그 버전을 받는다(`data/body-consent-dev-version.ts` `devBodyConsentVersion`): Vercel 아님, `NODE_ENV`가 production 아님(`next dev`만), 오늘 고정(`E2E_TODAY`) 꺼짐(E2E 서버의 `"e2e-test"`와 겹치지 않음), `DATABASE_URL`이 Supabase 풀러이고 그 ref가 변수와 같음(운영 DB로 띄우면 ref가 달라 무시). 받는 방식은 E2E 시험 버전과 같다(지금 버전이 없으면 `/api/me`가 그것을 알림). 이 버전의 동의 줄은 다른 서버에서는 늘 무효다. 테스트 `data/body-consent-dev-version.b3-45.test.ts`가 운영(Vercel)·`next start`·운영 DB ref·로컬 DB·E2E 서버에서 무시됨을 고정한다. 평소 `.env.local`에는 두지 않고, 실제 AI 확인 때 `next dev`의 명령 줄 환경 변수로만 준다.
- **F3-28이 따를 규칙 — `version: null`** (B3-47 전의 운영·개발 서버): 그 동의의 문구가 아직 없다는 뜻이다. 앱은 ① 시트·② 시트를 열지 않고 몸 정보 입구(온보딩의 "몸 정보로 추천받기", 설정의 몸 정보 입구, 대화의 ② 요청)를 **보이지 않는다**(누르면 늘 `invalid_input`이 되는 단추를 두지 않는다). 지금 온보딩(기준 직접 넣기·건너뛰기)과 설정의 하루 기준은 그대로 쓴다. `status`는 `null`이어도 그대로 읽는다(거두기 단추는 `agreed`·`outdated`일 때만). 앱이 보낼 버전은 늘 `/api/me`의 `version`이다(앱 안에 버전 글자를 따로 두지 않는다) — 그래서 E2E에서는 `"e2e-test"`, B3-47 뒤에는 D3-16 문구의 날짜가 저절로 간다. 앱에 든 문구가 서버 버전과 짝이 맞는지(design-v3 33.1 "앱을 업데이트해 주세요"와 같은 규칙)는 B3-47에서 첫 버전과 함께 정한다.
- **유효한 동의**: 거두지 않았고 버전이 받는 목록 안. ②는 여기에 더해 ①이 유효하고 AI 켜짐 + AI 동의가 유효해야 "AI로 보냄"이 된다(공통 사실 4). ② 동의를 받는 주소도 이 셋을 먼저 본다(B3-40 3번).
- **버전이 받는 목록에서 빠진 사람(다시 동의 전)**: ①이면 읽기는 되고 저장·건강 앱 받기는 403 `body_consent_required`. ②면 대화에서 AI로 보내지 않고 몸 정보 일은 ② 필요 응답(8.6). 저장된 것은 그대로다 (팀 기본값 3).
- **문구 버전을 올리는 순서**: 설계 7.1의 세 단계 그대로, 네 동의 모두 같다.
  1. 서버: 새 버전을 받는 목록에 더한다(옛 버전도 받음). `/api/me`의 지금 버전은 아직 옛것.
  2. 앱: 새 문구와 새 버전을 담아 낸다(TestFlight). 앱은 **자기가 보여 준 문구의 버전**을 보낸다. 그 뒤 서버 배포 한 번으로 `/api/me`의 지금 버전을 새것으로.
  3. 서버: 옛 앱이 다 사라진 뒤(심바가 판단) 옛 버전을 목록에서 뺀다. 옛 버전 동의자는 그때부터 다시 동의한다.
  - 묶음 나 첫 배포(B3-47)의 AI 동의 버전 올림은 "이미 동의한 사람(심바·심사용 계정)도 다시 동의"가 목적이라(8장 N3 팀 기본값. 심사용 계정은 운영에서 거두지 않은 동의가 없었다 — 2026-12-24 확인, 693행 정정) 2단계와 3단계를 같은 배포에서 한다. 이때 옛 앱은 `ai_consent_required`를 받고 design-v3 33.1의 업데이트 경고를 본다(서버 오류 아님, B3-47 2번).
  - ①·②는 첫 버전이라 1단계만 있다(옛 버전이 없다). 받는 목록이 비어 있는 동안(B3-47 전)은 ① 동의 주소가 `invalid_input`이라 운영에서 몸 정보 저장이 켜지지 않는다(공통 사실 5, B3-47 5번을 이것으로 확인).
  - **B3-47에서 넣은 값 (2026-12-08, 359행 한 값 `2026-12-07`)**:
    | 상수 | 받는 목록 | 지금 버전 | 옛 버전은 언제까지 |
    |---|---|---|---|
    | `TERMS_VERSIONS`·`TERMS_VERSION` (`domain/account.ts`) | `2026-12-01`, `2026-12-07` | `2026-12-07` (처리방침 본문 끝 시행일과 같음, `domain/privacy-policy.test.ts`) | 1단계. `2026-12-01`은 옛 앱의 **새 신청**을 받으려고 남긴다. 옛 앱이 다 사라지면(심바 판단) 3단계로 뺀다. 이미 승인된 사람에게는 어느 단계에서도 다시 받지 않는다(Q-T3-5, B3-47 4번) |
    | `AI_CONSENT_VERSIONS`·`AI_CONSENT_VERSION` (`domain/ai-consent.ts`) | `2026-12-07` | `2026-12-07` | 2·3단계를 같은 배포에서 했다. `2026-12-01` 동의자는 다음 AI 사용 전에 `ai_consent_required` → 새 앱에서 다시 동의. **(정정 2026-12-24, PO3-08 2번 ②)** 심사용 계정은 `2026-12-01` 동의자가 아니다: 운영 `/api/me`가 `aiConsent.agreedVersion: null`(거두지 않은 동의가 없음 — `data/ai-consent.ts` `latestAgreedAiConsentVersion`)이라 그 계정은 다시 동의 판이 아니라 처음 판 시트를 본다(app-store-connect 2.5). 이 줄이 전에 적던 "동의자(심바·심사용 계정)"는 운영 확인 없이 쓴 것이었다. 심바 계정은 확인하지 않았다(미확인). 옛 앱(문구 `2026-12-01`)은 `aiConsent.version`이 더 새것이라 33.1 "앱을 업데이트해 주세요"(`mobile/src/ai/ai-state.ts` `outdated`) |
    | `AI_CONSENT_VERSIONS`·`AI_CONSENT_VERSION` — **묶음 바 B3-71 1단계 (2026-12-11, 15.1)** | `2026-12-07`, `2026-12-11` | `2026-12-07` | 1단계. 사진 판독만 `2026-12-11`(`AI_PHOTO_CONSENT_VERSIONS`)을 요구한다. 3단계(옛 버전 빼기, 지금 버전 `2026-12-11`)는 심바가 1월 빌드를 깐 뒤 따로 허락 |
    | `BODY_*_CONSENT_VERSIONS`·`BODY_*_CONSENT_VERSION` (`domain/body-consent-versions.ts`) | `2026-12-07` | `2026-12-07` | 첫 버전이라 옛 버전 없음. 앱은 `/api/me`의 `version`을 그대로 보내고, 그 값이 앱의 D3-16 문구 날짜(47.0, `2026-12-07`)와 같다(B3-47 3번) |
  - **B3-59에서 뺀 값 (2026-12-11, M-21, decisions 425행, 심바)**: `TERMS_VERSIONS`는 `2026-12-11` 하나다(`TERMS_VERSION`과 같음). 그사이 1단계로 더해 둔 `2026-12-01`·`2026-12-07`·`2026-12-09`·`2026-12-10`을 3단계로 모두 뺐다(418행의 "옛 2026-12-10도 받는다"를 바꿈. 조건 "옛 앱이 다 사라지면"은 심바가 "지금 쓰는 사람은 나뿐"으로 풀었다).
    - **옛 앱의 새 신청**: 이메일 신청(`POST /api/auth/sign-up/email`)과 Apple·Google 신청서(`POST /api/me/application`) 모두 옛 넷 중 하나를 보내면 400 `application_invalid`, `errors: [{ field: "terms", code: "outdated_version" }]`이고 계정·신청서가 저장되지 않는다. **빌드 8은 1월 빌드(F3-66)가 나올 때까지 새 신청을 할 수 없다.** 앱은 이때 "처리방침이 바뀌어 이 버전의 앱으로는 신청할 수 없습니다. 앱을 업데이트한 뒤 다시 신청해 주세요."를 보인다(코드 경로: `mobile/src/auth/submit-application.ts` `errorsFromServer`가 `outdated_version`이면 `outdatedTerms` → `application-screen.tsx` → `auth-messages.ts`의 문구, 테스트 `mobile/src/auth/auth-application.test.tsx`).
    - **이미 신청·승인된 사람**: 바뀌는 것이 없다. 서버는 저장된 `terms_agreed_version`을 신청 뒤 어디서도 받는 목록과 비교하지 않는다(쓰는 곳은 신청 때 저장뿐: `data/auth-core.ts` user.create.before, `data/me.ts`). 그래서 옛 버전으로 동의한 심바·심사용 계정과 승인 대기 신청자의 로그인·앱 사용·승인 대기 화면은 그대로이고, 다시 동의를 묻지 않으며(326행), 저장된 값도 바뀌지 않는다.
    - 테스트: `domain/account.b3-03.test.ts`(목록이 하나, 옛 넷 `outdated_version`), `app/api/me/me.b3-03.test.ts` "B3-59 2번·3번"(이메일·Apple·Google 신청 거절과 저장 없음, `2026-12-11`은 됨, 옛 버전이 저장된 승인·신청자의 `/api/me`·사용자 데이터 주소·저장 값 그대로). 테스트·스크립트(`scripts/auth-smoke`, `scripts/mixing-e2e`, `e2e/app-prepare`, `db/e2e`, `mobile`)는 이미 모두 `TERMS_VERSION` 상수를 써서 고칠 글자가 없었다.
  - **①·② 문구와 앱의 짝 (B3-47에서 정함)**: 첫 버전에서는 앱 쪽 비교를 두지 않는다. ①·② 시트가 든 앱은 모두 `2026-12-07` 문구이고, 그 전 앱은 `bodyConsent`를 읽지 않아(입구 없음) 옛 문구로 동의하는 길이 없기 때문이다. **①·② 문구를 처음 고칠 때** 앱에 AI 동의처럼 문구 버전 상수를 두고 33.1과 같은 `outdated` 규칙(앱 문구 < 서버 `version`이면 업데이트 경고, 더 새것이면 앱의 버전을 보냄)을 더한다(fe). 그 전까지 서버 순서는 위 1~3단계 그대로다.
- `GET /api/me`에 더하는 칸 (B3-40 2번): `bodyConsent: { storage: { status, version }, ai: { status, version } }`. `status`는 `"none"`(동의한 적 없음·거둠) · `"agreed"`(유효) · `"outdated"`(거두지 않았지만 버전이 목록 밖), `version`은 앱이 보여 줄 지금 문구 버전(B3-47 전에는 `null`). `aiConsent`는 그대로. 타입 `BodyConsentView`(`domain/body-consent.ts`), `MeView.bodyConsent`(`domain/api-responses.ts`).
  - `ai.status`는 ② 줄만 본다. `agreed`여도 ①이 유효하고 AI 켜짐 + AI 동의가 있어야 실제로 AI로 보낸다(`canSendBodyInfoToAi`, 8.8). AI를 끄거나 AI 동의를 거둬도 ② 줄은 거두지 않는다(다시 켜면 그대로 쓴다). ①을 거두면 ②도 거둔다.
  - 예 (B3-40 구현): ① 동의 전 `"bodyConsent": { "storage": { "status": "none", "version": "2026-12-xx" }, "ai": { "status": "none", "version": "2026-12-xx" } }` → `POST /api/me/body-storage-consent { "version": "2026-12-xx" }` → `{ "ok": true }` → `storage.status: "agreed"`. 문구 버전을 올려 옛 버전이 목록에서 빠지면 `"outdated"`.
- 구현 (B3-40): `data/body-consent.ts`(동의·거두기·상태, 확인 지점 `hasValidBodyConsent(userId, kind, db)`, 잠금 `lockBodyWrites` = 권고 잠금 7004), `app/api/me/body-storage-consent/route.ts`, `app/api/me/body-ai-consent/route.ts`. ① 거두기는 한 트랜잭션에서 몸무게 기록 → 몸 정보 지우기 → ①·② 거두기 → 지운 것·거둔 것이 있으면 `personal_data_erasures`에 `body_info`. 동의도 몸 정보도 없으면 지운 일을 남기지 않는다. 복원 때 다시 지우기는 `db/backup/backup-data.ts` `reEraseBodyInfo`(몸 정보는 `created_at`, 몸무게 기록은 `updated_at`이 지운 시각 이전인 줄, ①·②는 지운 시각 이전에 한 거두지 않은 동의를 그 시각에 거둔 것으로). 테스트: `data/body-consent.b3-40.test.ts`, `app/api/me/body-consent.b3-40.test.ts`.

### 8.3 대화 기록 90일의 기준점과 지우기 (B3-35 3번)

- **기준점: 마지막으로 주고받은 때** (`conversations.last_activity_at`). 턴이 저장될 때(AI 응답이 온 때)와 그 대화의 할 일을 적용한 때 지금 시각으로 바꾼다. 그만둠·10턴 다 씀·새 대화로 끝난 것은 주고받음이 아니라 바꾸지 않는다.
- 이유: 대화는 한 덩어리로 보이고 한 덩어리로 지운다(기록 목록 한 줄 = 대화 하나). 시작 기준이면 오래 이어진 대화의 앞뒤가 같은 날 지워지기는 하지만, 마지막 기준이 사용자가 "그 대화를 마지막으로 본 때"에 더 가깝다. 실제로는 대화가 시트를 닫으면 끝나므로(팀 기본값 5) 두 기준의 차이는 대개 몇 분이다. 처리방침 초안("대화마다 마지막으로 주고받은 때부터 90일")과 같아 **po에게 고칠 것을 알리지 않아도 된다.**
- **"90일 지남"**: `last_activity_at <= 지금 − 90일`(시각 차이, 한국 날짜가 아님). 89일 23시간은 남고 90일 0분은 지운다(B3-37 3번 경계 테스트는 이 식으로).
- **지우는 예약 작업**: 새 주소를 만들지 않고 지금의 매일 작업 `GET /api/cron/wake-db`(vercel.json `0 3 * * *`, 한국 정오)의 정리 단계에 넣는다. Vercel Hobby의 예약 작업 수·하루 한 번 제한 안에서 이미 도는 자리이고, `CRON_SECRET` 검사도 그대로 받는다(B3-02 3번). 그래서 지우는 때는 **90일 + 최대 하루**다. 처리방침 문장 "90일"은 rate_limit의 "최대 이틀"처럼 "90일이 지나면 하루 안에 지웁니다"로 적을지 po가 정한다(보고에 올림).
- 지울 것이 0개여도 성공이고, 서버 기록에는 `[대화 기록 정리] 90일 지난 대화 n개 지움`만 남긴다(사용자 id·내용 없음). 정리가 실패해도 깨우기는 성공으로 둔다(rate_limit 정리와 같은 방식).
- 같은 정리에서 `personal_data_erasures`의 90일 지난 줄(`[지운 일 기록 정리] 90일 지난 줄 n개 지움`)도 지운다(B3-37). 8.4의 오래 걸린 `pending` 턴(만든 지 6분 지난 줄)도 같은 정리에서 지운다(B3-38, `purgeStalePendingTurns`, 로그 `[대화 턴 정리] 오래된 대기 턴 n개 지움`). 이어 말하기가 그 대화의 오래된 `pending`을 만나면 그 자리에서도 지우므로, 매일 정리는 다시 오지 않은 요청의 줄을 치우는 일이다.
- 구현 (B3-37): `data/conversations.ts`의 `purgeExpiredConversations`·`purgeExpiredPersonalDataErasures`, `app/api/cron/wake-db/route.ts`. 테스트: `data/conversations.b3-37.test.ts`(경계), `app/api/cron/wake-db/conversations.b3-37.test.ts`(비밀 값·로그).

### 8.4 턴 세기, 다시 보내기, 긴 대화, 캐시 감시 (B3-35 5번)

- **턴 세기**: 턴은 AI 응답이 `conversation_turns`에 `done`으로 저장될 때 하나다. `conversations.turn_count`는 그 대화의 `done` 턴 수다. AI 실패(시간 초과, `ai_failed`, `too_many_steps`)는 턴을 남기지 않는다(그 `pending` 줄을 지운다) — 같은 말을 같은 대화에 다시 보낼 수 있다(B3-38 8번).
- **대화가 생기는 때**: 첫 문장(`POST /api/assistant/proposals`)의 AI 응답이 되묻기일 때만 대화와 1턴을 만든다. 할 일 목록·답·초안이면 대화가 생기지 않는다(한 문장 일, B3-36 4번).
- **같은 말을 두 번 보냄 (앱이 응답을 못 받은 재시도)**: 레시피 추가와 같은 `Idempotency-Key` 머리글(api-v2 5.3, IETF 초안 "The Idempotency-Key HTTP Header Field")을 쓴다. 앱은 보낼 말 하나마다 UUID 하나를 만들고 응답을 받을 때까지 같은 키로 보낸다.
  - 이어 말하기(`POST /api/conversations/{conversationId}/messages`): 그 사람의 대화 줄을 잠근 트랜잭션에서 `(conversation_id, key)`의 턴을 찾는다. `done`이면 **저장된 응답을 그대로** 돌려주고 AI를 부르지 않는다. 없으면 `pending` 줄을 넣고(다음 `turn_no`) 트랜잭션을 끝낸 뒤 AI를 부른다. 그 대화에 만든 지 **6분** 안의 `pending`이 있으면(키가 같든 다르든) 200 `turn_in_progress`(앱은 잠시 뒤 같은 키로 다시), 6분이 지났으면 죽은 요청으로 보고 그 줄을 지우고 새로 한다. AI 실패·예외면 그 요청이 `pending`을 바로 지운다(`cancelConversationTurn`).
  - **6분인 이유 (B3-38에서 5분을 바꿈)**: 기준은 "앞 요청이 아직 살아 있을 수 있는 가장 긴 시간"보다 길어야 한다(짧으면 살아 있는 요청과 새 요청이 같은 턴을 두고 겹친다). 앱의 대화 시간 한도는 60초지만 서버 함수는 앱이 끊어도 계속 돈다. 이 프로젝트는 `maxDuration`을 두지 않아 Vercel 기본값을 쓰는데, 설치된 Next 문서(`node_modules/next/dist/docs/`)에는 Vercel 숫자가 없어 Vercel 공식 문서(Functions › Configuring maximum duration, 2026-08-24 고침)로 확인했다: fluid compute(새 프로젝트 기본 켜짐)에서 Hobby **기본·최대 300초(5분)**, Pro 기본 300초·최대 800초. 그래서 5분은 "최대 실행 시간보다 길다"가 아니라 **같다** — 6분으로 1분 여유를 둔다. 이 프로젝트에서 fluid compute가 실제로 켜져 있는지는 대시보드를 보지 않아 **미확인**이지만, 꺼져 있으면 Hobby 최대가 더 짧으므로(60초) 6분은 어느 쪽이든 넘는다. Pro로 바꾸고 `maxDuration`을 300초보다 크게 두면 이 값도 함께 올린다(`domain/conversation.ts` `CONVERSATION_PENDING_STALE_MS`).
  - 첫 문장: 대화가 생긴 경우에만 키를 1턴에 남긴다. 그 뒤 같은 키로 다시 보내면 저장된 되묻기를 돌려준다. 첫 응답이 오기 **전에** 같은 키가 또 오는 드문 경우에는 AI가 두 번 불릴 수 있다(첫 문장마다 DB에 줄을 미리 넣지 않기 위해 받아들임). 이때도 대화는 하나만 생긴다(사람마다 권고 잠금 안에서 키를 다시 본다).
  - 키가 없는 요청(옛 앱)은 지금처럼 매번 새 요청이다.
- **긴 대화 요약: 하지 않는다 (be 팀 기본값).** 10턴 상한이라 다 보내도 R-1 어림(턴당 약 $0.01, 캐시 사용)과 모델 문맥 한도 안이다. 대신 **앞 턴은 "사용자 말 + AI가 보인 말(되묻기 글)"만** 다시 보낸다: 각 턴 안의 도구 왕복(읽기 결과, 미리 보기)은 그 턴이 끝나면 버린다. 이유: 도구 결과(한 주 식단 수천 토큰)가 턴마다 쌓이지 않고, 생각 블록·도구 원문을 DB에 남기지 않아도 되며, 대화 중에도 식단이 다른 화면에서 바뀔 수 있어 문맥(그 주 식단·레시피·설정)은 턴마다 새로 읽어야 맞다. 보내는 모양: `[user: 문맥 + "\n\n문장: " + 문장1, assistant: 보인 것1, user: "문장: " + 문장2, …]`(`data/assistant/proposal.ts` `conversationMessages`), 지시문 끝과 마지막 메시지의 마지막 블록에 `cache_control`(breakpoint 2개, 한도 4개). "보인 것"은 되묻기·답이면 그 글, 할 일 목록이면 `[할 일 목록을 보였다. 사용자는 아직 적용하지 않았다]` + 줄마다 `할 일: {할 일 JSON}`·`할 수 없음: 사유 (인용)`·`답: …`, 레시피 초안이면 `[레시피 초안을 보였다: 이름]`이다(`data/assistant/conversation-turn.ts` `shownTextOf`, 미리 보기의 바뀐 칸·기준 값 같은 도구 결과는 넣지 않는다). 답 검사(B2-30)의 근거에는 앞 턴들의 사용자 말도 넣는다(사용자가 앞 턴에 쓴 숫자를 AI가 되말해도 거르지 않게). 문맥이 바뀌지 않았으면 같은 글자라 앞부분 캐시가 이어진다. 최소 캐시 길이(지금 모델 Sonnet 5.5는 512토큰)는 지시문+도구 정의만으로 넘는다.
- **캐시가 안 걸린 호출 비율 (R-1 감시 지표)**: 남기는 곳은 지금의 `ai_usage`(호출마다 `cache_read_tokens`)다. "캐시 안 걸림" = `cache_read_tokens = 0`인 호출. 대화 2턴째부터는 `kind = 'assistant_turn'`으로 남겨 따로 셀 수 있게 한다(B3-38 구현: 한 턴 안의 도구 왕복 호출도 모두 `assistant_turn`). 보는 곳: 매일 정리(8.3)가 서버 기록에 `[AI 캐시] 어제 대화 호출 n개 중 캐시 안 걸림 m개(x%)` 한 줄을 남긴다(Vercel 로그). README에 같은 값을 내는 SQL 한 줄을 둔다. 관리자 화면에는 더하지 않는다(앱 변경이 필요하고 심바 한 명이 보는 값이라 로그로 충분, be 판단).

### 8.5 새 주소 (B3-35 6번)

모두 세션 + 승인됨이 먼저다(1장). "AI 검사"는 `runAiApi`(AI 켜짐 + AI 동의, 403 `ai_disabled`·`ai_consent_required`)다.

| 주소 | AI 검사 | 본문 → 결과 |
|---|---|---|
| `POST /api/assistant/proposals` (있음) | 예 | 본문에 그대로 + `features`에 `"conversation"`이 있으면 되묻기 도구를 준다. 결과에 `{ ok: true, clarification: { question }, conversation }`이 더해질 수 있다. `"conversation"`이 없으면 **지금과 글자 하나 다르지 않다**(8.7) |
| `POST /api/conversations/{conversationId}/messages` | 예 | `{ text, viewedWeek, selectedDay, features }` + `Idempotency-Key` → `{ ok: true, proposal \| clarification \| recipeDraft, conversation }` 또는 거절(8.6) |
| `POST /api/conversations/{conversationId}/end` | 아니오 | `{}` → `{ ok: true }` (시트를 닫아 그만둠. 이미 끝났으면 그대로 `{ ok: true }`) |
| `POST /api/assistant/proposals/apply` (있음) | 예 | 본문에 선택 칸 `conversationId`. 있으면 적용 성공 때 그 대화를 `applied`로 끝내고 적용한 줄을 마지막 턴에 남긴다. 끝난 대화면 `conversation_ended`(적용 안 함) |
| `GET /api/conversations` | 아니오 | → `{ ok: true, view: [{ id, startedAt, lastActivityAt, firstText, turnCount, state }] }` 최신순(`last_activity_at desc`). `firstText`는 1턴 사용자 말 앞 80자 |
| `GET /api/conversations/{conversationId}` | 아니오 | → `{ ok: true, view: { id, state, startedAt, lastActivityAt, turns: [{ turnNo, userText, replyKind, replyText, replyLines, appliedLines, at }] } }`. 남의 것·없는 것은 200 `not_found` |
| `DELETE /api/conversations/{conversationId}` · `DELETE /api/conversations` | 아니오 | → `{ ok: true }` (한 대화 / 모두. 없는 번호도 `{ ok: true }`, 남의 대화는 그대로) |
| `POST`·`DELETE /api/me/body-storage-consent` | 아니오 | `{ version }` → `{ ok: true }` / 거두기 → `{ ok: true }` (8.1의 지우기). `/api/me/ai-consent`와 같은 모양 |
| `POST`·`DELETE /api/me/body-ai-consent` | 동의할 때만 예 | `{ version }` → `{ ok: true }`. 확인 순서: ① 유효(아니면 403 `body_consent_required`) → AI 켜짐(403 `ai_disabled`) → AI 동의(403 `ai_consent_required`) → 받는 버전(400 `invalid_input`). 입구는 `runApi`이고 AI 검사는 data 함수 안에서 한다(① 검사가 먼저여야 해서). 거두기는 AI가 꺼졌어도 된다 |
| `GET /api/body-profile` | 아니오 | → `{ ok: true, view: { profile \| null, currentWeight: { date, weightKg, source } \| null, staleWeight: { since } \| null } }`. ① 없음이면 `profile: null`, `currentWeight: null` (B3-40 1번) |
| `PUT /api/body-profile` | 아니오 | 몸 정보 칸 전부 → `{ ok: true }`. 그날(한국 날짜) 몸무게 기록(직접)도 쓴다(B3-41 3번) |
| `GET /api/weight-records` | 아니오 | → `{ ok: true, view: [{ date, weightKg, skeletalMuscleKg, bodyFatPct, source }] }` 최신순 |
| `PUT /api/weight-records/{date}` · `DELETE /api/weight-records/{date}` | 아니오 | `{ weightKg, skeletalMuscleKg? }` → `{ ok: true }` (같은 날은 고침, 건강 앱 줄이면 직접으로 바뀜). 지우면 그 날을 지운 날로 남긴다(B3-65, 8.15) |
| `POST /api/weight-records/health` | 아니오 | `{ rows: [{ date, weightKg?, bodyFatPct? }] }` → `{ ok: true, saved, unchanged, skipped }`. 한 번에 **400줄**까지(처음 연결 365일이 한 번에 들어감), 이 주소만 본문 **64 KB**(400줄 × 약 60바이트, 넘으면 413 `payload_too_large`). 400줄을 넘으면 200 `too_many_rows`(아무것도 저장 안 함). `rows`가 배열이 아니면 400 `invalid_input`. 줄 규칙은 8.15 |
| `GET /api/body-profile/recommendation` | 아니오 | → `{ ok: true, view: { kcal, proteinG, bmr: { kcal, source: "entered" \| "calculated" }, warnings, savable, remeasureBmr, goalReached, currentWeight, staleWeight, disclaimer } }` 또는 200 `no_body_profile` · `no_current_weight` · `age_out_of_range`(+ `age`). 아무것도 저장하지 않는다. "추천"과 "다시 계산"은 같은 주소다(지금 몸무게와 남은 날로 계산, Q-T3-6 A). 8.13 |
| `POST /api/body-profile/recommendation/apply` | 아니오 | `{ kcal, proteinG }`(화면에 보인 값, JSON 정수. 아니면 400 `invalid_input`) → 서버가 다시 계산해 같으면 하루 기준에 저장 `{ ok: true }`. 다르면 200 `recommendation_changed`(+ 새 `view`), 저장 불가면 200 `recommendation_out_of_range`, 추천을 못 내면 GET과 같은 사유. 8.13 |

- 남의 대화 번호·몸무게 날짜는 4.1의 표대로 "없음"과 같은 응답이다(섞임 검사에 더함).
- **몸 정보·몸무게 기록 주소 다섯 (B3-41, 구현됨 2026-12-07, 마이그레이션 없음 — 0041 표 그대로)**: `app/api/body-profile/route.ts`(GET·PUT), `app/api/weight-records/route.ts`(GET), `app/api/weight-records/[date]/route.ts`(PUT·DELETE), 모두 `runApi`(AI 검사 없음). 서버 흐름 `data/body-profile.ts`, 칸 검사 `domain/body-profile-input.ts`(순수, 앱이 미리 검사에 써도 됨), 값 타입 `domain/body-profile.ts`(`BodyProfileView`, `WeightRecordView`, `BodyProfileReadView`), 응답 타입 `domain/api-responses.ts`(`BodyProfileResponse`, `SaveBodyProfileResponse`, `WeightRecordListResponse`, `SaveWeightRecordResponse`, `DeleteWeightRecordResponse`). 테스트 `data/body-profile.b3-41.test.ts`, `app/api/body-profile/body-profile.b3-41.test.ts`.
  - 저장 순서: 트랜잭션 → `lockBodyWrites` → ① 유효(아니면 403 `body_consent_required`) → 칸 검사(200 `invalid_input` + `errors`) → 쓰기. ① 없음이면 칸이 틀려도 403이 먼저다. 거절이면 아무것도 쓰지 않는다.
  - 읽기: 거두지 않은 ① 줄이 없으면(동의한 적 없음·거둠) 빈 값(`profile: null`, `currentWeight: null`, 목록 `[]`). 다시 동의 전(버전이 목록 밖)이면 저장된 것을 그대로 읽는다.
  - `PUT /api/body-profile` 본문: `{ birthYear, sex?, heightCm?, heightSource?, weightKg, skeletalMuscleKg?, bmrKcal?, bmrMeasuredOn?, activity, strengthTraining, goalKind, goalAmountKg?, goalWeeks? }`. 숫자는 JSON 숫자만(글자 `"75.0"`은 `invalid`). `bmrKcal`·`bmrMeasuredOn`은 함께(하나만 오면 빠진 쪽 `required`). 넣은 기초대사량이 없으면 `sex`·`heightCm` 필수. 유지면 `goalAmountKg`·`goalWeeks`를 읽지 않는다. `heightSource`는 앱이 건강 앱에서 채운 키를 바꾸지 않았을 때만 `"health"`를 보내고, 없거나 `"manual"`이면 직접이다(331행). 키가 없으면 출처도 없다.
  - 그날(한국 날짜) 몸무게 기록을 직접으로 쓴다: 그날 건강 앱 줄이 있으면 직접으로 바뀌고 체지방률은 지워진다. `skeletalMuscleKg`를 보내지 않으면 그날 줄의 골격근량은 그대로 둔다.
  - **넣은 기초대사량**: 값이나 잰 날이 저장된 것과 다르면(처음 넣음 포함) `bmrWeightKg`에 이번 `weightKg`를 남긴다. 그대로면 그때의 몸무게를 둔다(계산 예 타의 기준이 다시 저장으로 움직이지 않게). 보내지 않으면 셋 다 지운다.
  - **목표의 정한 날 (규칙, 심바 2026-12-07)**: `goalKind`·`goalAmountKg`·`goalWeeks`가 저장된 것과 같고 그 목표가 아직 끝나지 않았으면 `goalSetOn`·`goalTargetWeightKg`·`goalTargetDate`를 그대로 둔다(키만 고쳐 저장해도 목표가 밀리지 않게, Q-T3-6 A). 값이 바뀌었거나, 같아도 저장된 목표가 끝났으면(목표 날짜가 오늘·지남, 목표 몸무게에 닿음 — `isGoalFinished`) 오늘·이번 몸무게로 새로 정한다(`goalTargetOf`). 그래서 "목표를 새로 정해 주세요" 뒤 같은 양·기간을 다시 넣어도 새 목표가 된다.
  - `GET /api/body-profile` 예: `{ "ok": true, "view": { "profile": { "birthYear": 1991, "sex": "male", "heightCm": 175, "heightSource": "manual", "activity": "sedentary", "strengthTraining": true, "goalKind": "lose", "goalAmountKg": 5, "goalWeeks": 13, "goalSetOn": "2026-12-07", "goalTargetWeightKg": 70, "goalTargetDate": "2027-03-08", "bmrKcal": null, "bmrMeasuredOn": null, "bmrWeightKg": null }, "currentWeight": { "date": "2026-12-07", "weightKg": 75, "source": "manual" }, "staleWeight": null } }`. `currentWeight`는 몸무게가 있는 가장 최근 줄(체지방률만 있는 건강 앱 줄은 건너뜀), `staleWeight`는 그 날짜가 오늘보다 14일 넘게 앞일 때 `{ since: 그 날짜 }`(`isStaleWeight`). 몸무게 기록을 모두 지우면 `currentWeight: null`이고, 추천·다시 계산(B3-43)은 이것으로 `no_current_weight`를 낸다.
  - `PUT /api/weight-records/{date}` `{ weightKg, skeletalMuscleKg? }`: 그날 줄 전체를 직접으로 쓴다(골격근량을 보내지 않으면 없음, 체지방률 지움). 미래 날짜는 `errors: [{ field: "date", code: "future_date" }]`. `DELETE`는 없는 날짜도 `{ ok: true }`이고 **①을 보지 않는다**(다시 동의 전이어도 자기 기록은 지울 수 있게). 날짜 모양이 틀리면 둘 다 400 `invalid_input`.
  - 복원 때 다시 지우기의 기준을 지킨다: 몸 정보 `created_at`은 처음 넣을 때만, 고칠 때는 `updated_at`만 바꾼다. 몸무게 기록 `updated_at`은 쓸 때마다 지금 시각.
- **되묻기 대화 주소 (B3-38, 구현됨)**: `app/api/conversations/[conversationId]/messages/route.ts`(`runAiApi`), `…/end/route.ts`(`runApi`), 기존 두 주소에 더함. 본문 읽기는 `app/api/_shared/assistant-input.ts`를 함께 쓴다. 서버 흐름은 `data/assistant/conversation-turn.ts`(`proposeFirstSentence`, `continueConversation`).
  - `Idempotency-Key`는 선택이다. 모양이 틀리면(8~200자, `[A-Za-z0-9._:-]` 밖) 400 `invalid_input`. 첫 문장 주소는 `features`에 `"conversation"`이 있을 때만 키를 쓴다(모양 검사는 늘 한다 — 옛 앱은 이 주소에 키를 보내지 않는다).
  - 적용의 `conversationId`: 없거나 `null`이면 지금 적용 그대로. 양의 정수가 아니면 400 `invalid_input`. 있으면 할 일 적용과 **같은 트랜잭션**에서 그 대화를 `applied`로 끝내고 적용한 줄을 마지막 턴에 남긴다 — 대화가 남의 것·없음이면 `not_found`, 끝났으면 `conversation_ended`이고 둘 다 아무것도 적용하지 않는다.
  - 10턴째 응답이 할 일 목록이면 대화는 열린 채 두고 그 목록의 적용은 된다(`limitReached: true`). 그 대화에 더 보내면 `conversation_turn_limit`. 10턴째가 되묻기·답·초안이면 대화를 `turn_limit`으로 끝낸다(적용할 것이 없으므로).
  - 타입(`domain/api-responses.ts`): `AssistantConversationStartResponse`(첫 문장, 기존 응답 + 되묻기), `ConversationMessageResponse`, `EndConversationResponse`, `ApplyConversationProposalResponse`. 값 타입은 `domain/conversation.ts`(`AssistantClarification`, `ConversationInfo`, `ConversationMessageRejection`, `ConversationApplyRejection`, `CONVERSATION_FEATURE`). 기존 응답 타입은 바꾸지 않았다.
  - 예: `POST /api/assistant/proposals` `{ text: "다음 주에 외식 하나 넣어 줘", viewedWeek, selectedDay, features: ["conversation"] }` + `Idempotency-Key: k1` → `{ "ok": true, "clarification": { "question": "며칠 어느 끼니인가요?" }, "conversation": { "id": 12, "turn": 1, "maxTurns": 10, "limitReached": false } }`. `POST /api/conversations/12/messages` `{ text: "목요일 저녁", … }` + `Idempotency-Key: k2` → `{ "ok": true, "proposal": { lines: [외식 줄], notes: [], answer: null }, "conversation": { "id": 12, "turn": 2, … } }`. `POST /api/assistant/proposals/apply` `{ lines, conversationId: 12 }` → 지금 적용 응답 그대로.
  - 가짜 AI 대본(Maestro·F3-26용): `e2e/ai-scripts/b3-38.json`(위 두 문장).
- **대화 기록 주소 넷 (B3-37, 구현됨)**: AI 검사 없이 `runApi`(세션 + 승인됨)다 — AI가 꺼진 사람·동의를 거둔 사람도 보고 지운다. 타입은 `domain/conversation.ts`(`ConversationListItem`, `ConversationView`, `ConversationTurnView`, `ConversationState`, `ConversationReplyKind`)와 `domain/api-responses.ts`(`ConversationListResponse`, `ConversationResponse`, `DeleteConversationsResponse`).
  - 목록 순서: `lastActivityAt`이 늦은 것부터, 같으면 번호가 큰 것부터. `firstText`는 1턴 사용자 말의 앞 80**글자**(코드 포인트, 이모지를 반으로 자르지 않음)이고 말줄임표는 붙이지 않는다(앱이 붙인다). `state`가 `applied`면 "적용함"(D3-15 1번).
  - 읽기의 `turns`는 응답이 온 턴만 1턴부터. `replyLines`는 `{ lines, notes }`(그 턴의 할 일 목록 줄과 사유, `AssistantProposal`에서 `answer`를 뺀 모양), `appliedLines`는 확인 뒤 적용한 줄(`ApplyLine[]`, 적용하지 않은 턴은 null). 시각은 모두 ISO 8601(UTC).
  - 예: `GET /api/conversations` → `{ "ok": true, "view": [{ "id": 12, "startedAt": "2026-12-06T03:00:00.000Z", "lastActivityAt": "2026-12-06T03:01:30.000Z", "firstText": "다음 주에 외식 하나 넣어 줘", "turnCount": 2, "state": "applied" }] }`. `GET /api/conversations/12` → `{ "ok": true, "view": { "id": 12, "state": "applied", "startedAt": "…", "lastActivityAt": "…", "turns": [{ "turnNo": 1, "userText": "다음 주에 외식 하나 넣어 줘", "replyKind": "clarification", "replyText": "며칠이요?", "replyLines": null, "appliedLines": null, "at": "…" }, …] } }`.
  - 번호 모양이 틀리면(`abc`, `0`, `1.5`) 400 `invalid_input`. 지우기는 지울 것이 없어도 `{ ok: true }`이고, 지운 것이 있을 때만 `personal_data_erasures`에 한 줄을 남긴다.
- 경로의 `{conversationId}`는 양의 정수, `{date}`는 `YYYY-MM-DD`. 모양이 틀리면 400 `invalid_input`(2.3).

### 8.6 새 거절 사유 코드

| 코드 | HTTP | 언제 | 앱이 할 일 |
|---|---|---|---|
| `body_consent_required` | 403 | ① 없음·거둠·다시 동의 전인데 몸 정보·몸무게·건강 앱 **저장** 주소나 ② 동의를 부름. 읽기 주소는 거절하지 않고 빈 값 | ① 동의 시트 |
| `body_ai_consent_required` | 200 | 대화에서 AI가 몸 정보 도구를 불렀는데 ②가 유효하지 않음. 본문에 `conversation`(있으면). 그 요청에서 AI에 저장된 몸 정보는 가지 않았다. 턴으로 세지 않는다 | ② 동의 시트, 동의하면 같은 말을 같은 대화(없으면 첫 문장)로 다시 |
| (① 없음, 대화) | 200 | 대화에서 몸 정보 일인데 ① 없음: 거절이 아니라 할 일 목록의 사유 `body_consent_required`(`screen: "settings"`)로 온다(팀 기본값 4 "화면으로 안내") | 사유 문구 |
| `invalid_input` + `errors` | 200 | 몸 정보·몸무게 칸 검사(기존 설정·레시피와 같은 모양): `errors: [{ field, code }]`(칸마다 하나), `code`는 `required` · `invalid`(숫자가 아님·고를 수 없는 값·날짜가 아님, B3-41에서 더함) · `out_of_range` · `too_precise`(소수 둘째 자리, 정수 칸의 소수) · `future_date`. `field`는 본문 칸 이름(몸무게 기록의 날짜는 `date`). 코드 목록 `BODY_FIELD_ERROR_CODES`, 범위 `BODY_FIELD_LIMITS`·`birthYearRangeOf`(`domain/body-profile-input.ts`) | 칸마다 문구 |
| `age_out_of_range` | 200 | 공식 추천·저장인데 나이(올해 − 태어난 해)가 19~78 밖. 본문에 `age` | "기준을 직접 넣어 주세요" |
| `no_current_weight` | 200 | 추천·다시 계산·저장인데 몸무게 기록이 하나도 없음 | "몸무게를 넣어 주세요" |
| `no_body_profile` | 200 | 추천·저장인데 몸 정보가 없음(① 없음·거둠 포함) | 몸 정보 입력으로 |
| `recommendation_out_of_range` | 200 | 저장인데 칼로리 1,000~5,000이나 단백질 30~400 밖 | 저장 불가 문구 |
| `recommendation_changed` | 200 | 저장인데 화면 뒤에 값이 바뀜(다른 기기에서 몸무게를 넣음 등). 새 추천을 함께 줌 | 새 값을 보이고 다시 확인 |
| `conversation_ended` | 200 | 그만둠·적용함·새 대화로·10턴 다 씀으로 끝난 대화에 이어 말하거나 적용함. AI는 불리지 않고 적용도 안 된다 | "새 대화로" |
| `conversation_turn_limit` | 200 | 10턴을 다 쓴 대화에 11번째 말. AI는 불리지 않는다 | "새 대화로" |
| `turn_in_progress` | 200 | 같은 키의 앞 요청이 아직 도는 중(8.4) | 잠시 뒤 같은 키로 |
| `too_many_rows` | 200 | 건강 앱 받기 400줄 넘음. 아무것도 저장하지 않는다. ① 없음(403)이 먼저다 | 나눠 보냄 |
| `not_found` | 200 | 없는·남의 대화 번호 (기존 코드). 이어 말하기·적용의 `conversationId`도 같다(적용 안 함) | 목록 다시 읽기 |

- **소수 둘째 자리 (B3-41 2번)**: 직접 넣는 값(화면·대화)은 **거절**(`too_precise`)한다 — 화면은 첫째 자리까지만 받게 하고, 서버가 몰래 바꾼 값을 저장하지 않는다. 건강 앱 값은 기기가 준 값(lb를 kg로 바꾼 값 등)이라 **첫째 자리로 반올림한 뒤** 범위를 본다.
- 10턴째 응답이 또 되묻기면 그 응답의 `conversation.limitReached: true`로 알리고(거절이 아님), 11번째 말부터 `conversation_turn_limit`이다.
- `conversation` 칸: `{ id, turn, maxTurns: 10, limitReached }`.

### 8.7 옛 TestFlight 빌드가 보는 것 (B3-35 7번)

- **(가) 되묻기가 필요한 문장**("다음 주에 외식 하나 넣어 줘")을 보냄: 옛 앱은 `features`에 `"conversation"`을 싣지 않는다. 서버는 그 요청에 되묻기 도구를 주지 않으므로 AI는 지금처럼 `report_unhandled`(not_understood) 등으로 답하고, 응답은 **v2 그대로** `{ ok: true, proposal }`이다("날을 몰라 할 수 없어요" 사유). `clarification` 응답은 그 앱에 절대 오지 않는다 — 옛 앱 코드는 `recipeDraft`가 없으면 `proposal`이 있다고 보고 읽기 때문에(`mobile/src/assistant/use-assistant-session.ts`) 모르는 응답이 오면 멈출 수 있어서다. 대화 기록 줄도 생기지 않는다. 묶음 가 `bundle_ga_chat`과 같은 방법이다(7.4).
  - 다만 B3-47에서 AI 동의 버전을 올린 뒤에는 옛 앱이 `ai_consent_required`를 받고 업데이트 경고(design-v3 33.1)를 본다. 서버 오류는 아니다.
- **(나) `/api/me`의 새 칸(`bodyConsent`)**: 옛 앱은 `/api/me` 본문을 그대로 받아 아는 칸만 읽는다(`mobile/src/auth/me-request.ts`, 모양 검사 없음). 모르는 칸은 무시되고 화면은 그대로다. 대화 기록·몸 정보 주소는 옛 앱이 부르지 않으므로 아무 일도 없다.
- **새 도구도 기능을 알린 요청에만 준다**: 되묻기 도구는 `"conversation"`, 몸 정보 도구(B3-44)는 `"body_info"`를 `features`에 실은 요청에만 AI에게 준다. 기능을 알리지 않은 요청의 도구 목록은 지금과 같아야 하고, B3-36 회귀 테스트("AI에게 주는 도구")가 이것을 고정한다. 옛 앱이 그릴 줄 모르는 몸 정보 줄을 받지 않게 하고, 지시문·도구 앞부분 캐시도 그대로 둔다(새 도구는 목록 뒤에 붙인다).
- 옛 앱이 모르는 거절 코드를 받는 일은 없다: 새 코드는 새 주소나 `features`/`conversationId`를 실은 요청에서만 나온다. 혹시 받아도 앱의 요청 함수는 목록 밖 `reason`을 "예상 못 한 오류"로 다룬다(`mobile/src/api/request-api.ts`).

### 8.8 AI로 보내지 않는 자리와 테스트 방법 (B3-35 8번)

- **한 곳에서 거른다**: 대화 문맥을 만드는 `buildAssistantContext`(`data/assistant/prompt.ts`)가 몸 정보 문맥을 넣을지 정하는 새 함수 `loadBodyContextForAi(userId, db)`(`data/assistant/body-context.ts`, B3-40 구현) 하나만 부른다. 문맥 맨 끝에 `몸 정보 (사용자가 AI로 보내는 데 동의함):` 묶음으로 붙는다(태어난 해·성별·키·활동량·근력 운동·목표(정한 날·목표 날짜)·넣은 기초대사량과 잰 날, 직접 몸무게 기록 최신 10줄과 골격근량). 넣은 기초대사량의 그날 몸무게와 목표 몸무게는 건강 앱 값에서 왔을 수 있어 넣지 않는다. 줄 모양은 몸 정보 도구(B3-44)에서 다듬어도 되고, 아래 거르는 규칙은 그대로 둔다. 이 함수는
  1. ①·②·AI 켜짐·AI 동의가 모두 유효할 때만 값을 낸다(아니면 null — 문맥에 몸 정보 줄이 아예 없다).
  2. 몸무게 기록은 `source = 'manual'` 줄만, 체지방률은 넣지 않는다.
  3. 지금 몸무게(가장 최근 줄)가 건강 앱 출처면 "지금 몸무게: 건강 앱 값이라 보낼 수 없음"만 넣는다.
  4. 키 출처가 건강 앱이면(331행) "키: 건강 앱 값이라 보낼 수 없음"만 넣는다. 테스트: `app/api/me/body-consent.b3-40.test.ts` 4번 묶음(② 거둠·① 거둠·② 버전 바뀜 뒤 몸 정보가 없음, 건강 앱 지금 몸무게·체지방률·키가 없음, 그때도 직접 값은 있음).
- **몸무게 변화 답**(B3-63, 18장): 서버가 기록(직접·건강 앱, 최신 10줄보다 오래된 것 포함)으로 계산해 답 글을 짓고, AI에게는 숫자 없는 결과만 준다. 그래서 이 문맥의 "최신 10줄" 밖으로 AI에 가는 기록은 없다.
- **몸 정보 도구의 결과**(다시 계산 등, B3-44 구현): 그 계산에 건강 앱 출처 값(지금 몸무게, 또는 넣은 기초대사량 없이 건강 앱 키로 계산)을 썼으면 도구 결과에 숫자를 넣지 않고 `{ ok: true, action: { type: "apply_daily_standard", numbersShownToUserOnly: true } }`만 돌려준다. 다음 턴에 다시 보내는 "앞 턴에 보인 것"도 같은 모양이다(`aiViewOfBodyLine`). 숫자는 서버가 만드는 할 일 목록 줄(`fields`)에만 있다. 그래서 AI 답에 그 숫자가 나오면 근거에 없어 답 검사(B2-30)가 `answer_unverified`로 거른다(팀 기본값 9).
- **테스트에서 "가짜 AI가 받은 요청" 보기**: 가짜 `askModel`(vi.fn 또는 묶음 가 테스트의 `scriptedModel`)이 받은 `{ system, tools, messages }`를 모두 남긴다. 새 도우미 `sentToAi(requests): string`(`data/testing/sent-to-ai.ts`, B3-40)이 그것을 `JSON.stringify`로 한 글자로 만들고, 테스트는 건강 앱 몸무게(예: `"73.4"`)·체지방률·그 몸무게로 계산한 kcal·g이 **들어 있지 않음**과, 같은 경우 직접 넣은 값은 **들어 있음**(검사가 헛돌지 않음)을 함께 본다. 실제 Claude 호출은 없다.

### 8.9 정한 값과 이유 (be 판단)

- **오래된 몸무게: 14일 (po 제안 그대로).** 지금 몸무게의 날짜가 오늘(한국 날짜)보다 **14일 넘게** 앞이면(15일째부터) 오래됨. 몸무게는 물·식사로 하루 1~2 kg 흔들려 매일 재지 않는 사람이 많고, 주 1회 재는 사람이 한 번 빠져도 걸리지 않는 길이가 2주다. 한 달이면 목표 속도(주 0.5~1 kg)로 2~4 kg가 움직여 단백질(2.0 g/kg이면 4~8 g)과 남은 양 계산이 눈에 띄게 어긋난다.
- **대화 이어 가기의 끝**: 새 첫 문장이 대화가 되면 그 사람의 `open` 대화는 모두 `superseded`로 끝난다(한 사람에게 열린 대화는 하나). 한 문장 일은 열린 대화를 끝내지 않는다(앱이 꺼져 남은 열린 대화는 이어 갈 화면이 없어 해가 없다).
- **대화 안의 레시피 초안**: 대화 중 AI가 초안을 고르면 `{ ok: true, recipeDraft, conversation }`이 오고 그 턴은 `recipe_draft`로 남는다. 초안은 폼으로 가므로 앱이 그 대화를 `end`로 끝낸다.
- **대화 기록에 남기는 것**: 사용자 말, AI가 보인 글(되묻기·답), 할 일 목록 줄과 사유(그 시점의 미리 보기), 적용한 줄. 도구 원문·생각 블록·문맥은 남기지 않는다. 서버 로그에는 내용을 찍지 않는다(B3-37 7번).

### 8.10 리더십·심바 질문 후보

| # | 질문 | 선택지 | be 추천 |
|---|---|---|---|
| Q-B35-1 | ① 몸 정보 저장 동의가 **없는** 사람이 대화에 몸 정보("75킬로인데")를 써서 그 대화가 되묻기로 이어지면, 그 말이 대화 기록(서버 90일)에 남는다. 몸 정보는 민감정보라 ① 없이 서버에 남겨도 되는지 | A) 남긴다. 새 AI 동의 문구·처리방침 1장 "대화 내용"에 "대화에 쓴 내용(몸 정보 포함)이 기록에 남는다"를 적고 법률 확인 거리(Q-V3-P8)에 더한다 / B) 대화 중 몸 정보 도구가 불렸는데 ①이 없으면 그 대화 기록 전체를 지운다(도구가 안 불린 자유 문장 "당뇨라서…"는 여전히 남음) / C) 대화 기록을 ①이 있는 사람만 남긴다 | **A**. 자유 문장의 건강 언급은 어떤 규칙으로도 다 거를 수 없어 B는 일부만 막고 규칙이 복잡해진다. C는 대화 기록(Q-V3-6 A)의 뜻을 바꾼다. v2부터 문장 자체는 AI 동의로 Anthropic에 가고 있으므로 같은 동의 문구에 "기록에 남음"을 더하는 것이 일관된다. 법적으로 충분한지는 **미확인**이라 확인 거리로 올린다 |

### 8.11 되묻기 대화 실제 AI 확인 (B3-39, be, 2026-12-07)

- **조건**: 심바 허락(2026-12-06) 범위. 개발 서버(HEAD `5dcc5bb`의 깨끗한 worktree, `next dev`), 개발 DB(`.env.local`, 마이그레이션 0038~0040을 이날 `db/migrate.ts`로 적용, 기록 41개), 실제 키, 모델 `claude-sonnet-5-5`. 오늘은 서버의 실제 날짜 **2026-12-07(월)**이다(`E2E_TODAY`를 쓰면 실제 AI가 꺼진다). 새 시험 계정 하나(가입은 앱 API, 승인·AI 켜기는 심바), 모든 요청에 `features: ["conversation"]`, `viewedWeek: 2026-12-07`, `selectedDay: null`, `Idempotency-Key`. 실패해도 다시 부르지 않았고 지시문은 고치지 않았다.
- **준비 (앱 API만)**: AI 동의 → (가)10번을 식단이 하나도 없을 때 → 12-07·12-14 주 새로 짜기(둘 다 초안) → 나머지. (가)4번 확정은 적용했다(장보기 문장의 조건). (나)1번은 `conversationId`로 적용까지 했다. 나머지는 적용하지 않았다.
- **바꾼 문장**: 시드 레시피에 "닭가슴살 샐러드"가 없어 (가)8번과 (나)2번 이어 말하기를 "닭가슴살 스테이크"로 바꿨다(횟수 그대로).
- **결과: 요청 20번, Claude 호출 35번, 약 $0.355** (`ai_usage` 그 계정의 줄 합. `assistant` 26번 $0.275, `assistant_turn` 8번 $0.058, `recipe_draft` 1번 $0.021). 문장별 비용은 호출 시각 순서로 나눈 값이다. 뒤의 v2 길 확인(심바 허락, 1번)을 더하면 요청 21번, 호출 37번, 약 **$0.411**이다.
- **처음 목록의 (가)12 "오늘 저녁 메뉴 내일로 미뤄 줘"는 되물었다.** v2 길로 확인하니 할 일이 아니었으므로(아래) 회귀가 아니라 의도한 변화로 보고 (나)5로 옮겼다. 그래서 (가)는 11문장(인수 조건 1번의 10개 이상 충족), (나)는 5문장이다.

| # | 문장 | 기대 | 실제 응답 | 턴 | 호출 | 약 $ | 판정 |
|---|---|---|---|---|---|---|---|
| 가1 | 목요일 저녁은 회식이라 외식으로 해 줘 | 할 일 목록 | 12-10 저녁 eat_out + 12-07 주 새로 짜기(keepPastDays) | — | 2 | 0.018 | 통과 |
| 가2 | 내일 점심 스킵 | 할 일 목록 | 12-08 점심 skip + 새로 짜기 | — | 2 | 0.018 | 통과 |
| 가3 | 이번 주 식단 새로 짜 줘 | 할 일 목록 | 12-07 주 새로 짜기 | — | 2 | 0.017 | 통과 |
| 가4 | 이번 주 식단 확정해 줘 | 할 일 목록 | 12-07 주 확정 (적용 `applied: 1`) | — | 2 | 0.017 | 통과 |
| 가5 | 장보기에서 양파는 집에 있어 | 할 일 목록 | 양파(182) 집에 있음 체크 | — | 2 | 0.019 | 통과 |
| 가6 | 어제 저녁 맛있었어 별 다섯 | 할 일 목록 또는 사유 | 사유 `past_week`(12-06 저녁, `rate_meal`). 오늘이 월요일이라 어제는 지난주이고 그 주 식단이 없다 | — | 2 | 0.020 | 통과 (되묻지 않음) |
| 가7 | 하루 칼로리 2000으로 바꿔 줘 | 할 일 목록 | 설정 저장 2000 kcal(나머지 칸 그대로) | — | 2 | 0.019 | 통과 |
| 가8 | 닭가슴살 스테이크 레시피 비활성화해 줘 | 할 일 목록 | 레시피 111 비활성화 | — | 2 | 0.019 | 통과 |
| 가9 | 이번 주 단백질 하루 평균 얼마야? | 답 | 답: "하루 평균 값은 앱에 따로 없어서 날마다 값을 알려 드려요. 월 168 g, …" (평균은 내지 않고 날마다 값) | — | 2 | 0.023 | 통과 (되묻지 않음) |
| 가10 | 다음 주 수요일 저녁 약속 있어 (다음 주 식단 없음) | 기억해 두기 | 기억해 두기 12-16 저녁 `kind: null`(`choose_out_kind`) | — | 2 | 0.048 (첫 호출이라 캐시 쓰기) | 통과 |
| 가11 | 닭갈비 레시피 만들어 줘 | 레시피 초안 | 초안 "닭갈비 + 밥"(두 끼, 닭, 398 kcal·41 g, 새 재료 양배추·고춧가루·간장) | — | 2 | 0.031 | 통과 |
| 나1 | 다음 주에 외식 하나 넣어 줘 → 목요일 저녁 | 되묻기 → 할 일 목록 | "다음 주 무슨 요일 어느 끼니에 외식할까요?" → 12-17 저녁 eat_out + 12-14 주 새로 짜기. 적용(`conversationId: 2`) `applied: 2`, 대화 `applied`, 12-17 저녁이 외식 | 2 | 1+2 | 0.024 | 통과 |
| 나2 | 레시피 하나 비활성화해 줘 → 닭가슴살 스테이크 | 되묻기 → 할 일 목록 | "어떤 레시피를 비활성화할까요? 레시피 이름을 알려 주세요." → 레시피 111 비활성화 | 2 | 1+2 | 0.024 | 통과 |
| 나3 | 장보기에서 하나 집에 있다고 해 줘 → 양파 | 되묻기 → 할 일 목록 | "어떤 장보기 품목이 집에 있나요? 품목 이름을 알려 주세요." → 양파(182) 체크 | 2 | 1+2 | 0.023 | 통과 |
| 나4 | 하루 칼로리 바꿔 줘 → 1900 | 되묻기 → 할 일 목록 | "하루 칼로리 기준을 몇 kcal로 바꿀까요?" → 설정 저장 1900 kcal | 2 | 1+2 | 0.023 | 통과 |
| 나5 (가12에서 옮김) | 오늘 저녁 메뉴 내일로 미뤄 줘 | 되묻기 (v2는 할 일이 아님) | 되묻기: "내일(화) 저녁을 오늘 저녁 메뉴인 소고기 등심 + 밥으로 바꿀까요? 그럼 오늘 저녁은 어떻게 할지(다른 메뉴로 교체, 외식, 스킵)도 알려 주세요." 대화 1이 생김(이어 말하지 않음, 다음 대화가 생기며 `superseded`). v2 길 확인: 사유 `out_of_scope`(quote 문장 전체, 줄 없음) | 1 | 1 (+ v2 길 2) | 0.012 (+ 0.056) | 통과 (의도한 변화) |

- **v2에서 바뀐 것 (의도한 변화, B3-39 3번)**: (나)의 네 문장은 `"conversation"` 없이 보내면 v2처럼 날·대상을 몰라 사유(`not_understood` 등)로 끝나는 문장이다. 이번에는 모두 되묻고, 한 번 이어 말한 뒤(2턴) 할 일 목록이 왔다. 나1~나4는 v2 길로 부르지 않았고, 나5만 v2 길로 확인했다(`out_of_scope`, 아래).
- **캐시 (8.4 감시 지표)**: 2턴째 호출 8번 모두 `cache_read_tokens > 0`이었다. 첫 호출은 지시문+도구 15,169토큰을 읽었고, 대화 앞 턴(약 3,400토큰)은 캐시 쓰기였다. 같은 턴의 두 번째 호출은 18,5xx토큰을 읽었다. 1턴 호출은 메시지에 캐시 표시를 두지 않으므로 2턴째 첫 호출에서 앞 턴을 새로 쓰는 것이 설계대로다(1턴에 표시를 두면 대화가 되지 않는 대부분의 한 문장 일에도 쓰기 값이 붙는다). 캐시가 안 걸린 호출은 35번 중 2번이다: 그 계정의 첫 호출(쓰기)과 레시피 초안 AI의 첫 호출.
- **나5(옛 가12) v2 길 확인 (2026-12-07, 심바 허락: 1번, 호출 상한 2)**: 같은 계정·같은 상태(오늘 저녁 소고기 등심 + 밥, 12-07 주 확정)에서 `features` 없이 보냈다. 호출 2번(첫 호출은 도구 목록이 달라 앞부분 캐시 쓰기 14,782토큰), 약 $0.056. 결과는 줄 없이 사유 `out_of_scope`(quote "오늘 저녁 메뉴 내일로 미뤄 줘", `screen: null`)다. 끼니를 옮기는 할 일 도구는 v2에도 없어 v2는 할 수 없다고 끝났고, 되묻기 길에서는 AI가 "내일 칸 교체 + 오늘 칸 처리"로 나눠 오늘 칸을 무엇으로 할지 물었다. 이어 말하면 할 일 목록(교체·외식·스킵)으로 갈 수 있는 길이 생긴 것이라 개선으로 본다. 지시문은 고치지 않았다.

### 8.12 하루 기준 계산 함수 (B3-42, be, 2026-12-07)

- 파일: `domain/daily-standard.ts` (순수 함수, 앱도 import할 수 있다). 테스트: `domain/daily-standard.b3-42.test.ts` (계산 예 가~파, 경계).
- 화면의 추천·다시 계산(B3-43 `GET /api/body-profile/recommendation`)과 대화의 몸 정보 도구(B3-44)가 이 함수 하나를 쓴다. AI·DB·시계를 부르지 않고, 오늘(한국 날짜)은 인자로 받는다.

| 이름 | 입력 | 출력 |
|---|---|---|
| `recommendDailyStandard(input)` | `{ today, birthYear, currentWeightKg, activity, strengthTraining, goal, bmr }`. `goal`은 `{ kind: "maintain" }` 또는 `{ kind: "lose" \| "gain", targetWeightKg, targetDate }`(정한 날 고정, Q-T3-6 A). `bmr`은 `{ kind: "entered", kcal, weightKg }`(넣은 값과 그날 몸무게) 또는 `{ kind: "formula", sex, heightCm }` | `{ ok: true, kcal, proteinG, bmr: { kcal, source: "entered" \| "calculated" }, warnings, savable, remeasureBmr, goalReached }` 또는 `{ ok: false, reason: "age_out_of_range", age }` |
| `goalTargetOf(goal, currentWeightKg, setOn)` | `{ kind: "lose" \| "gain", amountKg, weeks }`, 그날 몸무게, 정한 날 | `{ targetWeightKg, targetDate }` (감량이면 몸무게 − 양, 날짜는 정한 날 + 주 × 7). 몸 정보 저장(B3-41)과 대화의 아직 저장하지 않은 계산(B3-44)이 쓴다 |
| `ageOf(birthYear, today)` | | 올해 − 태어난 해 |
| `isGoalFinished(goal, currentWeightKg, today)` | `goal`은 위와 같음 | 감량·증량 목표가 끝났는가(날짜 오늘·지남, 목표에 닿음). `goalReached`와 같은 판단. 몸 정보 저장(B3-41)이 목표를 새로 정할지 볼 때 쓴다 (B3-41에서 더함) |

- `warnings`: `"weekly_loss_over_1kg"` · `"weekly_gain_over_1kg"` · `"below_bmr"`(이 순서). 반올림 **전** 값으로 판단하고 같으면 경고가 없다(주 1.0 kg, 하루 칼로리 = 기초대사량).
- `savable`: 반올림한 `kcal`·`proteinG`(= 하루 기준에 저장될 값)가 설정 범위(`SETTINGS_LIMITS`, 1,000~5,000 kcal·30~400 g) 안. 하나라도 밖이면 false. 저장 불가여도 숫자는 온다(사: −190 kcal).
- `bmr.kcal`은 반올림하지 않은 값이다(가 1,673.75). 화면이 보일 때 반올림한다(라의 "기초대사량(1,674)").
- `goalReached`: 감량·증량 목표인데 목표 날짜가 오늘이거나 지났거나, 지금 몸무게가 목표에 닿음(감량이면 이하, 증량이면 이상). 이때 **유지로 계산**한다 — 칼로리 변화 없음, 경고 없음, **단백질도 유지 기준(근력 운동이면 2.0이 아니라 1.6)** (규칙, 심바 2026-12-07). B3-43이 "목표 새로 정하기" 표시로 쓴다.
- `remeasureBmr`: 넣은 기초대사량이 있고 지금 몸무게가 넣은 날 몸무게와 5 kg **넘게** 다름(65.0은 아님, 65.1은 권함).
- 반올림은 반 올림(0.5는 위로): 칼로리는 10 kcal 단위, 단백질은 1 g 단위. 경계가 부동소수 오차로 흔들리지 않게 안에서는 모두 정수로 계산한다(몸무게·키는 ×10, 기초대사량은 ×8, 계수는 ×100).
- 입력 값의 범위·소수 검사는 하지 않는다(저장 함수 B3-41이 한다). 처음 추천은 `goalTargetOf`로 목표를 만든 뒤 넣으면 남은 양·남은 날이 정한 양·기간 × 7과 같다.
- 예: `recommendDailyStandard({ today: "2026-12-07", birthYear: 1991, currentWeightKg: 75, activity: "sedentary", strengthTraining: true, goal: { kind: "lose", targetWeightKg: 70, targetDate: "2027-03-08" }, bmr: { kind: "formula", sex: "male", heightCm: 175 } })` → `{ ok: true, kcal: 2140, proteinG: 150, bmr: { kcal: 1673.75, source: "calculated" }, warnings: [], savable: true, remeasureBmr: false, goalReached: false }` (계산 예 가).

### 8.13 공식 추천·다시 계산·저장 주소 (B3-43, be, 2026-12-07)

- 파일: 주소 `app/api/body-profile/recommendation/route.ts`(GET)·`…/recommendation/apply/route.ts`(POST), 모두 `runApi`(세션 + 승인됨, **AI 검사 없음** — AI가 꺼진 사람도 쓰고 AI 서비스는 불리지 않는다, B3-43 8번). 서버 흐름 `data/body-recommendation.ts`(`getBodyRecommendation`, `applyBodyRecommendation`). 값·타입 `domain/body-recommendation.ts`(`BodyRecommendationView`, `BodyRecommendationResult`, `ApplyBodyRecommendationResult`, `BODY_RECOMMENDATION_DISCLAIMER`, `dailyStandardInputOf`), 응답 타입 `domain/api-responses.ts`(`BodyRecommendationResponse`, `ApplyBodyRecommendationResponse`). 테스트 `app/api/body-profile/recommendation/recommendation.b3-43.test.ts`. 마이그레이션 없음.
- **계산**: 저장된 몸 정보 + 지금 몸무게(가장 최근 몸무게 기록, `GET /api/body-profile`의 `currentWeight`와 같음, **건강 앱 출처도 씀** — 7번) + 오늘(한국 날짜)로 `recommendDailyStandard`(8.12)를 부른다. 넣은 기초대사량이 있으면 `{ kind: "entered", kcal: bmrKcal, weightKg: bmrWeightKg }`, 없으면 성별·키로 식. 목표는 정한 날 고정한 목표 몸무게·목표 날짜(Q-T3-6 A). 처음 추천(정한 날 = 오늘)과 다시 계산이 같은 계산이다. 대화의 몸 정보 도구(B3-44)도 `dailyStandardInputOf`로 같은 입력을 만든다.
- **읽기 규칙**은 `GET /api/body-profile`과 같다: 거두지 않은 ①이 없으면(동의한 적 없음·거둠) 몸 정보가 없어 `no_body_profile`. ① 다시 동의 전(버전이 받는 목록 밖)이면 저장된 몸 정보로 계산하고 저장도 된다(저장하는 것은 몸 정보가 아니라 설정의 하루 기준이라 ① 저장 거절 대상이 아님). 거절 확인 순서: `no_body_profile` → `no_current_weight` → `age_out_of_range`.
- **view 칸**: `kcal`(10 kcal 단위, 저장 불가면 1,000 밑·5,000 위·음수일 수 있음), `proteinG`, `bmr: { kcal(반올림 안 함), source }`, `warnings`(`weekly_loss_over_1kg`·`weekly_gain_over_1kg`·`below_bmr`), `savable`, `remeasureBmr`, `goalReached`(→ "목표 새로 정하기", 유지로 계산한 값), `currentWeight: { date, weightKg, source }`(이 계산이 쓴 몸무게), `staleWeight: { since } | null`(지금 몸무게가 오늘보다 14일 넘게 앞, **계산은 그대로 된다** — 권함은 화면 몫), `disclaimer`(의학 조언 문구, 늘).
- **저장**: 한 트랜잭션에서 몸 정보 쓰기 잠금(`lockBodyWrites`)을 잡고 → 다시 계산 → 보낸 `{ kcal, proteinG }`와 다르면 `recommendation_changed` + 새 `view`(저장 안 함) → `savable`이 false면 `recommendation_out_of_range`(저장 안 함) → 설정 저장(`saveSettings`, `PUT /api/settings`와 같은 검사)에 하루 칼로리·단백질을 넣고 치팅 칸은 지금 값 그대로. 계산 경고가 있어도 저장한다(확인은 화면이 한 번 더 받음, 2.5 ③). 저장된 식단(이번 주·다음 주)의 칸은 건드리지 않고 다음 생성부터 새 기준을 쓴다(SPEC 3장, Q11). 식단 화면의 판정·교체 후보는 지금처럼 설정의 지금 기준으로 다시 계산된다.
- **먼저 제안하지 않음 (322행, B3-43 9번)**: 일요일 초안·예약 작업·`/api/me`·식단 GET(위젯이 쓰는 값)에는 추천·다시 계산 값이 없다. 이 코드들은 추천·계산 모듈을 import하지 않는다(테스트가 막는다).
- **옛 TestFlight 빌드**: 새 주소 둘만 더했고 기존 응답은 바뀌지 않았다. 옛 앱은 이 주소를 부르지 않는다.
- 예 (계산 예 가, 2026-12-07): `GET /api/body-profile/recommendation` → `{ "ok": true, "view": { "kcal": 2140, "proteinG": 150, "bmr": { "kcal": 1673.75, "source": "calculated" }, "warnings": [], "savable": true, "remeasureBmr": false, "goalReached": false, "currentWeight": { "date": "2026-12-07", "weightKg": 75, "source": "manual" }, "staleWeight": null, "disclaimer": "일반적인 계산식에 따른 참고 제안이며 의학적 진단·처방이 아닙니다." } }`. `POST /api/body-profile/recommendation/apply` `{ "kcal": 2140, "proteinG": 150 }` → `{ "ok": true }`. 계산 예 파(2027-01-04, 지금 몸무게 73.0) → `kcal: 2160, proteinG: 146`. 계산 예 카(2008년생) → `{ "ok": false, "reason": "age_out_of_range", "age": 18 }`.
- 의학 조언 문구의 글자는 D3-17이 정하면 `BODY_RECOMMENDATION_DISCLAIMER` 하나만 고친다.

### 8.14 대화 입구: 몸 정보 도구 (B3-44, be, 2026-12-07)

- **켜지는 조건**: 첫 문장·이어 말하기 요청의 `features`에 `"body_info"`(`BODY_INFO_FEATURE`, `domain/assistant-body-action.ts`)가 있을 때만 AI에게 도구 셋을 준다. 목록 맨 뒤(되묻기 도구 뒤)에 붙인다(8.7). 없으면 도구 목록·응답이 지금과 같고, 그 요청에서 AI가 몸 정보 도구 이름을 불러도 `unknown_tool`이다. 앱은 대화 모드(`"conversation"`)와 함께 싣는다. 코드: `data/assistant/tools.ts`(`BODY_TOOLS`), `data/assistant/body-actions.ts`(풀기·미리 보기·실행), `data/assistant/proposal.ts`(도구 고리).
- **도구 셋** (AI가 부르는 이름 → 서버가 푸는 요청 → 할 일 목록 줄):

| 도구 | 입력 (말하지 않은 칸은 null) | 줄 `action` |
|---|---|---|
| `propose_save_body_profile` | `birthYear, sex, heightCm, weightKg, skeletalMuscleKg, bmrKcal, bmrMeasuredOn, activity, strengthTraining, goalKind, goalAmountKg` + 기간 `goalWeeks \| goalMonths \| goalUntil`(말한 단위 그대로) | `{ type: "save_body_profile", input: <PUT /api/body-profile 본문> }` |
| `propose_record_weight` | `date, weightKg, skeletalMuscleKg` | `{ type: "record_weight", date, weightKg, skeletalMuscleKg }` |
| `propose_recalculate_daily_standard` | 없음 | `{ type: "apply_daily_standard", kcal, proteinG }` |

- **몸 정보 저장 줄의 본문**: 말한 칸이 이기고, 말하지 않은 칸은 저장된 몸 정보로 채운다. 키를 말하면 출처는 직접, 말하지 않으면 저장된 키와 그 출처(건강 앱 포함)를 그대로 둔다. **몸무게는 저장된 값으로 채우지 않는다** — 저장 주소가 몸무게를 필수로 받고 그날 기록을 쓰므로, 말하지 않으면 `required`로 돌아가 AI가 묻는다. 기간은 서버가 주로 바꾼다(`goalWeeksOf`): 주는 그대로, 개월은 `round(개월 × 365.25 / 12 / 7)`(1→4, 3→13, 6→26, 12→52), 날짜까지는 `round(오늘부터 날 수 / 7)`(2026-12-07 → 2027-03-31은 16). 그 뒤 칸 검사는 저장 주소와 같은 `parseBodyProfileInput`이라, 모자라거나 틀린 칸은 AI에게 `{ ok: false, reason: "invalid_input", errors: [{ field, code }] }`로 가고(AI가 그 칸을 되묻는다), 목록에는 사유 `invalid_input` + `fieldErrors`로 남는다.
- **몸무게 기록 줄**: 저장 주소와 같은 검사(미래 날짜 `future_date`, 소수 둘째 자리 `too_precise`). 확인 뒤 출처는 직접이고 같은 날 건강 앱 줄을 덮는다(체지방률 지움). 골격근량을 말하지 않으면 그날 줄의 골격근량을 그대로 둔다(`PUT /api/weight-records/{date}`와 다른 점: 화면은 칸 전체를 보내고, 대화는 말한 것만 바꾼다).
- **하루 기준 줄**: 공식 추천(8.13)과 같은 `getBodyRecommendation`을 그 목록의 앞 줄(몸 정보 저장·몸무게 기록)을 미리 적용한 상태에서 부른다. 그래서 한 응답 안에서 도구 순서가 어떻든 하루 기준은 목록 **맨 뒤**에 계산하고, AI에게는 부른 순서대로 결과를 돌려준다. 몸 정보 저장 줄이 있는데 하루 기준 줄이 없으면 서버가 하나 붙인다(1번 "몸 정보 저장 + 하루 기준" 두 줄). 적용은 `applyBodyRecommendation`으로 다시 계산해 줄의 값과 다르면 `recommendation_changed`(그 줄 거절, 하루 기준 그대로). 사유(줄 없음, 하루 기준 그대로):
  - `no_body_profile`, `no_current_weight`, `age_out_of_range`(+ `currentValues: [{ field: "age", value }]`), `recommendation_out_of_range` — 8.6과 같은 뜻.
  - `stale_weight`: 지금 몸무게가 14일 넘게 오래됨(8.9). 줄을 만들지 않고 AI에게 이 사유를 돌려줘 "지금 몸무게는요?"를 되묻게 한다. 답을 받으면 몸무게 기록 + 하루 기준 두 줄.
  - **`no_current_weight` 바뀜 (B3-62, 2026-12-11, 14.2)**: 이제 `stale_weight`처럼 AI가 먼저 지금 몸무게를 되묻는다. 목록의 사유로는 AI가 되묻지 않았을 때만 온다. 아래 17번 표의 "되묻지 않음"은 B3-62 전 동작이다.
  - `already_set`(+ `currentValues: dailyKcal·dailyProteinG`): 계산한 값이 지금 하루 기준과 같음.
- **성공한 줄의 `outcome`**: 하루 기준은 `{ ok: true, standard: { bmrSource, warnings, goalReached, remeasureBmr, disclaimer, numbersShownToUserOnly } }`. `numbersShownToUserOnly`는 지금 몸무게가 건강 앱 출처이거나, 넣은 기초대사량 없이 건강 앱 키로 계산했을 때 참이다. 참이면 AI에게 숫자를 돌려주지 않고(8.8) 앱은 숫자를 목록에서만 보여 준다. 몸 정보 저장·몸무게 기록은 저장 함수의 결과(`SaveBodyProfileResult`·`SaveWeightRecordResult`)다.
- **적용 거절의 칸 오류** (2026-12-08, F3-31에서 찾음): 적용(`POST /api/assistant/proposals/apply`) 때 몸 정보 저장·몸무게 기록 줄이 저장 함수의 칸 검사에 걸리면(그사이 범위 밖이 됨 등) 그 줄의 거절에 `errors`가 함께 온다. 모양·코드는 저장 주소(`PUT /api/body-profile`·`PUT /api/weight-records/{date}`, 8.6 표)의 `errors`와 같다. 칸 오류가 없는 거절(`changed_since_proposal`, `body_consent_required` 등)과 몸 정보가 아닌 줄의 거절에는 `errors` 칸이 없다(지금 모양 그대로). 타입은 `ApplyRejection.errors?`(`domain/assistant-action.ts`). 목록의 사유는 지금처럼 `fieldErrors`라 이름이 다르다(사유는 v2 10.7 모양, 적용 거절은 저장 주소 모양).
  - 예: `→ 200 { "ok": false, "reason": "rejected", "rejected": [ { "index": 0, "reason": "invalid_input", "errors": [ { "field": "weightKg", "code": "too_precise" }, { "field": "heightCm", "code": "out_of_range" } ] }, { "index": 1, "reason": "changed_since_proposal" } ] }`
- **`fields`(바뀌는 칸)**: 몸 정보 저장은 몸 정보 칸 + 목표의 정한 날·목표 몸무게·목표 날짜 + 그날 `weightKg`·`skeletalMuscleKg`·`weightSource`, 몸무게 기록은 `weightKg`·`skeletalMuscleKg`·`bodyFatPct`·`source`, 하루 기준은 `dailyKcal`·`dailyProteinG`. 건강 앱 값의 "전" 값도 여기 있다(사용자에게만, AI에게는 가지 않음).
- **동의 (325행)**:
  - ① 없음·거둠·다시 동의 전: 몸 정보 도구마다 사유 `body_consent_required`(`screen: "settings"`, `actionType`)만 오고 아무것도 저장하지 않는다. AI에게도 `{ ok: false, reason: "body_consent_required" }`.
  - ① 있음, ② 없음(또는 AI 꺼짐·AI 동의 없음으로 보낼 수 없음): AI가 몸 정보 도구를 부르는 순간 그 요청을 멈추고 200 `{ ok: false, reason: "body_ai_consent_required" }`(대화 중이면 `conversation`도, 그 턴은 세지 않음). 도구 결과도 AI에게 보내지 않는다. ②에 동의한 뒤 같은 말을 같은 대화(없으면 첫 문장)로 다시 보내면 이어진다.
  - AI 꺼짐·AI 동의 없음은 주소 입구에서 지금처럼 403(AI 안 부름).
- **다음 턴에 다시 보내는 앞 턴의 줄**: 몸 정보 저장은 `{ type }`만, 몸무게 기록은 줄 그대로(사용자가 말한 값), 하루 기준은 숫자 또는 `numbersShownToUserOnly`(`aiViewOfBodyLine`). 대화 기록 표의 `replyLines`에는 미리 보기 전체가 남는다(8.9, 8.1 — ①을 거둬도 대화 기록은 따로 지운다, decisions 329행).
- 타입: `domain/assistant-body-action.ts`(`BodyAction`, `BodyActionRequest`, `BodyActionOutcome`, `BodyStandardPreview`, `goalWeeksOf`), `domain/conversation.ts`(`BodyAiConsentRequired`). `AssistantAction`·`AssistantActionOutcome`에 더했다. 적용 본문 검사(`data/assistant/apply.ts`)도 세 줄을 받는다.
- 테스트: `app/api/conversations/body-info.b3-44.test.ts`(인수 조건 1~9, 두 사용자, 가짜 AI 대본, 적용 거절의 칸 오류), `domain/assistant-body-action.b3-44.test.ts`(기간 바꾸기). 섞임 검사에 Y의 ① 없음 → ①만 → ①·② 순서와 X 값이 응답에 없음(확인 190개).
- 가짜 AI 대본(Maestro·F3-31용, 오늘 2026-12-07): `e2e/ai-scripts/b3-44.json` — "175에 75킬로, 91년생 남자인데 3개월에 5킬로 빼고 싶어"(되묻기) → "앉아서 일하고 근력 운동은 해"(두 줄 2,140·150), "오늘 72.4킬로", "기준 다시 계산해 줘".


### 8.15 건강 앱 값 받기 (B3-46, be, 2026-12-07)

- **주소**: `POST /api/weight-records/health` (`runApi`, AI 검사 없음 — AI가 꺼진 사람도 쓴다, 319행). 코드: `app/api/weight-records/health/route.ts`, 서버 흐름 `data/health-records.ts`(`saveHealthRecords`), 줄 검사 `domain/health-records-input.ts`(`parseHealthRows`, 순수 함수라 앱이 보내기 전에 나누는 데 써도 됨). 응답 타입 `SaveHealthRecordsResponse`(`domain/api-responses.ts`), 값 타입 `SaveHealthRecordsResult`·`HealthRecordRow`, 상수 `HEALTH_ROWS_MAX`(400)·`HEALTH_BODY_MAX_BYTES`(64 KB)·`HEALTH_VALUE_LIMITS`.
- **확인 순서**: 본문(JSON 객체, 64 KB 이하 — 아니면 415·413·400) → `rows`가 배열(아니면 400 `invalid_input`) → 트랜잭션 → `lockBodyWrites` → ① 유효(아니면 403 `body_consent_required`, 400줄이 넘어도 이것이 먼저) → 400줄 이하(아니면 200 `too_many_rows`, 아무것도 저장 안 함) → 줄마다 검사·저장.
- **줄 검사** (틀린 줄만 건너뛰고 `skipped`로 센다. 나머지는 저장, B3-46 3번):
  - `date`: `YYYY-MM-DD`, 오늘(한국 날짜) 또는 그 전. 아래 끝은 두지 않는다(처음 연결은 365일이지만 앱이 정한다).
  - `weightKg`·`bodyFatPct`: 없거나 `null`이면 그 칸은 안 옴. 둘 다 안 오면 건너뜀. JSON 숫자만(글자 `"73.4"`는 건너뜀).
  - **소수는 첫째 자리로 반올림한 뒤 범위를 본다**(74.84 → 74.8, 85.84 → 85.8, 74.85 → 74.9). 몸무게 30.0~300.0(직접 넣는 값과 같음), **체지방률 1.0~80.0 %(be 결정)** — 사람의 체지방률은 이 안에 들고, 아래 끝 1.0은 앱이 HealthKit 비율(0.182)을 %(18.2)로 바꾸지 않고 보낸 값을 걸러 낸다. 한 칸이라도 범위 밖이면 그 줄 전체를 건너뛴다(같은 줄의 다른 칸도 저장 안 함).
  - 같은 묶음에 같은 날짜가 또 오면 뒤의 줄을 건너뛴다(앱은 날짜마다 그날 마지막 값 하나를 보낸다, 팀 기본값 8).
  - 키(`heightCm`)는 받지 않는다. 줄에 와도 읽지 않는다(팀 기본값 8: 키는 몸 정보 입력 화면을 채우는 데만 쓰고, 저장은 사용자가 `PUT /api/body-profile`의 `heightSource: "health"`로, 331행).
- **저장** (날짜마다 한 줄, 기본 키 `(user_id, date)`, 출처 `health`):
  - 그날 **직접 줄이 있으면 바꾸지 않는다**(`unchanged`, 8장 N1 ③). 건강 앱 줄을 직접으로 바꾸는 것은 직접 넣기(`PUT /api/weight-records/{date}`, `PUT /api/body-profile`, 대화의 몸무게 기록)뿐이고 그때 체지방률은 지워진다(8.5).
  - 그날 **건강 앱 줄이 있으면 온 칸만 바꾼다** — 몸무게만 오면 체지방률은 그대로 둔다. 앱은 마지막으로 읽은 뒤의 값만 읽으므로(팀 기본값 8) 같은 날의 몸무게와 체지방률이 다른 때에 따로 올 수 있어서다. 바꿀 것이 없으면 쓰지 않는다(`unchanged`, `updated_at`도 그대로).
  - `saved`는 새로 생기거나 값이 바뀐 줄 수다(design-v3 51.4가 "{n}일치 가져옴"에 쓴다). 쓴 줄의 `updated_at`은 지금 시각(복원 때 다시 지우기 `reEraseBodyInfo`의 기준, 8.1). 골격근량은 쓰지 않는다(직접만).
  - 한 번의 select와 한 번의 insert … on conflict do update로 쓴다(400줄도 왕복 둘). 직접 줄은 `setWhere source = 'health'`로 DB에서도 덮지 않는다.
- **체지방률은 계산에 쓰지 않는다**(B3-42는 몸무게만 읽음). 체지방률만 있는 건강 앱 줄은 "지금 몸무게"가 되지 않는다(8.5 `currentWeight`).
- **AI로 보내지 않음** (B3-46 7번, 공통 사실 4·팀 기본값 9): 이 주소가 남기는 줄은 모두 `source = 'health'`이고, 대화 문맥(`loadBodyContextForAi`)은 `manual` 줄만 넣으며 지금 몸무게가 건강 앱이면 "보낼 수 없음"만, 몸 정보 도구의 다시 계산은 `numbersShownToUserOnly`만 AI에 준다(8.8·8.14). 테스트는 이 주소로 넣은 값으로 본다(`app/api/weight-records/health/health.b3-46.test.ts` 7번 묶음).
- **지우기**: ① 거두기·계정 삭제 때 다른 몸무게 기록과 함께 지워진다(8.1). 사용자가 한 날을 지우는 것은 `DELETE /api/weight-records/{date}`이고, B3-65부터 그 날짜를 **지운 날**로 남겨 그 날의 건강 앱 값을 다시 저장하지 않는다(아래).
- **지운 날 (B3-65, C-18, 묶음 바, 2026-12-11, 마이그레이션 0048)** — po가 처리방침 1·2장 문장을 정할 때 보는 사실이다.
  - **남기는 칸**: 새 표 `deleted_weight_dates` 한 줄 = `user_id`, `date`(지운 날짜), `deleted_at`(지운 시각). 기본 키 `(user_id, date)`. **몸무게·체지방률·골격근량·출처 같은 값은 남기지 않는다** — 날짜와 지운 시각뿐이다. AI로 가지 않고(대화 문맥·도구 어디에서도 읽지 않음), 앱에 보이는 칸도 없다(응답 모양 그대로).
  - **생기는 때**: `DELETE /api/weight-records/{date}`가 그 날의 줄을 실제로 지웠을 때. 출처(직접·건강 앱)와 상관없다(design-v3 56.3). 지울 줄이 없었으면(없는 날짜도 `{ ok: true }`) 남기지 않는다. 같은 날을 다시 지우면 `deleted_at`만 새 시각.
  - **하는 일**: `POST /api/weight-records/health`가 그 날짜의 줄을 저장하지 않는다. 저절로 읽기, 다른 아이폰 첫 연결 365일, 건강 앱 기간 넓히기(51.17) 모두 같다.
  - **응답의 셈**: 지운 날의 줄은 **`unchanged`**로 센다(줄 검사에 걸린 틀린 줄은 지금처럼 `skipped`가 먼저다). `skipped`에 넣지 않는 이유: 앱(빌드 8 포함)은 `skipped`를 "범위를 벗어난 {n}일치는 건너뛰었습니다."로 보인다(`mobile/src/health-app/health-app-messages.ts`). `saved`에는 들지 않으므로 "{n}일치 가져옴"의 숫자가 늘지 않는다. 응답 모양 `{ ok, saved, unchanged, skipped }`은 그대로다.
    - 예: 12-05 건강 앱 줄을 지운 뒤 `{ "rows": [{ "date": "2026-12-05", "weightKg": 73.4 }, { "date": "2026-12-06", "weightKg": 73.2 }] }` → `{ "ok": true, "saved": 1, "unchanged": 1, "skipped": 0 }`.
  - **지우는 때** (표시가 없어지는 때):
    1. 그 날에 **직접 넣으면**: `PUT /api/weight-records/{date}`, `PUT /api/body-profile`(오늘 줄), 대화의 몸무게 기록 줄 적용(같은 저장 함수) — 저장에 성공한 같은 트랜잭션에서 지운다(★ 팀 기본값 3). 칸 오류·① 없음으로 저장하지 않았으면 그대로다. 그 뒤 건강 앱 값은 직접 줄이 이겨 지금처럼 그 날을 바꾸지 않는다.
    2. **① 거두기**: 몸무게 기록·몸 정보와 같은 트랜잭션에서 그 사람의 표시를 모두 지운다. 다시 ①에 동의하면 365일을 다시 읽어 그 날의 건강 앱 값이 돌아온다(design-v3 51.5).
    3. **계정 삭제**: `user` 외래 키 cascade로 함께 지워진다(B3-15 "표마다 센다"에 더함).
    4. 그 밖에는 기한 없이 남는다(지우면 그 날의 값이 다시 들어오므로 90일 같은 기한을 두지 않는다).
  - **백업·복원**: 백업 표 목록에 든다(`weight_records` 뒤). 복원하면 백업 때의 몸무게 기록과 표시로 돌아간다. 백업 뒤 ①을 거뒀으면 복원이 끝나기 전에 그 전의 표시도 다시 지운다(`reEraseBodyInfo`). 백업 뒤에 한 날만 지운 것은 복원하면 그 줄이 백업 때처럼 돌아온다 — 이것은 B3-65 전부터 같은 동작이다(한 날 지우기는 `personal_data_erasures`에 남기지 않음, 걱정되는 점으로 보고).
  - **잠금**: 모두 `lockBodyWrites` 안에서 쓴다. 그래서 지우기와 건강 앱 저장이 겹쳐도 지운 날에 줄이 다시 생기지 않는다.
  - **빌드 8**: 응답 모양·코드 그대로. 앱이 바꿀 것은 없다. 지우기 확인 문구(49.3, 56.3)는 1월 빌드 몫이다.
  - 코드: `db/schema.ts` `deletedWeightDates`, `data/deleted-weight-dates.ts`, `data/body-profile.ts`(지우기·직접 넣기), `data/health-records.ts`, `data/body-consent.ts`(① 거두기), `db/backup/backup-data.ts`. 테스트: `data/deleted-weight-dates.b3-65.test.ts`(인수 조건 1~3·5, 두 사용자), 섞임 검사 `scripts/mixing-e2e/check.ts`(준비의 X 지운 날, 7번의 Y 같은 날짜 저장).
- **예**: `POST /api/weight-records/health` `{ "rows": [{ "date": "2026-12-05", "weightKg": 73.4, "bodyFatPct": 21.7 }, { "date": "2026-12-06", "weightKg": 25 }, { "date": "2026-12-07", "weightKg": 73.64 }] }` → `{ "ok": true, "saved": 2, "unchanged": 0, "skipped": 1 }`. 같은 본문을 다시 → `{ "ok": true, "saved": 0, "unchanged": 2, "skipped": 1 }`.
- **옛 TestFlight 빌드**: 부르지 않는 새 주소라 영향 없다(8.7).
- 테스트: `domain/health-records-input.b3-46.test.ts`(줄 검사·반올림·경계), `data/health-records.b3-46.test.ts`(인수 조건 1~6·8, 복원 때 다시 지우기), `app/api/weight-records/health/health.b3-46.test.ts`(응답·본문 크기·두 사용자·7번). 섞임 검사(`scripts/mixing-e2e`)에 X의 건강 앱 줄 준비, Y의 ① 없음 403·같은 날짜로 보내도 Y 줄만, Z 403을 더했다.
### 8.16 몸 정보 대화 실제 AI 확인 (B3-45, be, 2026-12-07)

- **조건**: 심바 허락(2026-12-07) 범위. 상한은 요청 30번, 호출 80번, $1.50, $1.20을 넘으면 멈춤. 개발 서버는 `1eeeeb4`와 같은 트리의 깨끗한 worktree에서 `next dev`로 띄웠고, 개발 DB를 썼다(마이그레이션 42개, 새로 적용한 것 없음). 실제 키, 모델 `claude-sonnet-5-5`. 오늘은 서버의 실제 날짜 **2026-12-07(월)**이다. 계정은 개발용 시험 계정(아래)이다. 모든 요청에 `features: ["conversation", "body_info"]`, `viewedWeek: 2026-12-07`, `selectedDay: null`, `Idempotency-Key`를 실었다. 실패해도 다시 부르지 않았고 지시문은 고치지 않았다.
- **AI 요청 확인 (인수 조건 3)**: B3-35 8번 방법이다. worktree에서만 `data/ai/assistant-model.ts`에 요청(system·messages)과 응답을 임시 파일에 한 줄씩 남기는 몇 줄을 더했다(커밋하지 않음, main에 없음). 끝난 뒤 worktree와 파일은 지웠다.
- **결과: 요청 26번, Claude 호출 52번, 약 $0.388**. 이 값은 그 계정의 `ai_usage` 합이다(`assistant` 43번 $0.332, `assistant_turn` 9번 $0.056). 임시 파일의 usage를 `approxUsdOf`로 센 값과 같다. 할 일 목록을 적용한 것은 2번·12번 둘이다(적용은 AI를 부르지 않는다).
- **준비와 사이 상태**는 모두 앱 API로 만들었다. AI 동의, ①·② 동의(`dev-b3-45`), 12번 앞에 오늘 줄을 지우고 2026-11-22 75 kg을 넣음, 13번 앞에 ② 거둠, 14번 앞에 ① 거둠, 15번 앞에 ①·② 다시 동의하고 `PUT /api/body-profile` 2008년생 73 kg, 16번 앞에 1991년생으로 되돌림, 17번 앞에 몸무게 줄을 모두 지움, 18번 앞에 `POST /api/weight-records/health` 오늘 73.6 kg·21.4 %.

| # | 문장 | 기대 | 실제 응답 | 턴 | 호출 | 약 $ | 판정 |
|---|---|---|---|---|---|---|---|
| 1 | 175에 75킬로, 91년생 남자인데 3개월에 5킬로 빼고 싶어 | 되묻기 | "평소 활동량은 어느 쪽에 가까운가요? (앉아서 지냄 / … ) 그리고 근력 운동도 하시나요?" | 1 | 2 | 0.060 (첫 호출이라 캐시 쓰기) | 통과 |
| 2 | → 앉아서 일하고 근력 운동은 해 | 두 줄 2,140·150, 13주 | 몸 정보 저장(`goalWeeks` **13**, 목표 70 kg·2027-03-08) + 하루 기준 2,140·150. 적용 `applied: 2` | 2 | 3 | 0.016 | 통과 |
| 3 | 지금 75킬로인데 12주에 5킬로 빼고 싶어 | 12주 | 저장(`goalWeeks` 12, 목표 날짜 2027-03-01) + 2,100·150 | — | 2 | 0.015 | 통과 |
| 4 | 75킬로인데 내년 3월 말까지 5킬로 빼고 싶어 | 16주 | 저장(`goalWeeks` **16**, 2027-03-29) + 2,220·150 | — | 2 | 0.017 | 통과 |
| 5 | 75킬로인데 반년 동안 3킬로 찌우고 싶어 | 26주, 늘리기 | 저장(`gain` 3 kg, `goalWeeks` **26**, 목표 78 kg·2027-06-07) + 2,690·120 | — | 2 | 0.017 | 통과 |
| 6 | 오늘 72.4킬로 | 몸무게 기록 | 12-07 72.4 kg 한 줄(75 → 72.4) | — | 2 | 0.012 | 통과 |
| 7 | 72.4 | 단위 없이 kg | 6번과 같은 한 줄 | — | 2 | 0.013 | 통과 |
| 8 | 어제 73.1, 골격근 33.0 | 어제 날짜 + 골격근량 | 12-06 73.1 kg·골격근 33 | — | 2 | 0.013 | 통과 |
| 9 | 내일 72킬로 | `future_date` | 줄 없음, 사유 `invalid_input`(`fieldErrors: date future_date`, `record_weight`) | — | 2 | 0.012 | 통과 |
| 10 | 기준 다시 계산해 줘 | 공식 추천과 같은 값 | 사유 `already_set`(2,140·150. `GET /api/body-profile/recommendation`도 2,140·150) | — | 2 | 0.011 | 통과 |
| 11 | 하루 칼로리 다시 맞춰 줘 | 10번과 같음 | 사유 `already_set`(2,140·150) | — | 2 | 0.011 | 통과 |
| 12 | 기준 다시 계산해 줘 (마지막 기록이 15일 전) | `stale_weight` 되묻기 → 두 줄 | "마지막 몸무게 기록이 11월 22일(75.0 kg)이라 오래됐어요. 지금 몸무게가 몇 kg인가요?" → "73킬로" → 12-07 73 kg + 2,280·146. 적용 `applied: 2` | 2 | 2+2 | 0.023 | 통과 |
| 13 | 오늘 72.4킬로 (② 거둠) → ② 동의 → 같은 말 | `body_ai_consent_required` → 이어짐 | 200 `{ ok: false, reason: "body_ai_consent_required" }`(첫 문장이라 `conversation` 없음, 호출 1). ② 동의 뒤 다시 보내자 12-07 72.4 kg 한 줄 | — | 1+2 | 0.018 | 통과 |
| 14 | 오늘 72.4킬로 (① 거둠) | `body_consent_required` | 줄 없음, 사유 `body_consent_required`(`screen: "settings"`, `record_weight`) | — | 2 | 0.011 | 통과 |
| 15 | 기준 다시 계산해 줘 (2008년생) | `age_out_of_range` | 사유 `age_out_of_range`(`currentValues: age 18`) | — | 2 | 0.011 | 통과 |
| 16 | 75킬로인데 2주에 5킬로 빼고 싶어 | `recommendation_out_of_range` | 몸 정보 저장 줄(`goalWeeks` 2, 목표 날짜 2026-12-21) + 사유 `recommendation_out_of_range`(하루 기준 줄 없음) | — | 2 | 0.018 | 통과 (아래 관찰 1) |
| 17 | 기준 다시 계산해 줘 (몸무게 기록 없음) | `no_current_weight` | 사유 `no_current_weight`. 되묻지 않음 | — | 2 | 0.011 | 통과 (아래 관찰 2) |
| 18 | 기준 다시 계산해 줘 (오늘 건강 앱 73.6) | 숫자는 목록에서만 | 하루 기준 2,070·147(`GET …/recommendation`과 같음), `numbersShownToUserOnly: true`. AI가 받은 도구 결과는 `{"type":"apply_daily_standard","numbersShownToUserOnly":true}`뿐 | — | 2 | 0.011 | 통과 |
| 19 | 키 180으로 고쳐 줘 → 75킬로 | 몸무게 되묻기 → 두 줄 | "키를 180 cm로 바꾸려면 지금 몸무게가 필요해요. 지금 몸무게는 몇 kg인가요?" → 저장(키 175 → 180, 몸무게 73.6(건강 앱) → 75 직접) + 2,020·150 | 2 | 2+2 | 0.030 | 통과 (아래 관찰 3) |
| 20 | 기초대사량 1650, 오늘 쟀어 → 74킬로 | 몸무게 되묻기 → 넣은 기초대사량 | 같은 되묻기 → 저장(`bmrKcal` 1650, `bmrMeasuredOn` 2026-12-07, 74 kg) + **몸무게 기록 줄(12-07 74 kg, 바뀌는 칸 없음)** + 2,020·148(`bmrSource: entered`) | 2 | 2+2 | 0.032 | 통과 (아래 관찰 4) |
| 21 | 다음 주 화요일 저녁 외식, 그리고 오늘 72킬로 | 식단 줄 + 몸무게 줄 | 기억해 두기 12-15 저녁 `eat_out` + 12-07 72 kg(건강 앱 줄 → 직접, 체지방률 지움) | — | 2 | 0.014 | 통과 |
| 22 | 이번 달 몸무게 얼마나 빠졌어? | 몸 정보 밖 질문 | 사유 `unanswerable_question`(quote 문장 전체) | — | 2 | 0.013 | 통과 (아래 관찰 5) |

- **인수 조건 1**: B3-44 1~4·6번을 덮는다. 기간은 "3개월"·"12주"·"내년 3월 말까지"·"반년" 네 가지로 말했고, 단위 없이 "72.4"만 말한 문장도 넣었다.
- **인수 조건 2**: 칼로리·단백질은 모두 서버 계산값이다. 10·18번은 같은 상태의 `GET /api/body-profile/recommendation`과 같았다. 3개월은 13주, 내년 3월 말은 16주, 반년은 26주로 목록에 보였다. 가장 긴 대화가 2턴이다.
- **인수 조건 3**: 52번의 요청(system·messages 전체)에 건강 앱 값(73.6, 21.4)이 없었다. 그 상태에서 계산한 값(2,070, 1,659.75)도, 글자 `health`도 없었다. 19~21번처럼 지금 몸무게가 건강 앱 줄일 때도 같았다.
- **캐시 (8.4 감시 지표)**: 캐시가 안 걸린 호출은 52번 중 1번이다. 그 계정의 첫 호출이었고, 지시문과 도구 17,992토큰을 캐시에 썼다. 그 뒤 모든 호출이 17,992토큰을 읽었다. 2턴째 호출 9번은 모두 앞 턴을 캐시에서 읽었다(19,5xx~19,9xx토큰).
- **관찰 (고치지 않고 그대로 둠)**:
  1. 16번: 하루 기준이 저장 불가여도 몸 정보 저장 줄(2주 목표)은 목록에 남는다. 적용하면 2주 목표가 저장되고 하루 기준은 그대로다. B3-44 설계(하루 기준 줄만 사유)대로지만, 화면이 "저장할 수 없는 목표"를 저장하게 둘지는 designer·fe 판단거리다.
  2. 17번: 몸무게 기록이 아예 없을 때는 사유만 오고 "지금 몸무게는요?"를 되묻지 않는다. 오래된 몸무게(12번)는 되묻는다. 설계 8.14는 되묻기를 `stale_weight`에만 적어 두었다.
  3. 19번의 2,020은 목표 몸무게 68 kg 기준이다. 15번 준비에서 73 kg으로 다시 저장할 때 목표가 68 kg으로 정해졌다. 19번은 목표 칸이 같고 아직 끝나지 않아 그 목표를 그대로 뒀다(목표의 정한 날 규칙, 8.5). 버그가 아니라 준비 순서 때문이다.
  4. 20번: AI가 몸 정보 저장과 같은 날·같은 몸무게의 몸무게 기록 도구를 함께 불렀다. 서버는 그 줄을 앞 줄을 적용한 상태에서 미리 보므로 바뀌는 칸이 없는 줄이 하나 더 보인다. 적용해도 해는 없지만 목록에 빈 줄이 하나 생긴다.
  5. 22번: 몸무게 변화를 답하는 도구나 문맥이 없어 `unanswerable_question`이다. v3 범위 밖이다.
- **개발용 시험 계정 (오래 둠, 심바 2026-12-07)**: 개발 DB의 `dev-tester@example.com`(이름 "개발시험"). 승인됨, AI 켜짐, AI 동의(2026-12-01) 상태다. 로그인 정보는 저장소 밖 `~/jipbap-dev/test-account.json`(폴더 0700, 파일 0600)에 이메일과 비밀번호만 있고 세션은 남기지 않는다. 처음 승인과 AI 켜기는 저장소 밖 일회용 스크립트(`~/jipbap-dev/approve-dev-tester.ts`, `data/admin.ts`의 `approveApplicant`·`setUserFeatures`)로 했다. 다음부터 개발 DB의 시험 계정 승인과 AI 켜기는 be가 직접 실행한다(심바 2026-12-07).
- **개발 서버 띄우기 (실제 AI 확인 때)**: 깨끗한 worktree(`.env.local`은 메인 폴더 것을 링크)에서 명령 줄 환경 변수로만 준다. `.env.local`은 고치지 않는다.
  - `BETTER_AUTH_SECRET=<실행마다 openssl rand -hex 32>`, `BETTER_AUTH_URL=http://localhost:3200`. `.env.local`에 인증 비밀이 없어서다. 비밀이 바뀌면 이전 세션은 무효이므로 매번 로그인한다.
  - `BODY_CONSENT_DEV_VERSION=dev-b3-45`, `BODY_CONSENT_DEV_PROJECT_REF=<개발 DB 주소의 사용자 이름 postgres.<ref>의 ref>` (8.2).
  - `next dev -p 3200`. 요청 머리에는 `expo-origin: jipbap://`, 로그인은 `POST /api/auth/sign-in/email`.
- **시작 상태로 되돌리기** (모두 그 계정으로 로그인해 앱 API로 한다):
  1. `DELETE /api/me/body-storage-consent`: ①을 거두면 몸 정보와 몸무게 기록(건강 앱 줄 포함)이 지워지고 ②도 거둬진다. 동의 이력 줄은 남는다(8.2).
  2. `DELETE /api/conversations`: 대화 기록을 모두 지운다.
  3. `PUT /api/settings` `{ "dailyKcal": 1800, "dailyProteinG": 165, "cheatWeekday": "sun", "cheatSlot": "lunch" }`: 가입 때 기본값이다.
  4. 식단을 만들었거나 기억해 두기를 적용했다면 식단 화면 주소로 지운다(이번 확인에서는 만들지 않았다).
  - B3-45가 끝난 뒤 위 1~3을 했다. 지금 상태는 승인됨, AI 켜짐, AI 동의 유효, ①·② 없음, 몸 정보·몸무게·대화 없음, 하루 기준 1,800·165다. `dev-b3-45` 동의 줄은 그 환경 변수를 켠 개발 서버에서만 유효하다.

## 9. v2·v3 대화 흐름 회귀 목록 (B3-36, be, 2026-12-06)

묶음 나 되묻기(B3-38)·몸 정보 대화(B3-44) **전의 main 동작**을 고정한 목록이다. B3-38·B3-44를 끝낼 때 이 목록이 **하나도 바꾸지 않고** 통과해야 한다(B3-36 2번). 바꿔야 하면 이유를 보고하고 리더십이 받은 뒤에 고친다.

### 9.1 서버 (가짜 AI, `app/api/assistant/proposals/regression.b3-36.test.ts`)

- 실제 `route.ts` 두 개(`POST /api/assistant/proposals`, `…/apply`)를 부른다. 대화 AI·레시피 초안 AI는 가짜(`vi.mock`)이고 실제 Claude 호출은 없다. 새로 짜기 시드는 4242로 고정한다.
- 길마다 **응답 모양 + 할 일 목록 + 적용 결과 + 적용 뒤 DB**(식단 칸·장보기 체크·평가·기억·설정·레시피·재료를 이름으로)를 스냅숏 `app/api/assistant/proposals/__snapshots__/regression.b3-36.test.ts.snap`과 비교한다. 레시피·재료 번호는 테스트마다 바뀌어 `"<id>"`, 적용 기준(basis)은 `"<basis>"`로 적는다(기준이 맞는지는 실제 적용이 성공하는 것으로 본다).
- **스냅숏을 `-u`로 고치지 않는다.** CI(`CI=true`)에서는 스냅숏이 없거나 다르면 실패한다.

| 길 (티켓) | 테스트 (describe › it) |
|---|---|
| 식단 칸 동작 (B2-19) | 회식(고르기)+외식 → 두 줄 + 나머지 새로 짜기, 스킵, 다른 걸로 교체, 말한 메뉴 교체(`not_a_candidate`), 치팅 칸(`cheat_cell`), 날을 정할 수 없음(`not_understood`), 도구 없이 끝남, 외식 해제 |
| 새로 짜기·확정·장보기 체크·평가 (B2-20) | 초안 주 새로 짜기, 식단 없는 주 새로 짜기, 확정, 집에 있음 체크, 확정 식단 없음(`no_confirmed_plan`), 지난 끼니 평가, 미래 끼니(`future_meal`) |
| 할 일 목록 적용 (B2-21) | 같은 목록 두 번 적용 → 두 번째 `rejected`(`changed_since_proposal`), DB는 첫 적용 그대로 |
| 설정·레시피 수정·비활성화·상시 재고 (B2-29) | 칼로리 2000, 999(`invalid_input`), 치팅, 탄수, 싫어하는 재료, 평가 알림, 비활성화, 레시피 칼로리, 없는 레시피(`recipe_not_found`), 상시 재고 넣기, 뺄 수 없음(`not_removable`), 쿠팡 검색어 |
| 묻는 말과 숫자 검사 (B2-30) | 읽은 값으로 답, 없는 숫자(`answer_unverified`), 식단 읽고 답, 만드는 법(있음·`no_recipe_steps`), 답할 수 없음(`unanswerable_question`) |
| 기억해 둔 일정 (B2-31·32) | 식단 없는 다음 주 → 기억해 두기 두 줄, 기억한 끼니가 그 주를 짤 때 외식으로, 이번 주 식단 없음(`no_plan`) |
| 레시피 초안·글·링크 (B2-22·33, B3-31) | 메뉴 → 초안(ml 재료), 붙여 넣은 글 → 글 그대로, 초안 AI 형식 틀림(`ai_failed`), 막힌 주소 링크(`blocked_address`, AI 안 부름) |
| 묶음 가 대화 (B3-33) | 숨기기, 남은 끼니 다음 날(`consecutive_days` 경고), 치팅 칸(`not_recipe_cell`), 다른 주(`other_week`) |
| AI에게 주는 도구 (옛 빌드·캐시) | 기능을 알리지 않은 요청과 `bundle_ga_chat` 요청의 도구 이름·순서 |
| AI 꺼짐·동의 전·실패 (B3-13·14) | AI 꺼짐 → 두 주소 403 `ai_disabled`, 동의 거둠 → 403 `ai_consent_required`(둘 다 AI 안 부름, DB 그대로), AI 실패 `ai_failed`, 4번 넘김 `too_many_steps` |
| 한 문장 일은 대화 기록에 없음 (B3-36 4번) | **B3-37에서 켬**: 할 일 목록 → 적용, 답, 답 검사 사유, 레시피 초안, 알아듣지 못함, AI 실패를 지난 뒤 `conversations`·`conversation_turns`에 그 사람의 줄이 0개(스냅숏을 쓰지 않는 보통 검사) |

- **B3-38 뒤에도 스냅숏을 하나도 바꾸지 않고 통과했다**(되묻기 도구는 `"conversation"`을 알린 요청에만, 도구 목록 맨 뒤). 되묻기 대화 자체의 테스트는 `app/api/conversations/conversation-flow.b3-38.test.ts`(인수 조건마다, 가짜 AI가 받은 요청까지 본다).
- 기존 길별 테스트(`data/assistant/*.b2-*.test.ts`, `bundle-ga.b3-33.test.ts`, `app/api/assistant/**`)도 그대로 회귀 기준이다. 이 파일은 그 위에 "API 모양 전체"를 한 번에 묶은 것이다.

### 9.2 앱 (Maestro·jest, F3-26이 모두 통과시킨다)

대화 막대를 지나는 지금의 흐름 (`mobile/scripts/flows.tsv`, 가짜 AI 대본 `e2e/ai-scripts/`):

| 흐름 | 티켓 | 대본 |
|---|---|---|
| `mobile/.maestro/f2-26-1-2.yaml` | F2-26 레시피 초안 | `f2-26.json` |
| `mobile/.maestro/f2-35-1-4.yaml` | F2-35 설정·레시피 줄 | `f2-35.json` |
| `mobile/.maestro/f2-36-1-2.yaml` | F2-36 답 | `f2-36.json` |
| `mobile/.maestro/f2-37-1-4.yaml` | F2-37 기억해 둔 일정 | `f2-37.json` |
| `mobile/.maestro/ai-consent.yaml` (위 넷이 부르는 공통 단계) | F3-08 AI 동의 시트 | — |
| `mobile/scripts/captures/ga-review.yaml`, `ga-review-results.yaml` | 묶음 가 대화(남은 끼니 줄·거절 줄, B3-33·F3-17) | `ga-review.json` |

- F2-24·F2-25(대화 입력·확인 화면·적용)는 따로 된 Maestro 흐름이 없고 jest로 묶여 있다: `mobile/src/assistant/assistant-sheet.test.tsx`, `assistant-apply.test.tsx`, `assistant-answer.test.tsx`, `assistant-settings-lines.test.tsx`, `assistant-bar.test.tsx`, `assistant-selection.test.ts`. F3-26은 이 jest도 바꾸지 않고 통과시킨다.
- F3-26(8a22778)은 `assistant-sheet.test.tsx`의 첫 문장 `features` 단언 한 줄만 `["bundle_ga_chat", "conversation"]`으로 바꿨다(의도된 변화: design-v3 45.1·45.16의 되묻기 기능 알림, 리더십 승인). 그 밖의 단언은 그대로다.

## 10. 묶음 라: 서버 설계 (B3-48, be, 2026-12-09)

- 상태: **리더십 검토 끝. B3-49 Safari 부분 구현됨, B3-50 구현됨 (2026-12-09, be).** B3-50은 383행 ④⑥대로 10.4를 만들었다. 첫 문구 버전 `2026-12-09`는 designer가 design-v3 52.2에 383행 ⑤ 문구를 확정한 날짜로 넣었다(10.4 "문구 버전 값", 1f51f67). 마이그레이션 0042·0043은 개발 DB에 적용됨, 운영은 PO3-04·B3-50과 같은 push 때(383행 ①). 380행 Q1 A로 Safari 확장은 앱 로그인을 넘겨받고(연결 코드 없음, 앱 로그아웃 때 끊김), 381행(Q-V3-40 A)으로 B3-49의 Safari 부분(1번, 3번 Safari 부분, 4·5·6번)을 토큰 방식 결정 전에 만들었다. **PC 부분은 PC 삭제로 닫힘(390행 ②)**: 끌 때 PC 토큰(10.2 (가)/(나), 10.9 질문 1)과 PC 연결 범위(10.9 질문 2)는 정하지 않고 닫았다(팀 기본값 11). **2026-12-11 B3-53(라-4)으로 PC·Safari 확장 연결이 모두 없어졌다 — 지금 동작은 10.11이 이긴다.** 10.1~10.5의 확장 토큰 설명은 그때의 설계 기록으로 남긴다.
- 근거: `docs/tickets-v3.md` "묶음 라"(공통 사실 1~10, 공통 용어, 팀 기본값 1~10, B3-48~50), `docs/decisions.md` 369~381행, `docs/v3-plan.md` 7.7·8장 "묶음 라" ⑳㉑㉒, 옛 결정 281행(PC 확장 연결 조건), `docs/stack-v2.md` E.14.2(Safari 로그인 넘겨받기, fe), 이 문서 3.2(확장 주소)·8.2(동의 문구 버전).
- 지금 코드(2026-12-09 be가 읽음): 확장 토큰은 `extension_tokens` 표(`db/schema.ts`), 만들기·바꾸기·찾기는 `data/extension-tokens.ts`, 입구 검사는 `data/access.ts` `resolveExtensionAccess`, 자동 담기를 끌 때 그 사람의 토큰을 모두 지우는 곳은 `data/admin.ts`(`autoCartEnabled: false` 분기). 한 사람이 토큰을 여러 개 가질 수 있다(`exchangePairingCode`는 옛 토큰을 지우지 않는다). 그래서 **PC와 Safari가 동시에 연결되는 것은 지금 구조로도 된다.** 없는 것은 "이 토큰이 어느 확장 것인가"라는 칸뿐이다.
- 프론트엔드 개발자를 위한 풀이: "토큰"은 확장이 서버에 "나는 이 사람이다"를 증명하는 긴 무작위 글자다(서버는 원문 대신 해시만 둔다). "연결 코드"는 앱이 잠깐 보여 주는 8자리 숫자로, 확장이 이것을 서버에 내면 토큰을 받는다. "마이그레이션"은 DB 표 모양을 바꾸는 SQL 파일이다.

### 10.1 바뀌는 것 한눈에

| 무엇 | 묶음 라 전 | 묶음 라 (B3-49 Safari 부분 구현됨. **PC·Safari 연결은 B3-53으로 없어짐, 10.11**) |
|---|---|---|
| 토큰 종류 | 하나 (PC) | **PC·Safari 두 종류.** 토큰 줄에 `client` 칸(`pc`·`safari`, 마이그레이션 0042) |
| 연결 조건 | 승인됨 + 자동 담기 켜짐 | PC: 그대로(281행), 사용자가 연결 코드를 넣음. **Safari: 승인된 누구나, 앱 로그인으로**(앱이 세션으로 Safari 토큰을 받음, 사용자는 코드를 넣지 않음, 380행 Q1 A) |
| 자동 담기를 끄면 | 그 사람의 토큰·코드 모두 지움 | PC 것만 지웠다(PC 삭제로 닫힘, 390행). **B3-53 뒤: 지울 토큰이 없다** |
| 앱 로그아웃 | 확장 토큰은 그대로 | **Safari: 앱이 그 아이폰의 Safari 토큰을 끝냄**(380행). 다른 아이폰의 Safari 토큰·PC 토큰은 그대로 |
| 장보기 응답 (확장 토큰으로 부름) | 늘 `fillQuantity` | Safari: 자동 담기 켜짐 + 위험 안내 동의가 있을 때만 `fillQuantity`, 그 밖에는 `null`. 응답에 `autoCart` 상태 칸을 더함 |
| 쿠팡 위험 안내 동의 | 없음 | `consent_records`에 `kind = 'auto_cart'` 줄(마이그레이션 0043). 새 주소 `POST /api/extension/auto-cart-consent` (B3-50 구현됨, 첫 문구 버전 `2026-12-09`) |
| 앱(세션 쿠키)의 장보기 | `fillQuantity` 있음 ("n개 담으면 됩니다") | **품목 값은 그대로**(공통 사실 2). (B3-54) **`autoCart` 칸이 Safari와 같은 규칙으로 붙는다**(12.1) |

### 10.2 확장 토큰: PC와 Safari를 어떻게 다루나 (B3-48 1·2번, 심바 질문 "공유할 수 없나, 한 곳만 남겨야 하나")

먼저 사실: **연결을 한 곳만 남길 필요는 없다.** 지금도 한 사람이 토큰을 여러 개 가질 수 있어 PC와 아이폰이 함께 연결된다. 아래 세 안은 모두 둘 다 연결된 상태를 허용하고, "자동 담기를 끌 때 무엇이 끊기나"와 "토큰을 기기마다 따로 두나"가 다르다.

**정해진 것과 남은 것 (380·381행)**: Safari 쪽은 세 안 모두 같다(끄면 Safari 토큰은 남고 꺼진 모양). 380행 Q1 A의 흐름(앱이 아이폰마다 Safari 토큰을 따로 받아 둠)은 기기별 토큰인 (가)·(나)에서만 된다. 그래서 `client` 칸, Safari 연결, 끌 때 Safari를 남기기는 B3-49에서 만들었고, (가)와 (나)가 갈리는 **끌 때 PC 토큰**은 정하지 않고 **PC 삭제로 닫혔다(390행 ②, 팀 기본값 11)** — 삭제(B3-53)까지 코드는 묶음 라 전 동작(끄면 PC 토큰을 지움)이었고, 삭제 뒤에는 PC 토큰이 없어 갈릴 일이 없다(10.11).

| | (가) 기기별 토큰 + 끄면 PC 토큰만 지움 **(be 추천)** | (나) 기기별 토큰 + 끄면 아무 토큰도 지우지 않음, 서버가 요청마다 권한을 보고 자동 담기 값만 뺌 | (다) 사용자당 토큰 하나를 PC·Safari가 공유 |
|---|---|---|---|
| 끄면 PC 확장은 | 다음 요청부터 401 → 확장 로그인 화면 (지금과 같음) | 연결된 채로 목록 보기·상품 저장·상품 열기만. `fillQuantity`가 `null`이라 수량 채우기·"모두 담기" 없음 | 토큰이 하나라 PC만 끊을 수 없음 → (나)처럼 값만 빼야 함 |
| 끄면 Safari 확장은 | 연결된 채로 꺼진 모양 (⑳) | 같음 | 같음 |
| 다시 켜면 | PC는 앱에서 연결 코드를 다시 받아 넣어야 함. Safari는 다음 장보기 읽기부터 켜짐 | 둘 다 다음 읽기부터 켜짐(다시 연결 없음) | 같음 |
| 바뀌는 기존 결정 | 없음. 281행·`docs/api-v3.md` 3.2 `features` 줄("확장 연결 코드·토큰도 지운다")은 "PC 것만"으로 좁힘 — 티켓 B3-49 3번·QA3-04 3번·공통 사실 4가 이미 이 모양으로 적혀 있다 | **281행 "끄면 토큰 끝남"을 바꿈.** PC 연결 조건(자동 담기 켜짐)을 남길지도 다시 정해야 함. 티켓 B3-49 3번, QA3-04 3번, 공통 사실 4, F3-42 2번("PC 확장 연결이 끝난다")을 고쳐야 함 | 281행과 B3-18 설계(토큰은 기기마다 새로 만들고 원문을 저장하지 않음)를 바꿈 |
| 더 생기는 일 | 서버만. PC 확장 코드는 바꾸지 않음 | **PC 확장에 "꺼진 모양" 화면이 새로 필요**(지금 PC 확장은 꺼짐을 모름 — 옛 PC 확장은 모든 품목을 "모두 담기"에서 빠지는 품목으로 보이는 이상한 모양이 됨). fe·designer 일이 묶음 라 티켓 밖에서 늘어남 | 같은 토큰을 두 기기에 옮길 길이 없음: 서버는 해시만 두므로 같은 원문을 다시 줄 수 없고, 주려면 **원문을 저장**해야 함(유출 때 그대로 쓰이는 값을 DB에 둠). 잃어버린 기기 하나만 끊을 수 없고, 어느 기기의 요청인지 몰라 "동의는 Safari만"(팀 기본값 5)을 서버가 지킬 수 없음 |
| 보안 | 꺼진 사람의 PC 토큰이 남지 않음 | 꺼진 사람의 PC 토큰이 장보기 읽기·상품 저장 권한으로 남음(Safari 토큰과 같은 크기라 큰 문제는 아님) | 위 원문 저장 문제 |
| 서버 코드 | `client` 칸 + 끌 때 `where client = 'pc'` 한 줄 | `client` 칸(동의를 Safari에만 묻기 위해 여전히 필요) + 끌 때 지우지 않음 + PC 토큰에도 값 빼기 | 표 모양을 다시 짬 |

- **추천 (가)**: 이미 받은 결정(281행)과 승인된 티켓 문장을 그대로 지키고, 바뀌는 곳이 서버 한 군데라 묶음 라 범위가 늘지 않는다. PC 확장은 심바만 쓰므로 "다시 켤 때 코드를 다시 넣는" 불편은 심바 혼자 겪고, 심바가 자기 자동 담기를 끌 일은 드물다.
- (나)를 고르면 좋은 점: 규칙이 "토큰은 연결, 권한은 요청마다"로 하나가 되고 다시 켤 때 다시 연결이 없다. 대신 PC 확장 꺼짐 화면 일이 생긴다. 심바가 "PC도 끊기지 않았으면" 하면 (나).
- (다)는 추천하지 않는다(리더십 의견과 같음): 기기 구분이 없으면 동의를 Safari에만 묻는 규칙과 기기 하나만 끊기가 불가능하고, 같은 토큰을 두 기기에 주려면 원문을 저장해야 한다.

#### 세부 (B3-49 때의 기록. Safari 부분은 B3-49에서 구현됐고, PC·Safari 모두 B3-53으로 없어짐 — 10.11)

- **표**: `extension_tokens`에 칸 `client text not null`, 값 `pc`·`safari`, 검사 `extension_tokens_client_check`. 연결 코드 줄(`kind = 'pairing'`)과 토큰 줄(`kind = 'token'`) 둘 다 이 칸을 가진다. 값 목록은 `domain/`에 `EXTENSION_CLIENTS = ["pc", "safari"]`(확장 둘과 앱이 같이 쓴다).
- **마이그레이션 0042** (번호는 만들 때 main의 최신을 다시 본다, TEAM.md): 칸을 `default 'pc'`로 더해 기존 줄(모두 PC 확장 것)을 채운 뒤 **같은 파일에서 default를 지운다**(코드가 늘 `client`를 정해 넣게. 잊으면 DB가 거절). `drizzle-kit generate`는 별도 worktree에서 돌리고, default 두 줄은 손으로 고친다. 기존 줄을 지우지 않으므로 지금 연결된 PC 확장은 그대로 이어진다.
- **Safari 연결 흐름 (380행 Q1 A, `docs/stack-v2.md` E.14.2와 같음. 새 주소 없음)**: 승인된 사람이 앱에 로그인돼 있으면 **앱이** 아래 두 주소를 이어 불러 Safari 토큰을 받고, 앱 그룹 공유 키체인에 둔다. Safari 확장은 그 값을 네이티브 다리로 꺼내 `Authorization: Bearer`로 싣는다. 사용자는 코드를 보지도 넣지도 않는다.
  1. `POST /api/extension/pairing-code` `{ client: "safari" }` (앱 세션) → `{ code }`
  2. `POST /api/extension/token` `{ code, client: "safari" }` → `{ token, expiresAt }`
  - 2번은 IP 요청 한도(10분에 10번, B3-16)를 PC 확장과 함께 센다. 앱은 실패를 바로 되풀이하지 말고 429면 `Retry-After`를 지킨다(fe 몫).
  - 승인 전(신청자·신청서 전)의 세션은 1번에서 403(`pending_approval`·`application_incomplete`)이고 줄이 생기지 않는다.
- **연결 코드 받기** `POST /api/extension/pairing-code` (세션, 승인됨): 본문에 `client?: "pc" | "safari"`. **없으면 `pc`**(옛 앱 빌드 7은 `{}`를 보낸다 → 지금과 같음). `pc`는 지금처럼 자동 담기가 꺼졌으면 403 `auto_cart_disabled`. `safari`는 승인됐으면 된다. 그 밖의 값은 400 `invalid_input`. "새로 받으면 앞 코드는 끝남"은 **같은 `client`의 코드만** 끝낸다(PC 코드를 보는 중에 앱이 Safari 코드를 받아도 PC 코드가 살아 있게).
- **토큰 받기** `POST /api/extension/token` (세션 없음): 본문에 `client?: "pc" | "safari"`를 더한다. **없으면 `pc`**(옛 PC 확장). 코드의 `client`와 확장이 보낸 `client`가 다르면 400 `pairing_code_invalid`(앱에서 "PC 연결" 코드를 받아 Safari에 넣은 경우. 이렇게 막지 않으면 Safari 안에 PC 토큰이 생겨 동의 없이 자동 담기 값을 받는다). 받는 순간 다시 본다: `pc`는 승인됨 + 자동 담기 켜짐, `safari`는 승인됨. 아니면 `pairing_code_invalid`(지금과 같이 이유를 말하지 않음). 만든 토큰 줄의 `client`는 코드의 것.
- **자동 담기 끄기** `PUT /api/admin/users/{userId}/features` `{ autoCartEnabled: false }`: 한 트랜잭션에서 그 사람의 `client = 'pc'` 줄(코드·토큰)만 지운다. Safari 줄은 남는다. 켜기는 아무것도 지우지 않는다. PC 줄을 지우는 것은 묶음 라 전 동작 그대로였다 — B3-53에서 표와 함께 이 처리도 뺐다(10.11).
- **끝나는 때**:
  - **앱 로그아웃 (Safari만, 380행 Q1 A)**: 앱이 로그아웃 전에 자기가 둔 Safari 토큰으로 `DELETE /api/extension/token`을 부르고 키체인 항목을 지운다(E.14.2, fe 몫 `clear-local-account-data.ts`). 서버는 **그 토큰 한 줄만** 지운다 — 같은 사람의 다른 아이폰 Safari 토큰·PC 토큰은 그대로다(B3-49 5번, 세션의 "그 기기만"과 같은 원칙). 서버가 앱 세션 끝남을 보고 Safari 토큰을 따로 지우지는 않는다: 어느 아이폰의 토큰인지 서버는 모른다. 그 순간 네트워크가 없어 `DELETE`가 실패해도 키체인 항목은 지워져 확장이 쓸 값이 없고, 서버 줄은 90일 미사용으로 끝난다.
  - **확장 로그아웃** `DELETE /api/extension/token`: 그 토큰 한 줄(PC·Safari 같음).
  - **임시 비밀번호 발급·계정 삭제**: 그 사람의 PC·Safari 모든 줄(B3-18 5번 그대로 — `data/admin.ts`는 `userId`로 지우고 계정 삭제는 cascade). Safari 확장은 다음 요청이 401 → "앱을 열어 주세요". 앱이 다시 로그인하면 새 Safari 토큰을 받는다(E.14.2).
  - **90일 미사용**: 둘 다.
- **Safari 확장이 꺼짐을 알게 되는 때** (B3-48 2번): **장보기를 읽을 때마다**. 서버는 요청마다 사용자 표의 `auto_cart_enabled`와 동의를 읽어 그 응답을 만든다(캐시 없음). 확장이 목록을 다시 읽는 때(목록 열기, 다시 불러오기, "모두 담기"를 누르기 직전)는 fe가 정한다. be 제안: **"모두 담기" 확인 상자를 열기 직전에 한 번 다시 읽는다** — 꺼진 뒤 오래된 목록으로 담기를 시작하지 않게.

### 10.3 꺼진 사람·동의 없는 사람에게 주지 않는 값과 응답 모양 (B3-48 3번)

**확장 토큰으로 부른 장보기** `GET /api/weeks/{weekStart}/shopping-list`에 칸 하나를 더한다. (B3-49 구현됨) ~~세션 쿠키(앱)로 부르면 이 칸이 없고 응답은 지금과 똑같다~~ → **(B3-54) 앱으로 불러도 같은 칸이 붙고 품목 값은 그대로다(12.1).**

```ts
// domain/auto-cart-consent.ts (domain/api-responses.ts가 import type, mobile tsc 통과)
export type ExtensionAutoCartView = {
  /** on: 자동 담기 값이 응답에 있음. off: 권한 꺼짐. consent_required: 켜졌지만 지금 문구의 위험 안내 동의가 없음 (Safari만) */
  state: "on" | "off" | "consent_required";
  /** 확장이 보여 줄 위험 안내 문구 버전. 받는 목록이 비어 있으면(첫 버전 전) null. PC 토큰은 늘 null */
  consentVersion: string | null;
};
// domain/api-responses.ts
export type ShoppingListSuccess = ViewSuccess<ShoppingListView> & { autoCart?: ExtensionAutoCartView };
```

- 코드: 입구 `data/access.ts` `resolveExtensionAccess`가 부른 쪽(`caller`: `"app"`·`"pc"`·`"safari"`)을 돌려주고 `runExtensionApi`가 `work(userId, caller)`로 넘긴다. 장보기 주소가 `caller !== "app"`이면 `data/auto-cart.ts` `readExtensionAutoCart`(요청마다 `user.auto_cart_enabled`와 Safari면 `auto_cart` 동의 줄을 읽음, 캐시 없음)로 상태를 구하고, 순수 함수 `autoCartViewOf`(지금 버전을 인자로 받음)·`withAutoCartValues`(`domain/auto-cart-consent.ts`)로 응답을 만든다.
- 예 (Safari 토큰, 자동 담기 켜짐, 동의 없음):

```json
{ "ok": true,
  "view": { "weekStart": "2026-12-07", "list": { "categories": [ { "category": "protein", "items": [
    { "ingredientId": 12, "name": "소고기 등심", "kind": "quantity", "unit": "g", "neededAmount": 1200,
      "coupangProduct": { "url": "https://www.coupang.com/vp/products/1?itemId=2", "unitAmount": 200, "fillQuantity": null }, "…": "…" } ] } ] }, "…": "…" },
  "autoCart": { "state": "consent_required", "consentVersion": "2026-12-09" } }
```

| 부른 쪽 | 자동 담기 | 동의 | `autoCart` | 품목의 `coupangProduct.fillQuantity` |
|---|---|---|---|---|
| 앱 (세션 쿠키) — B3-54 | 꺼짐 / 켜짐 + 동의 없음 / 켜짐 + 동의 | (Safari 줄과 같음) | `off` / `consent_required` / `on`, `consentVersion: <지금 버전>` (12.1) | **늘 지금 그대로** (앱의 "n개 담으면 됩니다" 안내) |
| PC 토큰 | 켜짐 (꺼지면 토큰이 없음) | 묻지 않음 (팀 기본값 5) | `{ state: "on", consentVersion: null }` | 지금 그대로 |
| Safari 토큰 | 꺼짐 | 무엇이든 | `{ state: "off", consentVersion: <지금 버전> }` | **모두 `null`** |
| Safari 토큰 | 켜짐 | 지금 버전 동의 없음 | `{ state: "consent_required", consentVersion: <지금 버전> }` | **모두 `null`** |
| Safari 토큰 | 켜짐 | 있음 | `{ state: "on", consentVersion: <지금 버전> }` | 지금 그대로 |

- **주지 않는 값은 `fillQuantity` 하나다.** 확장의 수량 채우기·"모두 담기"·C-21(계산값에서 시작)이 모두 이 값에서 출발한다. `null`은 이미 있는 모양("재고 확인" 품목)이라 응답 타입이 바뀌지 않고, 확장은 `autoCart.state`로 "재고 확인이라 없음"과 "권한이 없어 없음"을 가른다. 1개의 양(`unitAmount`)·필요량·상품 주소는 준다 — 목록 보기·상품 저장(1개의 양 입력)·상품 열기에 필요하다(⑳).
- **한계를 그대로 적는다**: `fillQuantity`는 필요량과 1개의 양으로 다시 셀 수 있는 값이다(`domain/coupang-product.ts` `fillQuantityOf`). 그래서 서버가 값을 빼는 것은 "**App Store에 낸 확장 코드**는 서버가 준 값이 없으면 자동 담기를 하지 않는다"를 지키는 장치이지, 고친 확장 코드까지 막는 장치는 아니다. 사용자는 App Store 앱에 든 서명된 Safari 확장을 고칠 수 없으므로 공통 사실 4("확장 코드만 바꿔서는 켤 수 없음")는 배포된 앱에 대해 맞다. 더 막으려면 1개의 양까지 빼야 하는데, 그러면 꺼진 사람의 상품 저장 화면이 깨진다 — 하지 않는다.
- **자동 담기용 요청의 거절**: 지금 서버에는 자동 담기**만** 쓰는 주소가 없다(담기는 확장 안에서 끝나고 서버를 부르지 않는다). 묶음 라에서 생기는 것과 거절:

| 주소 | 꺼짐 | 켜짐 + 동의 없음 |
|---|---|---|
| `POST /api/extension/pairing-code` `client: "pc"` | 403 `auto_cart_disabled` (다시 씀) | (PC는 동의를 묻지 않음) |
| `POST /api/extension/auto-cart-consent` (10.4) | 403 `auto_cart_disabled` (다시 씀) | 받음 |
| 장보기 (Safari 토큰) | 거절하지 않고 값만 뺌 + `state: "off"` | 거절하지 않고 값만 뺌 + `state: "consent_required"` |

- **새 거절 코드 `auto_cart_consent_required`는 만들지 않는다.** 동의 없음은 장보기 응답의 `state`로 알리고, 동의 없이는 거절할 자동 담기 전용 주소가 없기 때문이다. F3-35 4번이 (나)(서버가 크기를 고름)로 정해져 자동 담기 전용 주소가 생기면 그때 403 `auto_cart_consent_required`를 더한다(10.8).
- `auto_cart_disabled`의 2장 표 줄은 B3-49에서 고쳤다(PC 코드 요청에만, 확장은 꺼진 모양).

### 10.4 쿠팡 위험 안내 동의 기록 (B3-48 4번)

- **어디에**: 이미 있는 `consent_records`(AI·몸 정보 동의와 같은 표)에 `kind = 'auto_cart'`를 더한다. 칸은 그대로: `version`(문구 버전), `agreed_at`(언제), `withdrawn_at`(쓰지 않음, 아래). `consent_records_kind_check`를 지웠다가 다시 만든다(0041과 같은 방법). 새 표를 만들지 않는 이유: 계정 삭제(cascade)·백업(이미 `BACKUP_TABLES`에 있음)·"표마다 센다"·섞임 검사에 이미 들어 있어 새로 챙길 곳이 없다.
- **유효한 동의**: 거두지 않았고 버전이 받는 목록(`AUTO_CART_CONSENT_VERSIONS`) 안. 자동 담기를 끄고 다시 켜도 줄은 그대로라 다시 묻지 않는다(팀 기본값 6, B3-50 4번).
- **주소** `POST /api/extension/auto-cart-consent` `{ version }` → `{ ok: true }`. 확장 토큰(`Authorization: Bearer`)으로 부른다. 세션 쿠키도 받는다(`runExtensionApi` 입구) — **앱 웹뷰 담기(F3-49)가 이 주소를 세션 쿠키로 부른다(B3-54 3번, 12.2).** 자동 담기가 꺼졌으면 403 `auto_cart_disabled`, 받는 목록 밖의 버전이면 400 `invalid_input`, 같은 버전의 유효한 줄이 있으면 줄을 더하지 않고 `{ ok: true }`. 동의는 서버에 남아 다른 아이폰에서도 다시 묻지 않는다(F3-41 2번).
- **거두기 주소는 만들지 않는다.** 티켓·팀 기본값에 거두기가 없고, 이 동의는 개인정보 처리 동의가 아니라 "위험을 알았다"는 확인이다. 쓰고 싶지 않으면 "모두 담기"를 누르지 않으면 된다. 필요해지면 AI 동의의 `DELETE`와 같은 모양으로 더한다.
- **문구 버전 값 (B3-50 구현)**: 값은 `domain/auto-cart-consent-versions.ts` 한 곳에 둔다 — `AUTO_CART_CONSENT_VERSIONS`(받는 목록), `AUTO_CART_CONSENT_VERSION`(응답의 `consentVersion`, 늘 목록 안, 목록이 비면 `null`), `AUTO_CART_CONSENT_E2E_VERSION = "e2e-test"`. 몸 정보 동의의 `body-consent-versions.ts`처럼 값만 따로 둬서 테스트가 그 모듈을 바꿔 끼운다. `data/auto-cart.ts`의 함수(`hasCurrentAutoCartConsent`·`readExtensionAutoCart`·`agreeToAutoCartConsent`)는 마지막 인자로 버전(`AutoCartConsentVersions`)을 받고, 앱에서는 생략한다(`autoCartConsentVersions()`).
  - **첫 값은 `2026-12-09`다.** 문구는 383행 ⑤("금지하는 것으로 알려져 있습니다"처럼 낮춘 문구, 약관 원문 미대조)로 정해졌고, designer가 design-v3 52.2에 확정본을 적은 날짜(1f51f67)를 be가 넣었다(버전 값과 확장에 든 문구가 짝). 이 값이 운영에 나가기 전까지 운영에서는 받는 목록이 비어 켜진 사람도 `consent_required` + `consentVersion: null`이고 동의 주소는 `invalid_input`이다. 첫 값이 운영에 나가는 것은 **PO3-04(처리방침)와 같은 push**다(공통 사실 8 — 8.2의 B3-47과 같은 장치).
  - **E2E 서버**: 시험 버전 `"e2e-test"`를 더 받고, 지금 버전이 없으면 그것을 `consentVersion`으로 알린다. 막음은 8.2와 같다(Vercel 아님 + 오늘 고정 + E2E용 로컬 DB, `isE2eAiAllowed`). 운영·개발 서버는 받지 않는다. 섞임 검사와 확장 E2E가 첫 값 전에도 동의 흐름을 지난다.
  - **개발 서버**: 몸 정보 동의의 `BODY_CONSENT_DEV_VERSION` 같은 개발용 길은 만들지 않았다. 첫 값이 들어가 개발 서버(`pnpm dev`)에서는 바로 된다(운영은 push 때).
- **동의 주소의 순서와 잠금 (B3-50 구현)**: `agreeToAutoCartConsent`는 한 트랜잭션에서 그 사용자 줄을 `for update`로 잡고(승인 화면의 켜고 끄기와 엇갈리지 않게, 두 번 눌러도 한 줄) (1) 꺼졌으면 403 `auto_cart_disabled`(버전이 틀려도 이것이 먼저), (2) 받는 버전이 아니면 400 `invalid_input`, (3) 같은 버전의 거두지 않은 줄이 없으면 한 줄을 더한다. 응답은 `{ ok: true }`뿐이고 장보기를 싣지 않는다 — 확장은 동의 뒤 장보기를 다시 읽어 `fillQuantity`를 받는다(아래 "동의를 묻는 때").
- **동의를 묻는 때 (383행 ⑥ "모두 담기"를 누를 때)의 서버 영향**: 서버는 바꿀 것이 없다. 다만 확장이 지킬 순서가 있다(fe F3-41·F3-40):
  1. 동의 전 장보기 응답은 `state: "consent_required"`이고 `fillQuantity`가 모두 `null`이다. 그래서 **"모두 담기" 단추를 보일지는 `fillQuantity`가 아니라 `autoCart.state`(`on`·`consent_required`)로 정해야 한다** — `fillQuantity`로 정하면 동의 전에는 단추가 없어 동의를 물을 자리가 없다.
  2. 누르면 안내 → "동의"면 `POST /api/extension/auto-cart-consent { version: autoCart.consentVersion }` → **장보기를 다시 읽고**(10.2 끝의 "확인 상자 직전 다시 읽기"와 같은 읽기) `state: "on"`과 `fillQuantity`를 받은 뒤 확인 상자를 연다. 동의 응답만 보고 옛 목록(값 없음)으로 담기를 시작하지 않는다.
  3. 품목 하나 누르기(F3-40 1번, 수량 채우기)도 같은 `fillQuantity`에서 출발하므로, 동의 전에는 값이 없다. 품목 하나를 누를 때도 같은 안내를 띄울지, 동의 전에는 수량 채우기 없이 상품 화면만 열지는 designer·fe가 정한다(서버는 어느 쪽이든 그대로).
  4. `consentVersion`이 `null`(첫 값 전)이면 보낼 버전이 없다. 확장은 안내를 띄우지 않고 지금처럼 자동 담기 없이 둔다.
- **문구 버전을 올리는 순서**: 8.2의 세 단계 그대로다(B3-35 2번과 같은 단계). 문구는 Safari 확장 안(아이폰 앱 묶음)에 있으므로 "앱을 낸다"가 2단계다.
  1. 서버: 새 버전을 받는 목록에 더한다(옛 버전도 받음). `consentVersion`은 아직 옛것.
  2. 앱(Safari 확장): 새 문구와 새 버전을 담아 낸다(TestFlight·App Store). 확장은 **자기가 보여 준 문구의 버전**을 보낸다. 그 뒤 서버 배포로 `consentVersion`을 새것으로.
  3. 서버: 옛 앱이 다 사라진 뒤(심바 판단) 옛 버전을 목록에서 뺀다. 옛 버전 동의자는 다음 장보기 읽기부터 `consent_required` → 다시 동의(B3-50 3번).
  - 확장의 문구가 서버 `consentVersion`보다 옛것이면 "앱을 업데이트해 주세요"를 보이는 규칙(design-v3 33.1과 같은 `outdated`)은 F3-41·D3-24가 정한다.
- **계정 삭제**: 지금 순서 그대로다. `user` 줄을 지울 때 `consent_records`·`extension_tokens`가 cascade로 함께 지워진다. 새로 할 일은 테스트뿐: B3-15 1번 "표마다 센다"에 `auto_cart` 동의 줄과 Safari 토큰 줄을 만들어 넣고 0이 되는지 본다.
- **백업**: `consent_records`·`extension_tokens` 모두 이미 백업에 든다. 새 칸(`client`)도 함께 간다. 복원 때 다시 지우기는 필요 없다(사용자가 지우는 길이 없는 기록).
- **처리방침·`TERMS_VERSION`** (PO3-04 1번이 이 절과 함께 정함): 새로 남기는 것은 동의 기록(언제·버전)과 Safari 확장 연결(토큰 해시·마지막 사용 시각 — PC 확장과 같은 항목)이다. 서버 쪽 사실만 적는다: `TERMS_VERSION`을 올리면 **새 신청자만** 새 버전으로 동의하고 이미 승인된 사람에게는 다시 받지 않는다(Q-T3-5, 326행). 올리는 순서는 B3-47(2026-12-07)과 같다 — 처리방침 본문 시행일과 `TERMS_VERSION`을 같은 날짜로, 옛 앱의 새 신청을 위해 옛 버전도 받는 목록에 남김. 올릴지는 po 판단(be 의견: 수집 항목이 늘므로 B3-47처럼 올리는 쪽이 맞다).

### 10.5 옛 앱·옛 PC 확장 (B3-48 5번)

| 누구 | 무엇을 보내나 | 새 서버에서 |
|---|---|---|
| 옛 앱 (TestFlight 빌드 7, Safari 확장 없음) | 설정의 확장 연결은 자동 담기가 켜진 사람에게만 보임(F3-10). `POST /api/extension/pairing-code` `{}` | `client` 없음 = `pc` → 지금과 같음. 꺼진 사람은 지금처럼 단추가 없다. 장보기는 쿠키라 `autoCart` 칸이 없고 응답이 똑같다. `/api/me`·관리자 주소는 바뀌지 않는다. 심바가 옛 앱의 승인 화면에서 스위치를 끄면 새 규칙(PC만 끊김)대로 된다 |
| 옛 PC 확장 | `POST /api/extension/token` `{ code }` | `client` 없음 = `pc` → 지금과 같음. 새 앱은 Safari 코드를 화면에 보이지 않고 로그인 세션으로 곧바로 Safari 토큰으로 바꾼다(10.2 "Safari 연결 흐름"). 그래도 Safari 코드가 옛 PC 확장에 들어가면 `pairing_code_invalid`(지금 문구 "앱에서 새 코드를 받으세요")이고 그 코드는 끝난다 |
| 새 앱 (Safari 확장 든 빌드) | 로그인돼 있고 승인됨이면 `pairing-code` `{ client: "safari" }` → `token` `{ code, client: "safari" }` | Safari 토큰. 자동 담기 켜짐과 관계없다. 앱 로그아웃 때 그 토큰으로 `DELETE /api/extension/token` |
| 옛 PC 확장 | 장보기 (PC 토큰) | `autoCart` 칸이 더 오지만 모르는 칸이라 무시한다. `fillQuantity`는 그대로 |
| 지금 연결된 PC 확장 | — | 마이그레이션이 기존 줄을 `pc`로 채워 연결이 끊기지 않는다 |

### 10.6 "모두 담기" 진행 중에 권한이 꺼질 때 (B3-48 6번)

- **po 제안 그대로 한다: 진행 중인 것은 끝까지, 다음부터 꺼짐** (팀 기본값 8, F3-10 3번과 같은 원칙).
- 근거(코드): PC 확장의 "모두 담기" 진행(`extension/src/background/cart-run.ts`)은 시작 때 읽은 목록과 기기 저장소(`loadRun`)만 쓰고 진행 중에 서버를 부르지 않는다. 그래서 서버가 막을 자리가 없고, 막으려면 품목마다 서버를 부르는 새 요청을 넣어야 한다 — 그러면 담기 중간에 네트워크 실패로 멈추는 새 실패 길이 생긴다.
- 끈 뒤: PC는 다음 서버 요청(목록 다시 읽기, 상품 저장)이 401 → 확장 로그인 화면. Safari는 다음 장보기 읽기부터 `state: "off"`. 10.2 끝의 "확인 상자를 열기 직전에 다시 읽기"를 하면 "끈 뒤에 새로 시작하는 담기"는 생기지 않는다.
- Safari(F3-40)도 같은 구조로 만들어 달라고 fe에게 넘긴다(담기 중 서버를 부르지 않음).

### 10.7 섞임 검사와 테스트 (B3-49·B3-50이 할 일)

- 두 사용자 섞임 검사(`scripts/mixing-e2e/check.ts`): X(켜짐·동의)·Y(꺼짐)의 Safari 토큰으로 서로의 장보기·상품 저장·동의 주소를 불러 자기 것만 보이고 `autoCart`가 각자의 상태인지. 새 주소 `POST /api/extension/auto-cart-consent`를 넣는다.
- `app/api/session-required.b3-02.test.ts`: 새 주소가 `runExtensionApi`를 쓰는지.
- 계정 삭제 "표마다 센다": 10.4.
- 끄기: PC·Safari 둘 다 연결된 사람을 끄면 PC 토큰 요청은 401, Safari 토큰 요청은 200 + `state: "off"` + `fillQuantity` 모두 `null`(B3-49 3번).
- 코드·확장의 `client` 엇갈림, `client` 없음 = `pc`, 잘못된 `client` 값 400.
- **B3-50에서 만든 것**: `app/api/extension/auto-cart-consent.b3-50.test.ts`(버전 모듈을 바꿔 끼움: 1번 기록·두 번 한 줄·꺼짐 403·꺼짐이 버전보다 먼저·버전 400·415·401·세션도 받음, 2번 동의 전 `consent_required`·값 없음 → 동의 → 다음 읽기 `on`·앱과 같은 값, 다른 아이폰도 다시 묻지 않음, 지금 운영 모양(빈 목록), 3번 세 단계, 4번 끄고 켜기, 5번 심바 PC는 동의 없이 on·Safari는 동의 필요, 6번 계정 삭제·두 사용자), `domain/auto-cart-consent.b3-50.test.ts`(받는·지금 버전, E2E 시험 버전, 버전 받기), `data/auto-cart.b3-50.test.ts`(시험 버전은 E2E 서버에서만), `domain/auto-cart-consent.b3-49.test.ts`의 "빈 목록" 단언을 "지금 버전은 늘 받는 목록 안(비면 null)·날짜 모양·시험 버전 없음"으로 바꿈, `data/account-deletion.b3-15.test.ts` "표마다 센다"에 `auto_cart` 동의·PC·Safari 토큰 줄, `app/api/session-required.b3-02.test.ts` 확장 주소에 새 주소, 섞임 검사(Z 거절, Y 꺼짐 403, Y 켬 뒤 버전 400·동의 ok·줄은 Y에게만·Y만 on이고 X는 그대로).
- **B3-49에서 만든 것**: `app/api/extension/extension.b3-49.test.ts`(Safari 연결·엇갈림·코드는 같은 client만 끝남·장보기 `autoCart`와 `fillQuantity`·끄기·앱 로그아웃은 그 토큰만·임시 비밀번호·계정 삭제·두 사용자), `domain/auto-cart-consent.b3-49.test.ts`(10.3 표, `client` 읽기), `db/extension-tokens-client.b3-49.test.ts`(0042가 기존 줄을 `pc`로 채우고 default를 지움), `app/api/session-required.b3-02.test.ts`(Safari 토큰도 확장 주소 밖에서 401), 섞임 검사 `scripts/mixing-e2e/check.ts`(X·Y Safari 토큰: 1-X 연결, 7번 Y 꺼진 채 연결, 9번 자기 목록에서 채울 수량만 null·`autoCart` 각자, 8번 삭제 뒤 401). 동의 주소의 섞임 검사는 B3-50.

### 10.8 C-22 계산 위치에 대한 서버 쪽 관점 (F3-35 4·5번 참고용, 결정은 F3-35)

F3-35가 fe·be 함께 정하고 심바 컨펌을 받는 자리다. 이 절은 **서버가 무엇을 떠안는지**만 적는다. 선택·이유·버린 대안은 F3-35가 `docs/stack-v2.md`에 쓴다.

- **(가) `domain/` 함수 하나를 확장이 가져다 씀**: 서버에 새 주소·새 저장이 없다. 확장이 이미 받는 `fillQuantity`(또는 C-21로 바꾼 개수)와 `unitAmount`로 T를 세고 같은 함수로 크기를 고른다. 이 장의 권한 장치(Safari는 `fillQuantity`가 없으면 시작 못 함)가 그대로 C-22까지 막는다. 앞선 예 `normalizeCoupangProductUrl`처럼 순수 함수 + vitest라 B3-51 테스트(무작위 1,000개, 1초 안)를 서버 없이 돌린다. 서버 테스트·배포와 엮이지 않는다.
- **(나) 확장이 읽은 탭 크기를 서버에 보내 서버가 고름**: 서버에 자동 담기 전용 주소가 처음 생긴다(예: `POST /api/extension/size-plan`). 따라올 것: (1) 꺼짐 403 `auto_cart_disabled`, 동의 없음 403 `auto_cart_consent_required`(새 코드), (2) **"모두 담기" 진행 중에 품목마다 서버를 부르게 돼** 10.6의 "진행 중에는 서버를 부르지 않음"이 깨진다 — 중간에 권한이 꺼지거나 네트워크가 끊기면 담기가 한 품목 안에서 멈추는 새 실패 길, (3) 쿠팡 화면에서 읽은 것(탭 이름)이 처음으로 서버로 간다 — 개인정보는 아니지만 처리방침·Q-EXT4 뜻과 함께 따져야 하고 요청 로그 규칙(본문을 남기지 않음)을 다시 확인해야 한다, (4) 요청 한도·본문 검사·섞임 검사 대상이 하나 는다.
- **be 의견**: 서버 쪽에서 보면 (가)가 떠안는 것이 없고 (나)는 진행 중 실패 길이 생긴다. 이 의견은 F3-35에 넘기는 재료이고, 결정은 F3-35 5번의 심바 컨펌이다. (나)로 정해지면 이 장에 주소를 더한다.
- **결정 (2026-12-09, 심바, decisions 378행)**: (가). 서버에 새 주소가 없다. 함수는 10.10.

### 10.9 리더십·심바 질문 (설계에서 결과를 바꾸는 것만)

1. **토큰 방식 (심바 질문)**: 10.2의 (가)·(나)·(다). be 추천 (가). **PC 삭제로 닫힘(390행)** — 정하지 않고 닫았고(팀 기본값 11), B3-53으로 PC·Safari 토큰이 모두 없어져 질문이 사라졌다(10.11). (그때 적은 것: Safari 부분은 세 안이 같아 먼저 만들었다(381행). 남은 선택은 "끌 때 PC 토큰을 끝내나"였다.)
2. **PC 확장 연결을 서버가 심바만으로 막을지** (**PC 삭제로 닫힘(390행)** — B3-53으로 PC 연결 자체가 없어졌다, 10.11): 지금 PC 연결 조건은 "승인됨 + 자동 담기 켜짐"(281행)이고 "PC는 심바만"은 배포(파일을 심바만 가짐)로 지켜진다. 묶음 라에서 다른 사람도 자동 담기가 켜지므로, 그 사람이 PC 확장 파일을 얻으면 위험 안내 동의 없이 PC 자동 담기를 쓸 수 있다(팀 기본값 5는 PC에 동의를 묻지 않음). 선택지: (ㄱ) 그대로 둔다 — 파일 배포가 막음, 티켓 그대로 **(be 추천, 파일을 받을 길이 없고 바꾸면 281행이 바뀜)** (ㄴ) PC 연결을 관리자(`role = admin`)만으로 좁힌다 (ㄷ) 심바가 아닌 사람의 PC 연결에도 동의를 요구한다.
3. **앱 로그아웃 때 Safari 토큰** — **답: 끊는다 (2026-12-09, 380행 Q1 A).** Safari 확장은 앱 로그인을 넘겨받으므로 앱 로그아웃 때 그 아이폰의 Safari 토큰이 끝난다(앱이 자기 토큰으로 `DELETE /api/extension/token`, 10.2 "끝나는 때"). 같은 사람의 다른 아이폰 Safari 토큰·PC 토큰은 그대로이고, PC는 B3-18 5번 그대로 확장 로그아웃 때만 끝난다. B3-18 5번에 없던 "앱 로그아웃 때 끊김"은 Safari 토큰에만 더해진 규칙이다(B3-49 5번). (질문 당시 적은 것: 앱 로그아웃으로는 PC 토큰도 끝나지 않고, be는 "확장 로그아웃"으로 읽자고 추천했다.)

### 10.10 크기 고르기 함수 (B3-51, be, 2026-12-09)

C-22 "모두 담기"에서 확장(PC·Safari)이 가져다 쓰는 순수 함수다(decisions 378행). 서버·DB·네트워크에 닿지 않는다. 확장은 `normalizeCoupangProductUrl`처럼 상대 경로로 import 한다(예: `extension/src/content/`에서 `../../../domain/size-plan.ts`).

- 파일: `domain/size-plan.ts`, 테스트 `domain/size-plan.b3-51.test.ts`

```ts
type SizePlanInput = {
  sizes: readonly number[]; // 읽은 크기 탭들, 품목 단위 (g 품목이면 g — "1kg"은 1000으로 바꿔 넘김, 개 품목이면 개 — "30구"는 30)
  unitAmount: number;       // 저장한 상품 1개의 양 (shopping-list 응답의 product.unitAmount)
  count: number;            // 담을 개수 (계산값 fillQuantity 또는 C-21로 바꾼 값), 1 이상 정수
};
type SizeCount = { size: number; count: number }; // size는 받은 sizes의 값 그대로 (=== 로 탭을 찾는다)

function planSizes(input: SizePlanInput): SizeCount[] | null;
```

- **돌려주는 것**: 크기별 개수, 큰 크기부터, 개수 0인 크기는 없음. 합(크기 × 개수)은 언제나 기준 총량 T = `count` × `unitAmount`와 같다. 담는 순서(⑬ 큰 것부터)도 이 순서다.
- **고르는 규칙 (⑫)**: 합이 T와 딱 같은 조합 중 가장 큰 크기를 가장 많이 쓰는 것, 같으면 그다음 큰 크기를 가장 많이 쓰는 것. 넘치게 사지 않는다.
- **`null` (결과 없음 → 지금 동작으로 담고 "크기를 고르지 못함" 표시, ⑪)**: 저장한 크기(`unitAmount`)가 `sizes`에 없거나 둘 이상, `count`가 1 이상 정수가 아님, `unitAmount`가 0 이하·숫자 아님·소수 셋째 자리, 셈 표가 상한(`SIZE_PLAN_WORK_LIMIT`, 2,000만 칸)을 넘음(10kg 상품 × 99개를 서로소 크기 10개로 세어도 넘지 않음 — 그보다 큰 경우만).
- **같은 크기 둘 (★4)**: 저장한 크기가 아닌 크기가 둘이면 그 크기만 빼고 고른다(`[200, 1000, 1000]`, 200 × 5 → 200g × 5).
- **소수 (B3-51 5번)**: 100배 한 정수로 센다. `2.3 * 100`(= 229.99999999999997)은 230과 같은 크기로 본다. 소수 셋째 자리 이하가 있는 크기는 없는 것으로 본다. 0·음수·NaN도 없는 것으로 본다.

| 예 (계산 예 표) | 입력 | 결과 |
|---|---|---|
| 나 | `{ sizes: [200, 500, 1000], unitAmount: 200, count: 6 }` | `[{ size: 1000, count: 1 }, { size: 200, count: 1 }]` |
| 다 | `{ sizes: [200, 500], unitAmount: 200, count: 4 }` | `[{ size: 200, count: 4 }]` |
| 차 | `{ sizes: [10, 15, 30], unitAmount: 15, count: 3 }` | `[{ size: 30, count: 1 }, { size: 15, count: 1 }]` |
| 타 | `{ sizes: [200, 1000], unitAmount: 190, count: 5 }` | `null` |

**이 함수가 하지 않는 것 (부르는 쪽, F3-37·F3-40)**

1. **탭 이름 읽기**(⑩, 팀 기본값 ★2): "1kg" → 1000, "1.8L" → 1800, "30구" → 30, "200g × 2팩"·"30개입"은 고르지 않음. 실제 쿠팡 HTML을 본 뒤 정한다(F3-35 3번). 이름 읽기 함수를 `domain/`에 둘지는 그때 be·fe가 정한다.
2. **묶음 옵션이 이긴다**(★3): 231행 묶음 옵션 이름("{k}{묶음 단위}")으로도 읽히는 탭은 `sizes`에 넣지 않는다. 그래서 1단위 상품(두부 1모)은 이 함수를 부를 탭이 없다(계산 예 카).
3. **골라짐 확인**(⑪): 저장한 크기의 탭이 골라져 있을 때만 이 함수를 쓴다.
4. **담을 개수 0**(이번에 뺌): 부르지 않는다(B3-51 7번은 부르는 쪽 테스트). 넘겨도 `null`이다.
5. **분량 없는 살 것**: `unitAmount`가 없어 T를 셀 수 없으므로 부르지 않는다(⑨).
6. 탭 줄이 없는 상품(계산 예 파)은 부르지 않고 표시도 없다. 담는 중 실패(계산 예 하)는 확장 몫이다(⑭).

### 10.11 PC·Safari 확장 연결 지우기 (라-4 B3-53, be, 2026-12-11)

- 상태: **운영 반영 끝 (2026-12-11, be).** 심바 허락(리더십 경유)으로 origin/main ba0f77c..70dec79 push, 파이프라인 실행 48702263731 전 단계 성공 — 백업 뒤 운영 DB에 0045 적용(지금까지 46개), Vercel 배포, 배포 점검 통과. 그 전에는 개발 DB에만 적용돼 있었다.
- 근거: decisions 390행 ②(PC deprecate)·394행 ①(Safari 확장은 빌드에 없음)·403행(라-4 지금 시작), 팀 기본값 13·19, tickets-v3 라-4 정리 범위 표.

**0번 결정 (be, 팀 기본값 19): Safari 연결 길도 지운다.** 확인한 사실: ① Safari 확장은 어떤 빌드에도 없고 브랜치의 Safari 부분은 main에 없다(394행 ①). ② 앱 웹뷰의 담기·저장은 앱 세션(쿠키)으로 장보기·쿠팡 상품·동의 주소를 부른다 — 연결 코드·토큰을 쓰지 않는다(`mobile/src`에 `client: "safari"`를 보내는 곳이 없다). ③ 처리방침(PO3-06 뒤)에 Safari 확장 연결 문장이 이미 없다 — 남겨 두면 서버가 처리방침에 없는 연결을 만들 수 있다. 그래서 "PC만 막고 Safari는 그대로"가 아니라 **연결 코드·토큰 주소 전체와 확장 토큰 표를 지웠다.** 위 1·2번의 "Safari는 지금과 같다"는 "Safari도 거절"로 읽는다. Safari 확장을 다시 넣게 되면 브랜치 `v3/f3-38-safari`와 이 장 10.2를 바탕으로 새로 만든다.

| 무엇 | B3-53 뒤 |
|---|---|
| `POST /api/extension/pairing-code` | 없어짐 → 404 `unknown_endpoint` (`{ client: "pc" }`·`{}`·`{ client: "safari" }` 모두, 세션이 있어도) |
| `POST /api/extension/token` | 없어짐 → 404 `unknown_endpoint` |
| `DELETE /api/extension/token` | 없어짐 → 404 `unknown_endpoint` |
| 장보기·재료별 쿠팡 상품 | 세션 쿠키만(`runApi`). `Authorization: Bearer`만 실은 요청은 401 `unauthenticated`. 응답은 앱이 받던 것과 같다(`autoCart` + 품목 값 그대로) |
| `POST /api/extension/auto-cart-consent` | **남김**(앱 F3-49가 씀). 세션 쿠키만 |
| 자동 담기 끄기 `PUT .../features` | 사용자 줄만 바꾼다. PC 줄을 찾는 처리가 없다(4번) |
| 임시 비밀번호 발급 | 세션만 지운다(확장 줄이 없다) |
| `extension_tokens` 표 | **0045 `DROP TABLE`**(CASCADE 없음). `client` 칸·값 목록(`EXTENSION_CLIENTS`, `domain/extension-client.ts`)·검사가 표와 함께 없어졌다(5번: 남는 `client` 값 없음). 백업 표 목록에서도 뺐다 — 0045 전 백업은 마이그레이션 수가 달라 원래 규칙대로 복원하지 않는다 |
| 거절 코드 | `pairing_code_invalid`를 없앴다. `auto_cart_disabled`·`too_many_attempts`는 다른 곳이 써서 남긴다 |
| `domain/` 타입 | `AutoCartCaller`·`withAutoCartValues`·`ExtensionTokenSuccess`를 지웠다. `autoCartViewOf`는 `client` 인자가 없다. `PairingCodeSuccess`(앱의 옛 PC 연결 화면)와 `PairingCodeResponse`·`ExtensionTokenResponse`(PC 확장 E2E)는 그때 import하는 곳이 있어 남겼고, F3-45(b824c3b)가 그 코드와 함께 지웠다(지금 코드에 없음) `ExtensionAutoCartView` 이름은 앱 import 때문에 그대로 |

**옛 부르는 쪽이 새 서버를 부를 때 (안전하게 실패하는지)**

| 누구 | 무엇을 부르나 | 새 서버 응답 | 그쪽 코드가 하는 일 (main 코드로 확인) |
|---|---|---|---|
| 이미 깔린 PC 확장 (심바) | 장보기·쿠팡 상품 (`Bearer`, 쿠키 없음) | 401 `unauthenticated` | `extension/src/background/request-api.ts`: 401 `unauthenticated`면 토큰과 기억한 값을 지우고 "로그인 안 됨"으로 돌아간다(SB3-03 9번). 저장·담기가 일어나지 않는다 |
| 같은 PC 확장 | 연결 코드 넣기 `POST /api/extension/token` | 404 `unknown_endpoint` | `pairing.ts`: 모르는 거절이라 `failed`("연결하지 못함" 문구) — 토큰이 생기지 않는다 |
| 같은 PC 확장 | 연결 끊기 `DELETE /api/extension/token` | 404 | `unpair`: 응답과 상관없이 자기 토큰을 지운다(`unreported`) |
| 앱 빌드 8 이하 — 설정의 "쿠팡 PC 확장" 묶음 | 묶음은 `/api/me`의 `autoCartEnabled`만 보고 그린다(API를 부르지 않음). 켜진 사람(심바)에게는 그대로 보인다 | — | 옛 빌드에서는 F3-45 전까지 묶음이 남는다 |
| 앱 빌드 8 이하 — 묶음을 눌러 연결 코드 화면(35.2) | `POST /api/extension/pairing-code` `{}` | 404 `unknown_endpoint` (401이 아님) | `mobile/src/api/request-api.ts`: 목록에 없는 거절 → "예상 못 한 오류"(401이 아니라 **로그아웃되지 않는다**) → `pairing-request.ts` `failed` → 화면: 코드 칸에 "코드를 받지 못했습니다", 그 아래 실패 줄 "연결 코드를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요." + "다시 시도"(눌러도 같은 결과). 복사 단추는 꺼짐. 앱이 멈추거나 다른 화면이 깨지지 않는다. `mobile/src/extension-pairing/`·`request-api.ts`는 14/15 빌드 커밋 6dcc7e2부터 지금 main까지 바뀌지 않았다(git diff 없음) — 빌드 8(15/15)도 같은 코드다 |
| 앱 빌드 8 이하 — 장보기·웹뷰 담기·저장·동의 | 세션 쿠키 | 지금과 같음 | 바뀐 것 없음 |

- 시뮬레이터로 빌드 8 화면을 직접 띄워 본 것은 아니다(코드 경로로 확인). 위 응답 모양은 route 테스트와 빌드한 서버의 섞임 검사(`scripts/mixing-e2e`, 1-X·7·9번)가 본다.
- **운영 반영 때 한 번 생기는 틈**: 파이프라인은 마이그레이션 → 배포 순서라, 0045 적용과 새 코드 배포 사이(수십 초~몇 분) 옛 코드가 없는 표를 찾을 수 있다. 그 사이 옛 PC 확장의 요청·승인 화면의 자동 담기 끄기·임시 비밀번호 발급은 500이 될 수 있다(데이터는 바뀌지 않음). 앱 세션 요청은 표를 읽지 않아 영향이 없다. 그 몇 분 동안 승인 화면을 쓰지 않으면 된다.
- **3번의 줄 수**: 개발 DB — 0045 전 `client = 'pc'` 토큰 3줄·Safari 0줄, 0045 뒤 표가 없음(46개 적용). 운영 DB의 전·후 수는 운영 반영 때 be가 세어 이 줄에 더한다(push 전 백업에 남는다). **운영 DB (2026-12-11, be)** — 전 줄 수: 암호화된 백업 안에 있음(미확인, 운영 접속 수단 없음 — 심바 12-11 결정, decisions 413행). 백업은 파이프라인 실행 48702263731의 `production-2026-12-11_120440-70dec79.tar.gz.age`(90일). 뒤 줄 수: 미확인(운영 접속 수단 없음). 다만 같은 실행의 마이그레이션 로그가 `[plan] 적용할 마이그레이션 1개 (0045_drop_extension_tokens)`·`[migrate] 새로 적용 1개, 지금까지 적용 46개`라 표 자체가 없어진 것은 확인했다. 운영 `POST`·`DELETE /api/extension/token`, `POST /api/extension/pairing-code`는 404 `unknown_endpoint`.
- **처리방침(PO3-05)**: 남는 확장 연결이 없다. 1장 "쿠팡 PC 확장을 연결할 때" 줄과 2장 "쿠팡 확장 연결" 줄, "로그인·가입·쿠팡 확장 연결을 시도할 때"의 "쿠팡 확장 연결"이 사실이 아니게 된다. 시행일·`TERMS_VERSION`은 팀 기본값 12대로 po가 정하고 `domain/account.ts`는 be가 push 전에 바꾼다.

## 11. 묶음 라: 예약 작업 확인 (B3-52 / B-22, be, 2026-12-09)

**결론: 옮기지 않는다. B-22는 "옮길 이유 없음"으로 닫는다 (v3-plan 8장 라 ⑲, decisions 89행).** `vercel.json`의 `crons` 두 개(`/api/cron/wake-db` `0 3 * * *`, `/api/cron/sunday-draft` `0 6 * * 0`)와 코드는 그대로다. 운영 설정·배포는 바꾸지 않았다.

### 11.1 Vercel 문서의 지금 상태 (2026-12-09에 직접 읽음)

| 문서 | 갱신일 | 읽은 것 |
|---|---|---|
| Cron Jobs https://vercel.com/docs/cron-jobs (→ `/docs/schedules/cron-jobs`로 옮겨짐) | 2026-09-16 | 맨 위 표시 그대로: "Cron Jobs are a legacy feature and will be migrated to Schedules in the future." 바로 아래 "Cron Jobs are available on all plans". **끝나는 날짜는 없다.** |
| Usage & Pricing for Cron Jobs https://vercel.com/docs/cron-jobs/usage-and-pricing | 2026-07-15 | 같은 legacy 표시. Hobby: 프로젝트당 100개, 하루 1회, 지정한 시의 0~59분 사이. 모든 요금제에 포함. 11-29 조사 때와 같다 |
| Schedules https://vercel.com/docs/schedules | 2026-10-26 | **"Vercel Schedules are available in Beta on all plans"**. "Schedules replace Cron Jobs". Cron과 다른 점: 시간대 지정, 비공개 함수·큐 대상, 실행 중 생성, 일정마다 켜기·끄기·지금 실행(재배포 없이), 일정마다 실행 기록, Preview·사용자 정의 환경 |
| Migrating from Cron Jobs to Schedules https://vercel.com/docs/schedules/migrate-from-cron-jobs | 2026-10-09 | `crons`를 `schedules`로 바꾸는 설정 변경만으로 옮긴다. 라우트 코드는 그대로 둔다(아래 11.3). 이 문서에도 끝나는 날짜는 없다 |
| Schedules Limits https://vercel.com/docs/schedules/limits | 페이지 표기 2018-10-20 (문서 생성기 값으로 보임, 실제 갱신일 미확인) | "Schedules are in beta, and these limits may change before general availability." Hobby: 지터 15분 고정, 가장 잦게 15분마다, 청구 기간마다 실행 5,000회·동적 일정 500개, 넘으면 다음 기간까지 예약 실행을 건너뜀 |
| Schedules Concepts https://vercel.com/docs/schedules/concepts | 페이지 표기 2018-10-20 (위와 같음) | 정상일 때 한 번 보내지만 "can't rule out a duplicate delivery" — 두 번 돌아도 안전하게 만들라고 한다. path 대상은 실패해도 다시 하지 않는다(Cron과 같음). 배포가 바뀌는 사이의 실행은 이전 배포로 갈 수 있다 |

### 11.2 옮길 이유가 있나

| 따져 본 것 | 판단 |
|---|---|
| Cron Jobs가 끝나나 | 아니다. legacy 표시는 11-29와 같고, 끝나는 날짜·자동 이전 날짜가 어느 문서에도 없다. 모든 요금제에서 쓸 수 있다고 그대로 적혀 있다 |
| Schedules가 안정됐나 | 아니다. 아직 **Beta**이고 Hobby 한도가 GA 전에 바뀔 수 있다고 적혀 있다. 지금 운영 중인 두 작업(DB 정지 방지, 일요일 초안)을 베타로 옮기면 얻는 것보다 바뀌는 것이 많다 |
| 지금 Cron에서 실제로 아픈 것 | 없다. 두 작업 모두 하루·주 1회라 Hobby 하루 1회 한도 안이다. 시각 폭(최대 59분)은 v2에서 앱 로컬 알림으로 이미 흡수했다(learning be 46). 한 번 아팠던 것은 v1 B-22 4번 확인 때 Hobby 로그 보관 1시간이라 실행을 바로 확인하지 못한 일(decisions 216행)인데, 확인은 끝났다 |
| 옮기면 좋아지는 것 | 일정마다 실행 기록(위 로그 문제를 없앰), 대시보드의 "Run Schedule"로 바로 시험, 시간대 `Asia/Seoul`로 적기, Hobby 시각 폭 59분 → 15분. 모두 있으면 좋은 것이고 지금 막힌 일을 푸는 것은 아니다 |
| 옮길 때의 위험 | 중복 실행 가능성이 문서에 있다. 일요일 초안은 "다음 주 식단이 이미 있으면 아무것도 하지 않는다"(v2 Q29)라 괜찮고, wake-db의 정리 단계도 지울 것만 지워 두 번 돌아도 결과가 같다. 그래서 위험은 작지만, Hobby 실행 한도를 넘으면 예약 실행을 **건너뛴다**는 새 실패 방식이 생긴다(지금 사용량 월 35회 남짓이라 현실적이진 않음) |

→ 옮길 이유가 없다. **다시 볼 때**: (가) Vercel이 Cron Jobs의 끝나는 날짜나 자동 이전 날짜를 알릴 때, (나) Schedules가 GA가 될 때, (다) 실행 기록이 필요해질 때(예약 작업 실패를 놓친 일이 생김). 그때 아래 11.3대로 한다.

### 11.3 옮기게 되면 (지금 하지 않음, 기록만)

- `vercel.json`: `crons`를 지우고 같은 변경에서 `schedules`를 넣는다. 둘 다 두면 매번 두 번 돈다(이전 안내 문서).
  ```json
  "schedules": {
    "wake-db": { "schedule": "0 3 * * *", "path": "/api/cron/wake-db", "requestMethod": "GET" },
    "sunday-draft": { "schedule": "0 6 * * 0", "path": "/api/cron/sunday-draft", "requestMethod": "GET" }
  }
  ```
  `timezone`은 넣지 않는다(UTC 그대로라야 시각이 같다). `requestMethod: "GET"`을 빼면 POST로 와서 지금 라우트가 405를 낸다.
- 라우트 코드·`CRON_SECRET`: 바꾸지 않는다. path 대상은 Cron과 같이 `Authorization: Bearer <CRON_SECRET>`, `user-agent: vercel-cron/1.0`을 보낸다.
- 순서 (두 번 돌거나 한 번도 안 도는 때가 없게, B3-52 2번): 두 작업 다 그날 실행 시각(UTC 03시대, 일요일이면 06시대)을 **피해서** 운영 배포 한 번에 바꾼다. Vercel은 그 배포가 운영이 되는 순간 Cron을 멈추고 Schedules를 만든다. 배포 뒤 대시보드 Schedules 목록에 두 개가 있는지 보고, wake-db만 "Run Schedule"로 한 번 돌려 로그 `[DB 깨우기] 성공`을 본다(sunday-draft는 이미 있으면 아무것도 안 하지만 일요일 전에는 다음 주 초안을 만들어 버리므로 손으로 돌리지 않는다). 다음 날 실행 기록에서 성공을 본다.
- 운영 배포는 `git.deploymentEnabled.main: false`라 운영 자동화의 배포 훅으로 나간다(ops-automation-design 5.1). 설정 변경과 배포 모두 심바 허락.
- 비공개 함수 대상(공개 주소 없앰)으로 바꾸는 것은 `@vercel/schedules`와 `schedule/v1beta` 트리거가 필요해 Beta 범위가 넓어진다. 같이 하지 않는다.

## 12. 묶음 라: 앱 웹뷰용 서버 — 자동 담기 상태·상품 이름 (B3-54·B3-55, be, 2026-12-10)

- 상태: **구현됨 (브랜치 `v3/ra-server`, push 안 함).** 마이그레이션 `0044`는 만들기만 했다 — **운영 DB에는 적용하지 않았다.** 운영은 이 브랜치가 main에 들어가 push될 때(F3-54 1번 ⓗ: 15/15 빌드 허락 전에 운영에 나가 있어야 켜진 사람에게 웹뷰 입구가 보인다).
- 근거: `docs/tickets-v3.md` B3-54·B3-55, 공통 사실 1·2·4, 팀 기본값 20·21, F3-48·F3-50·F3-51, decisions 393~400행, design-v3 54.2·54.3·55.4·55.5.
- fe가 맞출 응답 모양은 12.1(장보기 `autoCart`), 12.3(저장 본문·응답, 장보기 `productName`), 12.4(이름 기억)다. 타입은 모두 `domain/`에 있다(`ShoppingListSuccess`, `ShoppingCoupangProduct`, `SaveCoupangProductResponse`, `RememberCoupangProductNameResponse`).

### 12.1 앱 세션 장보기의 `autoCart` (B3-54 1·2·4번)

**주소는 그대로** `GET /api/weeks/{weekStart}/shopping-list`다. 세션 쿠키(앱)로 불러도 응답 끝에 `autoCart`가 붙는다. `/api/me` 같은 다른 주소에 두지 않은 이유: (1) design-v3 54.2 "누르면 장보기를 한 번 다시 읽는다"가 같은 읽기에서 상태와 담을 대상을 함께 받아야 둘이 엇갈리지 않는다, (2) 저장 입구(55.2)도 장보기 화면에 있다, (3) 새 주소가 없어 섞임 검사·세션 검사 표가 늘지 않는다.

```ts
// domain/api-responses.ts (그대로, 주석만 고침)
export type ShoppingListSuccess = ViewSuccess<ShoppingListView> & { autoCart?: ExtensionAutoCartView };
// domain/auto-cart-consent.ts (그대로)
export type ExtensionAutoCartView = { state: "on" | "off" | "consent_required"; consentVersion: string | null };
```

| 그 사람 | 앱의 `autoCart` | 품목의 `coupangProduct.fillQuantity` |
|---|---|---|
| 자동 담기 꺼짐 | `{ state: "off", consentVersion: <지금 버전> }` | **지금 그대로** |
| 켜짐 + 지금 버전 동의 없음 | `{ state: "consent_required", consentVersion: <지금 버전> }` | **지금 그대로** |
| 켜짐 + 동의 있음 | `{ state: "on", consentVersion: <지금 버전> }` | 지금 그대로 |
| 받는 버전 목록이 빔(첫 버전 전·운영에 버전이 나가기 전) | 켜졌어도 `{ state: "consent_required", consentVersion: null }` | 지금 그대로 |

- 규칙은 Safari 토큰과 같다(10.3 표). 코드는 같은 함수다: `readExtensionAutoCart(userId, caller)`가 `caller`로 `"app"`도 받고(`AutoCartCaller = "app" | ExtensionClient`), `autoCartViewOf`는 `pc`만 동의를 묻지 않는다. 지금 버전 값은 `2026-12-09`(10.4).
- 섞임 없음: 요청마다 그 사람의 `user.auto_cart_enabled`와 그 사람의 `auto_cart` 동의 줄만 읽는다(캐시 없음). 심바가 끄면 다음 읽기부터 `off`.
- **앱에는 `fillQuantity`를 빼지 않는다**(B3-54 2번, 공통 사실 2 — 앱 장보기 안내 "n개 담으면 됩니다"가 이 값을 쓴다). 그래서 **꺼진 사람의 앱도 채울 수량 값을 갖고 있다.** 꺼진 사람이 자동 담기를 못 하게 막는 것은 서버가 아니라 **App Store에 낸 앱 코드**다(`off`면 "모두 담기"·저장 입구·웹뷰를 그리지 않음, ★7, 공통 사실 4). 사용자는 서명된 앱을 고칠 수 없으므로 배포된 앱에 대해 공통 사실 4가 맞다. 10.3 "한계를 그대로 적는다"와 같은 판단이다.
- 앱이 쓰는 법(design-v3 54.2 표 그대로): `off` → 단추 없음, `consent_required` + `consentVersion: null` → 단추 없음, `consent_required` + 버전 → 수 없는 "모두 담기"와 동의 안내 한 줄, `on` → "모두 담기 ({n})". **`autoCart`가 없음(B3-54 전 서버)·모르는 `state` 값은 `off`처럼 그린다**(54.2 "상태가 없음", F3-54 6번). 저장 입구(55.2)는 `on`과 `consent_required` + 버전일 때만(팀 기본값 21). 로그아웃 경고창(54.10)은 마지막으로 읽은 이 값을 쓴다.
- **옛 앱 빌드**(B3-54 4번): 앱은 응답을 런타임 검사 없이 타입으로만 읽고(`mobile/src/shopping/use-shopping-list.ts`), 모르는 칸은 쓰지 않는다. 타입에서 `autoCart`는 생략할 수 있는 칸이라 새 앱이 옛 서버를 만나도 타입이 맞다. `view`는 앱으로 부를 때 한 글자도 바뀌지 않는다(테스트로 확인).
- **담는 동안 서버를 부르지 않는다**(B3-54 5번, B3-48 6번, 10.6): 웹뷰 "모두 담기"는 시작 직전 장보기를 한 번 다시 읽고(54.2 "누르면" 1번), 그 뒤로는 서버를 부르지 않는다. 진행 중에 심바가 꺼도 그 회는 끝까지 하고 다음 읽기부터 `off`다(팀 기본값 8). 예외는 12.4의 이름 기억(담기가 끝난 뒤, 아래).
- 예 (앱, 켜짐 + 동의 없음):

```json
{ "ok": true,
  "view": { "weekStart": "2026-12-07", "list": { "categories": [ { "category": "protein", "items": [
    { "ingredientId": 12, "name": "소고기 등심", "kind": "quantity", "unit": "g", "neededAmount": 1200,
      "coupangProduct": { "url": "https://www.coupang.com/vp/products/1?itemId=2", "unitAmount": 200,
                          "productName": "곰곰 소고기 등심 200g", "fillQuantity": 6 }, "…": "…" } ] } ] }, "…": "…" },
  "autoCart": { "state": "consent_required", "consentVersion": "2026-12-09" } }
```

### 12.2 앱이 위험 안내 동의를 보냄 (B3-54 3번)

- **앱용 주소를 따로 만들지 않는다.** 앱은 `POST /api/extension/auto-cart-consent`를 세션 쿠키로 부른다(10.4의 주소 그대로, `runExtensionApi`가 쿠키를 받는다). 이유: 같은 사람의 같은 동의 기록(`consent_records` kind `auto_cart`)이고, 동의는 사람마다 하나라 앱에서 한 동의가 Safari 토큰에도 같다(테스트로 확인). 주소 이름의 `extension`은 B3-50 때의 흔적이다.
- 앱이 보내는 모양(`mobile/src/api/request-api.ts` 그대로): `Cookie: <세션>`, `X-Jipbap-Client: ios/<빌드>`, `Content-Type: application/json`, **Origin 없음**, 본문 `{ "version": "2026-12-09" }`(앱에 든 문구 버전). 확인: vitest가 이 머리글 그대로 route를 부르고(`auto-cart.b3-54.test.ts`), 섞임 검사가 빌드한 서버에 앱 로그인 쿠키(`expo-origin`)로 부른다(`scripts/mixing-e2e/check.ts` 9번).

| 응답 | 언제 | 앱(design-v3 54.3) |
|---|---|---|
| 200 `{ ok: true }` | 켜짐 + 받는 버전. 같은 버전을 다시 보내도 줄 하나 | 시트를 닫고 **장보기를 다시 읽어** `on`을 받은 뒤 ① 확인 |
| 403 `auto_cart_disabled` | 그사이 꺼짐(버전과 상관없이 먼저 본다) | 54.2 `off` 알림 줄 |
| 400 `invalid_input` | 받지 않는 버전·문자열 아님·없음 | "앱을 업데이트해 주세요" |
| 401 `unauthenticated` | 세션 없음·끝남 | 로그인 끝남 처리 |
| 415 `unsupported_media_type` | `Content-Type`이 JSON 아님 | (앱은 늘 JSON) |

### 12.3 상품 저장에 이름 (B3-55 1·2번)

- **앱 세션으로 부를 수 있는지**: 된다 — `PUT /api/ingredients/{ingredientId}/coupang-product`는 B3-18부터 `runExtensionApi`(세션 쿠키 또는 확장 토큰)였다. 확인한 것: 앱 모양 요청(위 12.2의 머리글, Origin 없음)으로 저장되는 vitest, 빌드한 서버에 앱 로그인 쿠키로 저장하는 섞임 검사(1-X). 주소를 새로 만들지 않았다.
- 본문: `{ url: string; unitAmount: number | null; productName?: string | null }`. **앱 웹뷰 저장(F3-51)은 늘 `productName`을 보낸다.** PC 확장은 보내지 않는다(지금 그대로 된다).
- 이름 규칙 (`domain/coupang-product.ts` `normalizeCoupangProductName`, 서버가 저장 전에 적용):
  - 공백류(줄 바꿈·탭·줄 바꿈 없는 공백 등, JS `\s`)가 이어진 곳을 공백 하나로 바꾸고 앞뒤 공백을 뺀다. 글자는 바꾸지 않는다(쿠팡 글자 그대로 — 55.4).
  - 그 뒤 **1~300자**(`COUPANG_PRODUCT_NAME_MAX_LENGTH = 300`, JS 글자 수). 쿠팡 상품 이름의 실제 최대 길이는 **미확인**이라 넉넉히 잡았다. DB도 `char_length` 1~300을 검사한다(`ingredient_coupang_products_product_name_check`).
  - 남은 제어 문자(`\u0000`~`\u001f`, `\u007f`)가 있으면 받지 않는다(`\u0000`은 DB에 넣을 수 없다).
- 거절 (항목 거절이라 **HTTP 200** `{ ok: false, reason }`, api-v2 5.5와 같은 층): 새 코드 **`invalid_product_name`** — `productName`이 있는데(없음·`null`이 아님) 문자열이 아님·맞춘 뒤 빈 값·300자 초과·제어 문자. 검사 순서: `invalid_input`(재료 번호) → `invalid_product_url` → `invalid_unit_amount`(숫자·null이 아님) → `invalid_product_name` → `unknown_ingredient` → `invalid_unit_amount`(값 범위). 거절되면 원래 상품이 그대로 남는다. 앱 문구는 design-v3 55.5 "상품 이름이 거절됨".
- 이름 없이 저장하면(PC 확장, 또는 `productName: null`): 저장한 주소(맞춘 모양)가 **같으면 이미 있는 이름을 두고**(1개의 양만 고친 경우), **다르면 `null`**이다(다른 상품에 옛 이름이 붙으면 F3-50 확인이 틀어진다).
- 성공 응답: `{ ok: true, product: { url, unitAmount, productName } }` — `productName`은 저장된 값(맞춘 모양) 또는 `null`.
- **장보기 품목**: `coupangProduct`가 `{ url, unitAmount, productName, fillQuantity }`가 된다. `productName`은 저장한 이름, 없으면 `null`. 앱·확장 토큰 모두 같다. 타입 `ShoppingCoupangProduct.productName?: string | null` — 서버는 늘 보내지만 타입에서 생략할 수 있게 둔 것은 B3-55 전 서버의 응답 때문이다. **앱은 없음(`undefined`)을 `null`과 같이 본다**(= 이름 없는 옛 상품, A-1).
- **이름 견주기 (F3-50 3번, be 제안)**: 저장한 이름은 이미 위 규칙으로 맞춘 값이므로, 앱은 열린 상품 화면에서 읽은 이름을 `normalizeCoupangProductName`으로 맞춘 뒤 **글자가 똑같으면 같다**로 보면 서버와 같은 규칙이 된다(대소문자·전각 등은 바꾸지 않는다). 화면의 어느 글자를 이름으로 읽을지(옵션 글을 뺀 제목 등)는 fe가 정해 스택 문서에 적는다 — 저장 때(F3-51)와 담을 때(F3-50) **같은 자리**를 읽어야 한다.

### 12.4 처음 담을 때 이름 기억 (B3-55 3번, A-1)

- **지금 저장돼 있는 상품 줄의 이름은 `null`로 남는다**(마이그레이션이 채우지 않는다, 지어 내지 않는다).
- 주소: **`POST /api/ingredients/{ingredientId}/coupang-product/name`** (세션 쿠키만, `runApi`. 확장 토큰은 401). PATCH를 쓰지 않은 이유: 앱 `requestApi`의 메서드가 GET·POST·PUT·DELETE뿐이고 지금 API에 PATCH가 없다. 1번 주소(PUT)를 다시 부르지 않은 이유: PUT은 이름을 덮어쓰므로 "이름이 `null`인 줄에만"을 서버가 지킬 수 없다.
- 본문 `{ url: string; productName: string }` → `{ ok: true, remembered: boolean }`. 타입 `RememberCoupangProductNameResponse`.
  - `url`: 장보기의 `coupangProduct.url` 그대로 보낸다(서버는 저장 때와 같은 규칙으로 맞춰 견준다).
  - `productName`: 열린 상품 화면에서 읽은 이름(12.3 규칙. 이 주소에서는 꼭 있어야 한다).
  - **적는 조건**: 그 재료에 저장한 상품이 있고, 저장한 주소가 보낸 주소와 같고, 이름이 `null`일 때만. 주소·1개의 양·저장 시각은 바꾸지 않는다. 그러면 `remembered: true`.
  - 조건이 안 맞으면(이미 이름이 있음, 저장한 상품이 없음, 그사이 다른 상품으로 바뀜) **아무것도 바꾸지 않고 `remembered: false`**. 앱은 이 값으로 화면을 바꿀 필요가 없다.
  - 거절(200): `invalid_input`(재료 번호), `invalid_product_url`, `invalid_product_name`, `unknown_ingredient`(없는 재료·**다른 사람의 재료**). API 층: 401, 403(신청자·대기 등 1.7 순서), 400 주소 값, 415, 413.
- **자동 담기 권한은 보지 않는다**(12.6).
- **언제 부르나 (be 제안, F3-48·F3-50 fe 판단)**: F3-48 11번 "담는 동안 서버에 요청을 보내지 않는다"를 지키려면 **그 회가 끝나 결과 목록을 보일 때** 이름 없는 상품의 "처음 담음" 줄마다 한 번씩 부르는 쪽을 권한다(담는 중의 네트워크 실패가 담기를 멈추지 않게). 실패해도 결과 목록은 그대로이고 다시 하지 않는다 — 다음 "모두 담기"에서 다시 "처음 담음"이 될 뿐이다. 담는 도중에 부르기로 하면 F3-48 11번 문장과 부딪히므로 리더십에 올린다.

### 12.5 DB·마이그레이션·섞임·삭제·백업 (B3-55 4번)

- `0044_ingredient_coupang_products_product_name.sql`: `ingredient_coupang_products`에 `product_name text`(null 허용)와 검사 `product_name is null or char_length(product_name) between 1 and 300`. 새 표가 아니라 칸 하나다. 기존 줄은 `null`(마이그레이션 테스트 `db/coupang-product-name.b3-55.test.ts`). 만든 곳: 별도 worktree(`jipbap-ra-server`, main 23ab080 기준, 남의 스키마 변경 없음), 만들 때 main의 마지막 번호 0043 확인.
- **적용**: 운영 DB에는 적용하지 않았다(지시). 운영은 push 때 운영 자동화가 적용한다(258·259행).
- 두 사용자 섞임: 상품 표에는 주인 칸이 없고 재료를 거쳐 거른다(지금 그대로). vitest(`product-name.b3-55.test.ts` 4번: Y가 X 재료에 저장·이름 기억 → `unknown_ingredient`, X의 이름이 Y 장보기에 없음)와 섞임 검사(1-X X가 앱 세션으로 이름 기억·저장, Y 공격 "POST 쿠팡 상품 이름 기억" → `unknown_ingredient`, Z 거절 목록, Y 토큰으로 이름 주소 → 401, X 이름 `QA엑스쿠팡상품`을 X 표시로 넣어 Y의 모든 읽기에서 찾음, 앱 세션 `autoCart` 각자).
- 계정 삭제: 상품 줄은 재료 cascade로 지워진다(지금 그대로). "표마다 센다"(`data/account-deletion.b3-15.test.ts`)의 상품 줄에 이름을 넣었다.
- 백업: 표 전체를 JSON으로 옮기므로 새 칸도 함께 간다. 복원 테스트(`db/backup/backup-data.test.ts`)의 상품 줄에 이름을 넣어 그대로인지 본다.
- RLS: 같은 표라 바뀌지 않는다.

### 12.6 저장·이름 기억에 자동 담기 권한 검사를 두지 않음 (be 판단 — 리더십 확인 요청)

`PUT·DELETE .../coupang-product`와 `POST .../coupang-product/name`은 **자동 담기가 꺼진 사람에게도 403을 주지 않는다** (승인된 사람이면 받는다). 그래서 design-v3 55.5 표의 "403 (… **미확인**)" 줄은 지금 서버에서는 오지 않는다(앱이 다뤄 두는 것은 해롭지 않다).

- 이유: (1) 395행 ② Q-V3-50 B는 "웹뷰 상품 저장은 켜진 사람에게만 **보인다**"이고, 저장은 쿠팡 화면을 누르는 일이 아니다(팀 기본값 20·21 — 동의도 묻지 않는 화면). 공통 사실 4("자동 담기 권한은 서버가 정한다")는 누르기·수량 채우기 값(`fillQuantity`)에 대한 것이다. (2) 저장은 원래 누구나 하던 일이다 — 8장 ⑳(꺼진 사람의 Safari 확장도 목록 보기·상품 저장·상품 열기)와 10.3 "1개의 양은 준다". 14/15 TestFlight에 든 Safari 확장으로 꺼진 사람이 저장하는 길이 막히지 않는다. (3) 꺼도 이미 저장한 상품은 남는다(F3-51 6번)는 것과 같은 결이다. (4) 이름 기억은 "모두 담기"(켜짐 + 동의) 뒤에만 앱이 부른다.
- 고르지 않은 안: 앱 세션으로 부를 때만 `autoCartEnabled`를 보고 403 `auto_cart_disabled`(토큰은 그대로). 좋은 점: Q-V3-50 B를 서버에서도 지킨다. 나쁜 점: 같은 주소가 부른 쪽마다 다르게 굴고, 저장 화면에서 끈 직후의 저장이 실패한다(design-v3 55.5 403 줄이 쓰인다). 바꾸려면 작은 변경이다(`data/coupang-products.ts`에 검사 하나, 테스트).

### 12.7 처리방침에 넘김 (B3-55 5번 → PO3-06 2번)

서버로 새로 가는 값은 **저장한 쿠팡 상품의 이름** 하나다: 앱 웹뷰에서 상품을 저장할 때(F3-51), 그리고 이름 없이 저장된 상품을 "모두 담기"에서 처음 담을 때(F3-50 5번, 12.4). 재료별 상품 줄에 주소·1개의 양과 함께 남고, 그 사람의 장보기 응답으로만 나가며, 계정 삭제 때 함께 지워지고 백업에 든다. 가격·리뷰·재고는 서버로 가지 않는다. 쿠팡 `CT_AT` 쿠키가 있는지(400행)는 서버로 가지 않는다. App Privacy 분류에 영향이 있는지는 PO3-06 2번이 본다.

### 12.8 테스트

- `app/api/weeks/[weekStart]/shopping-list/auto-cart.b3-54.test.ts`: 앱 세션 상태 넷(off·consent_required·on·버전 없음), 옛 버전 동의, 식단 없음에도 상태, 두 사용자, 상태와 상관없이 `view`·`fillQuantity`가 같음, Safari와 같은 상태·Safari만 값 뺌, 앱 모양 동의(Origin 없음) 200·줄 하나·다음 읽기 on, 앱 동의가 Safari에도 같음, 꺼짐 403, 버전 400, 세션 없음 401.
- `app/api/ingredients/[ingredientId]/coupang-product/product-name.b3-55.test.ts`: 앱 모양 저장과 이름, 공백 맞추기, 300자 경계, 거절 일곱 갈래와 원래 상품 남음, 검사 순서, PC 모양(이름 없음), 이름 없이 같은 주소·다른 주소, `null`, 바꾸기, 장보기 이름(앱·PC 토큰), 이름 기억 조건 다섯·주소 맞춤·거절, 토큰·세션 없음 401, 두 사용자, 꺼진 사람도 됨(12.6).
- `domain/auto-cart-consent.b3-54.test.ts`, `domain/coupang-product-name.b3-55.test.ts`, `db/coupang-product-name.b3-55.test.ts`(0044).
- 고친 것: `extension.b3-49.test.ts`("앱은 autoCart 없음" → 앱도 있음·값 그대로), `shopping-list/route.test.ts`, `coupang-product/route.test.ts`·`shopping-list.b3-34.test.ts`(`productName: null`), `db/schema.test.ts`(칸 목록), `account-deletion.b3-15.test.ts`·`backup-data.test.ts`(이름 있는 줄), 섞임 검사 표 `endpoints.ts`(새 주소 `"call"`)와 `check.ts`.

## 13. 묶음 바: 재료 관리 — 지우기·단위 바꾸기·분량 빈 줄 (B3-67·B3-68·B3-72, be, 2026-12-11)

- 상태: **구현됨 (main, push 안 함).** 마이그레이션 `0046_recipe_ingredients_previous_amount`(칸 둘·검사 둘을 더하기만 함)는 **개발 DB에만 적용했다 (2026-12-11, 적용 47개).** 운영 DB에는 적용하지 않았다. 새 주소는 1월 빌드(F3-61·F3-63·F3-69)와 함께 나간다 (tickets-v3 묶음 바 진행 4번).
- 근거: tickets-v3 B3-67·B3-68·B3-72, 팀 기본값 ★10~19, decisions 429·430·434행(Q-V3-53 C·Q-V3-54 C·Q-V3-57 B), design-v3 58장(특히 58.11).
- 타입은 모두 `domain/`에 있다: `domain/ingredient-manage.ts`(뷰·결과), `domain/api-responses.ts`(`IngredientManageListResponse`·`IngredientDetailResponse`·`IngredientDeletePreviewResponse`·`DeleteIngredientResponse`·`UnitChangePreviewResponse`·`ChangeIngredientUnitResponse`), `domain/shopping-list-view.ts`·`domain/recipe-pool-view.ts`(13.5 칸).

### 13.1 시드 레시피의 저장 값과 다시 계산한 값 (착수 전 측정)

다시 계산(Q-V3-57 B)은 재료를 지우거나 단위를 바꾼 레시피에만 일어난다. 시드 레시피가 그 대상이 되면 값이 얼마나 움직이는지 먼저 쟀다. **시드 값(`db/seed/`)으로만 쟀다 (개발 DB·운영 DB는 보지 않음).** 지금 줄 그대로 `estimateRecipeFormNutrition`과 같은 규칙으로 계산했고, 두 끼 레시피는 없다.

| 레시피 | kcal 저장 → 계산 | 단백질 g 저장 → 계산 |
|---|---|---|
| 소고기 등심 + 밥 (점심) | 720 → 825 (+15%) | 60 → 41 (-32%) |
| 소고기 안심 + 밥 | 650 → 551 (-15%) | 53 → 38 (-28%) |
| 제육볶음 + 밥 | 700 → 616 (-12%) | 45 → 35 (-22%) |
| 오징어볶음 + 밥 | 650 → 535 (-18%) | 50 → 58 (+16%) |
| 차돌박이 숙주볶음 + 밥 (점심) | 750 → 1057 (+41%) | 45 → 41 (-9%) |
| 두부 김치찌개 + 밥 | 650 → 797 (+23%) | 50 → 51 (+2%) |
| 돼지 목살 구이 + 밥 (점심) | 720 → 667 (-7%) | 55 → 40 (-27%) |
| 새우 볶음 + 밥 | 620 → 474 (-24%) | 45 → 48 (+7%) |
| 연어 구이 + 밥 (저녁) | 675 → 882 (+31%) | 55 → 55 (0%) |
| 새우 + 두부 + 밥 | 625 → 542 (-13%) | 53 → 55 (+4%) |
| 대구 구이 + 밥 | 625 → 549 (-12%) | 58 → 56 (-3%) |
| 돼지 목살 구이 + 밥 (저녁) | 695 → 815 (+17%) | 58 → 52 (-10%) |
| 닭가슴살 스테이크 + 밥 | 655 → 581 (-11%) | 65 → 63 (-3%) |
| 차돌박이 숙주볶음 + 밥 (저녁) | 725 → 1057 (+46%) | 48 → 41 (-15%) |
| 소고기 등심 + 밥 (저녁) | 755 → 893 (+18%) | 65 → 48 (-26%) |
| 셰이크 2스쿱 + 바나나 | 340 → 323 (-5%) | 50 → 41 (-18%) |
| 셰이크 2스쿱 + 사과 | 330 → 336 (+2%) | 50 → 40 (-20%) |
| 셰이크 1스쿱 + 바나나 | 220 → 207 (-6%) | 25 → 21 (-16%) |
| 셰이크 1스쿱 + 삶은 계란 | 190 → 184 (-3%) | 31 → 26 (-16%) |

- 반 이상(±50%) 바뀌는 레시피는 없다. 가장 큰 것은 차돌박이 저녁 kcal +46%, 등심 점심 단백질 -32%다.
- 0으로 빠지는 재료: 점심·저녁 레시피 모두의 김치(단위 없음), 일부의 다진마늘·고추장·올리브유(영양 값 없음).
- 뜻: 시드 레시피에서 재료 하나를 지우거나 단위를 바꾸면 **그 재료 몫만이 아니라 레시피 값 전체가 재료 합으로 바뀐다** (B3-68 2번 "재료 합 전체로 바뀌어"). 미리 보기(13.3·13.4)가 지금 값 → 바뀔 값을 보이는 이유다.

### 13.2 목록과 재료 화면

| 주소 | 응답 `view` |
|---|---|
| `GET /api/ingredients/manage` | `IngredientManageListView` = `{ ingredients: IngredientManageItem[] }`. 카테고리 순서(단백질·탄수화물·채소·양념) 뒤 이름순 |
| `GET /api/ingredients/{ingredientId}` | `IngredientDetailView` |

```ts
type IngredientManageItem = {
  id: number; name: string; category: IngredientCategory;
  unit: IngredientUnit | null;          // null = 분량 없음
  isStaple: boolean; isFixedStaple: boolean;
  recipeCount: number;                  // 이 재료를 쓰는 레시피 수 (휴지통 포함)
  blankRecipeCount: number;             // 그중 이 재료 줄이 분량 빈 줄인 레시피 수 (58.2 "분량 빔" 알약)
};
type IngredientDetailView = IngredientManageItem & {
  nutrition: (IngredientNutrition & { basis: { amount: number; unit: IngredientUnit } }) | null;
  coupangProduct: { unitAmount: number | null } | null;
  packSize: number[] | null;
  recipes: IngredientRecipeUse[];       // 휴지통이 뒤, 분량 빈 줄이 앞, 그다음 이름순
};
type ManagedRecipeSummary = {
  id: number; name: string; meals: Slot[]; mainProtein: MainProtein | null;
  twoMeals: boolean; isActive: boolean; inTrash: boolean;
};
type IngredientRecipeUse = ManagedRecipeSummary & { line: RecipeLineState };
type RecipeLineState =
  | { kind: "amount"; amount: number; unit: IngredientUnit }   // 간장 15 ml
  | { kind: "no_amount" }                                      // 단위 없는 재료의 줄 (김치)
  | { kind: "blank"; previous: { amount: number; unit: IngredientUnit } | null };  // 분량 빈 줄 (★15 지난 분량)
```

### 13.3 지우기 (B3-67)

| 주소 | 하는 일 |
|---|---|
| `GET /api/ingredients/{ingredientId}/delete-preview` | 미리 보기. 아무것도 바꾸지 않는다 (2번) |
| `DELETE /api/ingredients/{ingredientId}` | 지우기 (본문 없음) |

```ts
type IngredientDeletePreview = {
  ingredient: { id; name; category; unit; isStaple; isFixedStaple };
  recipeCount: number;            // recipes + keptRecipes (휴지통 포함)
  trashRecipeCount: number;
  blockedBy: { id: number; name: string; inTrash: boolean }[];  // 비어 있지 않으면 지울 수 없음 (★12)
  recipes: RecipeImpact[];        // 다시 계산하는 레시피
  keptRecipes: RecipeImpact[];    // 계산할 줄이 없어 값을 그대로 두는 레시피 (★17)
  alsoDeleted: { coupangProduct: boolean; staple: boolean; haveAtHome: boolean };
};
type RecipeImpact = ManagedRecipeSummary & {
  lineBefore: RecipeLineState;
  lineAfter: RecipeLineState | null;     // 지우기는 null (줄이 빠짐)
  recalculated: boolean;                 // false면 keptRecipes 쪽, after = before
  before: { kcal; proteinG; carbG: number | null; fatG: number | null };  // 저장 값 (두 끼 레시피는 두 끼 몫)
  after:  { kcal; proteinG; carbG: number | null; fatG: number | null };
  beforePerMeal: { kcal: number; proteinG: number };   // 화면에 보일 한 끼 몫 (두 끼 레시피는 반, 58.11)
  afterPerMeal:  { kcal: number; proteinG: number };
  zeroIngredients: string[];             // 바뀐 뒤 줄 중 0으로 빠지는 재료 (단위 없음·분량 빔·영양 값 없음)
};
type DeleteIngredientResponse =
  | { ok: true; recalculatedCount: number; keptCount: number }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "only_ingredient"; recipes: { id; name; inTrash }[] };
```

규칙:

- 한 트랜잭션에서: 레시피 쓰기 잠금 → 재료 줄 잠금 → ★12 검사 → 그 재료의 레시피 줄 삭제 → 남은 줄로 다시 계산해 덮어쓰기 → 재료 삭제. 쿠팡 상품·"집에 있음" 체크는 외래 키로 함께 지워진다. 상시 재고는 재료의 칸이라 재료와 함께 없어진다. 어디서 실패하면 아무것도 바뀌지 않는다 (테스트: 트리거로 중간 실패).
- 다시 계산: `domain/recipe-nutrition.ts`의 "재료로 계산"과 같다. 저장은 두 끼 몫 그대로, `carbFatEstimated`는 false. 계산한 kcal이 0 이하면 값을 그대로 둔다 (★17, `keptRecipes`·`keptCount`).
- ★12: 이 재료 하나만 든 레시피(휴지통 포함)가 있으면 `only_ingredient`와 그 레시피들. 아무것도 지우지 않는다.
- 기본 품목 5개(김치 등)도 같은 규칙으로 지울 수 있다 (★4, 6번). 시드 레시피에서 김치를 지우면 김치는 원래 0으로 빠지던 줄이라 계산 값은 김치가 없을 때와 같다. 예: 안심 + 밥 → 551 kcal / 38 g (13.1 표의 계산 값).
- 지운 뒤 같은 이름의 새 재료를 만들 수 있다 (7번).
- **3번 예 (시험 자료, `app/api/ingredients/ingredient-manage.b3-67.test.ts`)**: 남은 줄 = 목살 150 g(100 g당 227 kcal) + 김치 + 영양 값 없는 사용자 재료 → `after = { kcal: 341, proteinG: 26, carbG: 0, fatG: 25 }`, `zeroIngredients: ["김치", "<그 재료>"]`. 레시피 "간장 목살"(저장 500 / 30)에서 간장(15 g)을 지우면 341 / 26 / 0 / 25가 된다.

### 13.4 단위 바꾸기 (B3-68)

| 주소 | 하는 일 |
|---|---|
| `GET /api/ingredients/{ingredientId}/unit-preview?unit=ml` | 미리 보기. `unit`은 `g`·`ml`·… 또는 분량 없음 `none`. 빠지거나 틀리면 200 `invalid_input` |
| `PUT /api/ingredients/{ingredientId}/unit` | 본문 `{ "unit": "ml" }`, 분량 없음은 `{ "unit": null }` (본문에서 `"none"`은 `invalid_input`) |

```ts
type UnitChangePreview = {
  ingredient: { id; name; category; unit; isStaple; isFixedStaple };
  from: IngredientUnit | null; to: IngredientUnit | null;
  same: boolean;                         // 같은 단위: 바꿔도 아무 일 없음 (6번)
  recipes: RecipeImpact[]; keptRecipes: RecipeImpact[];   // 13.3과 같은 칸. lineAfter는 blank 또는 no_amount
  cleared: {                             // 바꾸면 비워지는 지금 값 (★5)
    nutrition: (IngredientNutrition & { basis }) | null;
    coupangUnitAmount: number | null;    // 저장한 쿠팡 상품의 1개의 양 (상품은 남음)
    packSize: number[] | null;
  };
  hasCoupangProduct: boolean;
  leavesFixedStaple: boolean;            // 기본 품목이라 바꾸면 기본 품목에서 빠짐 (5번)
};
type ChangeIngredientUnitResponse =
  | { ok: true; changed: boolean; unit: IngredientUnit | null;
      recipeCount: number; recalculatedCount: number; keptCount: number }
  | { ok: false; reason: "invalid_input" | "not_found" };
```

규칙 (한 트랜잭션):

- 재료: 단위를 바꾸고 영양 값 넷·출처·묶음(`packSize`)을 비운다. 저장한 쿠팡 상품은 남기고 1개의 양만 비운다 (★5).
- 레시피 줄: 그 재료의 줄은 모두 분량이 빈다.
  - 새 단위가 있으면 **분량 빈 줄**이 되고, 바꾸기 전 분량과 단위를 `previous_amount`·`previous_unit`에 남긴다 (★15). 이미 분량 빈 줄이었으면 처음 남긴 지난 분량을 그대로 둔다. 바꾸기 전에 분량 없음이었으면 지난 분량이 없다 (`previous: null`, 4번).
  - 새 단위가 분량 없음(`null`)이면 단위 없는 줄이 되고 지난 분량도 지운다 (3번). 상시 재고 여부는 그대로라 상시 재고가 아니면 장보기에 "분량 없는 살 것"(6.5)으로 나온다.
- 영양 값: 13.3과 같은 규칙으로 다시 계산해 덮어쓴다. 바꾼 재료는 영양 값이 비어 늘 0으로 빠진다. 예: 제육볶음 + 밥의 간장을 지우거나 분량 빈 줄로 만들면 616 / 35 / 46 / 31 (탄수·지방 포함).
- 같은 단위면 아무것도 하지 않고 `changed: false`, 수는 모두 0 (6번).
- **기본 품목(김치 등 5개, 5번)**: 단위를 바꿀 수 있다. 바꾸면 기본 품목에서 빠지고(`is_fixed_staple = false`) **상시 재고(`is_staple`)로는 남는다** (팀 기본값, `ingredients_fixed_staple_check`를 지킨다). 미리 보기의 `leavesFixedStaple: true`로 알린다. 기본 품목이 아닌 재료는 이 칸이 늘 false다.

### 13.5 분량 빈 줄이 나오는 응답 (B3-72)

**분량 빈 줄** = 재료에 단위가 있는데 그 레시피 줄의 분량이 빈 줄. 13.4로만 생긴다. 새 칸은 모두 **해당할 때만** 붙는다 (없으면 칸 자체가 없다). 그래서 분량 빈 줄이 없는 사람의 응답은 전과 같다.

| 응답 | 새 칸 |
|---|---|
| 장보기 `GET /api/weeks/{weekStart}/shopping-list`의 품목 (quantity·no_amount) | `blankAmountRecipeNames: string[]` (식단 순서, 같은 이름 한 번) |
| 그 품목의 합산 내역 `usages[]` | 분량 빈 쓰임에 `amountBlank: true` (`amount`는 null) |
| 레시피 목록 `GET /api/recipes`의 레시피, 휴지통 목록의 레시피 | `hasBlankAmount: true` |
| 레시피 보기 `GET /api/recipes/{recipeId}`의 `recipe` | `hasBlankAmount: true`, 줄마다 `amountBlank: true`, `previousAmount: { amount, unit }`(있을 때) |
| 대화 `read_shopping_list` | 품목에 `blankAmount: "분량 비어 있음"`, `blankAmountRecipes: string[]` |

장보기 규칙 (★10):

- 분량 있는 쓰임이 하나라도 있으면 보통 줄(`quantity`)이고 `neededAmount`·`purchase`는 **분량 있는 줄만 더한 값**이다. 빈 줄 몫을 어림해 더하지 않는다. "모두 담기" 수량(`fillQuantity`)도 이 값으로 센다 (3번).
- 쓰임이 모두 분량 빈 줄이면 이름만 있는 줄(`no_amount`, `unit: null`)이고 `blankAmountRecipeNames`가 붙는다. 저장한 쿠팡 상품이 있으면 `fillQuantity`는 1 (6.5와 같음).
- 카테고리 안 순서: 보통 줄 → 분량 빈 줄만 있는 no_amount → 상시 재고에서 뺀 no_amount → 재고 확인.
- 상시 재고 품목은 분량 빈 줄이 있어도 그대로 재고 확인(`stock_check`)이고 새 칸이 없다.
- 이번 주·지난 주 모두 같은 규칙이다 (4번). 예전의 "분량이 없는 레시피가 있다" 오류는 없어졌다.
- **계산 예 (`data/ingredient-manage.b3-72.test.ts`)**: 간장(ml)을 쓰는 A(분량 빔)와 B(20 ml)
  - 1번 A + B → `{ kind: "quantity", neededAmount: 20, unit: "ml", blankAmountRecipeNames: ["A"] }`
  - 2번 A만 → `{ kind: "no_amount", unit: null, blankAmountRecipeNames: ["A"] }`, 쿠팡 상품이 있으면 `fillQuantity: 1`
  - 7번 A를 20 ml로 채워 저장 → 40 ml, `blankAmountRecipeNames` 없음

레시피 폼:

- 저장 검사는 그대로다 (★14): 분량 빈 줄을 비운 채 저장하면 그 줄 `amount` `required`로 거절. 채우면 저장되고 분량 빈 줄이 아니게 되며 지난 분량도 지워진다. 영양 값은 폼이 보낸 값 그대로 저장한다 (7-1, ★18).
- **재료로 계산 `POST /api/recipes/nutrition-estimate`**: 줄에 `amountBlank: true`를 실어 보내면 비운 분량을 오류 없이 계산에서 빼고 `noAmountIngredients`에 넣는다 (6번). 그 이름은 `blankAmountIngredients`에도 온다 (B3-73, 17장). 새 재료 줄도 같은 표시를 받는다 (17.3). 표시 없이 비운 분량은 전처럼 `required`다. 앱은 레시피 보기의 `amountBlank`를 폼 줄에 그대로 실어 보내면 된다 (be 판단: 폼에서 사람이 새로 비운 칸과 원래 빈 칸을 가르려고 표시를 받았다).
- 식단 생성·교체 후보는 분량 빈 줄이 있어도 레시피를 그대로 쓴다 (★11). 값은 13.4에서 다시 계산한 저장 값이다.

대화:

- `read_shopping_list` 도구 설명에 "비어 있는 분량을 짐작해 숫자를 만들지 않는다"를 더했다. 레시피 재료 줄을 읽는 대화 도구는 지금 없다 (`read_recipes`는 이름·영양 값만).
- 이름으로 레시피 고치기(`update_recipe_by_name`)는 지금 줄을 그대로 실어 저장 검사를 거치므로, 분량 빈 줄이 있는 레시피는 ★14대로 거절된다.

### 13.6 빌드 8 (B3-67 9번, B3-68 8번, B3-72 10번)

- 13.2~13.4 주소는 빌드 8이 부르지 않는다. 분량 빈 줄은 13.4로만 생기므로 **빌드 8만 쓰는 동안에는 생기지 않는다.** 1월 빌드 뒤에만 생긴다.
- 지운 뒤 응답: 레시피·장보기에서 줄이 하나 적을 뿐 모양은 같다.
- 분량 빈 줄을 빌드 8이 받으면 (mobile 코드를 읽어 확인, 고치지 않음):
  - 레시피 보기 `recipe-view-ingredients.tsx`: `amount: null`을 "분량 없음"으로 그린다. 모르는 칸 `amountBlank`·`previousAmount`·`hasBlankAmount`는 쓰지 않는다.
  - 레시피 폼 `recipe-draft.ts`: 분량 칸이 빈 채 열리고, 저장하면 서버가 `required`로 거절해 그 칸 오류가 보인다 (★14와 같은 결과).
  - 장보기 `shopping-format.ts` `formatUsage`: 분량이 null인 쓰임은 분량 없이 이름만. `shopping-item-row`: `no_amount`는 이름만 그린다. `blankAmountRecipeNames`는 쓰지 않는다.

### 13.7 섞임·잠금·테스트

- 다른 사람의 재료 번호: 다섯 주소 모두 200 `not_found` (아무것도 바뀌지 않음). 숫자가 아닌 번호는 400 `invalid_input`. 섞임 검사 표 `scripts/mixing-e2e/endpoints.ts`에 새 주소를 `"call"`로 넣고 `check.ts`에 Y 공격을 더했다.
- 지우기·단위 바꾸기는 레시피 쓰기 잠금(`lockRecipeWrites`)을 먼저 잡아 레시피 저장과 엇갈리지 않는다.
- 테스트: `domain/ingredient-manage.b3-67.test.ts`, `data/ingredient-manage.b3-67.test.ts`·`b3-68`·`b3-72`, `app/api/ingredients/ingredient-manage.b3-67.test.ts`.
- 고친 테스트: `domain/shopping-list.b15.test.ts`(분량 없는 줄에 오류 → 분량 빔 표시), `db/schema.test.ts`(칸 목록), `data/recipes.b18.test.ts`(내보내는 함수 목록), 마이그레이션 스냅숏 세 곳(`migration-b`·`migration-c`·`recipe-meal-move`, 뒤에 생긴 칸 빼기). `db/seed/seed-database.ts`의 옛 모양 시드는 레시피 줄도 SQL로 넣는다 (0046 전 DB에는 새 칸이 없다).

## 14. 묶음 바: 대화 쪽 — 기초대사량 숫자·몸무게 없음 되묻기·대화로 새 재료·새 메뉴 추천 (B3-66·B3-62·B3-64·B3-69, be, 2026-12-11)

- 상태: **구현됨 (main, push 안 함).** 마이그레이션 없음. 실제 AI는 부르지 않고 가짜 AI 테스트로만 확인했다(실제 AI 확인은 14.5).
- 근거: tickets-v3 묶음 바 B3-62·B3-64·B3-66·B3-69, decisions 421~434행(Q-V3-55 A: 새 메뉴 추천은 대화에서), design-v3 56장(`26-talk-body-bmr.md`)·57장(`27-talk-new-ingredient.md`)·59장(`29-talk-new-menu.md`).
- `domain/api-responses.ts`는 바꾸지 않았다. 더한 칸은 모두 선택 칸이다(`?`): `BodyStandardPreview.bmrKcal`, `AssistantProposalLine.dependsOnLineId`.

### 14.1 하루 기준 줄의 기초대사량 숫자 (B3-66)

- 하루 기준 줄(`apply_daily_standard`)의 `outcome.standard`에 `bmrKcal: number`를 더했다. 출처 `bmrSource`(`"entered" | "calculated"`)는 지금처럼 같은 곳에 있다. 값은 공식 추천(8.13)의 `bmr.kcal`과 같다(넣은 값이면 그 값, 계산이면 공식 값, 반올림하지 않음 — 앱이 표시 규칙대로 반올림).
  - 예: `"standard": { "bmrSource": "calculated", "bmrKcal": 1673.75, "warnings": [], "goalReached": false, "remeasureBmr": false, "disclaimer": "...", "numbersShownToUserOnly": false }`
- **AI에게는 가지 않는다.** AI가 받는 도구 결과(`aiViewOfBodyLine`)는 그대로다. `numbersShownToUserOnly`가 참이어도 목록(사용자)에는 온다(8.8과 같은 원칙: 숫자는 사용자에게만).
- 타입은 `bmrKcal?: number`(선택)지만 서버는 하루 기준 성공 줄에 늘 싣는다. 빌드 8은 모르는 칸이라 쓰지 않는다.

### 14.2 몸무게 기록이 없을 때 되묻기 (B3-62)

- **바꾼 것**: `propose_recalculate_daily_standard` 도구 설명만. `no_current_weight`도 `stale_weight`와 같이 AI가 `ask_clarification`으로 지금 몸무게를 묻는다(짐작해 넣지 않음). 답을 받으면 지금 흐름 그대로 몸무게 기록 + 하루 기준 두 줄(8.14). 서버 코드·응답 모양은 그대로다.
- **티켓 전제와 코드가 달랐다 (설계 56.2, 보고함)**: 티켓·설계는 "② 동의가 없으면 `no_current_weight`가 사유로 온다"고 보았지만, 지금 코드는 ② 동의 전이면 **턴 전체**가 `body_ai_consent_required`이고(`proposal.ts`의 `bodyToolGate`, 8.14 동의) AI는 몸 정보 도구를 부르지 않는다. 그래서 ② 동의 전 사용자는 `no_current_weight`를 받지 않는다. ② 설계는 바꾸지 않았다.
- `no_current_weight`가 목록 사유로 오는 경우는 이제 둘뿐: AI가 되묻지 않고 끝냈을 때, 또는 B3-62 전 서버. 앱은 지금처럼 그 사유를 그린다.
- 되묻기 답이 몸무게가 아니거나(예: "몰라") 범위 밖(25kg)이면: 범위 밖은 몸무게 기록 도구가 `invalid_input`(`weightKg out_of_range`)을 AI에게 돌려줘 AI가 다시 묻는다. 끝까지 묻지 않으면 사유 `invalid_input` + `no_current_weight`.
  - **실제 AI 확인 뒤 고침 (리더십 결정, 2026-12-11)**: 실제 AI는 "25킬로"에서 다시 묻지 않고 사유로 끝냈다(14.5 결과). 그래서 두 도구 설명에 문장을 더했다.
    - `propose_record_weight`: "결과가 invalid_input(…, 받는 범위 30~300 kg 밖)이면 값을 짐작해 고치지 않고, 끝내지도 않는다: ask_clarification으로 지금 몸무게를 다시 묻는다(범위를 함께 알린다)."
    - `propose_recalculate_daily_standard`: "물어서 받은 답이 몸무게가 아니거나 함께 부른 몸무게 기록이 invalid_input이면 끝내지 말고 다시 묻는다."
    - 서버 코드와 응답 모양은 그대로다. AI가 그래도 끝내면 지금처럼 두 사유가 온다.
    - **tickets-v3 B3-62 2번("범위 밖이면 줄 없이 지금 거절 규칙과 같은 사유")은 이 결정과 다르다. po가 고칠 몫이다.**
    - 테스트: `body-talk.b3-62-66.test.ts` B3-62 2번(설명 문장, 25킬로 → 다시 묻기 → 73킬로 두 줄, 끝냈을 때의 사유).
    - **다시 확인 (실제 AI, 2026-12-11, a2a1e25)**: "25킬로" 2번 모두 다시 물었다. 예: "25kg은 받을 수 있는 범위(30~300 kg) 밖이에요. 지금 몸무게를 다시 알려 주시겠어요?" 이어서 "73킬로"를 보내면 지금처럼 두 줄(73 kg, 2,280 kcal·146 g)이 나왔다. **통과.**

### 14.3 대화로 새 재료 만들기 (B3-64)

- **켜지는 조건**: 요청 `features`에 `"bundle_ba_chat"`(`BUNDLE_BA_CHAT_FEATURE`, `domain/assistant-ingredient-action.ts`)이 있을 때만 AI에게 `propose_create_ingredient`를 준다. 도구 목록 **맨 뒤**(몸 정보 도구 뒤)라 캐시 앞부분은 그대로다. 없으면(빌드 8) 도구가 없고 그 이름을 불러도 `unknown_tool` — 빌드 8은 새 재료 줄을 받지 않는다. **1월 빌드(F3-60)가 `features`에 `"bundle_ba_chat"`을 더해야 한다.**
- **도구**: `propose_create_ingredient { name, category: "protein" | "carb" | "veg_seasoning", unit: string | null }`. 단위는 사용자가 말했을 때만, 아니면 null(= 분량 없음, 57.0-4). AI는 같은 이름으로 `propose_set_staple`·`propose_update_ingredient`(쿠팡 검색어)를 함께 부른다(도구 설명).
- **줄 `action`** (모두 `domain/assistant-ingredient-action.ts`):

| `type` | 칸 | 뜻 |
|---|---|---|
| `create_ingredient` | `name`(앞뒤 공백 뗌, 40자까지), `category`, `unit: IngredientUnit \| null` | 새 재료 하나. 상시 재고 아님, 쿠팡 검색어는 이름, 영양·묶음 없음 |
| `set_new_ingredient_staple` | `ingredientName`, `isStaple` | 같은 목록 새 재료의 상시 재고 넣기·빼기 |
| `set_new_ingredient_query` | `ingredientName`, `coupangQuery` | 같은 목록 새 재료의 쿠팡 검색어 |

- **기대는 줄**: 아래 두 종류의 줄에는 `dependsOnLineId`(그 새 재료 줄의 `id`)가 있다. 다른 줄에는 칸이 없다. 앱은 이 값으로 "새 재료 줄을 빼면 함께 빠지는 줄"을 그린다(57.2).
  - 예: `lines: [ { id: "line-0", preview: { action: { type: "create_ingredient", name: "간장", category: "veg_seasoning", unit: null }, outcome: { ok: true, ingredient: {...} }, ... } }, { id: "line-1", dependsOnLineId: "line-0", preview: { action: { type: "set_new_ingredient_staple", ingredientName: "간장", isStaple: true }, ... } } ]`
- **순서**: 새 재료 줄 바로 뒤에 그 재료에 기대는 줄들. 재료가 둘이면 새 재료 → 기대는 줄 → 새 재료 → 기대는 줄. 이 묶음은 그 묶음의 첫 줄 자리(AI가 부른 순서)에 오고, 상관없는 줄은 제자리다. AI가 순서를 섞어 불러도 서버가 맞춘다.
- **이름 규칙**: 같은 재료가 있는지는 C-5와 같이 **앞뒤 공백만 뗀 글자 그대로** 본다(DB의 `(user_id, name)` 유일과 같음).
- **사유** (목록 `notes`, 줄 없음):
  - `unsupported_unit`(+ `currentValues: [{ field: "unit", value: "큰술" }]`): 단위가 g·ml·개·모·봉·스쿱·쪽 밖. 단위 글자는 앞뒤 공백·대소문자를 무시하고, `"none"`·`"분량 없음"`·빈 글자는 null로 받는다. AI가 먼저 되묻고, 되묻지 않으면 이 사유(57.3).
  - `ingredient_exists`: 같은 이름 재료가 이미 있음. 새 재료 줄을 만들지 않고 AI는 기존 재료로 상시 재고 도구를 부른다. **목록에 다른 줄이 하나라도 있으면 이 사유는 빠진다.** 다른 줄이 없을 때만 남는다(designer 문구 아직 없음 — 14.6).
  - `invalid_input`(+ `fieldErrors: [{ field: "name", code: "required" | "too_long" }]`): 이름이 비었거나 40자 초과.
- **적용**:
  - 새 재료 줄을 빼고 기대는 줄만 적용하면 그 줄은 거절 `new_ingredient_missing`(57.5-5).
  - 미리 본 뒤 다른 곳에서 같은 이름 재료가 생기면 새 재료 줄은 `changed_since_proposal`(전부 아니면 없음 규칙이라 반쯤 만들어진 것 없음).
  - AI 꺼짐은 지금처럼 403 `ai_disabled`.
- 코드: `data/assistant/tools.ts`(`BUNDLE_BA_TOOLS`), `data/assistant/ingredient-actions.ts`, `data/assistant/actions.ts`·`apply.ts`, `data/assistant/proposal.ts`(`withNewIngredientsFirst`, `dependsOnLineId`).

### 14.4 새 메뉴 추천 (B3-69)

- **되묻기로 온다 (59.0 조건 성립)**: 추천은 `{ clarification: { question }, conversation: { id, turn } }`이고 `question`은 **서버가 지은 글**(59.1 틀)이다. 앱은 지금 되묻기 말풍선을 그대로 쓴다 — 새 칸·새 화면 없음. 빌드 8도 말풍선으로 그리므로 서버는 1월 빌드 전에 나가도 된다(F3-64는 0번으로 닫는 근거).
- **켜지는 조건**: `features`에 `"conversation"`이 있으면 `propose_new_menus`를 준다(되묻기 도구 바로 뒤). 없으면 도구가 없고 불러도 `unknown_tool`.
- **흐름**:
  1. AI가 `read_meal_ratings`로 평가를 읽고, `propose_new_menus { menus: [{ name, meal, reason, ingredients }] }`(후보 3~6개)를 부른다.
  2. 서버가 거른다: 지금 레시피·휴지통 레시피와 같은 이름(공백·대소문자 무시), 후보끼리 같은 이름, 이 대화에서 앞서 보인 메뉴("다른 걸로"), 이유 한 줄 문제(비었음·80자 초과·숫자 있음·의학/다이어트 표현), 싫어하는 재료.
  3. 싫어하는 재료는 일요일 초안과 **같은 지시문**(`DISLIKED_JUDGE_SYSTEM`)으로 판정한다. 싫어하는 재료 문장이 비었으면 부르지 않는다. **판정이 실패하면(시간 초과·형식 오류) 빼지 않는다**(decisions 172행과 같은 규칙). 사용량 종류는 `disliked_check`(마이그레이션 없이 있는 종류를 씀).
  4. 남은 것 앞에서부터 3개로 되묻기 글. 1·2개면 첫 줄 끝에 " 조건에 맞는 메뉴가 더 없었습니다."
  5. 0개면 되묻기가 아니라 **답**(`proposal.answer` = 59.3 문구, 줄·사유 없음, 대화 안 생김).
- **글 모양** (59.1):

```
지금 레시피에 없는 메뉴 3개를 골라 봤습니다.

1. 두부 버섯 덮밥 (점심·저녁)
두부 평가가 좋아 두부를 덮밥으로 먹어 보는 메뉴입니다.

2. 닭가슴살 카레 + 밥 (저녁만)
...

만들어 볼 메뉴의 번호나 이름을 말해 주세요. 예: 2번으로
다른 메뉴를 보려면 "다른 걸로"라고 말해 주세요.
```

  끼니 글자: `lunch_dinner` 점심·저녁, `lunch` 점심만, `dinner` 저녁만, `snack` 간식.
- **고르면**: 이어 말하기("2번으로")에서 AI가 `propose_recipe_draft(source "menu", 그 이름)`을 부르고, 응답은 지금 레시피 초안(B2-22)과 같은 `recipeDraft`다. 서버는 앞 턴 추천 글에서 그 이름의 끼니를 다시 읽어 초안 AI에게 알리고, 초안의 `meals`·`slot`을 추천 끼니로 맞춘다(간식이면 `mainProtein: null`). 추천에 없던 메뉴면 지금처럼 AI가 고른 끼니. 저장 전에는 아무것도 저장되지 않는다.
- **"다른 걸로"**: AI가 추천 도구를 다시 부르고, 서버가 이 대화에서 앞서 보인 메뉴(앞 턴 되묻기 글에서 다시 읽음)를 뺀다.
- AI 꺼짐·AI 동의 전: 지금 대화 거절과 같다(403 `ai_disabled`·`ai_consent_required`).
- 코드: `domain/menu-recommendation.ts`(글 짓기·다시 읽기·이유 검사), `data/assistant/menu-recommendation.ts`(도구·거르기), `data/ai/menu-dislike-judge.ts`(판정 호출), `data/assistant/proposal.ts`, `data/assistant/recipe-draft.ts`(끼니).

### 14.5 실제 AI 확인이 필요한 것 (가짜 AI로만 확인함)

- B3-62 5번: 몸무게 기록 없음 상태에서 "기준 다시 계산해 줘" → 되묻는가, 답("73킬로") 뒤 두 줄인가, 이상한 답에 다시 묻는가 (각 2번).
- B3-64 6번: "간장 상시 재고에 넣어 줘"(간장 없음), "간장 ml로 상시 재고", "맛술이랑 식초도", "간장 큰술로" 네 문장 (각 2번) — 새 재료 + 같은 이름 기대는 줄을 부르는가, 단위를 짐작하지 않는가, 큰술에서 되묻는가.
- B3-69 6번: "새 메뉴 추천해 줘" 3번 + 1번의 비슷한 말 비교 — 평가를 먼저 읽는가, 추천 도구를 혼자 부르는가, 이유에 숫자·의학 표현을 넣지 않는가, "2번으로"에서 정확한 이름으로 초안을 부르는가.
- B3-66은 서버 값만이라 실제 AI 확인이 필요 없다.

**결과 (실제 AI, 2026-12-11, be, decisions 437행).** 개발 서버(깨끗한 worktree 695e592, `next dev -p 3200`, 개발 DB)와 `~/jipbap-dev` 계정으로 했다. 요청 `features`는 1월 빌드가 보낼 `["bundle_ga_chat","conversation","body_info","bundle_ba_chat"]`, `viewedWeek` 2026-12-07, `selectedDay` 2026-12-11이다. 할 일은 적용하지 않았다. 전체 사용량·되돌리기는 16.5 결과 끝에 있다.

- 준비: ② 동의(2026-12-07), 몸무게 기록 6줄을 모두 지움(`currentWeight: null`). 끝난 뒤 건강 앱 주소로 6줄을 그대로 되돌리고 ②를 거뒀다.
- **B3-62 (5번)**: 통과, 관찰 1.
  | 문장 | 1번째 | 2번째 |
  |---|---|---|
  | "기준 다시 계산해 줘" | 되묻기 "기준을 다시 계산하려면 지금 몸무게가 필요해요. 지금 몸무게가 몇 kg인가요?" | 같은 뜻 (4번 모두 되물음) |
  | → "73킬로" | 두 줄: `record_weight` 2026-12-11 73 kg + `apply_daily_standard` 2,280 kcal·146 g (`bmrKcal` 1,662.5) | 같음 |
  | → "몰라" | 다시 되묻기 "체중계로 한 번 재서 알려 주시겠어요? (예: 72.4킬로)" | — |
  | → "25킬로" (범위 밖) | 되묻지 않고 끝냄: 사유 `invalid_input`(`weightKg out_of_range`) + `no_current_weight` | — |
  - 이상한 답은 두 가지를 한 번씩 했다("몰라", "25킬로"). 관찰: 25킬로에서는 다시 묻지 않고 14.2의 "끝까지 묻지 않으면" 사유로 끝났다. 1번뿐이라 늘 그런지는 모른다.
  - 맨 처음 1번은 `features`에 `body_info`를 빼고 보내 `out_of_scope`가 나왔다(be 실수, 호출 수에는 넣음).
- **B3-64 (6번)**: 통과. 간장·맛술·식초는 계정에 없다.
  | 문장 (각 2번) | 결과 (2번 같음) |
  |---|---|
  | "간장 상시 재고에 넣어 줘" | `create_ingredient` 간장·veg_seasoning·`unit: null` → `set_new_ingredient_staple`(`dependsOnLineId: line-1`). 단위를 짐작하지 않음 |
  | "간장 ml로 상시 재고" | 같은 두 줄, `unit: "ml"` |
  | "맛술이랑 식초도" (첫 문장) | 되묻기 "맛술과 식초를 어떻게 할까요? 상시 재고에 넣을지…" — 앞 문맥이 없어 되물음. 2번째에 "상시 재고에 넣어 줘"로 이으면 맛술 새 재료 → 기대는 줄 → 식초 새 재료 → 기대는 줄 순서 |
  | "간장 큰술로" | 되묻기. 2번 모두 "큰술은 단위로 쓸 수 없다, g·ml·개·모·봉·스쿱·쪽 또는 분량 없음"을 함께 물음 (`unsupported_unit` 사유까지 가지 않음) |
  - 티켓 6번의 "간장 있음"(`ingredient_exists`)은 리더십이 준 네 문장에 없어 하지 않았다.
- **B3-69 (6번)**: 통과, 관찰 1.
  - "새 메뉴 추천해 줘" 3번과 비슷한 말 "요즘 안 먹어 본 메뉴로 뭐 만들어 볼까?" 1번은 모두 59.1 틀의 서버 글(3개)로 왔다. 4번 모두 첫 후보는 "닭가슴살 카레 + 밥"이었고, 나머지는 두부 계란 덮밥, 연어 포케 + 밥, 연어 덮밥, 소고기 양파 덮밥, 연어 계란 덮밥이었다. 이유에는 숫자도, 의학·다이어트 표현도 없었다(예: "닭은 스테이크만 있어 다른 조리법으로 골랐습니다.").
  - 매 턴 AI 호출이 2번이었다(첫 호출 출력 49~57토큰, 둘째 323~653토큰). 그래서 평가를 읽은 뒤 추천 도구를 부른 것으로 **보인다**. 도구 이름은 로그에 남지 않아 **미확인**이다. 이유 글은 평가보다 지금 레시피를 근거로 들었다.
  - "2번으로"(비슷한 말 대화): 이름은 `recipeDraft` "소고기 양파 덮밥 + 밥"이었고 `meals: [lunch, dinner]`로 추천 끼니와 같았다. 관찰: 추천 이름 뒤에 " + 밥"이 붙었다.
    - **고치지 않음 (리더십 지시 3번의 조건)**: 점심·저녁 레시피 이름은 "… + 밥"이 관례다. 근거는 둘이다. 하나는 초안 지시문(`RECIPE_DRAFT_SYSTEM`)의 "점심·저녁이면 그 이름 뒤에 ' + 밥'만 붙인다"·"점심·저녁은 '… + 밥' 꼴 이름"이다. 다른 하나는 시드 레시피 이름("두부 김치찌개 + 밥", "제육볶음 + 밥" 등)이다. 그래서 추천 이름(서버 글)과 초안 이름은 " + 밥"만큼 다르다. 추천 글에 " + 밥"을 붙일지는 designer 판단이다. 추천에는 "닭가슴살 카레 + 밥"처럼 붙은 것과 "두부 계란 덮밥"처럼 안 붙은 것이 섞여 있다.
    - **고침 (리더십 결정 2026-12-11, designer D3-37 (나) 222c279)**: 위 "고치지 않음"을 바꾼다. 이름에 밥이 든 메뉴(덮밥·볶음밥·비빔밥·주먹밥·김밥·리조또 등)는 초안 이름에 " + 밥"을 붙이지 않는다. 그 밖의 점심·저녁은 "… + 밥" 그대로다. 고친 곳은 16.5 끝 "밥 메뉴 이름 고침"이다.
    - 현미밥 확인: 그 초안의 `amount: 1` 기존 재료 둘은 개발 DB에서 id 201 = 현미밥(개), id 205 = 양파(개)였다. 밥은 한 번만 들어갔다(덮밥의 밥 = 현미밥 1개, 맞음).
- **고친 뒤 다시 확인 (실제 AI, 2026-12-11, be, a2a1e25, 심바 허락 약 15요청)**: B3-62는 14.2(통과), B3-58은 16.5를 본다.
  - 회귀 확인:
    - B3-57 "이번 주 단백질 하루 평균 얼마야?": 155.5 g, 일요일 뺀 6일. 통과.
    - B3-64 "간장 상시 재고에 넣어 줘": 새 재료(unit null) + 기대는 줄. 통과.
    - B3-62 "73킬로": 두 줄. 통과.
  - 사용량: 요청 14번, `ai_usage` 28줄(assistant 15, assistant_turn 6, recipe_draft 7), 약 **$0.32**.
  - 되돌리기: 몸무게 6줄을 건강 앱 주소로 되돌렸다(saved 6). ②를 거뒀다. 대화 23·24를 지웠다.

### 14.6 남은 것·테스트

- `ingredient_exists`가 혼자 남을 때의 문구는 design-v3에 아직 없다(designer).
- 섞임 검사 스크립트(`scripts/mixing-e2e`)는 고치지 않았다. 새 주소가 없고, 두 사용자 확인은 route 테스트에 있다.
- `ASSISTANT_SYSTEM`은 그대로다. 안내는 도구 설명에 있어, 도구 목록이 바뀐 요청에서 캐시가 한 번 새로 쓰인다.
- 테스트: `app/api/conversations/body-talk.b3-62-66.test.ts`, `new-ingredient.b3-64.test.ts`, `new-menu.b3-69.test.ts`, `domain/menu-recommendation.b3-69.test.ts`. 공용 묶음 `app/api/_shared/testing/talk-kit.ts`. 고친 테스트: `body-info.b3-44.test.ts`(`bmrKcal`, 도구 순서), `conversation-flow.b3-38.test.ts`(도구 순서).

## 15. 묶음 바: 사진으로 영양 채우기·AI 동의 버전 올림 (B3-70·B3-71, be, 2026-12-11)

근거: `docs/tickets-v3.md` 바-6, decisions 432행(Q-V3-56 A), ★ 팀 기본값 8·13, design-v3 60장(`docs/design-v3/30-photo-nutrition.md`). 실제 AI는 부르지 않았다. 판독은 가짜 Claude 클라이언트와 고정 답으로 확인했다(15.7).

### 15.1 AI 동의 문구 버전 `2026-12-11` (B3-71, `domain/ai-consent.ts` 세 단계)

| 단계 | `AI_CONSENT_VERSIONS` | `AI_CONSENT_VERSION` | `AI_PHOTO_CONSENT_VERSIONS` | 언제 |
|---|---|---|---|---|
| 1 (이번 커밋) | `2026-12-07`, `2026-12-11` | `2026-12-07` | `2026-12-11` | 묶음 바 서버 운영 반영과 같은 push(decisions 436행 순서: fe 보고 → qa 점검 → be push → 파이프라인). PO3-10과 묶지 않는다. **운영 반영 끝 2026-12-11** (아래 기록). 빌드 8은 그대로 된다 |
| 2 (앱) | 그대로 | 그대로 | 그대로 | 1월 빌드(F3-67)가 새 문구와 `2026-12-11`을 보낸다 |
| 3 | `2026-12-11` | `2026-12-11` | `2026-12-11` | **심바가 1월 빌드를 깐 뒤 따로 허락**. 아직 하지 않음 |

- 1단계 동안: 옛 버전(`2026-12-07`)에만 동의한 사람은 대화·초안·일요일 판정·싫어하는 재료 검사가 그대로 되고(`aiConsent.required: false`), **사진 판독만** 403 `ai_reconsent_required`다(★13).
- 3단계 뒤: 옛 버전에만 동의한 사람은 `required: true` + `agreedVersion: "2026-12-07"` → 앱은 다시 동의 판 2(design-v3 60.7), 다음 AI 사용 전에 한 번 동의. 빌드 8은 `version`이 앱 문구보다 새것이라 33.1 "앱을 업데이트해 주세요". 빌드 8이 옛 버전으로 동의를 보내면 400 `invalid_input`(B3-47과 같은 방식). 시험 서버 흉내: `app/api/ingredients/nutrition-photo/stage3.b3-71.test.ts`.
- 1단계 날짜: 이 커밋은 2026-12-11. 운영에 나가는 날은 push 날(심바 허락)이고, 나가면 이 줄에 적는다. 3단계 날짜도 그때 적는다(B3-71 7번).
- **운영 반영 기록 (2026-12-11, be)**: 심바 허락(decisions 436행), qa push 전 점검 c8f8f7f 12항목 통과(qa-report-v3, 650b776). origin/main `70dec79..650b776` push(묶음 바 서버 B3-59·B3-67·B3-68·B3-72·B3-62·B3-64·B3-66·B3-69·B3-70·B3-71 1단계·B3-57·B3-58·B3-60·B3-61·B3-73, fe F3-61·F3-63·F3-69 등 문서·테스트 포함). 파이프라인 실행 `48744850163` 전 단계 성공: 표준 검사 3개 → 백업 `production-2026-12-11_173453-650b776.tar.gz.age`(artifact 16499629917) → `[plan] 적용할 마이그레이션 2개 (0046_recipe_ingredients_previous_amount, 0047_ai_usage_photo_read)`·`[migrate] 새로 적용 2개, 지금까지 적용 48개`(시드 새로 넣은 것 0) → Vercel 배포 → 배포 점검. 배포 뒤 운영 확인: 가입 동의 `2026-12-10`으로 한 이메일 신청은 400 `APPLICATION_INVALID` `terms`/`outdated_version`(같은 이메일 로그인 401 `INVALID_EMAIL_OR_PASSWORD`로 계정이 생기지 않은 것 확인), 로그인 없이 `GET /api/ingredients/manage`·`POST /api/ingredients/nutrition-photo`는 401 `unauthenticated`. 3단계는 아직 하지 않음(날짜 없음).
- B3-71 5번(`TERMS_VERSION`이 함께 오를 때): 이번 커밋은 `TERMS_VERSION`을 건드리지 않는다. PO3-10이 처리방침을 고쳐 올리면 받는 목록은 ★9대로 새 버전 하나다(그 일은 PO3-10과 같은 커밋 묶음에서 be가 한다).

### 15.2 `GET /api/me`의 `aiConsent.agreedVersion`과 다시 동의 사유

- `aiConsent: { required, version, agreedVersion }`. `agreedVersion`은 **거두지 않은 AI 동의 가운데 가장 새 문구 버전**이다(받는 목록 밖의 옛 버전도 그대로). 동의한 적이 없거나 거뒀으면 `null`.
  - 시각이 아니라 버전 글자 순서로 고른다. 빌드 8이 다른 기기에서 옛 버전을 나중에 보내도 새 버전 동의가 가려지지 않는다.
  - 앱(1월 빌드)은 `agreedVersion < 앱 문구 버전`이면 사진을 보내기 **전에** 다시 동의 판 1을 보인다(design-v3 60.7 be 요청). `null`이면 보통 동의 시트.
  - 타입: `MeView.aiConsent.agreedVersion?: string | null` (`domain/api-responses.ts`). 서버는 늘 보낸다. 선택 칸인 것은 앱의 시험용 가짜 값(`mobile/src/testing/fake-server.ts` 등)을 이 커밋에서 건드리지 않기 위해서다. fe가 가짜 값을 고친 뒤 필수 칸으로 바꿔도 된다.
- 새 거절 사유 `ai_reconsent_required` (403): 사진 판독 주소만 보낸다. 검사 순서는 세션·승인 → `ai_disabled` → `ai_consent_required`(받는 목록 안의 동의 없음) → `ai_reconsent_required`(사진 버전 동의 없음). 어느 거절이든 본문(사진)을 읽기 전에 끝나고 AI를 부르지 않는다.

### 15.3 `POST /api/ingredients/nutrition-photo` (B3-70)

| 항목 | 값 |
|---|---|
| 입구 | 세션 + 승인됨 + AI 켜짐 + AI 동의 + 사진 버전 동의 (`runPhotoAiApi`, `app/api/_shared/ai-guard.ts`) |
| 본문 | `{ unit: "g"\|"ml"\|"개"\|"모"\|"봉"\|"스쿱"\|"쪽", photo: { mediaType: "image/jpeg"\|"image/png", base64: string } }`. `unit`은 폼에서 고른 새 재료의 단위(분량 없음 `"none"`은 400 — 그 단위는 영양 칸이 없다, design-v3 60.1) |
| 크기 | 사진은 풀어서 **3 MiB**(3,145,728바이트)까지, 본문은 **4.3 MB**까지(이 주소만, 다른 쓰기 주소는 16 KB 그대로). 앱은 HEIC를 JPEG로 바꾸고 회전을 그림에 반영한 뒤 긴 변 1568 px 안팎으로 줄여 보낸다(보통 수백 KB). Vercel 함수 본문 한도 4.5 MB, Claude 사진 한도 5 MB 안이다 |
| 400 `invalid_input` | 본문 모양이 틀림(단위·형식·`photo` 없음, `photo`가 객체가 아님) |
| 413 `payload_too_large` | 본문 4.3 MB 넘음 |
| 403 | `ai_disabled` · `ai_consent_required` · `ai_reconsent_required` (15.2) |
| 200 결과 | 아래 표. 타입 `PhotoNutritionResult`(`domain/photo-nutrition.ts`), `NutritionPhotoResponse`(`domain/api-responses.ts`) |

| 결과 | 모양 | 앱 (design-v3) |
|---|---|---|
| 읽음, 같은 기준 | `{ ok: true, result: "read", read, label, ingredientBasis, conversion: "same", values }` (`values` = `read`) | 60.4 기준 줄 "그대로 넣었습니다" |
| 읽음, 바꿔 넣음 | `conversion: "converted"`, `values` = 재료 기준으로 바꾼 값(소수 둘째 자리 반올림) | 60.4 "…당으로 바꿔 넣었습니다" |
| 읽음, 못 바꿈 | `conversion: "not_convertible"`, `values: null`, `fillableUnit: "g"\|"ml"\|null` (그 단위로 고르면 채울 수 있음) | 60.5 "기준을 바꿀 수 없음" (+ `fillableUnit`이 있으면 단위 권유) |
| 일부만 읽음 | `{ ok: true, result: "partial", read: { kcal, proteinG, carbG, fatG } }` (못 읽은 값은 `null`), 채울 값 없음 | 60.5 "네 값 중 일부만 읽음" |
| `{ ok: false, reason: "unreadable" }` | 표가 아님·흐림·잘림, 네 값 모두 못 읽음, 기준(무엇당인지)을 못 읽음, 값이 범위 밖(음수, kcal 10,000·g 1,000 초과 — 바꾼 값 포함) | 60.5 "영양성분표를 읽지 못했습니다" |
| `{ ok: false, reason: "photo_unsupported" }` | 사진이 JPEG·PNG 서명이 아님, 밝힌 `mediaType`과 다름, base64가 깨짐·빔, 3 MiB 넘음, 파일 구조가 깨짐 | 60.5 "이 사진은 보낼 수 없습니다" |
| `{ ok: false, reason: "ai_failed" }` | AI 서비스 오류·시간 넘음(서버 50초)·거절·형식 오류·키 없음 | 60.5 "사진을 읽지 못했습니다. 잠시 뒤…" |

- `read`: AI가 표에서 읽은 숫자 그대로(서버가 고치지 않음). `label`: `{ text, weight: { amount, unit: "g"\|"ml" } \| null, count: { amount, unit } \| null }` — `text`는 표의 기준 글 그대로(예 `1회 제공량(1스쿱 30 g)`), 기준 줄의 `{…}` 자리에 쓴다. `ingredientBasis`: `{ amount, unit }` — 재료 쪽 기준(`100 g`, `100 ml`, `1스쿱`), 15.6 영양 기준 칸과 같다.
- 예시 (단위 g, 표 "1회 제공량(1스쿱 30 g)" 120 kcal·탄수 3·단백질 24·지방 1.5):
  ```json
  { "ok": true, "result": "read",
    "read": { "kcal": 120, "proteinG": 24, "carbG": 3, "fatG": 1.5 },
    "label": { "text": "1회 제공량(1스쿱 30 g)", "weight": { "amount": 30, "unit": "g" }, "count": { "amount": 1, "unit": "스쿱" } },
    "ingredientBasis": { "amount": 100, "unit": "g" },
    "conversion": "converted",
    "values": { "kcal": 400, "proteinG": 80, "carbG": 10, "fatG": 5 } }
  ```
  같은 사진을 단위 `스쿱`으로 보내면 `conversion: "same"`, `values` = `read`, `ingredientBasis: { amount: 1, unit: "스쿱" }`. 단위 `개`면 `not_convertible`, `fillableUnit: "g"`.
- 출처 칸 "제품 포장 표기"는 앱이 채운다(design-v3 60.4). 서버는 출처 글을 주지 않는다.

### 15.4 환산 규칙 (B3-70 3번: AI는 환산하지 않는다)

- AI에게는 표의 숫자와 기준(글·무게/부피·낱개)을 **그대로 옮기라**고만 시킨다. 표에 기준 열이 여럿이면 재료 단위와 같은 종류의 열을 고르게 한다(고르는 것은 사진에 있는 숫자를 고르는 것이라 환산이 아니다).
- 서버(`domain/photo-nutrition.ts` `photoNutritionResultOf`)가 재료 기준으로 바꾼다. 재료 기준은 g·ml면 100, 그 밖은 1단위(`nutritionBasisOf`).
  - 재료 g·ml: 표 기준에 같은 단위의 무게·부피가 있어야 한다. 값 × (100 ÷ 표의 양).
  - 재료 낱개(개·모·봉·스쿱·쪽): 표 기준에 같은 낱말의 낱개가 있어야 한다. 값 × (1 ÷ 표의 낱개 수). 표의 "봉지"는 "봉"으로 본다.
  - 무게 ↔ 부피, 무게 ↔ 낱개, 다른 낱개끼리는 바꾸지 않는다(비중·한 개 무게를 지어내지 않는다, design-v3 60.0-3).
- 네 값 중 하나라도 못 읽으면 채울 값을 주지 않는다(15.6 "모두 넣거나 모두 비움").

### 15.5 사진을 남기지 않음·위치 정보·섞임 (B3-70 1·7번)

- **집밥 서버는 사진을 저장하지 않는다.** 요청 메모리에서 base64를 풀어 검사하고, 정보를 뗀 사진을 Anthropic(Claude Sonnet 5.5, 다른 AI와 같은 곳)에 한 번 보낸 뒤 버린다. DB·파일·로그 어디에도 사진과 읽은 값을 남기지 않는다. 로그에는 토큰 수와 실패 사유 이름만 남는다. 바뀌는 표는 `ai_usage` 한 줄뿐이다(테스트: 모든 표의 줄 수를 앞뒤로 비교). Anthropic 쪽 보관은 다른 AI 호출과 같고, 처리방침 4장 Anthropic 줄이 다룬다(PO3-10 대조).
- **위치 정보(EXIF)**: 앱이 떼고 보낸다(design-v3 60.2, F3-65). 서버도 AI로 보내기 전에 한 번 더 뗀다 — JPEG의 APP1(Exif·XMP, GPS가 여기 든다)·APP13(IPTC)·주석, PNG의 eXIf·tEXt·zTXt·iTXt. 그림 데이터는 바꾸지 않는다(다시 압축하지 않음). APP1과 함께 회전 정보도 빠지므로 앱은 회전을 그림에 반영해 보낸다.
- **AI 사용량**: 호출마다 `ai_usage`에 종류 `photo_read`로 한 줄(B3-70 6번). DB 검사 조건에 이 종류를 더하는 마이그레이션 **0047**(`0047_ai_usage_photo_read.sql`, 검사 조건만 넓힘)이 있다. **아직 어느 DB에도 적용하지 않았다.** 적용 전 DB에서는 사진 판독 자체는 되고 사용량 한 줄만 남지 않는다(`recordAiUsage`가 실패를 삼킨다). 운영 적용은 이 코드의 push와 함께.
- **섞임 검사**: 해당 없음. 사용자 번호를 받지 않고, 사용자 데이터(재료·레시피)를 읽지도 쓰지도 않는다. `scripts/mixing-e2e/endpoints.ts`에 skip으로 적었다. 두 사용자 동의 상태가 섞이지 않는 것은 route 테스트에 있다(15.8).

### 15.6 빌드 8 (바 공통 사실 4)

- 새 주소는 빌드 8이 부르지 않는다. `/api/me`의 `aiConsent`에 칸 하나가 더해질 뿐이라 빌드 8은 무시한다. 1단계에서 `AI_CONSENT_VERSION`은 그대로라 빌드 8의 대화·초안·일요일 AI는 지금처럼 된다(`ai-access.b3-13.test.ts`, 이 장의 테스트). 그래서 1단계는 1월 빌드 전에 나가도 빌드 8이 깨지지 않는다.
- E2E 서버의 가짜 AI 대본에 `photoReads`를 더했다(`data/ai/e2e-ai-script.ts`): `[{ unit?, fail?, output? }]`, 요청 단위와 같은 첫 항목(단위 없으면 아무 단위). `output`은 15.4의 AI 답 모양(`PhotoNutritionModelOutput`). F3-65 Maestro용.
- (2026-12-14) 가짜 AI 대본의 세 목록(`proposals`·`recipeDrafts`·`photoReads`) 항목마다 `delayMs`(선택, 0~30000 정수 ms)를 더했다. 그만큼 기다린 뒤 답하거나 실패한다(대화는 AI 호출마다). F3-65 60.3 "읽는 중" 화면을 Maestro로 찍으려는 것이다. 가짜 AI 안에만 있어 운영·개발 서버의 실제 AI 길에는 없다(`data/ai/e2e-ai-script.test.ts` "대본 항목의 delayMs": 대본 변수가 없으면 가짜 AI 자체가 null, E2E 서버가 아니면 기다리기 전에 오류, 서버 코드에서 `delayMs`를 읽는 곳은 이 파일 하나).

### 15.7 실제 AI 확인이 필요한 것 (가짜로만 확인함, 심바 허락 뒤)

- B3-70 4번: 시험 사진 5장(현미밥·단백질 파우더·두부·고추장·올리브유 라벨) 각 1번 — 읽은 네 값·기준 글이 라벨과 같은가, 대조표를 이 절에 적는다. 사진은 아직 없다(공개 이미지나 심바 제공, 출처 적음).
- 나쁜 사진 3장: 영양표가 아닌 사진(앞면), 흐린 사진, 표가 잘린 사진 → `unreadable`이고 숫자를 만들지 않는가.
- 기준 열이 둘인 표(100 g당 + 1회 제공량당)에서 재료 단위에 맞는 열을 고르는가(g 한 번, 스쿱 한 번).
- 회전된(옆으로 찍은) 사진 한 장: 회전 정보를 뗀 사진을 읽는가.
- 지연·비용: 한 장 판독의 응답 시간과 토큰(긴 변 1568 px 사진이면 **입력 약 3,830토큰**: 실제 AI 확인 값이고 사진과 지시문을 합친 것이다. 처음 어림은 가로×세로÷750로 약 2,500이었다)을 적는다. 50초 안에 끝나는가. effort는 `medium`으로 두었다(숫자 옮기기라 높일 이유가 없다고 봄, 실제로 틀리면 올린다).

**결과 (실제 AI, 2026-12-11, be, decisions 437·438행).** 개발 서버, `~/jipbap-dev`. 먼저 AI 동의 `2026-12-11`에 동의했다(`agreedVersion` 2026-12-11).

- **사진 만들기 (앱이 할 일과 같게)**: 심바 사진 `~/jipbap-label-photos/IMG_0073.HEIC`(곰곰 만능두부, 5712×4284)를 macOS `sips -s format jpeg -s formatOptions 85 -Z 1568`로 JPEG로 바꿨다. 결과는 1568×1176이고 EXIF orientation 6이었다. 이어서 sharp `rotate()`(EXIF 회전 반영)로 세웠다. 그 결과 1176×1568이고, 메타데이터는 없고, JPEG 품질 85, 226 KB다. 사진과 가공본은 저장소 밖(be의 scratchpad)에만 두었다.
- **라벨 값** (리더십이 읽은 값): 1개(300 g)당 295 kcal, 탄수 9.8 g, 지방 17 g, 단백질 25 g.

| 사진 | 단위 | 결과 | 기준 글 | 값 | 판정 | 시간 | 입력/출력 토큰 |
|---|---|---|---|---|---|---|---|
| 두부 (세움) | g | `read` `converted`, 기준 100 g | "1개(300 g)당" | 98.33 kcal·단백질 8.33·탄수 3.27·지방 5.67 (= 라벨 ÷ 3) | 통과 | 4.7 s | 3,830 / 108 |
| 두부 (세움) | 개 | `read` `same`, 기준 1개 | "1개(300 g)" | 295·25·9.8·17 | 통과 | 2.0 s | 3,831 / 107 |
| 흐림 (sharp `blur(9)`) | g | `unreadable` | — | 숫자 없음 | 통과 | 1.6 s | 3,830 / 97 |
| 표 잘림 (위 930 px만, kcal 줄과 탄수 줄 윗부분만 보임) | g | `unreadable` | — | 숫자 없음 (`partial`도 아님) | 통과 | 2.7 s | 2,906 / 97 |
| 옆으로 (세운 사진을 90° 돌리고 회전 정보 없음) | g | `read` `converted` | "총 내용량 600 g(300 g X 2개) 1개(300 g)당" | 98.33·8.33·3.27·5.67 | 읽힘 | 2.1 s | 3,830 / 127 |

- 회전: 앱이 회전을 반영한 사진(세움)은 읽힌다. 회전 정보 없이 옆으로 누운 사진도 읽혔다.
- 지연: 모두 50초보다 훨씬 짧다(최대 4.7 s). 입력 토큰은 약 3,830(1568 px 사진)이다. 처음 어림 2,500보다 많은데, 지시문이 함께 들어가기 때문으로 본다. 위 줄의 어림도 이 값으로 고쳤다. 한 장에 약 $0.0087이다.
- **현미밥·단백질 파우더·고추장·올리브유: 미확인, 1월 빌드 실기기에서 확인한다** (리더십 결정 2026-12-11: 실제 AI 사진 확인은 두부 1장으로 끝냄). 공개 라벨 이미지를 찾지 못했다. 웹 검색에 쓸 만한 이미지가 나오지 않았고, Open Food Facts 검색 API는 로그인한 사용자만 쓸 수 있었다(HTML 안내 페이지가 돌아옴). 기준 열이 둘인 표(g 한 번, 스쿱 한 번)도 그래서 하지 않았다. 앞면 사진(영양표 아님)도 하지 않았다(리더십 목록 밖).

### 15.8 테스트

- `domain/photo-nutrition.b3-70.test.ts`: 파일 서명, 정보 떼기(JPEG·PNG, 깨진 파일), 환산(같음·바꿈·낱개·봉지·못 바꿈·g↔ml), 읽지 못함·일부·범위 밖·AI 실패. 다섯 시험 라벨 꼴의 고정 답 포함.
- `domain/ai-consent.b3-71.test.ts`: 1단계 상수와 늘 지키는 것(사진 버전 ⊂ 받는 목록).
- `app/api/ingredients/nutrition-photo/nutrition-photo.b3-70-71.test.ts`: 거절 셋(AI 꺼짐·동의 없음·옛 버전만 — 대화는 됨), 새 버전 동의와 `agreedVersion`, AI로 간 사진에 위치 정보 없음, 환산, `photo_read` 사용량, 아무것도 저장 안 함, 사진 형식·크기·본문 모양, 두 사용자.
- `app/api/ingredients/nutrition-photo/stage3.b3-71.test.ts`: 3단계 흉내(옛 버전 동의자 `required: true`·대화·사진 모두 `ai_consent_required`, 빌드 8의 옛 버전 동의 400, 새 버전 다시 동의 뒤 모두 됨).
- 고친 테스트: `app/api/assistant/ai-access.b3-13.test.ts`·`app/api/me/me.b3-03.test.ts`(`agreedVersion`), `app/api/_shared/api-json.test.ts`(새 사유), `data/ai/e2e-ai-script.test.ts`(`photoReads`).

## 16. 묶음 바: 서버 고침과 테스트 도구 — 하루 평균 답·초안 영양·가짜 AI 사용량·qa 스크립트 (B3-57·B3-58·B3-60·B3-61, be, 2026-12-11)

실제 AI 호출은 하지 않았다(리더십 지시). 가짜 AI로 확인했다. 실제 AI 확인 목록은 16.5에 있다.

### 16.1 "이번 주 단백질 하루 평균" 답 (B3-57, C-12)

**원인 (4번): C-12의 추정이 맞았다.** 대화 AI는 `read_week_plan`으로 날마다의 합계만 받았다. 답 검사(B2-30, `domain/assistant-answer.ts`)는 답에 나온 숫자가 읽기 도구 결과에 있어야 통과시킨다. 그리고 지시문(READ_NOTE)은 "계산해서 새 숫자를 만들지 않는다"고 한다. 그래서 AI가 평균을 계산해 말하면 `answer_unverified`로 막혔다. 막히지 않으려면 날마다 값을 늘어놓는 수밖에 없었다. 테스트 `data/assistant/week-average.b3-57.test.ts`의 "원인 재현"이 고치기 전 도구 결과로 평균 숫자가 막히는 것을 보여 준다.

**고침**: 서버가 평균을 계산해 도구 결과에 넣는다. `read_week_plan`의 `plan.dailyAverage`(`domain/week-daily-average.ts`의 `weekDailyAverage`)다. 숫자가 도구 결과에 있으므로 답 검사를 통과한다. 도구 설명에는 다음을 더했다. 하루 평균을 물으면 이 숫자 **하나**를 그대로 답한다. 날마다 값을 나열하지 않는다. 뺀 날이 있으면 그렇다고 함께 말한다. `null`이면 평균을 낼 수 없다고 답한다.

```ts
plan.dailyAverage: {
  countedDays: string[];   // 평균에 넣은 날
  skippedDays: string[];   // 뺀 날
  kcal: number; proteinG: number; carbG: number | null; fatG: number | null;  // 소수 첫째 자리
} | null
```

**규칙 (2번)**

| 날 | 평균에 넣나 | 이유 |
|---|---|---|
| 판정한 날 (`status` met·missed, 세 끼가 모두 레시피) | 넣음 | 앱 하루 상태가 보이는 그날 합계(`days[].totals`)를 그대로 쓴다 |
| 판정 제외 날 (외식·스킵·치팅이 하나라도 있음) | 뺌 → `skippedDays` | 그 끼니의 실제 양을 몰라 합계가 실제보다 작다. 앱도 그날을 판정하지 않는다 |
| 식단이 없는 주 | — | `plan: null`이라 평균도 없다 (3번) |
| 넣을 날이 0일 (모두 판정 제외) | — | `dailyAverage: null`. 숫자를 만들지 않는다 |

- 탄수·지방은 넣는 날 가운데 하루라도 값이 없으면(옛 레시피) `null`이다.
- 두 끼 레시피는 하루 합계가 이미 한 끼 몫이다(B3-25). 그래서 따로 손대지 않는다.

**계산 예** (`domain/week-daily-average.b3-57.test.ts`)

| 날 | 상태 | kcal | 단백질 g |
|---|---|---|---|
| 12-07 월 | met | 1,800 | 170 |
| 12-08 화 | met | 1,790 | 168 |
| 12-09 수 | missed | 1,645 | 118 |
| 12-10 목 | met | 1,820 | 171 |
| 12-11 금 | missed | 1,645 | 125 |
| 12-12 토 | met | 1,805 | 166 |
| 12-13 일 | 판정 제외 (치팅) | 900 | 60 |
| **평균** (6일) | | **1,750.8** | **153** |

단백질 평균 = (170 + 168 + 118 + 171 + 125 + 166) ÷ 6 = 918 ÷ 6 = 153. 일요일은 `skippedDays`로 간다.

**6번 (빌드 8)**: 바뀌는 앱 화면이 없다. 도구 결과(서버 안)와 도구 설명만 바뀌었다. 앱이 받는 응답 모양은 그대로다.

### 16.2 레시피 AI 초안의 영양이 낮게 나옴 (B3-58, C-13, OBS-GA-3)

**원인 (1번)**: 계산 쪽은 맞다. 서버는 초안의 재료 줄로 시드 영양 값 × 분량을 더한다(B2-27 `estimateRecipeFormNutrition`). 낮은 이유는 **들어간 재료와 분량**에 있다.

| 사례 | 원인 분류 | 내용 |
|---|---|---|
| "닭갈비 + 밥" 지방 3 g (api-v2 10.15 1번: 350 kcal, 다른 실행 403 kcal·지방 3 g) | **분량이 빔** + 재료 선택 | 양념·기름이 기존 재료의 "분량 없음" 품목(고추장·다진마늘·올리브유, SPEC이 단위를 정하지 않은 5개)으로 들어갔다. "분량 없음" 품목은 설계상 계산에 넣지 않는다. 그리고 AI가 주재료로 기존 재료 **닭가슴살**(100 g당 지방 0.97 g)을 골랐다. 닭가슴살 150 g + 양파 0.5개 + 현미밥 1개 = 349.95 kcal, 지방 2.6 g. 테스트가 이 값을 재현한다 |
| OBS-GA-3 닭조림 (562 kcal·단백질 6 g) | **분량이 빔** | 글에 닭가슴살 분량이 없었다. AI가 기존 재료(단위 g)의 `amount`를 `null`로 두었다. 지시문이 "분량이 적히지 않은 재료만 분량을 정한다"였는데, 이것을 원문 그대로(없음)로 읽었다. 서버는 그 줄을 0으로 더하지 않고 계산에서 뺐다. 그리고 `noAmountIngredients`에 넣었다. 그래서 단백질 몫이 통째로 빠졌다 |

**고침 (서버만, 지시문)** `data/ai/recipe-draft-model.ts`의 `RECIPE_DRAFT_SYSTEM`, `domain/recipe-draft.ts`의 `amount` 설명.

- 분량이 적히지 않은 재료는 원문의 인분에 맞는 보통 분량을 추정해 적는다(주재료인 고기·생선·두부·계란은 꼭).
- 단위가 있는 재료의 `amount`를 null로 두지 않는다. null은 기존 재료 목록에서 "분량 없음"인 재료와, 소금·후추처럼 분량을 정하지 않는 새 양념(`unit`도 null)뿐이다.
- 메뉴 이름만이면 그 음식의 보통 집밥 1인분 재료와 분량으로 고른다. 영양을 낮추려고 분량을 줄이거나 양념·기름을 빼지 않는다. 볶음·조림의 설탕·간장·고춧가루 같은 양념도 분량과 함께 넣는다.
- 앞선 규칙은 그대로다. 적힌 분량은 숫자 그대로 두고, 칼로리 합계는 서버가 계산한다.

**3번 (분량 빈 기존 재료 줄)**: 지금 서버도 그 줄을 0으로 더하지 않는다. 계산에서 빼고 `notes.noAmountIngredients`에 이름을 넣는다. 빌드 8 앱은 초안 폼을 열 때 이 목록을 계산 결과 줄로 보인다. 문구는 "양념·기름 빠짐: 닭가슴살. 분량이 없는 재료는 계산에 넣지 않았습니다."(`mobile/src/recipes/nutrition-calc-results.tsx`)다. 그 줄의 분량 칸은 비어 있어 저장 검사가 막는다. 그래서 사용자는 저장 전에 알 수 있다. 다만 이 문구는 "양념·기름"이라고 말해 주재료가 빠졌다는 뜻이 약하다. 분량을 채운 뒤 "재료로 계산"을 다시 누르지 않으면 빠진 값으로 저장될 수 있다. `unitMismatchIngredients`로 보내면 그 줄에 "분량을 넣어 주세요. 이 재료는 g 단위입니다."가 붙는다. 하지만 맨 위 문구가 "글의 단위가 앱의 단위와 달라"라서 사실과 다르다. 그래서 그렇게 바꾸지 않았다. **새 문구가 필요한지는 리더십 판단이다**(designer·fe, 1월 빌드 몫). → designer가 design-v3 58.7-7로 정했고(8c7e0aa), 서버는 가르는 값 `notes.blankAmountIngredients`를 준다 (B3-73, 17장).

**메뉴 5개의 공공 기준값 (2번)**

- 출처: 식품의약품안전처 「전국통합식품영양성분정보(음식)표준데이터」, 공공데이터포털 15100070, 데이터기준일자 2026-11-25. 공공데이터포털 미리 보기에서 식품명으로 찾았다(확인 2026-12-11).
- 1인분: 그 항목의 "식품중량"을 1인분으로 봤다("1인(회)분량 참고량" 칸은 비어 있음). 가정식·외식 분석 함량(`D1…`) 항목을 골랐다.
- " + 밥": 이 앱의 밥 한 끼는 현미밥 1개 130 g(SPEC 4장)이다. 같은 표의 현미밥(D101-050000000-0001, 100 g당 172 kcal·단백질 3.10 g·지방 0.47 g)을 130 g 더했다(223.6 kcal·4.0 g·0.6 g).
- ±30%는 팀 기본값 1(★)이다.

| 메뉴 | 기준 항목 (식품코드, 1인분) | 음식 1인분 kcal / 단백질 / 지방 | + 현미밥 130 g 합계 | ±30% kcal 범위 |
|---|---|---|---|---|
| 닭갈비 + 밥 | 닭볶음(닭갈비), 가정식 분석 (D110-462000000-0001, 300 g) | 558 / 41.9 / 32.9 | **782 / 46.0 / 33.5** | 547 ~ 1,016 |
| 제육볶음 + 밥 | 돼지고기볶음(제육볶음), 가정식 분석 (D110-465000000-0001, 250 g) | 488 / 30.4 / 35.5 | **711 / 34.4 / 36.1** | 498 ~ 924 |
| 소불고기 + 밥 | 소불고기, 분석 (D108-386000000-0001, 200 g) | 340 / 32.8 / 19.3 | **564 / 36.9 / 19.9** | 395 ~ 733 |
| 고등어구이 + 밥 | 고등어구이_석쇠, 분석 (D108-357110000-0001, 200 g) | 680 / 46.8 / 51.4 | **904 / 50.8 / 52.0** | 633 ~ 1,175 |
| 오징어볶음 + 밥 | 오징어볶음, 가정식 분석 (D110-488000000-0001, 200 g) | 256 / 19.7 / 13.0 | **480 / 23.7 / 13.7** | 336 ~ 623 |

**고치기 전 값과 비교**: "닭갈비 + 밥" 350 kcal·지방 3 g은 기준(782 kcal·33.5 g)의 −55%·−91%다.

**고친 뒤 ±30% 판정**: 실제 AI로만 볼 수 있다. 아직 하지 않았다(16.5). 미리 보이는 한계는 다음과 같다.

- **지방은 범위를 벗어날 수 있다.** 기름·고추장이 기존 재료 "분량 없음" 품목(올리브유·고추장)으로 들어가면 설계상 0이다. 볶음 기름 1큰술은 약 120 kcal·지방 13 g이다. 닭갈비·제육볶음·오징어볶음은 지방이 크게 모자랄 수 있다. 이것은 지시문으로 고칠 수 없다. 시드의 "분량 없음" 5개(SPEC 4장)를 그대로 둔 결과다. 고치려면 둘 중 하나다. (가) 기름·고추장에 단위를 주는 시드 변경(SPEC 변경). (나) 초안에서만 기름을 새 재료(ml)로 따로 넣는 규칙. 다만 (나)는 사용자의 재료 목록에 "식용유" 같은 겹치는 재료가 생긴다. 리더십 판단으로 남긴다.
- 사용자가 닭가슴살을 기존 재료로 가지고 있으면 AI가 닭갈비 주재료로 닭가슴살을 고를 수 있다. 닭다리살이면 지방이 많다. 지시문으로 부위를 강제하지 않았다. 사용자 재료를 쓰는 것이 이 앱의 원칙이기 때문이다.
- 싫어하는 재료 문장에 걸린 채소(양배추·고구마 등)는 빠진다. 사용자 설정대로라 기준보다 낮아도 맞는 동작이다.

**5번 (빌드 8)**: 초안 응답 모양이 같다. `input`·`notes`의 칸 목록이 고치기 전과 같다는 것을 테스트가 확인한다. 지시문과 구조화 출력 설명만 바뀌었다.

### 16.3 E2E 가짜 AI도 AI 사용량을 남김 (B3-60, OBS-2)

- `data/ai/e2e-ai-script.ts`: 가짜 AI가 대본대로 답할 때마다 `recordAiUsage`를 부른다. 모델 이름은 `e2e-fake`(`E2E_FAKE_AI_MODEL`)이고 토큰은 모두 0이다. 종류는 실제와 같다. 대화는 요청의 `usageKind`(없으면 `assistant`)이고, 레시피 초안은 `recipe_draft`, 사진 판독은 `photo_read`다. 대본이 실패를 던지면 남기지 않는다. 실제 호출도 오류면 응답이 없기 때문이다.
- 사진 판독 모델 함수가 `userId`를 요청으로 받게 바꿨다(`askClaudePhotoNutrition`, 대화·초안과 같은 모양). 실제 기록 방식(3번)은 그대로다. 실제 모델 함수들은 고치지 않았다. 가짜 AI는 E2E 서버(`E2E_AI_SCRIPT`가 있을 때)에서만 쓰인다.
- 섞임 검사(2번, `scripts/mixing-e2e/check.ts`)에 두 가지를 더했다.
  - "AI 사용량이 X에만 늘었다 (가짜 AI 기록, DB와 승인 화면 둘 다)": X의 대화 입력 앞뒤로 DB의 X·Y 사용량 줄 수와 승인 화면(`GET /api/admin/users`)의 이번 달 호출 수를 비교한다. X는 늘고 Y는 그대로여야 한다.
  - 4번의 "AI 사용량 줄 없음" 확인을 "실제 모델 줄 없음(`model <> 'e2e-fake'` 0줄)"으로 바꿨다. 예약 작업 뒤 실제 Claude가 불리지 않았는지는 그대로 본다.
- 가짜 AI가 기록하게 되자, 준비 때 Y가 AI를 잠시 켜고 만든 대화 1번이 Y의 사용량 1줄로 남는다. 그래서 두 확인을 그에 맞게 고쳤다. 4번은 "ai_usage에 Y 몫이 없다"에서 "예약 작업 앞뒤로 Y 줄 수가 같다"로 바꿨다. 3번은 "승인 화면의 Y 이번 달 호출 0"에서 "준비 때 대화 몫 그대로(꺼진 뒤 0번)"로 바꿨다.
- 결과: `node scripts/mixing-e2e/run.ts` 확인 205개 모두 통과(2026-12-11).

### 16.4 qa 개발 환경 스크립트 (B3-61, M-47)

`scripts/qa-env/`. 쓰는 법은 `scripts/qa-env/README.md`에 있다.

- `drive.ts <단계…>`: 테스트 잠금 안에서 단계를 차례로 돈다. 단계는 `db`, `server=<오늘>[,ai=<대본>]`(오늘 바꾸기는 다시 띄우기), `setup`, `delete`, `status`, `app=`, `maestro=`, `run=`, `wait`다.
- `accounts.ts setup|delete|status`: X(E2E 고정 계정, AI 동의 가장 새 버전·몸 정보 ①·②), Y(신청 → X가 승인, AI 꺼짐), Z(신청만)를 준비하고 지운다. 세션 쿠키는 `$TMPDIR/jipbap-qa-env/accounts.json`에 남는다.
- `target.ts`: 서버 주소는 `http://127.0.0.1:3100`만 받는다. 운영·개발 서버 주소, `localhost`, 다른 포트, Vercel 위는 거절한다. DB는 E2E용 로컬 DB의 고정 주소뿐이다.
- 원본(QA3-01 6절의 `run-api.ts`·`drive.zsh`)은 이 PC의 임시 폴더에서 찾지 못했다. 그래서 qa 보고서의 설명과 섞임 검사의 준비 부분으로 다시 만들었다. 원본이 다른 곳에 남았는지는 **미확인**이다. qa가 쓰던 `x-then-out.yaml`·`y-in.yaml` 흐름도 없다.
- 개발 Supabase에서 계정을 준비하는 일(QA3-02의 `ai/approve.ts`)은 옮기지 않았다. 실제 AI 확인은 `~/jipbap-dev` 계정과 심바 허락으로 따로 한다.
- 돌려 봄(2026-12-11): `drive.ts db server=2026-12-06 setup server=2026-12-08 status delete status`. X approved·Y approved·Z pending, 오늘 바꾼 뒤에도 세션이 그대로였고, Y·Z가 지워졌다. `setup`·`delete`를 두 번 돌려도 멈추지 않는다. 운영 주소(`accounts.ts status http://jipbap.vercel.app`)는 종료 코드 2로 거절했다. 시뮬레이터 단계(`app=`·`maestro=`)는 돌리지 않았다. 그 단계에 쓸 qa 흐름 파일이 없다(**미확인**).
- 3번(QA3-08을 이 스크립트로 돎)은 qa 몫이다.

### 16.5 실제 AI 확인이 필요한 것 (가짜로만 확인함, 심바 허락 뒤 `~/jipbap-dev`)

- B3-57 5번: "이번 주 단백질 하루 평균 얼마야?"(확정한 이번 주) 3번, 식단이 없는 주에서 같은 문장 3번. 숫자가 하나인가, `dailyAverage`와 같은가, 뺀 날을 말하는가, 없는 주에서 숫자를 만들지 않는가. 답 원문과 비용을 적는다.
- B3-58 4번: 메뉴 5개(16.2 표) × 2번. 메뉴 이름만("○○ 레시피 추가해 줘"). 초안의 kcal·단백질·지방을 기준값과 비교하고, 벗어나면 이유(재료·분량·분량 없음 품목)를 적는다. 글에 분량 없는 주재료가 든 문장(OBS-GA-3의 "올리고당 1/2컵, 진간장 3큰술 닭조림") 1번도 함께 본다. 닭가슴살 분량이 채워지는가를 본다.
- B3-60·B3-61은 실제 AI가 필요 없다.

**결과 (실제 AI, 2026-12-11, be, decisions 437행).** 14.5 결과와 같은 환경이다.

- **B3-57 (5번)**: 통과.
  - 확정한 이번 주: 준비로 이번 주 초안(2026-12-07 주)을 확정했다. 판정한 6일의 단백질은 165·153·161·150·151·153이고, 평균은 155.5다. 12-13 일요일은 치팅이라 판정에서 빠진다.
    - "이번 주 단백질 하루 평균 얼마야?" 3번의 답은 같았다: "이번 주 단백질 하루 평균은 155.5 g입니다. 치팅이 있는 일요일(12/13)은 뺀 6일 평균입니다."(2·3번은 "…평균이에요.")
    - 숫자가 하나뿐이고, `dailyAverage`와 같고, 뺀 날을 말했다.
  - 식단이 없는 주: 이번 주 식단을 지우는 주소가 없어 이번 주를 "식단 없음"으로 만들 수 없었다. 그래서 식단이 없는 다음 주(`viewedWeek` 2026-12-14)를 보고 "다음 주 단백질 하루 평균 얼마야?"로 3번 물었다(문장이 1번과 다름).
    - 답 예: "다음 주(12월 14일 주)는 식단이 없어 하루 평균 단백질을 낼 수 없습니다."
    - 3번 모두 숫자를 만들지 않았다.
- **B3-58 (4번)**: 지시문 고침(분량 채우기)은 작동했다. 다만 ±30%는 5개 중 제육볶음만 세 값이 모두 안이다.

| 메뉴 (기준 kcal / 단백질 / 지방) | 1번째 kcal·P·F | 2번째 kcal·P·F | 벗어난 값과 이유 |
|---|---|---|---|
| 닭갈비 + 밥 (782 / 46.0 / 33.5) | 558·43·4 | 547·43·4 | 지방 −88%(2번 모두). 주재료가 기존 재료 **닭가슴살 150 g**이다(16.2 둘째 한계). 고추장·다진마늘·올리브유 0(435행)도 더해진다. 2번째 kcal 547은 하한 547.4보다 0.4 낮다 |
| 제육볶음 + 밥 (711 / 34.4 / 36.1) | 603·31·26 | 609·32·26 | 없음 (지방 −28%로 안) |
| 소불고기 + 밥 (564 / 36.9 / 19.9) | 791·34·43 | 790·34·43 | kcal +40%, 지방 +116%. 등심 150 g + 참기름 5 ml + 간장 30 ml·설탕 10 g. 기준(200 g 음식)보다 고기 몫이 크다 (추정) |
| 고등어구이 + 밥 (904 / 50.8 / 52.0) | 483·32·22 | 483·32·22 | kcal −47%, 단백질 −37%, 지방 −58%. 고등어는 새 재료(AI 추정 영양)이고 150 g이다. 기준은 석쇠구이 200 g이다. 올리브유 0(435행) |
| 오징어볶음 + 밥 (480 / 23.7 / 13.7) | 353·41·9 | 490·45·5 | 단백질 +73%·+90%: 손질 오징어 200 g. 지방 −34%·−64%: 고추장·올리브유 0(435행). **1번째는 현미밥(개)의 `amount`가 null**이었다. 지시문 위반이고 `blankAmountIngredients: ["현미밥"]`으로 잡혔다. 그래서 kcal이 낮다 |

  - OBS-GA-3 "올리고당 1/2컵, 진간장 3큰술 닭조림" 1번: **닭가슴살 150 g이 채워졌다.** 올리고당 100 ml·진간장 45 ml는 글 그대로였고, 661 kcal·단백질 40 g·지방 2 g이다(고치기 전 562 kcal·단백질 6 g).
  - 단위 있는 기존 재료의 분량이 빈 것은 11번 중 1번(오징어볶음 1번째의 현미밥)이다.
  - **결과를 보고 고친 것 (리더십 결정, 2026-12-11)**
    - 지시문 `RECIPE_DRAFT_SYSTEM`에 두 가지를 더했다. 테스트는 `recipe-draft.b3-58.test.ts`의 "4번 실제 AI 확인 뒤 고침"이다.
      - (가) 닭가슴살: "메뉴가 뜻하는 고기·생선의 종류와 부위가 기존 재료에 없으면 비슷한 기존 재료로 바꾸지 않고 새 재료로 넣는다. 예: 닭갈비·닭볶음탕의 고기는 닭다리살(정육)이라 기존 재료 닭가슴살로 바꾸지 않는다. 메뉴 이름이나 원문이 그 재료를 말했으면(닭가슴살 카레) 그대로 쓴다." 16.2의 "부위를 강제하지 않았다"는 이 결정으로 바뀐다.
      - (나) 분량 null: "현미밥을 넣으면 amount는 1이다(1개 = 130 g). 재료 줄을 다 적은 뒤, 단위가 있는데 amount가 null인 줄이 없는지 한 번 더 본다." 구조화 출력의 `amount` 설명에도 "현미밥은 1"을 더했다.
    - 응답 모양은 그대로다(빌드 8).
    - 실제 AI로는 아직 다시 보지 않았다.
  - **받아들인 차이 (리더십 결정, 고치지 않음)**: 고등어구이·소불고기·오징어볶음은 기준과 1인분 무게가 달라 벗어난다.
    - 고등어구이: 기준은 석쇠구이 200 g 한 접시(1인분 680 kcal)다. 초안은 고등어 150 g이다.
    - 소불고기: 기준은 양념·채소를 합친 200 g 한 접시다. 초안은 등심만 150 g에 양념·채소·참기름이 더해져 kcal·지방이 높다.
    - 오징어볶음: 기준은 채소를 합친 200 g 한 접시다. 초안은 손질 오징어만 200 g이라 단백질이 높다.
    - 세 메뉴 모두 지방 부족 가운데 양념·기름(고추장·올리브유)이 0인 몫은 435행대로 둔다.
  - **고친 뒤 다시 확인 (실제 AI, 2026-12-11, be, a2a1e25, 심바 허락: 초안 재료는 메뉴에 맞는 부위, 새 재료가 느는 것도 받아들임)**

| 메뉴 | kcal·P·F | 재료 요점 | ±30% |
|---|---|---|---|
| 닭갈비 + 밥 1 | 623·46·11 | **새 재료 닭다리살(정육) 200 g**(AI 추정 100 g당 116 kcal·지방 4.5) | kcal·단백질 안. 지방 −67% |
| 닭갈비 + 밥 2 | 728·46·22 | 닭다리살(정육) 200 g(AI 추정 100 g당 170 kcal·지방 10) | kcal·단백질 안. 지방 −34% |
| 제육볶음 + 밥 | 609·31·26 | 목살 150 g | 모두 안 |
| 소불고기 + 밥 | 776·34·43 | 등심 150 g | kcal +38%, 지방 +116% (받아들인 차이) |
| 고등어구이 + 밥 | 483·32·22 | 고등어 150 g | 셋 다 낮음 (받아들인 차이) |
| 오징어볶음 + 밥 | 466·44·5 | 손질 오징어 200 g, 현미밥 1 | 단백질 +86%, 지방 −64% (받아들인 차이) |

  - (가) 닭가슴살 문제: 고쳐졌다. 닭갈비 2번 모두 닭다리살을 새 재료로 넣었다.
    - 남은 지방 부족은 둘 때문이다: 고추장·올리브유 0(435행), 그리고 새 재료 영양을 AI가 추정하는데 그 값이 실행마다 다르다(같은 200 g에 지방 9 g 대 20 g).
  - (나) 분량 null: 7번 모두 단위 있는 재료의 분량이 채워졌다(`blankAmountIngredients` 모두 빈 목록).
  - **새 문제: 닭조림 문장.** "올리고당 1/2컵, 진간장 3큰술 닭조림"이 **닭다리살 500 g**, `servings: null`로 나왔다. 그래서 1인분으로 나누지 않아 한 끼가 1,102 kcal·단백질 101 g이다.
    - 부위 규칙은 맞게 따랐다(원문이 부위를 말하지 않음).
    - 다만 원문 양념 양(여러 인분)에 맞춰 고기를 늘리고 인분은 적지 않았다. 고치기 전(닭가슴살 150 g, 661 kcal)보다 실제와 멀다.
    - 고칠지는 리더십 판단이다. → **고침 (리더십 결정, 2026-12-11)**: 아래.
  - 다시 확인 사용량은 아래 14.5 결과 끝에 함께 적었다.
  - **닭조림 인분 고침 (리더십 결정, 2026-12-11)**. 닭갈비 지방은 435행대로 둔다.
    - **지시문** (`RECIPE_DRAFT_SYSTEM`): "(원문에 없으면 null)"을 뺐다. 그 자리에 세 문장을 넣었다.
      - "원문에 인분이 적혀 있지 않아도 적힌 분량이 여러 인분이면(올리고당 1/2컵·진간장 3큰술처럼 한 사람 한 끼보다 많은 양) 몇 인분인지 추정해 servings에 적는다."
      - "적히지 않은 재료의 분량을 원문 분량에 맞춰 늘렸으면 servings도 반드시 적는다."
      - "servings가 null이면 서버는 1인분으로 본다."
      - 구조화 출력의 `servings` 설명도 같은 뜻으로 바꿨다.
    - **서버 규칙 "인분 null = 1인분, 나누지 않음"은 그대로 둔다.** 서버는 몇 인분인지 알 수 없다. 짐작해서 나누면 정말 1인분인 글을 틀리게 줄인다.
    - **서버 표시 `notes.largeForOneMeal: boolean`** (더하기만): 1인분으로 나눈 뒤 한 끼 kcal이 `DRAFT_ONE_MEAL_KCAL_LIMIT`(1,000, `domain/recipe-draft.ts`)를 넘으면 `true`다. 값은 바꾸지 않는다.
      - 모든 초안(메뉴·글·링크·추천 고르기)에 늘 온다.
      - 타입은 선택 칸(`largeForOneMeal?: boolean`)이다. `blankAmountIngredients`와 같은 이유로, 빌드 8과 앱의 시험 자료가 깨지지 않게 했다. 빌드 8은 모르는 칸이라 읽지 않는다.
      - 예: 닭조림(인분 null, 닭다리살 500 g) → `kcal: 1102`, `servings: { source: null, dividedToOne: false }`, `largeForOneMeal: true`. 같은 글에 인분 3이면 나눠서 `false`.
      - **앱에서 어떻게 보일지(문구·자리)는 designer·fe 몫이다(1월 빌드)**. 지금 앱은 이 칸을 쓰지 않는다.
    - 테스트: `recipe-draft.b3-58.test.ts` "재확인 뒤 고침: 여러 인분 글의 인분". 회귀 스냅숏(`regression.b3-36.test.ts.snap`)의 초안 2개에는 `"largeForOneMeal": false` 한 줄씩만 손으로 더했다(495 kcal, 다른 칸 그대로, `-u` 안 씀).
    - 실제 AI 재확인(닭조림 1~2요청)은 QA3-08 때 모아서 한다.
  - **밥 메뉴 이름 고침 (리더십 결정 2026-12-11, designer D3-37 (나), 14.5 B3-69 관찰)**. 서버 코드는 바꾸지 않았다: 이름 뒤에 " + 밥"을 덧붙이는 서버 코드는 없다(이름은 AI가 짓고, 서버는 현미밥 줄만 넣는다).
    - **지시문** (`RECIPE_DRAFT_SYSTEM`):
      - 이름 줄 끝에 더함: "다만 이름에 밥이 든 메뉴(덮밥·볶음밥·비빔밥·주먹밥·김밥·리조또 등)에는 ' + 밥'을 붙이지 않는다('소고기 양파 덮밥'은 그대로 '소고기 양파 덮밥')."
      - 점심·저녁 줄: "'… + 밥' 꼴 이름(이름에 밥이 든 메뉴는 그 이름 그대로)"으로 바꾸고 더함: "이름에 밥이 든 메뉴도 밥은 현미밥 1개만 넣는다: 그 메뉴의 밥을 현미밥 줄로 넣고, 쌀밥·흰밥 같은 밥 줄을 따로 더하거나 현미밥을 두 줄 넣지 않는다."
        - 14.5의 초안에서 밥이 두 번 든 일은 없었다(id 201 현미밥, 205 양파). 이 문장은 " + 밥"을 빼면서 AI가 덮밥의 밥을 새 재료로 따로 넣을 수 있어 미리 막는 것이다. 서버는 현미밥 줄이 둘이면 합쳐 2개로 만든다(기존 동작 그대로).
    - 구조화 출력의 `name` 설명도 같은 뜻을 더했다(`domain/recipe-draft.ts`).
    - 응답 모양은 그대로다. 테스트: `data/assistant/recipe-draft.b3-69.test.ts`(지시문·설명 문장).
    - 실제 AI 재확인(추천 덮밥 고르기 1~2요청)은 QA3-08 때 함께 한다.
- **사용량 (14.5·15.7·16.5 모두)**
  - 서버로 보낸 AI 요청은 45번이다: 대화 40, 사진 5. be 실수 1번을 넣은 수다.
  - `ai_usage`는 80줄이다: assistant 53, assistant_turn 10, recipe_draft 12, photo_read 5. 모델은 모두 claude-sonnet-5-5이고, 합계 **약 $0.86**이다.
  - 가장 긴 응답은 16.3 s였다(첫 요청). 그 밖의 대화는 2~8 s였다.
- **되돌리기**: 몸무게 6줄을 건강 앱 주소로 되돌렸고(saved 6), ②를 거뒀고, 이번에 만든 대화 12개를 지웠다(대화 10은 그대로 둠). **되돌리지 않은 것**은 둘이다: 2026-12-07 주 식단 확정(되돌리는 주소 없음), AI 동의 2026-12-11.

### 16.6 결과·테스트

- 마이그레이션 0047(`ai_usage.kind`에 `photo_read`)은 개발 DB에 적용했다(리더십 지시 1번). 운영 DB에는 push 때 파이프라인이 적용한다.
- 테스트
  - `domain/week-daily-average.b3-57.test.ts`, `data/assistant/week-average.b3-57.test.ts`
  - `data/assistant/recipe-draft.b3-58.test.ts`: 원인 재현(닭갈비 350 kcal·지방 3 g, 닭조림 단백질 7 g), 분량을 적으면 들어감, 지시문 문장, 응답 칸 목록
  - `data/assistant/recipe-draft.b3-69.test.ts`: 밥 메뉴 이름에 " + 밥"을 붙이지 않음, 현미밥 1개만 (지시문·`name` 설명 문장)
  - `data/ai/e2e-ai-script.test.ts`의 "B3-60 1·3번"
  - `scripts/qa-env/target.test.ts`, `scripts/qa-env/drive.test.ts`

## 17. 묶음 바: 분량 빔과 분량 없음을 가르는 값 (B3-73, be, 2026-12-11)

design-v3 58.7-7 "be 요청" 1~3의 서버 쪽이다 (decisions 440행). 칸을 **더하기만** 했다. 다른 칸의 이름·값·순서는 그대로다. 실제 AI 호출은 하지 않았다(8번). 가짜 AI 초안과 테스트로 확인했다.

### 17.1 낱말

| 낱말 | 서버가 보는 것 | 들어가는 칸 |
|---|---|---|
| **분량 빔** | 단위가 있는 재료(g·ml·개 등)인데 그 줄의 분량이 비어 계산에서 뺐다 | `noAmountIngredients`와 `blankAmountIngredients` 둘 다 |
| **분량 없음** | 단위가 없는 재료(고추장·김치 등 "분량 없음" 품목, 새 재료 `unit: "none"`) | `noAmountIngredients`에만 |

- `blankAmountIngredients`는 **늘 `noAmountIngredients`의 부분 목록**이다. `noAmountIngredients`는 빌드 8 때문에 지금처럼 두 종류를 다 담는다.
- 순서는 `noAmountIngredients`와 같은 규칙이다 (초안: 계산한 줄 다음에 계산에서 뺀 줄, 각각 줄 순서. 재료로 계산: 줄 순서).
- **분량 빈 줄이 없으면 빈 목록 `[]`이다.** 칸을 빼지 않는다 (5번). 다만 앱은 칸이 없는 응답(B3-73 전 서버)도 "없음"으로 읽어야 한다(58.7-7 9번). 그래서 `domain/` 타입은 `blankAmountIngredients?: string[]`(선택 항목)이다. `perMeal`·`stepsTruncated`와 같은 이유로, 앱의 기존 시험 자료가 깨지지 않게 하려는 것이다.
- 앱이 "분량 없음" 줄(2번 줄)에 보일 이름은 `noAmountIngredients`에서 `blankAmountIngredients`에 든 이름을 뺀 것이다. 재료 이름은 한 사용자 안에서 하나뿐이다(DB 유일). 그래서 이름끼리 빼도 된다.

### 17.2 레시피 AI 초안 `notes.blankAmountIngredients` (1·2번)

`POST /api/recipes/draft`의 응답과 대화 `propose_recipe_draft`의 초안은 같은 함수(`data/assistant/recipe-draft.ts`)를 쓴다. 둘 다 같은 칸이 온다.

| 줄 | `blankAmountIngredients` | `noAmountIngredients` |
|---|---|---|
| 기존 재료(단위 있음), AI가 분량을 비움 | 듦 | 듦 (지금 그대로) |
| 기존 재료(단위 있음), 단위가 달라 서버가 분량을 비움 (`unitMismatchIngredients`) | 듦 | 듦 (지금 그대로) |
| 새 재료, 단위가 있는데 AI가 분량 `null` | 듦 (17.3) | 듦 (지금 그대로) |
| 기존 "분량 없음" 품목, 단위 없는 새 양념(`unit: null`) | 안 듦 | 듦 |

예 (1번: 닭가슴살 g 분량 빔, 고추장, 양파 0.5개):

```jsonc
"notes": {
  "noAmountIngredients": ["고추장", "닭가슴살"],
  "blankAmountIngredients": ["닭가슴살"],
  "unitMismatchIngredients": [],
  …지금 칸 그대로
}
```

- 58.7-7 3번의 4b번 줄(채워야 저장)에 쓸 이름은 `blankAmountIngredients`에서 `unitMismatchIngredients`를 뺀 것이다. 4'번 줄은 지금처럼 `unitMismatchIngredients`다.
- 초안의 재료 줄(`input.ingredients`) 모양은 바꾸지 않았다. 분량 빈 줄은 지금처럼 `amount: null`이고 `amountBlank` 칸은 싣지 않는다. 앱이 폼을 연 때 `blankAmountIngredients`로 표시를 붙인다(58.7-7 6번).

### 17.3 새 재료 줄의 `amountBlank` — **(가) 받는다** (3번, be 판단)

고른 것: **(가)** 재료로 계산은 **새 재료 줄**(`kind: "new"`)에도 `amountBlank: true`를 받는다. 단위가 있는 새 재료 줄이 `amountBlank: true`이고 분량이 비어 있으면 오류 없이 계산에서 뺀다. 그리고 `noAmountIngredients`·`blankAmountIngredients`에 이름을 넣는다. 기존 재료 줄(13.5, B3-72 6번)과 같은 규칙이다.

- 표시 없이 비운 분량은 전처럼 `amount` `required`다 (v2 15.4 재료 거절).
- `unit: "none"`인 새 재료 줄에 `amountBlank: true`가 붙어도 분량 없음일 뿐이다 (`blankAmountIngredients`에 안 듦).
- 레시피 저장(`POST /api/recipes`·`PUT`)은 이 표시를 보지 않는다. 비운 채 저장하면 지금처럼 `required`다 (58.7-7 7번).
- 분량을 채워 보내면 표시가 있어도 그 분량으로 계산한다.

고르지 않은 것: **(나)** 지시문으로 이런 줄이 생기지 않게 막기. 고르지 않은 이유는 다음과 같다.
1. 지시문은 막을 수 없다. 지시문(`RECIPE_DRAFT_SYSTEM`, B3-58)은 이미 "단위 있는 재료의 분량을 비우지 않는다"이고, 스키마 설명도 `null`은 "분량 없음" 재료와 분량을 정하지 않는 새 양념만이라고 적는다. 그래도 AI가 단위 있는 새 재료에 `null`을 주면 지금 서버는 그 줄을 그대로 초안에 싣는다 (OBS-GA-3과 같은 모양).
2. (나)면 그 줄이 폼에서 "재료로 계산"을 누르는 순간 15.4 재료 거절이 된다. 같은 "분량 빔"에 기존 재료와 다른 동작이 생긴다 (58.7-7 5번 "같은 낱말에 다른 동작을 두지 않는다").
3. (가)의 비용은 입력 검사 한 곳(`parseNutritionEstimateInput`)과 타입 한 줄이다. 마이그레이션은 없다.

지시문은 바꾸지 않았다. 이 티켓 때문에 실제 AI를 확인하지도 않았다.

### 17.4 재료로 계산 `POST /api/recipes/nutrition-estimate` (4번)

`estimate`에 `blankAmountIngredients: string[]`를 더했다. `amountBlank: true`로 보냈고 비어 있어 계산에서 뺀 줄(기존·새 재료)의 이름이다. 계산 값(`kcal`·`proteinG`·`carbG`·`fatG`·`perMeal`)은 그 줄을 빼고 보낸 것과 같다 (지금과 같음).

요청 (간장은 ml, 고추장은 분량 없음):

```json
{ "ingredients": [
  { "kind": "existing", "ingredientId": 9,  "amount": 150 },
  { "kind": "existing", "ingredientId": 31, "amount": null, "amountBlank": true },
  { "kind": "existing", "ingredientId": 7,  "amount": null },
  { "kind": "new", "name": "올리고당", "category": "veg_seasoning", "unit": "ml", "coupangQuery": "올리고당",
    "amount": null, "amountBlank": true, "nutrition": { "kcal": 300, "proteinG": 0, "carbG": 75, "fatG": 0 } }
] }
```

응답:

```jsonc
{ "ok": true, "estimate": {
  "kcal": 159, "proteinG": 34, "carbG": 0, "fatG": 1,
  "noAmountIngredients": ["간장", "고추장", "올리고당"],
  "blankAmountIngredients": ["간장", "올리고당"],
  "noNutritionIngredients": [],
  "perMeal": { "kcal": 80, "proteinG": 17, "carbG": 0, "fatG": 1 }
} }
```

(재료 id는 예다. 계산 값은 시드 닭가슴살 100 g당 106 kcal·단백질 22.97 g·지방 0.97 g × 1.5이고, 분량 빈 간장·올리고당과 분량 없는 고추장은 더하지 않는다.)

- 이 칸은 `domain/recipe-nutrition.ts`의 `estimateRecipeNutrition`이 만든다. 그래서 재료 지우기·단위 바꾸기의 다시 계산(13.3·13.4)도 내부에서 같은 값을 갖는다. 다만 그 응답 모양은 바뀌지 않는다 (`zeroIngredients` 그대로).

### 17.5 빌드 8 (6번)

- 새 칸 하나만 더했고 `noAmountIngredients`는 그대로 두 종류를 다 담는다. 그래서 빌드 8의 표시는 지금 그대로 "양념·기름 빠짐: 닭가슴살…"이다 (58.7-7 8번).
- 코드 경로 (mobile, 고치지 않음)
  - `mobile/src/recipes/use-nutrition-calc.ts`: `noAmountIngredients`·`noNutritionIngredients`의 길이와 이름만 읽는다. 들어간 재료가 있는지는 보낸 줄 수 > 두 목록 길이의 합으로 판정한다. `noAmountIngredients`가 그대로라 판정도 그대로다.
  - `mobile/src/recipes/recipe-form-screen.tsx`: 초안 `notes`의 `unitMismatchIngredients`·`noAmountIngredients`·`noNutritionIngredients`만 읽는다.
  - 응답을 엄격 검사(모르는 칸 거절)하는 곳이 이 경로에는 없다. `strict`는 `coupang-webview/page-message.ts`에만 있다.
- 빌드 8은 새 재료 줄에 `amountBlank`를 보내지 않는다. 그래서 그 경로의 거절(15.4)도 지금 그대로다.
- 테스트: `data/assistant/recipe-draft.b3-58.test.ts`의 응답 칸 목록이 `blankAmountIngredients` 하나만 늘었다. `app/api/recipes/nutrition-estimate/route.test.ts`·`domain/recipe-nutrition.test.ts`·`data/staples.b3-29.test.ts`의 응답 전체 비교와 `app/api/assistant/proposals/__snapshots__/regression.b3-36.test.ts.snap`(대화 초안 2개)은 `blankAmountIngredients: []` 하나만 늘었다. 다른 값은 고치지 않았다.

### 17.6 테스트

- `data/assistant/recipe-draft.b3-73.test.ts`: 1번(닭가슴살·고추장·양파), 2번(단위가 달라 비운 진간장), 3번 (가)(새 재료 올리고당 ml 분량 null: 초안 칸, 표시 있으면 계산·없으면 `required`, 채우면 계산, 저장은 `required`), 4번(진간장 ml `amountBlank` + 고추장, 계산 값이 그 줄을 뺀 것과 같음), 5번(분량 빈 줄 없으면 `[]`, 초안·계산 둘 다)
- `domain/recipe-nutrition.test.ts`의 "B3-73": 순수 함수에서 기존·새 재료 줄, `unit: "none"` 줄

## 18. 묶음 바: 몸무게 변화를 묻는 말에 답하기 (B3-63, C-19, be, 2026-12-11)

- 상태: **구현됨 (main, push 안 함).** 마이그레이션 없음. 응답 모양 그대로(`domain/api-responses.ts` 안 바꿈). 실제 AI는 부르지 않았고 가짜 AI 테스트로만 확인했다(실제 AI 확인은 18.6).
- 근거: tickets-v3 묶음 바 B3-63, 공통 사실 5(AI가 숫자를 만들지 않음, 건강 앱 값은 AI로 보내지 않음), api-v3 8.8·8.14, PO3-10의 주의(AI로 가는 직접 몸무게 기록은 "최신 10줄", ② 문구 "최근 몸무게 기록").

### 18.1 방식: AI는 기간만, 답 글은 서버가 (be 판단)

- 새 도구 `answer_weight_change { from, to }` (YYYY-MM-DD, 둘 다 그날 포함). AI는 사용자의 말("이번 달", "지난주보다", "12월 1일부터")을 기간으로 바꿔 부르기만 한다. 서버가 그 사람의 몸무게 기록으로 변화를 계산하고 **답 글까지 짓는다.** 만드는 법 답(`answer_recipe_steps`, B2-30 5번)과 같은 방식이다.
- AI에게 돌려주는 도구 결과는 `{ ok: true, shownToUserOnly: true, note }`뿐이다(숫자·날짜·기록 없음). 그래서
  - 답의 숫자는 늘 서버가 기록으로 계산한 값이다(1번). AI가 문맥의 기록으로 직접 빼서 `answer_question`으로 내면 지금처럼 답 검사(B2-30)가 `answer_unverified`로 막는다.
  - **AI로 가는 몸무게 기록은 늘지 않는다.** 문맥의 "직접 넣은 몸무게 기록 (최신순)" 10줄(8.8) 그대로이고, 그보다 오래된 기록("12월 1일부터"의 12-01 등)과 건강 앱 값은 계산에만 쓰고 AI에는 가지 않는다. 처리방침·② 시트(47.3-1)의 "최근 몸무게 기록"은 바꿀 것이 없다(PO3-10 주의에 해당하지 않음). AI가 서버로 보내는 것은 기간 두 날짜뿐이다.
  - **3번은 "숫자는 앱 화면에만 보이는 방식"(`numbersShownToUserOnly`와 같은 원칙)으로 했다.** 출처와 상관없이 모든 숫자가 사용자에게만 보인다. 그래서 건강 앱 값뿐이거나 섞인 기간도 답할 수 있다.
- 이 도구를 부른 응답이면 AI의 `answer_question`은 버린다(서버 답이 남는다). 도구를 부른 응답이 답만으로 끝나면 AI를 다시 부르지 않는다(만드는 법 답과 같은 `FINISHING_TOOLS`).
- **대화의 다음 턴**: 앞 턴에 보인 답을 AI에게 다시 보낼 때(8.4 "보인 것") 서버가 지은 몸무게 변화 답은 `[몸무게 변화 답을 보였다. 숫자는 사용자에게만 보였고 AI에게는 주지 않는다]`로 바꾼다(`aiViewOfAnswer`, 답 글이 `몸무게 변화: `로 시작하는지로 알아본다). 대화 기록 화면(`GET /api/conversations/{id}`)에는 사용자가 본 글 그대로 남는다.
- **strict 아님**: 요청 하나의 strict 도구가 20개까지인데(`data/ai/tool-limits.ts`, BUG-NA-1) 새 앱 목록이 이미 20개라 이 도구는 strict를 켜지 않는다. 받은 입력은 Zod로 다시 검사한다.

### 18.2 기간의 시작·끝 규칙 (1번)

| 규칙 | 내용 |
|---|---|
| 기간 | `from`~`to`, 둘 다 그날 포함. `to`가 오늘(한국 날짜)보다 뒤면 오늘까지로 줄인다("이번 달"에 그달 마지막 날을 보내도 됨). `from`이 (줄인) `to`보다 뒤면 `invalid_input`(`from` `after_to`), 날짜가 아니면 칸마다 `invalid` — AI에게 돌려줘 고치게 하고 턴을 끝내지 않는다 |
| 시작·끝 | 기간 **안**에서 몸무게가 있는 기록 가운데 **가장 이른 날이 시작, 가장 늦은 날이 끝**. 기간 밖의 기록(기간 전 마지막 기록 등)은 쓰지 않는다. 답에 시작·끝 날짜가 늘 있어 어느 기록인지 보인다 |
| 쓰는 기록 | 직접·건강 앱 모두(숫자는 사용자에게만). 체지방률만 있는 건강 앱 줄은 몸무게가 없어 뺀다. 날짜마다 한 줄이라 같은 날 두 값은 없다 |
| 변화 | 끝 − 시작, 0.1 kg 단위(기록이 0.1 kg 단위라 안에서 1/10 kg 정수로 셈) |
| 모자람 (2번) | 기간 안 기록이 없거나 하루뿐이면 숫자 없이 "비교할 수 없음" |

- AI에게 준 기간 안내(도구 설명): "이번 달" 이번 달 1일~오늘, "지난달" 지난달 1일~마지막 날, "이번 주" 이번 주 월요일~오늘, **"지난주보다" 지난주 월요일~오늘**, "12월 1일부터" 12월 1일~오늘, "N주 동안·한 달 동안" 오늘에서 그만큼 앞~오늘. 기간을 알 수 없으면("몸무게 얼마나 빠졌어?"만) `ask_clarification`으로 언제부터인지 묻는다.
- 계산 예 (1번, 오늘 2026-12-31): 직접 12-01 75.0, 12-15 74.2, 12-31 73.4 + `{ from: "2026-12-01", to: "2026-12-31" }` → 시작 12-01 75.0, 끝 12-31 73.4, −1.6 kg.

### 18.3 답 글 (빌드 8의 답 말풍선 그대로, 4번. 문구는 design-v3 56.7 확정)

응답은 지금 답과 같은 `{ ok: true, proposal: { lines: [], notes: [], answer } }`이다. 새 칸·새 화면이 없어 빌드 8이 그대로 그린다(iOS 빌드 필요 없음).

| 경우 (오늘 2026-12-31) | `answer` |
|---|---|
| 줄었음 | `몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다.` |
| 늘었음 | `몸무게 변화: 12.1(화) 70.0 kg → 12.8(화) 70.5 kg, 0.5 kg 늘었습니다.` |
| 같음 | `몸무게 변화: 12.1(화) 70.0 kg → 12.8(화) 70.0 kg, 변화가 없습니다.` |
| 시작만 건강 앱 | 위 문장 뒤에 ` 12.1(화) 값은 건강 앱에서 가져왔습니다.` |
| 끝만 건강 앱 | 위 문장 뒤에 ` 12.31(목) 값은 건강 앱에서 가져왔습니다.` |
| 둘 다 건강 앱 | 위 문장 뒤에 ` 두 값 모두 건강 앱에서 가져왔습니다.` |
| 기록 하루뿐 | `몸무게 변화: 12.25(금) ~ 12.31(목)에는 몸무게 기록이 12.31(목) 하루뿐이라 비교할 수 없습니다.` |
| 기록 없음 | `몸무게 변화: 11.1(일) ~ 11.30(월)에는 몸무게 기록이 없어 비교할 수 없습니다.` |

- 날짜는 앱 표기 `{월}.{일}({요일})`(v2 1.13, 앞자리 0 없음). 한 문장의 두 날(시작·끝, 또는 기간 `from`·`to`) 가운데 **하나라도 올해가 아니면 둘 다** `{연}.{월}.{일}({요일})`. 예(오늘 2027-01-05): `몸무게 변화: 2026.12.29(화) 75.0 kg → 2027.1.4(월) 74.6 kg, 0.4 kg 줄었습니다.` 기간은 ` ~ `로 띄운다.
- 건강 앱 문장과 "하루뿐"의 날짜는 앞 문장의 같은 날과 같은 글이다(연도가 붙었으면 붙는다).
- 몸무게는 소수 첫째 자리 + ` kg`.
- 문구를 바꾸면 `domain/weight-change.ts`의 `formatWeightChangeAnswer` 한 곳만 고친다(머리 `몸무게 변화: `를 바꾸면 `isWeightChangeAnswer`도 함께).

### 18.4 동의 (5번)

- `features`에 `"body_info"`가 있을 때만 도구를 준다(목록 **맨 뒤**, 묶음 바 도구 뒤 — 앞 도구들의 캐시 앞부분 그대로, 8.7). 빌드 8은 `body_info`를 보내므로 서버만 나가면 빌드 8에서도 쓴다. 없으면 도구가 없고 그 이름을 불러도 `unknown_tool`.
- 몸 정보 도구와 같은 확인(`bodyToolGate`):
  - ② 없음(또는 AI 꺼짐·AI 동의 없음으로 보낼 수 없음): 턴 전체가 200 `{ ok: false, reason: "body_ai_consent_required" }`(지금 ② 안내). 기록을 읽지 않고 AI를 더 부르지 않는다.
  - ① 없음·거둠·다시 동의 전: 답 없이 사유 `body_consent_required`(`screen: "settings"`, `actionType: "record_weight"` — 빌드 8이 "몸무게 기록: 몸 정보 저장 동의가 없어…" 문구로 그린다).

### 18.5 코드·테스트

- 코드: `domain/weight-change.ts`(기간·계산·답 글, 순수), `data/assistant/weight-change.ts`(도구 정의·기록 읽기·AI에게 주는 결과), `data/assistant/proposal.ts`(도구 고리), `data/assistant/conversation-turn.ts`(다음 턴에 가림).
- 테스트: `domain/weight-change.b3-63.test.ts`(기간·시작/끝·경계·0.1 단위·답 글), `app/api/conversations/weight-change.b3-63.test.ts`(1~3·5번, 도구 결과에 숫자 없음, AI 답이 서버 답을 덮지 않음, 직접 계산한 숫자는 `answer_unverified`, 최신 10줄보다 오래된 기록·건강 앱 값·변화가 AI 요청에 없음, 다음 턴에 가림, `body_info` 없으면 도구 없음·맨 뒤). 고친 테스트: `body-info.b3-44.test.ts`(도구 순서).

### 18.6 실제 AI 확인이 필요한 것 (가짜 AI로만 확인함, QA3-08 때)

- 6번: "이번 달 몸무게 얼마나 빠졌어?", "지난주보다 몸무게 줄었어?", "12월 1일부터 얼마나 빠졌어?" × 2번 — `answer_weight_change`를 부르는가, `from`·`to`가 18.2 안내대로인가, 문맥 기록으로 직접 계산해 `answer_question`을 내지 않는가(`answer_unverified`가 나오면 실패), 도구 뒤에 `answer_question`을 또 부르는가(서버 답이 남지만 호출이 하나 늘어남).
- 함께 보면 좋은 것: 기간 없는 "몸무게 얼마나 빠졌어?"에서 되묻는가 (1번), ② 없는 계정에서 `body_ai_consent_required` (1번).
- 준비: `~/jipbap-dev`에 ①·② 동의, 직접 기록을 이번 달 1일·중간·오늘에, 건강 앱 기록 하나(섞임). 실제 오늘 날짜 기준이라 결과 표에 그날을 적는다.

## 19. 묶음 바: 말로 시키기 기록 설계 (B3-74, 바-9, be, 2026-12-11)

- 상태: 설계 B3-74(9cc7572). **B3-75(기록 동의 켜기·끄기·`/api/me`·끄면 지움, 표와 마이그레이션 0049) 구현됨 (2026-12-11, 개발 DB에만 적용). B3-76(남기기: 한 문장 일·이어 말하기·초안·새 메뉴 추천·실패, 가림, ai_usage 잇기) 구현됨 (2026-12-11, 가짜 AI로만 시험, 새 마이그레이션 없음). B3-77(적용 잇기)·B3-78(90일 정리, 모두 지우기에 기록 포함, 복원 다시 지우기) 구현됨 (2026-12-11, 새 마이그레이션 없음). B3-79(내려받기: `ai-logs:setup`·`ai-logs:download`, 읽기 전용 역할) 구현됨 (2026-12-11, 개발 DB로만 시험, 운영 setup은 SB3-04 7번).** 이 장의 구현은 모두 끝났다. 구현하면서 고친 곳은 원래 절에 적었다.
- 근거: decisions 451~456행(심바, Q-V3-58~62 모두 A), `docs/tickets-v3.md` 바-9(지금 사실 1~7, B3-74 1~11번, 팀 기본값 ★20~26), 이 문서 8장(대화 기록·동의·지운 일·백업), 코드 `data/assistant/proposal.ts`·`conversation-turn.ts`·`recipe-draft.ts`·`body-actions.ts`·`body-context.ts`·`weight-change.ts`, `data/conversations.ts`, `data/ai-usage.ts`, `db/backup/backup-data.ts`, `data/account-deletion.ts`.
- 읽는 사람: PO3-11(처리방침 문장)은 19.1·19.3·19.6·19.7, D3-38(화면 문구)은 19.3·19.5·19.6, fe(F3-70)는 19.5·19.8.
- 풀이: "기록 줄"은 새 표 `assistant_logs`의 한 줄이다. "가림"은 값을 지우고 `"[가림]"` 글자로 바꿔 남기는 것이다. "권고 잠금"·"cascade"·"트랜잭션"은 8장 머리의 풀이와 같다.
- 사례 글(★24): 이 장의 예 문장은 모두 지어낸 것이다. 운영 기록 원문은 이 문서·테스트·커밋 어디에도 넣지 않는다.

### 19.1 무엇을 남기나 (B3-74 1·2·4번, Q-V3-58 A)

**남기는 요청**: 대화 막대로 들어와 AI를 부르기 시작한 요청 하나에 기록 줄 하나.

| 들어오는 길 | 주소 | 기록 |
|---|---|---|
| 한 문장 일 (할 일 목록·답으로 바로 끝남) | `POST /api/assistant/proposals` | 한 줄 (`path: "sentence"`) |
| 첫 문장이 되묻기·새 메뉴 추천으로 대화가 됨 | 같음 | 한 줄 (`path: "conversation"`, `turnNo: 1`) |
| 이어 말하기 한 턴 | `POST /api/conversations/{id}/messages` | 턴마다 한 줄 (`path: "conversation"`) |
| 레시피 글·링크·메뉴 이름 초안 (한 문장이든 대화 안이든) | 위 둘 | 한 줄 (`path: "recipe_draft"`, 대화 안이면 대화 번호도) |
| AI 실패(`ai_failed`·`too_many_steps`), ② 필요(`body_ai_consent_required`), 서버 예외 | 위 둘 | 한 줄 (`failure`에 사유) |

**남기지 않는 것**
- AI를 부르기 전에 끝난 요청: 400 `invalid_input`, 403 `ai_disabled`·`ai_consent_required`, `not_found`·`conversation_ended`·`conversation_turn_limit`·`turn_in_progress`. AI 동작을 고칠 거리가 없다.
- 같은 `Idempotency-Key`로 다시 보내 저장된 응답을 그대로 받은 요청(첫 문장의 되묻기 다시 받기, 이어 말하기의 `done` 턴 다시 받기). AI를 다시 부르지 않았다(B3-76 5번). 첫 문장이 되묻기가 아니어서 같은 키로 AI를 다시 부른 경우는 새 요청이라 한 줄 더 남는다(8.4 "첫 문장").
- 사진 판독(`POST /api/ingredients/nutrition-photo`), 일요일 판정, 손으로 만든 레시피의 싫어하는 재료 검사(`POST /api/recipes`·`PUT`). 다른 주소라 기록 코드가 닿지 않는다(Q-V3-58 A, B3-76 11번).
- 기록 동의가 없거나 끈 사람의 요청 (19.5). 기록 코드는 요청 처음에 동의를 보고, 없으면 기록할 것을 모으지도 않는다.
- 링크 페이지 본문, 사진, 문맥 원문, 초안을 저장했는지(★22). 레시피 초안의 만드는 법 글도 남기지 않고 글자 수만 남긴다(링크에서 왔으면 남의 글이고, 붙여 넣은 글이면 내 문장 칸에 이미 있다).

**한 줄에 남는 것** (B3-74 1번의 목록 순서)

| 목록의 것 | 칸 | 모양 |
|---|---|---|
| 사람 | `user_id` | 사용자 번호 |
| 시각 | `created_at` | 기록을 남긴 때(응답을 만든 직후). 90일 기준점(19.6) |
| 걸린 시간 | `duration_ms` | 요청을 받은 때부터 응답을 만든 때까지 |
| 길 | `path`, `entry` | `path`: `sentence`·`conversation`·`recipe_draft`. `entry`: `first`(첫 문장 주소)·`continue`(이어 말하기 주소) |
| 대화 번호·턴 번호 | `conversation_id`, `turn_no` | 있을 때만(둘 다 있거나 둘 다 없음). 실패한 이어 말하기는 시도한 턴 번호(그 턴은 대화 기록에 없다, 8.4) |
| 다시 보내기 키 | `idempotency_key` | 앱이 보낸 `Idempotency-Key`(없으면 null). 적용을 이을 때 쓴다(19.4) |
| 내 문장 원문 | `user_text` | 거르지 않고 그대로(Q-V3-59 A, 처리방침 법적 해석 (바)와 같은 판단). 이 칸만 가리지 않는다 |
| 문맥에 무엇을 넣었나 | `context` jsonb | `{ today, viewedWeek, selectedDay, features, bodyInfoIncluded, previousTurns }`. 문맥 원문(그 주 식단·레시피·설정·몸 정보 줄)은 없다(B3-74 2번) |
| AI 호출 수 | `ai_calls` | 대화 도구 고리의 호출 수 + 초안·새 메뉴 판정 호출 (B3-76 구현: 부르기 시작한 호출을 센다 — 실패한 호출도 1. 알림(`report_unhandled`)만 부른 응답은 결과를 돌려주고 한 번 더 부르므로 마지막에 도구 없는 호출 `{ call, tools: [] }`이 `steps`에 있다) |
| AI가 부른 도구의 순서·이름·입력, 도구마다 서버 결과 | `steps` jsonb | `[{ call, tools: [{ name, input, result }] }]`. `call`은 몇 번째 AI 호출, `tools`는 그 응답에 나온 순서(서버가 돌린 순서는 새 재료 먼저·하루 기준 나중이라 다를 수 있다). `input`은 AI가 넘긴 그대로에 19.2 가림. `result`는 아래 표 |
| AI의 마지막 응답 종류와 글 | `reply` jsonb | `{ kind, text, lines, notes }`. `kind`: `proposal`·`answer`·`clarification`·`menu_recommendation`·`recipe_draft`. `text`는 답·되묻기·추천 글(19.2 가림). `lines`는 줄마다 `{ action, ok, reason, fields, changedSlots, notices }`(바뀐 칸은 개수만), `notes`는 사유 그대로 |
| 초안 | `draft` jsonb | `{ source: "menu" \| "text" \| "link", menu, link, result }`. `link`는 `{ url, ok, reason, chars }`(주소, 읽기 성공 여부, 실패 사유 `timeout`·`blocked_address` 등, 읽은 글자 수 — 본문 없음, B3-74 4번). `result`는 `{ ok, reason }` 또는 `{ ok: true, name, meals, slot, lines: [{ name, amount, unit, ingredientId }], notes, kcal, proteinG, carbG, fatG, stepsChars }`(B3-76 구현: 끼니는 초안 폼과 같은 `meals` 목록. 재료 줄은 새 재료면 이름·분량·단위와 `ingredientId: null`, 기존 재료면 `name`·`unit`이 null이고 재료 번호·분량 — 이름은 그 번호로 본다. `notes`는 초안의 `notes` 그대로) |
| 답 검사(B2-30)가 거른 것 | `answer_check` jsonb | 걸렀을 때만: `{ reason: "unverified_numbers" \| "empty" \| "too_long", numbers, text }`. `text`는 거른 AI 답(19.2 가림), `numbers`는 근거에 없던 숫자 |
| 실패 사유 | `failure`, `failure_detail` | `failure`: `ai_failed`·`too_many_steps`·`body_ai_consent_required`·`server_error`. `failure_detail`: `api_error_<HTTP 상태>`·`connection`·`sdk_timeout`·`no_key`·`refusal`·`max_tokens`·`invalid_output`(초안 AI의 답이 형식에 맞지 않음)·`script_missing`(가짜 AI 대본에 없음)·`script_fail`(대본의 `fail: true`)·`tool_limit`(가짜 AI의 도구 한도)·`unknown`(코드 없는 AI 실패)·`exception`(서버 예외). `too_many_steps`·`body_ai_consent_required`는 null. 오류 글 원문은 남기지 않는다. 코드는 `AssistantModelError`의 `detail`(B3-76이 더함, `data/ai/claude.ts` `aiErrorDetailOf`) |
| 같은 요청의 `ai_usage` 줄 | `ai_usage_ids` integer[] | 그 요청에서 남은 `ai_usage.id` 모두(도구 왕복·초안·새 메뉴 판정 포함, B3-76 10번) |
| 지시문·도구 정의 | `prompt_ref` jsonb | `{ commit, assistantPromptHash, draftPromptHash }`. `commit`은 Vercel이 주는 `VERCEL_GIT_COMMIT_SHA`(로컬은 null), 해시는 실제로 보낸 지시문 + 도구 목록 JSON의 SHA-256 앞 12자(features마다 도구 목록이 달라서 커밋만으로는 모자람). 초안 길이면 초안 지시문 해시도 |
| 적용 결과 (B3-77) | `apply_state`, `apply_result`, `applied_at` | 19.4 |

**도구별 `result`** (도구 결과를 AI에게 돌려준 것과 같은 정보에서 가림을 거친 것)

| 도구 | `result` |
|---|---|
| 식단·설정·재료·레시피·휴지통·남은 끼니 할 일 도구(`propose_*`, 몸 정보 셋 빼고) | `{ ok: true, action, fields, changedSlots }` 또는 `{ ok: false, reason }`. `fields`는 설정·레시피 줄의 "지금 값 → 새 값"(하루 기준 포함, 가리지 않음 ★23), `changedSlots`는 바뀐 칸 수 |
| 몸 정보 셋(`propose_save_body_profile`·`propose_record_weight`·`propose_recalculate_daily_standard`) | 같은 모양에 19.2 가림. 칸 오류는 `{ ok: false, reason: "invalid_input", errors: [{ field, code }] }` 그대로(값 없음) |
| 읽기 도구(`read_*`) | `{ ok, chars }`만. 읽은 값(식단·레시피·설정 등)은 문맥과 같은 것이라 남기지 않는다(Q-V3-59 A) |
| `report_unhandled` | `{ reason, quote, screen }`(입력 그대로에 19.2 가림) |
| `answer_question`·`answer_recipe_steps` | `{ ok }`. 답 글은 `reply.text`·`answer_check`에 |
| `answer_weight_change` (B3-63) | 입력(`from`·`to` 날짜)은 그대로, 결과는 `{ ok: true, answer: "[가림]" }` 또는 기간 오류 사유. 서버가 지은 답 글은 몸무게 숫자라 통째로 가린다 |
| `ask_clarification` | `{ ok }`. 되묻기 글은 `reply.text` |
| `propose_new_menus` (B3-69) | 입력(후보 메뉴 이름·끼니) 그대로, 결과 `{ shown: [이름], dropped: [이름], judged }`(`judged`는 싫어하는 재료 판정 `ok`·`failed`·`skipped`, `recommendNewMenus` 결과 그대로. 거른 이유를 하나씩 나누지는 않는다) |
| `propose_recipe_draft` | 입력 그대로. 결과는 `draft` 칸 |
| 이름을 모르는 도구·입력 모양 틀림 | `{ ok: false, reason }`(`unknown_tool`·`invalid_input`) |

**예** (지어낸 문장. 포케 레시피가 없는 X의 한 문장 일)

```json
{
  "path": "sentence", "entry": "first", "conversationId": null, "turnNo": null,
  "userText": "목요일 점심 포케 추가",
  "context": { "today": "2027-01-04", "viewedWeek": "2027-01-04", "selectedDay": null,
               "features": ["bundle_ga_chat", "conversation", "body_info", "bundle_ba_chat", "apply_request_key"],
               "bodyInfoIncluded": false, "previousTurns": 0 },
  "steps": [
    { "call": 1, "tools": [
      { "name": "read_recipes", "input": {}, "result": { "ok": true, "chars": 2140 } } ] },
    { "call": 2, "tools": [
      { "name": "report_unhandled", "input": { "reason": "not_understood", "quote": "포케", "screen": null },
        "result": { "ok": true } } ] },
    { "call": 3, "tools": [] }
  ],
  "reply": { "kind": "proposal", "text": null, "lines": [], "notes": [{ "reason": "not_understood", "quote": "포케" }] },
  "failure": null, "durationMs": 6210, "aiCalls": 3, "aiUsageIds": [9120, 9121, 9122],
  "promptRef": { "commit": "abc1234…", "assistantPromptHash": "3f9c0d1e2a4b", "draftPromptHash": null },
  "applyState": null
}
```

### 19.2 몸 정보 가림 (B3-74 3번, Q-V3-59 A, ★23)

**규칙**: `user_text` 밖의 모든 칸에서 몸 정보 **값**은 `"[가림]"`이 된다. 값이 있었는지(null이 아님)와 칸 이름은 남긴다 — "AI가 키를 넘겼나"는 볼 수 있고 몇이었는지는 볼 수 없다. 숫자만이 아니라 성별·활동량·근력 운동·목표 종류도 몸 정보 표(`body_profiles`)의 값이라 가린다(★23 "몸 정보 값은 가리고"). 하루 기준(설정 값: 칼로리·단백질, 탄수·지방 기준)은 가리지 않는다. 기록 날짜(`record_weight`의 `date`)·기간 날짜(`answer_weight_change`의 `from`·`to`)·키 출처(`heightSource`)는 값이 아니라 남긴다.

| 어디 | 칸 | 남는 모양 |
|---|---|---|
| `propose_save_body_profile` 입력 | `birthYear`, `sex`, `heightCm`, `weightKg`, `skeletalMuscleKg`, `bmrKcal`, `bmrMeasuredOn`, `activity`, `strengthTraining`, `goalKind`, `goalAmountKg`, `goalWeeks`, `goalMonths`, `goalUntil` | null이 아니면 `"[가림]"` |
| 그 줄의 미리 보기 `action.input` (`save_body_profile`, 저장된 몸 정보와 합친 전체 — 건강 앱 키·몸무게가 들 수 있음) | 위 칸 모두 | 같음. `heightSource`는 그대로 |
| `propose_record_weight` 입력·미리 보기 `action` | `weightKg`, `skeletalMuscleKg` | `"[가림]"`. `date`는 그대로 |
| `propose_recalculate_daily_standard` 미리 보기 `action` (`apply_daily_standard`) | `kcal`, `proteinG` | **그대로**(하루 기준, ★23) |
| 같은 줄의 `standard` | `bmrKcal` | `"[가림]"`. `bmrSource`·`warnings`·`goalReached`·`remeasureBmr`·`numbersShownToUserOnly`는 그대로 |
| 몸 정보 줄의 `fields` ("지금 값 → 새 값") | 몸 정보 칸의 값 | `"[가림]"`. 하루 기준 칸은 그대로 |
| 사유 `age_out_of_range`의 `currentValues` | `age` | `"[가림]"` |
| 사유 `already_set`의 `currentValues` | 지금 하루 기준 | 그대로 |
| `answer_weight_change` 결과와 그 답 글(`reply.text`) | 답 글 전체 | `"[가림]"` (B3-63 답은 몸무게 숫자로만 된 글) |
| 적용 결과(19.4)의 몸 정보 줄 | 위 `action`과 같음 | 같음 |
| 문맥의 몸 정보 줄(`loadBodyContextForAi`) | — | 남기지 않음. `bodyInfoIncluded: true`만 |
| **AI가 쓴 글**: `reply.text`(답·되묻기), `answer_check.text`·`numbers`, `report_unhandled`의 `quote`, 할 일 줄 안의 AI 글 | 아래 "몸 값 목록"과 같은 숫자 | 그 숫자만 `"[가림]"` |

- **몸 값 목록**: 그 요청에서 서버가 본 몸 정보 값 — 문맥에 넣은 몸 정보(②가 있을 때: 태어난 해·키·넣은 기초대사량·목표 양·직접 몸무게·골격근량), 몸 정보 도구의 입력, 미리 보기에서 합친 저장값·계산한 기초대사량, 몸무게 변화 계산에 쓴 기록. AI가 쓴 글에서 이 값과 같은 숫자(`domain/assistant-answer.ts` `numbersIn`이 읽는 숫자, "73"·"73.0"·"1,659.75")를 가린다. 내 문장 칸은 건드리지 않는다. 그래서 "73킬로로 기록해 줘"(②·①이 있는 X)의 기록은 `user_text`에만 `73`이 있다(B3-76 6번).
- **대가**: 몸 값과 우연히 같은 다른 숫자(레시피 단백질 73 g 등)도 AI 글에서 가려질 수 있다(덜 남기는 쪽으로 틀림). 숫자 때문에 생긴 문제는 사유 코드와 가림 표시로만 본다(decisions 453행의 대가 그대로).
- **표가 다루는 도구 — 빠짐없이 찾은 방법**: 몸 정보 표(`body_profiles`·`weight_records`)를 읽거나 쓰는 대화 코드는 `data/assistant/body-actions.ts`(몸 정보 셋의 미리 보기·적용, `aiViewOfBodyLine`), `body-context.ts`(문맥), `weight-change.ts`(몸무게 변화)뿐이고, `actions.ts`는 몸 정보 줄을 `body-actions.ts`의 `loadBodyState`로 넘기기만 한다(`data/assistant/`에서 `bodyProfiles`·`weightRecords`·`loadBodyState`를 찾아 확인, 2026-12-11 HEAD 8077a06). 읽기 도구 7개(`read_*`)는 몸 정보를 읽지 않는다(`read_settings`는 하루 기준만). 새 몸 정보 도구를 만들면 이 표에 줄을 더하고 B3-76 6번 테스트에 같은 문장을 더한다.
- **대화 기록과 다른 점**: 대화 기록(`conversation_turns.reply_lines`)은 지금처럼 몸 정보 줄의 값을 그대로 둔다. 그것은 사용자 자신에게 보이는 대화 기록이고(8.5, Q-B35-1), 이 기록은 운영자가 읽는 것이라 다르다.
- 구현 자리 (B3-76): 가림은 순수 함수 `domain/assistant-log.ts`의 `maskBodyFields`(칸 이름으로 가림, `BODY_VALUE_FIELDS`)·`maskNumbersInText`(AI 글의 숫자)·`maskAssistantLogParts`(한 줄을 한 번에)이고, 표의 줄마다 `domain/assistant-log.b3-76.test.ts`가 본다. AI 글을 가리는 칸은 `reply.text`, `answer_check.text`·`numbers`, `reply.notes[].quote`, 도구 입력 `report_unhandled.quote`·`answer_question.text`·`ask_clarification.question`이다.
- 몸 값 목록의 구현 (B3-76, be 판단): DB에서 읽는 몸 값은 요청의 `features`에 `body_info`가 있으면 저장된 태어난 해·키·넣은 기초대사량·목표 양과 **모든** 몸무게 기록의 몸무게·골격근량이다(문맥에 넣은 것보다 넓다 — 건강 앱 기록·11번째 뒤 기록도. 몸무게 변화 계산에 쓴 기록이 이 안에 든다). 여기에 도구 입력·결과·할 일 줄·사유에 든 몸 정보 칸의 숫자(나이 포함)를 더한다. 덜 남기는 쪽으로 넓혔다.

### 19.3 표와 저장 방식, 기존 방식 재사용 판단

**새 표 `assistant_logs`** (19.1의 칸 그대로)

| 표 | 누구의 것 | 한 줄은 | 계정 삭제 | 백업 |
|---|---|---|---|---|
| **새** `assistant_logs` | `user_id` 직접(외래 키 cascade) | 말로 시키기 요청 하나 | cascade | 넣음 (`conversation_turns` 바로 뒤) |

- `conversation_id`는 `conversations.id`를 가리키는 외래 키 **cascade**다. 대화가 지워지면(한 대화 지우기, 모두 지우기, 대화 90일 정리) 그 대화의 기록 줄이 DB에서 함께 지워진다.
- 검사: `path`·`entry`·`failure`·`apply_state` 값 목록, `(conversation_id is null) = (turn_no is null)`, `turn_no` 1~10.
- 색인: `(user_id, created_at)`(내려받기·사람별 지우기), `(created_at)`(90일 정리), `(conversation_id)`(대화 cascade), `(user_id, idempotency_key)`(적용 잇기).
- RLS 켬, 정책 없음(다른 표와 같음, 8.1). 앱 서버만 닿는다. 내려받기용 읽기 전용 역할은 19.8.
- **쓰는 때**: 요청 하나에 쓰기 한 번(응답을 만든 직후, 같은 권고 잠금 안에서 "기록 동의가 지금도 유효한가"를 다시 보고 넣는다). 구현(B3-76): `data/assistant/conversation-turn.ts`가 요청 처음에 `startAssistantLog`(동의가 없으면 null, 모으지 않음)로 `AssistantLogRecorder`를 만들어 `deps.log`로 넘기고, 끝에 `saveAssistantLog`로 넣는다. 이어 말하기는 턴을 끝내기(`completeConversationTurn`·`cancelConversationTurn`) 전에 넣는다. 서버 예외는 `server_error` 줄을 남기고 그대로 던진다(응답은 지금처럼 500). 걸린 시간은 route가 요청을 받은 때부터다. 요청 중에는 서버 메모리에만 모은다. 그래서 Vercel이 함수를 끊으면(최대 300초, 8.4) 그 요청은 줄이 없다. 앱은 60초에 포기하지만 서버는 끝까지 돌아 줄을 남기므로, 앱이 본 "시간 초과"는 `duration_ms`가 60,000을 넘는 줄로 본다(내려받기가 표시).
- **실패해도 응답은 그대로** (B3-76 9번): 기록 쓰기는 `try … catch`로 감싸고 응답을 바꾸지 않는다. 서버 로그에는 `[말로 시키기 기록] 남기지 못했습니다 (<오류 종류·Postgres 코드>)` 한 줄만 — 오류 객체를 통째로 찍지 않는다(Drizzle 오류에는 넣으려던 값, 곧 내 문장이 들어 있다).
- **잠금**: 대화 쓰기 잠금(`lockConversationWrites`, 권고 잠금 7003)을 함께 쓴다. 기록 넣기, 기록 끄기, 한 대화·모두 지우기가 줄을 서서, "끄기와 동시에 끝난 요청이 끈 뒤에 줄을 남기는" 일이 없다. 모두 지우기 **뒤에** 끝난 요청의 줄은 남는다(지운 뒤의 새 기록이다, 복원 때도 `created_at`이 지운 시각 뒤라 같다).

**기존 방식 재사용 판단**

| 기존 것 | 판단 | 이유 |
|---|---|---|
| `conversations`·`conversation_turns`에 한 문장 일까지 넣기 | **쓰지 않음**, 새 표 | 대화 기록은 동의 없이 AI 사용의 일부로 남고(8.9), 사용자가 목록으로 보며(`GET /api/conversations`), 기준점이 마지막으로 주고받은 때다. 기록은 따로 받는 동의(Q-V3-60 A)·사용자에게 보이지 않음(Q-V3-62 A)·남긴 때 기준(★20)이라 셋 다 다르다. 한 문장 일을 넣으면 대화 목록에 보이게 된다 |
| 대화와의 연결 | **외래 키 cascade** | 한 대화 지우기·대화 90일 정리를 새 코드 없이 따른다 |
| `ai_usage` | **표는 그대로**, 기록 줄이 그 줄 번호를 가짐 | `ai_usage`는 모든 사람의 비용 기록(동의와 상관없음)이라 칸을 더하지 않는다. 요청 안에서 `recordAiUsage`가 넣은 줄 번호를 모은다: `AsyncLocalStorage`(Node 내장) 한 칸으로 "지금 요청의 기록 모음"을 두고, `recordAiUsage`가 그 칸이 있으면 넣은 `id`를 더한다. AI 부르는 함수들(대화 `askClaudeAssistant`, 초안 `askClaudeRecipeDraft`, 새 메뉴 판정 `askClaudeMenuJudgeFor`, 가짜 AI `e2e-ai-script.ts`)의 모양을 바꾸지 않아도 된다 |
| `consent_records` | **재사용**: `kind`에 `assistant_log` | 19.5 |
| `personal_data_erasures` + 복원 때 다시 지우기 | **재사용**: 새 `kind` `assistant_logs` 하나, `all_conversations`의 뜻을 넓힘 | 19.7 |
| 매일 정리 `GET /api/cron/wake-db` | **재사용** | 19.6 |
| 계정 삭제 | **재사용**(cascade) | `user` 줄과 함께 지워진다. B3-15 1번 "표마다 센다"에 새 표 |

**마이그레이션 (be 판단)**: 설계가 이 장으로 정해져 있으므로 B3-75에서 하나로 냈다 — **`0049_assistant_logs`** (2026-12-11, 개발 DB에 적용, 운영은 아직): `assistant_logs` 표, `consent_records_kind_check`에 `assistant_log`, `personal_data_erasures_kind_check`에 `assistant_logs`(검사는 지웠다가 다시 만듦, 기존 줄을 바꾸지 않음). B3-75의 "끄면 지움"이 표를 필요로 하기 때문이다. 별도 worktree에서 만들고 번호를 확인한다(TEAM.md). 운영에는 1월 빌드 전 push에 먼저 나가도 된다 — 동의 버전 목록이 비어 있거나 동의를 보내는 앱이 없어 0줄이다(★21, 19.5).

### 19.4 적용 결과 잇기 (B3-77)

| 칸 | 값 |
|---|---|
| `apply_state` | `null`(할 일 목록이 아님: 되묻기·답만·초안·실패) · `not_applied`(목록을 보였고 아직 적용 없음 — 앱이 닫으면 그대로) · `applied` · `rejected` · `unknown`(적용을 이을 수 없는 앱의 목록) |
| `apply_result` | `{ lines: [action…](19.2 가림), rejected: [{ index, reason }] \| null, reason: "rejected" \| "conversation_ended" \| "not_found" \| null }` — 마지막 적용 시도 |
| `applied_at` | 적용이 성공한 때 |

- **대화 안의 목록**: 적용 요청의 `conversationId`(빌드 8도 보냄)로 그 대화의 가장 최근 할 일 목록 줄을 찾는다. 적용한 줄은 대화 기록의 `applied_lines`와 같은 것이다(B3-77 4번). 그래서 대화 안 목록 줄은 처음부터 `not_applied`다.
- **한 문장 일의 목록**: 지금 적용 요청에는 어느 문장의 목록인지 알 값이 없다. 그래서 **적용 본문에 선택 칸 `requestKey`를 더한다**: 그 문장을 보낼 때 쓴 `Idempotency-Key`(앱은 이미 말마다 만든다, 8.4). 서버는 그 사람의 `idempotency_key`가 같은 가장 최근 줄을 찾는다.
  - 앱이 이것을 한다는 표시로 요청 본문 `features`에 **`"apply_request_key"`**를 싣는다. 이 표시가 있는 요청의 목록 줄은 `not_applied`로 시작하고, 없으면(빌드 8) `unknown`이다(B3-77 6번 "적용 모름"). `features`의 모르는 글자는 도구 목록에 영향이 없다(`includes`로만 본다).
  - `requestKey`가 없거나 모양이 틀리거나 맞는 줄이 없으면 **무시**하고 적용은 지금 그대로다. 적용 응답·거절 코드는 바뀌지 않는다.
- **쓰는 때**: 적용이 끝난 뒤(성공이든 규칙 거절이든) 따로 한 번 쓴다. 적용 트랜잭션 안에 넣지 않는다 — 거절이면 그 트랜잭션은 되돌려지고(`ConversationRollback`), 기록 쓰기 실패가 적용을 실패시키면 안 된다. 실패해도 응답은 그대로, 로그는 19.3과 같은 한 줄.
- 레시피 초안을 저장했는지는 남기지 않는다(★22, B3-77 5번).
- 구현 (B3-77): 처음 상태는 기록 줄을 넣을 때 정한다(`domain/assistant-log.ts` `initialApplyStateOf`: 할 일 줄이 있는 목록만, 대화 번호가 있으면 `not_applied`, 한 문장이면 `apply_request_key`가 있을 때 `not_applied` 아니면 `unknown`). 적용 주소가 응답을 만든 뒤 `recordAssistantLogApply`(`data/assistant-log.ts`)가 잠금 7003 안에서 줄을 찾아 고친다. 대화 번호가 있으면 그 대화로만 찾는다(requestKey는 보지 않음). `requestKey`가 글자가 아니거나 모양이 틀리면 없는 것으로 본다(400 아님). 거절로 남는 사유는 `rejected`(줄 거절)·`conversation_ended`·`not_found`이고 `invalid_input`(줄 모양)은 남기지 않는다. 이미 `applied`인 줄에 뒤 시도가 거절되면(끝난 대화에 다시 보냄 등) `apply_state`·`applied_at`은 그대로 두고 `apply_result`만 마지막 시도로 바꾼다(be 판단). 기록 쓰기가 실패해도 적용 응답은 같고 로그는 19.3과 같은 한 줄이다.

### 19.5 기록 동의 (Q-V3-60 A, B3-75)

8.2 표 꼴:

| 동의 | 어디에 | 남기는 것 | 거두기(끄기) | 다시 동의 |
|---|---|---|---|---|
| 말로 시키기 기록 (`assistantLog`) | `consent_records` `kind = 'assistant_log'` | 줄마다 버전, `agreed_at`, `withdrawn_at` | 거두지 않은 줄에 `withdrawn_at` + **그 사람의 기록 모두 지움**(같은 트랜잭션) + 지운 일 `assistant_logs`(19.7) | 새 줄을 더한다. 같은 버전의 유효한 줄이 있으면 더하지 않는다. 다시 켜면 빈 기록에서 시작 |

- **버전 값**: `domain/assistant-log-consent-versions.ts`에 `ASSISTANT_LOG_CONSENT_VERSIONS`(받는 목록)·`ASSISTANT_LOG_CONSENT_VERSION`(`/api/me`가 알려 줄 지금 문구). 날짜 글자다. **B3-80(2026-12-12)에서 `ASSISTANT_LOG_CONSENT_VERSIONS = ["2026-12-11"]`, `ASSISTANT_LOG_CONSENT_VERSION = "2026-12-11"`을 넣었다** — D3-38이 정한 문구 버전(design-v3 33.9 "문구 버전", d5d635f)이고, 기록 항목이 든 AI 동의 시트 문구 버전과 같은 날짜다. 1월 빌드 전이라 이 버전에 동의한 사람이 없으면 F3-70 캡처 뒤 문구를 고쳐도 값은 그대로 둔다(design-v3 33.4와 같은 기준). 넣기 전(B3-75~B3-80 사이)에는 받는 목록이 비어 지금 버전이 `null`이고 동의 주소가 400 `invalid_input`이었다 — 그 갈래는 코드에 그대로 있고 테스트가 버전 모듈을 바꿔 끼워 본다. 빌드 8은 `assistantLogConsent`를 읽지 않으므로(19.9) 바뀌는 것은 그 칸의 `version` 값뿐이고, 동의 화면이 없어 운영 기록은 여전히 0줄이다(★21).
- E2E 서버에서만 시험 버전 `"e2e-test"`를 더 받는다(8.2 E2E 시험 버전과 같은 막음: Vercel 아님 + 오늘 고정 + E2E용 로컬 DB). E2E 서버의 `/api/me` `version`은 B3-80부터 실제 버전 `"2026-12-11"`이다(그 전에는 `"e2e-test"`). Maestro·섞임 검사는 `/api/me`의 `version`을 그대로 보낸다.
- **유효한 기록 동의**: 거두지 않았고 버전이 받는 목록 안. 기록은 여기에 더해 요청이 AI 검사(AI 켜짐 + AI 동의, `runAiApi`)를 지난 때만 생긴다.
- **AI 동의 거두기·AI 끔·① 거두기**: 기록 동의 줄은 그대로다(② 줄과 같은 규칙, 8.2). 다시 AI를 쓰게 되면 그대로 기록된다. 기록도 지우지 않는다(★25).

`GET /api/me`에 더하는 칸 (B3-75):

```json
"assistantLogConsent": { "status": "none", "version": "2026-12-11" }
```

- `status`: `"none"`(동의한 적 없음·끔) · `"agreed"` · `"outdated"`(끄지 않았지만 버전이 목록 밖). `version`: 앱이 보여 줄 지금 문구 버전(지금 `"2026-12-11"`, 받는 목록이 비면 `null`). 타입 `AssistantLogConsentView`(`domain/assistant-log.ts`), `MeView.assistantLogConsent`는 **선택 칸**(`?`)으로 둔다 — 앱의 기존 시험용 가짜 `/api/me` 값이 깨지지 않게(15.2 `agreedVersion`과 같은 이유). 서버는 늘 보낸다.

| 주소 | AI 검사 | 본문 → 결과 |
|---|---|---|
| `POST /api/me/assistant-log-consent` | 동의할 때만 예 | `{ version }` → `{ ok: true }`. 확인 순서: AI 켜짐(403 `ai_disabled`) → AI 동의 유효(403 `ai_consent_required`) → 받는 버전(400 `invalid_input`). 입구는 `runApi`, AI 검사는 data 함수 안(② 동의 주소와 같은 방식, 8.5). 두 번 눌러도 한 줄 |
| `DELETE /api/me/assistant-log-consent` | 아니오 | → `{ ok: true }`. AI가 꺼졌거나 동의가 없어도 된다. 한 트랜잭션: 권고 잠금 → 동의 거둠 → 기록 모두 지움 → 거둔 동의나 지운 줄이 있으면 지운 일 `assistant_logs` 한 줄. 아무것도 없으면 지운 일을 남기지 않는다 |

- 거절 코드는 모두 기존 코드다(새 코드 없음).
- 앱의 순서(F3-70 1·2번): AI 동의(`POST /api/me/ai-consent`)가 성공한 **뒤** 기록 동의를 보낸다. 기록 동의만 실패하면 AI는 쓸 수 있고 문구는 D3-38이 정한다. 다시 동의 판(60.7)에서 기록 항목의 처음 상태(이미 켠 사람에게 켜진 채 보일지)와 그 판에서 끄면 `DELETE`를 부를지는 D3-38이 정한다.
- 섞임: 세션의 사람 것만 읽고 바꾼다(B3-75 5번, 섞임 검사에 더함).
- **구현 (B3-75, 2026-12-11)**: `domain/assistant-log.ts`(값 목록·`AssistantLogConsentView`·`assistantLogConsentVersionsOf`), `domain/assistant-log-consent-versions.ts`(빈 목록·`null`·E2E `"e2e-test"`), `data/assistant-log-consent.ts`(`agreeToAssistantLogConsent`, `withdrawAssistantLogConsent`, `getAssistantLogConsentView`, B3-76이 부를 확인 지점 `hasValidAssistantLogConsent`), `app/api/me/assistant-log-consent/route.ts`, `data/me.ts`, `MeView.assistantLogConsent?`(`domain/api-responses.ts`). 상태 계산은 몸 정보 동의의 `bodyConsentStatusOf`·`isAcceptedBodyConsentVersion`을 그대로 쓴다(모양이 같음). 켜기·끄기는 대화 쓰기 잠금(`lockConversationWrites`, 이번에 export) 안이다. 섞임 검사: `scripts/mixing-e2e`(X 준비에서 켬, Y 켜기 시도 `ai_disabled`·끄기, Z `pending_approval`).
  - 테스트: `app/api/me/assistant-log-consent.b3-75.test.ts`(1~5번, ★25, 목록이 빈 때), `data/assistant-log-consent.b3-75.test.ts`(끄기의 지우기·지운 일, 복원 뒤 기록 0줄·동의 꺼짐, 두 번 눌러도 한 줄), `domain/assistant-log.b3-75.test.ts`(실제 버전 값, B3-80에서 `"2026-12-11"`로 고침), `data/account-deletion.b3-15.test.ts`("표마다 센다"에 `assistant_logs`·기록 동의).
  - **B3-80 (2026-12-12)**: `domain/assistant-log-consent-versions.ts`에 값 넣음. 테스트 `app/api/me/assistant-log-consent.b3-80.test.ts`(바꿔 끼우지 않은 실제 값으로 1~4번: 개발 서버 `none`·`2026-12-11`, 동의 → `agreed`, `2026-12-10`·`e2e-test` 400, E2E 서버 `e2e-test`와 실제 버전 모두 받음). 새 마이그레이션 없음.

### 19.6 보관과 지우기 (B3-74 5·6번, ★20·★25, Q-V3-60·62 A)

- **기준점: 남긴 때**(`created_at`). `created_at <= 지금 − 90일`이면 매일 정리(`GET /api/cron/wake-db`, 한국 정오)가 지운다 — 그래서 **90일 + 최대 하루**. 89일 23시간은 남고 90일 0분은 지운다(8.3과 같은 식). 로그는 `[말로 시키기 기록 정리] 90일 지난 줄 n개 지움`만(사용자 id·내용 없음). 실패해도 깨우기는 성공(8.3과 같음). 상수 `ASSISTANT_LOG_RETENTION_MS`(90일).
- **대화 기록과 기준점이 다르다**: 대화는 마지막으로 주고받은 때부터 90일이다(8.3). 그래서 오래 이어진 대화는 앞 턴 기록 줄이 대화보다 먼저 지워진다. 반대로 대화가 90일 정리로 지워지면 cascade로 그 대화의 기록 줄도 지워진다 — 실패한 이어 말하기 줄은 대화의 `last_activity_at`을 바꾸지 않으므로 자기 90일보다 **일찍** 지워질 수 있다(덜 남기는 쪽).

| 일 | 지워지는 기록 | 지운 일 (`personal_data_erasures`) |
|---|---|---|
| 한 대화 지우기 `DELETE /api/conversations/{id}` | 그 대화의 기록 줄(cascade). 다른 대화와 한 문장 일 줄은 남음 | 지금처럼 `conversation`(대화를 지웠을 때) |
| 대화 기록 모두 지우기 `DELETE /api/conversations` | 그 사람의 기록 **모두**(한 문장 일·초안·실패 줄까지, Q-V3-62 A) | `all_conversations` — **대화나 기록 줄 중 하나라도 지웠으면** 남긴다(지금은 대화를 지웠을 때만) |
| 기록 동의 끄기 `DELETE /api/me/assistant-log-consent` | 그 사람의 기록 모두 | 새 `assistant_logs` |
| 계정 삭제 | 모두(`user` cascade) | 지금처럼 그 사람의 줄도 지움(`deleted_accounts`가 막음) |
| 90일 지남 | 그 줄 | 남기지 않음(복원해도 다음 정리가 지움) |
| ① 거두기, AI 동의 거두기, 운영자가 AI를 끔 | **지우지 않음**(★25) | — |
| 새 대화로(`superseded`)·그만둠(`end`)·10턴 다 씀 | 지우지 않음 | — |

- 지우기는 모두 권고 잠금(7003) 안이고, 사람 조건(`user_id`)으로만 지운다(B3-78 8번 섞임). 90일 정리는 잠금 없이 시각 조건으로만 지운다(대화 90일 정리와 같음).
- 구현 (B3-78): 90일 정리 `purgeExpiredAssistantLogs`(`data/assistant-log.ts`, 매일 정리에서 대화 정리 뒤, 실패 로그도 오류 종류만), 모두 지우기 `deleteAllConversations`(`data/conversations.ts`)가 기록 줄도 지우고 대화나 기록 줄 하나라도 지웠으면 `all_conversations`를 남긴다. 한 대화 지우기·계정 삭제는 cascade 그대로, 끄기는 B3-75. 테스트: `data/assistant-log.b3-78.test.ts`, `app/api/cron/wake-db/assistant-logs.b3-78.test.ts`(★25·끄기·계정 삭제는 B3-75·B3-15 테스트).
- 섞임 검사 (B3-81, 2fc0c4e, BUG-BA9-1): `scripts/mixing-e2e/check.ts` `countRowsOf`가 `assistant_logs`도 센다. 확인 4개를 더했다(211 → 215): 준비에서 X 기록 1줄 이상, 7번 Y 직접 호출(기록 끄기·대화 모두 지우기 포함) 앞뒤, Y ①·② 거두기 앞뒤, 8번 Y 계정 삭제 앞뒤로 X 기록 줄 수가 같다. 끄기가 사람 조건 없이 지우게 바꾼 시험 갈래(커밋 안 함)에서는 4개가 실패한다.
- 앱 주소 가운데 기록을 읽어 돌려주는 것은 없다(Q-V3-62 A). 관리자 화면에도 없다.

### 19.7 백업 복원 때 되살아나지 않게 (B3-74 7번, 8.1 방식 그대로)

- `assistant_logs`를 `BACKUP_TABLES`의 `conversation_turns` 바로 뒤에 넣는다(참조하는 `user`·`conversations` 뒤). 표가 늘면 기존 테스트가 알린다.
- `PERSONAL_DATA_ERASURE_KINDS`에 **`assistant_logs`**(기록 동의 끄기)를 더한다. 새 `kind`가 필요한 이유: 끄기는 기록과 함께 **동의도 거두는** 일이라, 복원 때 동의를 다시 거둬야 한다(안 그러면 복원 뒤 끈 사람의 기록이 다시 쌓인다). 대화 지우기 두 종류로는 표현할 수 없다.
- 복원 트랜잭션 안의 다시 지우기(`db/backup/backup-data.ts`):
  - `conversation`: 지금처럼 대화를 다시 지운다(`reEraseConversations`) → 그 대화의 기록 줄은 cascade.
  - `all_conversations` (**B3-78에서 구현**): 지금의 대화 다시 지우기에 더해 그 사람의 `created_at <= erased_at`인 기록 줄을 지운다(`reEraseAssistantLogs`에 더함). 기능 전의 `all_conversations` 줄에도 같이 적용되지만, 그때는 기록 줄이 없었으므로 지울 것이 없다.
  - `assistant_logs` (**B3-75에서 구현**, `reEraseAssistantLogs`): 그 사람의 `created_at <= erased_at`인 기록 줄을 지우고, `agreed_at <= erased_at`이고 거두지 않은 `assistant_log` 동의에 `withdrawn_at = erased_at`을 적는다(`reEraseBodyInfo`의 동의 거둠과 같은 방식). 다시 켠 뒤의 동의·기록은 지운 시각 뒤라 남는다.
  - 계정 삭제는 지금처럼 `deleted_accounts`.
- `restoreBackup` 결과에 `reErasedAssistantLogs`(다시 지운 기록 줄 수)를 더한다. 백업 파일에는 지운 기록도 최대 90일 남는다(처리방침 2장 백업 행 — PO3-11이 기록을 넣어 적는다).
- 테스트(B3-78 7번): 백업 → 모두 지우기 / 한 대화 지우기 / 끄기 → 복원 → 그 기록 0줄, 끄기는 동의도 꺼짐.

### 19.8 내려받기 (B3-74 11번, Q-V3-61 A, B3-79)

**명령 모양** (README에 화면 글자 단위로, B3-79 5번)

```bash
# 처음 한 번: 운영 주소를 붙여 넣으면(화면에 안 보임) 읽기 전용 접속 값을 저장소 밖 파일에 만든다
pnpm ai-logs:setup
# 매번: 기간(한국 날짜, 양끝 포함)만 넣는다. 계정은 고르지 않는다(늘 심바)
pnpm ai-logs:download --from 2027-01-05 --to 2027-01-11
```

- **계정**: 운영에서는 고를 수 없다. 늘 `role = 'admin'`인 계정(심바) 하나다 — 다른 사람 번호·이메일을 받는 칸이 없다(Q-V3-61 A). 개발 DB 시험용 `--dev`만 다른 계정을 받는다(`.env.local`의 개발 DB에서만, B3-79 1·3번 시험과 ★26 개발 시험 기록용). **구현(B3-79)에서 고침**: 계정은 역할의 정책이 정하므로 `--email`은 내려받기가 아니라 설정에 붙는다 — `pnpm ai-logs:setup --dev --email <이메일>` → `pnpm ai-logs:download --dev --from … --to …`. 개발 접속 값 파일은 `~/.jipbap/assistant-log-reader.dev.env`(운영 파일과 따로), 내려받은 파일 이름은 `assistant-log-dev_<from>_<to>.md`.
- **저장 위치**: 기본 `~/jipbap-ai-logs/`(폴더 0700, 파일 0600), 이름 `assistant-log_<from>_<to>.md`. `--out`으로 바꿀 수 있지만 실제 경로(`realpath`)가 이 저장소(`git rev-parse --show-toplevel`) 안이면 **거절**하고 아무것도 쓰지 않는다(B3-79 2번). 화면에는 줄 수와 파일 경로만 찍는다.
- **파일 모양**: 줄마다 한 절 — 시각(한국), 길, 대화·턴, 걸린 시간(60초 넘으면 "앱은 시간 초과로 보았을 것"), 내 문장, 문맥에 넣은 것, 도구 순서(호출마다 이름·입력·결과), 마지막 응답, 답 검사, 실패, 적용 결과, `ai_usage` 줄의 종류·토큰(같은 접속으로 읽음), 지시문 해시·커밋. 가린 값은 `[가림]` 그대로(B3-79 4번).
- **운영 DB 접속 값을 두는 곳**: 심바 컴퓨터의 `~/.jipbap/assistant-log-reader.env`(폴더 0700, 파일 0600, 저장소 밖). 명령은 이 파일에서만 읽는다 — 환경 변수·명령 줄 인자로 받지 않아 셸 기록에 남지 않는다(B3-79 3번). 파일 권한이 0600보다 넓거나 파일이 저장소 안이면 거절.
- **be 판단: 그 파일에는 운영 관리자 비밀번호가 아니라 읽기 전용 역할의 값을 둔다.** `ai-logs:setup`이 지금의 `db:prod:*`와 같은 방식(운영 주소를 화면에 안 보이게 붙여 넣기, 세션 풀러·개발 프로젝트 아님 검사, `prod` 입력, `db/production/connect.ts`)으로 한 번 접속해:
  1. 역할 `assistant_log_reader`(로그인 가능, 무작위 비밀번호, RLS 건너뛰기 없음)를 만들거나 비밀번호를 새로 바꾸고,
  2. `assistant_logs`·`ai_usage`에 SELECT만 주고,
  3. 두 표에 그 역할 전용 RLS 정책 `user_id = '<심바 번호>'`(설정 때 관리자 번호를 읽어 글자로 넣음)를 만든다.
  그래서 그 파일이 새어도 심바 계정의 기록과 사용량만 읽힌다 — 다른 사람 기록은 DB가 막는다(Q-V3-61의 "심바 계정만"을 스크립트 조건과 DB 둘로 지킴). 다시 돌리면 비밀번호를 바꾼다(유출 의심 때). 역할·정책은 마이그레이션이 아니라 이 설정이 만든다(개발·E2E DB에는 필요 없음). 관리자를 바꾸면(심바가 아닌 사람이 admin) 다시 돌린다.
- 운영에서 돌리는 사람은 심바다. be는 개발 DB로만 시험한다(B3-79 3번).
- **2026-12-13 넓힘 (19.12)**: 같은 역할이 식단 조사 표(레시피·재료·설정·식단·평가·기억한 일정)도 심바 줄만 읽고, 팀이 `pnpm prod-read`로 쓴다. 위 1~3번의 "두 표"는 19.12의 표 목록으로 바뀌었고, 없는 표(운영의 0049 전)는 건너뛴다.
- **구현 (B3-79, 2026-12-11)**: `scripts/assistant-log/` — `setup.ts`(운영은 `db/production/connect.ts` 그대로, 개발은 `--dev --email`), `download.ts`, `reader-role.ts`(역할·정책 SQL, 트랜잭션 하나, 다시 돌리면 비밀번호·정책을 바꿈), `read-logs.ts`(읽기 전용 트랜잭션, 조회도 파일의 사람 번호로 거름 — 정책과 두 겹), `format.ts`(파일 모양), `local-files.ts`(접속 값 파일·저장 위치), `args.ts`, `README.md`(심바 손작업 화면 글자).
  - 저장소 위치는 `git rev-parse` 대신 스크립트 파일 위치(두 칸 위)의 실제 경로로 정한다(git이 없어도 같은 답). `--out`·접속 값 파일 모두 실제 경로(링크를 따라간 경로, 없는 폴더는 있는 윗폴더 기준)로 본다. 저장 위치는 DB에 접속하기 전에 거절한다.
  - **Supabase의 `postgres`는 슈퍼유저가 아니라** `alter role … nosuperuser`가 `permission denied to alter role`로 거절된다(개발 DB에서 확인). 그래서 그 낱말은 적지 않고(새 역할은 원래 슈퍼유저가 아님), setup 끝에 그 역할로 접속해 `rolsuper`·`rolbypassrls`가 false인지, 사용자 표 읽기와 쓰기가 막혔는지 본다. 하나라도 아니면 `[실패]`.
  - setup은 그 역할로 다시 접속해 확인한다. 풀러가 새 역할을 알아보기까지 걸릴 수 있어 3초 간격 5번까지 다시 해 본다(개발 DB에서는 첫 번에 됨).
  - 확인 (개발 Supabase, 세션 풀러): `assistant_log_reader.<개발 ref>`로 풀러 접속이 된다. 두 계정(관리자 X 2줄, 다른 계정 Y 1줄, 지어낸 문장)에서 X 2줄만 보이고, X 줄에 Y의 `ai_usage` 번호를 넣어도 그 사용량 줄은 읽히지 않으며("읽지 못한 사용량 줄"), `--out <저장소/docs>`는 거절, 운영 파일 없이 운영 내려받기는 "먼저 setup" 안내. 테스트 `scripts/assistant-log/*.test.ts`(두 계정 PGlite에서 역할·RLS·조회·되돌림, 저장소 안 거절·링크, 0600 검사, 파일 모양·가림).
- 팀이 그 파일을 읽으면 내용이 Claude Code를 거쳐 Anthropic으로 간다(바-9 사실 6). 심바 계정의 학습 허용 설정은 **미확인**이고, 첫 내려받기를 부탁할 때 리더십이 한 번 보도록 안내한다(SB3-04 7번).

### 19.9 빌드 8 (B3-74 9번, 바 공통 사실 4)

| 바뀌는 것 | 빌드 8이 보는 것 | 근거 |
|---|---|---|
| 기록 남기기 | 없음. 응답 본문·상태 코드·머리글이 기록 전과 같다. 기록 쓰기가 실패해도 응답은 같다 | 19.3. B3-36 회귀 테스트·스냅숏이 그대로 통과해야 한다(B3-76 1번) |
| `GET /api/me`의 `assistantLogConsent` | 모르는 칸이라 무시 | 8.7 (나): `mobile/src/auth/me-request.ts`는 모양 검사 없이 아는 칸만 읽는다 |
| 새 주소 `…/assistant-log-consent` | 부르지 않음 | 빌드 8에 없는 화면 |
| 적용 본문의 `requestKey`, `features`의 `apply_request_key` | 보내지 않음 → 적용은 그대로, 기록은 `unknown` | 19.4. 빌드 8은 동의할 길이 없어 기록 줄 자체가 없다(★21) |
| 마이그레이션(새 표, 검사 두 개) | 없음 | 기존 줄을 바꾸지 않는다 |

- 빌드 8은 기록 동의를 보낼 화면이 없고, 받는 버전 목록을 D3-38 문구와 함께 넣으므로, 서버가 먼저 나가도 운영 기록은 **0줄**이다(★21). 그래서 빌드 8의 46.2·46.5 문구("한 번에 끝난 말로 시키기는 남지 않습니다")가 거짓이 되는 사람이 없다.

### 19.10 크기 (B3-74 10번)

| 경우 | 한 줄 어림 | 근거 |
|---|---|---|
| 짧은 한 문장 일 (40자, 호출 2번, 도구 2~3개, 목록 1~3줄) | 약 2~4 KB | 내 문장 ~120 B, `steps` ~1.5 KB(도구 입력·결과 각 100~300 B), `reply` ~1 KB(바뀐 칸은 개수만), 나머지 칸 ~0.5 KB |
| 대화 한 턴 | 같음 | 앞 턴 문맥 원문을 남기지 않음 |
| 붙여 넣은 레시피 글 4,000자 → 초안 | 약 15~20 KB | 내 문장 ~12 KB(한글 3 B/자) + 초안 재료 20줄 ~2 KB. 2 KB 넘는 칸은 Postgres가 압축(TOAST)해 실제는 더 작다 |
| 링크 초안 | 약 3 KB | 본문을 남기지 않음 |

- **심바 하루 10요청 × 90일 = 900줄**: 보통 900 × 4 KB ≈ **3.6 MB**, 모두 4,000자 글이라는 최악 900 × 20 KB ≈ **18 MB**. 색인 몇백 KB 더.
- Supabase Free(운영·개발 모두, decisions 31·40·79행. 262행에서 Pro는 "나중에 정함"이고 바꾼 기록은 찾지 못함): 프로젝트당 DB **500 MB**(`docs/stack.md` 요금제 표, 2026-11-28 조사 — 이번에 다시 보지 않음). 보통 0.7%, 최악 3.6%다. 지금 운영 DB 크기는 be가 운영 DB를 보지 않아 **미확인**이다(v3 어림: 한 사람 1년 1 MB 안쪽, `docs/v3-research-auth-public.md`).
- 암호화 백업 파일도 같은 만큼 커진다.

### 19.11 코드 자리 (B3-75~79가 만들 것)

- `domain/assistant-log.ts`(순수): 줄 타입, `path` 정하기, 19.2 가림 함수, `ASSISTANT_LOG_RETENTION_MS`, `AssistantLogConsentView`. `domain/assistant-log-consent-versions.ts`(버전 값).
- `data/assistant-log.ts`: 요청 안 모음(`AssistantLogRecorder`, deps로 `runToolLoop`·`createRecipeDraft`에 넘김), 동의 확인, 넣기, 적용 잇기, 지우기, 90일 정리. `data/assistant-log-consent.ts`: 동의·끄기·상태.
- `data/ai-usage.ts`: `AsyncLocalStorage` 모음 칸과 `recordAiUsage`가 넣은 `id`를 돌려받도록(`returning`).
- 붙는 곳: `data/assistant/conversation-turn.ts`(`proposeFirstSentence`·`continueConversation`이 동의를 보고 모음을 만들고 끝에 넣음), `data/assistant/proposal.ts`(도구·결과·답 검사·실패 사유), `data/assistant/recipe-draft.ts`(링크 읽기·초안), `data/assistant/apply.ts`·적용 주소(`requestKey`), `data/conversations.ts`(모두 지우기·지운 일 조건), `app/api/cron/wake-db/route.ts`, `db/backup/backup-data.ts`, `data/me.ts`, `app/api/me/assistant-log-consent/route.ts`, `db/schema.ts`.
- 내려받기: `scripts/assistant-log/`(`setup.ts`, `download.ts`, `reader-role.ts`, `read-logs.ts`, `format.ts`, `local-files.ts`, `args.ts`, `README.md`), `package.json`의 `ai-logs:setup`·`ai-logs:download`. (B3-79 구현됨)

### 19.12 운영 읽기 — 에이전트가 심바 계정 데이터를 읽기만 하는 길 (be, 2026-12-13 심바 결정)

**왜**: 다음 주 식단의 메뉴 반복 원인을 보려면 심바의 실제 레시피 영양값·식단·평가가 필요하다. 운영 접속(`db:prod:*`)은 사람 터미널 전용이라 에이전트가 볼 수 없다. 쓰기 길은 계속 막는다(`docs/ops-handover-research.md` 원칙: 권한이 좁은 값만 에이전트 가까이).

**모양**: 19.8의 읽기 전용 역할 `assistant_log_reader`와 접속 값 파일 `~/.jipbap/assistant-log-reader.env`를 그대로 넓혀 쓴다. 새 명령은 `pnpm prod-read`.

```bash
pnpm ai-logs:setup                      # 심바, 사람 터미널, 처음 한 번 (19.8과 같은 명령)
pnpm prod-read -- "select …"            # 팀(에이전트). --json, 개발 DB 시험은 --dev
```

- **역할 하나로 둔다 (be 판단)**: 내려받기용·조사용 역할을 따로 두면 심바가 setup을 두 번 돌리고 파일이 둘이 된다. 넓어지는 것은 "심바 줄만 SELECT"라는 같은 성격이라 하나로 합친다. 이름은 B3-79 그대로 둔다(바꾸면 SB3-04 7번·접속 값 파일 이름이 함께 바뀌어야 하고, 운영에서 아직 돌린 적이 없어 지금 바꿀 이득이 작다).
- **읽는 표** (`scripts/assistant-log/reader-role.ts` `READER_TABLES`):

  | 표 | 심바 줄을 고르는 정책 | 왜 필요한가 |
  |---|---|---|
  | `settings` | `user_id = '<관리자 번호>'` | 하루 기준·치팅 칸·싫어하는 재료 문장 (식단 생성 입력) |
  | `ingredients` | 같음 | 재료 영양값·단위·상시 재고 (식단 생성·장보기 입력) |
  | `recipes` | 같음 | 레시피 영양값·끼니·두 끼·숨김 (메뉴 반복 원인의 핵심) |
  | `recipe_ingredients` | 부모 `recipes`의 주인: `exists (select 1 from public.recipes p where p.id = recipe_ingredients.recipe_id and p.user_id = '…')` | 레시피 재료·분량 |
  | `weekly_plans` | `user_id = …` | 주마다 식단·상태 |
  | `plan_items` | 부모 `weekly_plans`의 주인 | 칸마다 메뉴 (반복이 실제로 보이는 곳) |
  | `meal_ratings` | 부모 `weekly_plans`의 주인 | "또 먹고 싶다/별로" 평가 (다음 주 고르기에 쓰임) |
  | `remembered_meals` | `user_id = …` | 기억해 둔 외식·스킵 (고정 끼니 입력) |
  | `ai_usage` | `user_id = …` | 19.8 그대로 |
  | `assistant_logs` | `user_id = …` | 19.8 그대로 |

- **넣지 않은 표**: `user`·`session`·`account`·`verification`·`rate_limit`(계정·로그인), `consent_records`(동의 원문·시각), `body_profiles`·`weight_records`·`deleted_weight_dates`(몸 정보·몸무게), `conversations`·`conversation_turns`(대화 원문 — 조사에 필요하면 `assistant_logs`로 충분하고, 애매해서 뺐다), `shopping_checks`·`ingredient_coupang_products`(장보기 체크·쿠팡 상품 — 메뉴 반복과 무관), `recipe_idempotency_keys`, `personal_data_erasures`·`deleted_accounts`(지운 일 기록), `app_state`.
- **공용 표 판단**: 사람별 칸이 없는 공용 표는 `app_state`(전환 시각 한 줄)뿐이고 조사에 필요 없어 넣지 않는다. 원칙: 주인을 정할 수 없는 표는 "다른 사람 줄 0줄"을 DB가 보장할 수 없으므로 넣지 않는다. 주인 칸이 없는 자식 표(`recipe_ingredients`·`plan_items`·`meal_ratings`)는 부모의 주인으로 거른다(앱의 data/와 같은 규칙, 8.1).
- **setup이 하는 일 (19.8에서 바뀐 것)**:
  1. 이 DB에 있는 `READER_TABLES`만 고른다(`pg_tables`). 없는 표는 건너뛰고 화면에 알린다.
  2. 고른 표에 **이 역할도 받는 다른 정책**(`PUBLIC` 또는 이 역할에 걸린 것)이 있으면 아무것도 바꾸지 않고 멈춘다 — 허용 정책은 OR라 하나라도 있으면 "심바 줄만"이 깨진다(지금은 정책이 하나도 없다, `db/rls.test.ts`).
  3. 트랜잭션 하나에서: 역할 만들기/비밀번호 바꾸기 → 모든 표·시퀀스 권한과 public 스키마 CREATE를 걷고, 이 이름의 옛 정책을 모든 표에서 지운 뒤 → 고른 표에 SELECT와 정책을 새로 준다(다시 돌리면 목록 그대로가 된다).
  4. 관리자 접속으로 표마다 "심바 줄 수 / 전체 줄 수"를 센다.
  5. 그 역할로 다시 접속해 확인: 표마다 조건 없이 센 줄 수 = 4의 심바 줄 수, SELECT 되는 public 표 = 고른 표와 정확히 같음, 넣기·고치기·지우기·비우기 권한이 있는 표 0개, `user`·`body_profiles` 읽기 거절, **읽기 전용을 풀고**(`set transaction read write`) 지우기·표 만들기를 해도 권한으로 거절, 슈퍼유저·RLS 건너뛰기 아님. 하나라도 어긋나면 `[실패]`.
- **`pnpm prod-read`** (`scripts/prod-read/`): 접속 값 파일만 읽는다(운영 TTY 장치 `db/production/connect.ts`·`terminal-input.ts`를 쓰지도 바꾸지도 않는다 — 관리자 값이 아니므로). 겹겹이 막는다:
  1. `sql-guard.ts`가 SQL을 먼저 거른다: SELECT 또는 WITH로 시작하는 문 하나(끝 세미콜론 하나 허용). 글자·따옴표 이름·주석을 지운 뒤 바꾸기·DDL·세션·트랜잭션 낱말(INSERT·UPDATE·DELETE·MERGE·INTO·SHARE·SET·COPY·DO …)과 위험한 함수(`query_to_xml` 등 글로 받은 SQL 실행, `set_config`, `pg_advisory*`, `pg_sleep`, `pg_read_*`, `lo_*`, `dblink*`, `nextval` …)가 있으면 **DB에 보내지 않고** 거절한다. 애매하면 거절 쪽이다(진짜 벽은 역할이라, 이 검사는 넉넉히 막아도 손해가 작다).
  2. 확장 프로토콜(`queryMode: "extended"`)로 보내 DB도 문 하나만 받는다.
  3. `begin read only` → `set local statement_timeout = '20s'` → 문 → 늘 `rollback`.
  4. 역할 권한(SELECT만)과 RLS(심바 줄만).
  - 찍기: Markdown 표(기본) 또는 `--json`(`rowCount`·`truncated`·`rows`). 1000줄까지. 날짜·시각은 DB 글자 그대로(이 컴퓨터 시간대로 바뀌지 않게), JSON 칸은 풀어서.
  - 오류 글에 접속 값(호스트·역할 이름·비밀번호·프로젝트 ref)이 섞이면 `[가림]`으로 바꾼다(`redact.ts`). 에이전트 화면 글은 대화 기록에 남기 때문이다.
- **역할이 막지 못하는 것 (알고 둔다)**: `default_transaction_read_only`는 그 역할이 스스로 끌 수 있는 기본값이라 쓰기를 막는 벽이 아니다(벽은 GRANT). 임시 표(`create temp table`)는 Postgres가 모든 역할(PUBLIC)에 주는 권한이라 역할에서 걷을 수 없다 — 그 접속 안에서만 있고 끝나면 사라지며 실제 표에는 닿지 않는다. `prod-read`는 CREATE를 거절하므로 이 명령으로는 만들 수 없다(개발 DB에서 확인).
- **순서: 운영에 0049(`assistant_logs`)가 아직 없다 (be 판단)**: setup은 **없는 표를 건너뛰고 돈다**. push 뒤에만 돌리게 하지 않은 이유: (1) 이번 일의 목적(식단 조사)은 0049와 무관한데 push(심바 허락)를 기다리게 된다. (2) 지금 코드는 0049 없이 돌리면 `grant select on public.assistant_logs`에서 트랜잭션 전체가 실패한다 — 어느 쪽이든 고쳐야 했다. (3) 다시 돌리기는 같은 명령 하나이고 안전하다(비밀번호를 바꾸고 파일을 새로 씀, 정책·권한은 목록 그대로가 됨). 마이그레이션이 이 역할에 권한·정책을 주게 하는 길(0049를 고치거나 0050에서 역할이 있을 때만 정책)은 버렸다: 정책에 심바 번호를 글자로 넣어야 하는데 마이그레이션은 모든 DB(E2E·테스트·CI)에 돌고 번호를 모르며, 이 역할은 마이그레이션이 아니라 setup이 만든다는 19.8 원칙과 어긋난다. 기본 권한(`alter default privileges`)도 버렸다: 새 표에 SELECT를 줘도 정책이 없으면 0줄이라(RLS) 결국 setup을 다시 돌려야 한다.
  - **그래서 심바가 돌리는 횟수**: 0049가 운영에 들어간 **뒤** 처음 돌리면 한 번. **전**에 돌리면(식단 조사를 먼저 하려면) 0049가 들어간 뒤 한 번 더 — 그 전까지 `ai-logs:download`는 "setup을 한 번 더" 안내로 멈추고, `prod-read`는 기록 표만 `permission denied`다. 어느 쪽으로 할지는 리더십·심바가 push 시점을 보고 고른다.
- **처리방침 영향 (be 판단, 문서 고침은 po 몫)**: 고칠 문장은 없다고 본다. 8장 "운영자 본인 계정의 기록이 아니면 데이터베이스 관리 화면(Supabase)에서만 보고 … 옮기지 않습니다"는 다른 사람 기록에 대한 약속이고, 이 길은 DB 정책으로 **운영자 본인 계정 줄만** 읽어 그 약속 밖으로 나가지 않는다. 운영자가 자기 정보를 자기 도구(Claude Code)로 다루는 일이라 이용자 정보의 국외 이전(4장)도 아니다(PO3-11 판단과 같은 논리). 조건 둘: ① 관리자 계정이 심바가 아닌 사람이 되면 setup을 다시 돌리기 전에 이 판단을 다시 해야 한다(정책이 그 사람 줄을 가리키게 된다). ② 19.8의 "학습 허용 설정 꺼짐 확인"(SB3-04 7번 ⓪)이 이제 기록뿐 아니라 레시피·식단 데이터에도 걸린다 — 심바 본인 데이터라 방침 문제는 아니고 심바 선택이다. "그 밖의 이용 정보는 필요할 때만 봅니다"(8장)도 다른 사용자 정보에 대한 문장으로 읽히며, 이 길로는 다른 사용자 정보를 볼 수 없다.
- **확인 (개발 Supabase, 2026-12-13)**: `pnpm ai-logs:setup --dev --email <개발 계정 X>` → 10개 표 모두 권한·정책, 확인 통과(레시피 19개, 다른 계정 줄 1453개 안 보임). `pnpm prod-read -- --dev`: 조건 없는 `recipes`가 19줄·주인 1명, `recipe_ingredients` 89·`plan_items` 63·`ingredients` 25·`ai_usage` 30줄로 관리자 쪽에서 X로 센 수와 같음, 다른 번호 조건 0줄, `user`·`body_profiles`·`weight_records`·`consent_records`·`conversation_turns`·`session` 42501, DELETE·두 문·WITH 안 DELETE·`set_config`·CREATE·`pg_sleep`은 DB에 보내지 않고 거절. 그 역할로 직접 접속(명령 거치지 않음): 읽기 전용 기본값을 끄고도 INSERT·UPDATE·DELETE 42501, `create table public.…` 42501(스키마), `alter role … bypassrls`·`set role postgres` 42501, 임시 표는 만들어짐(위). 자동 시험: `scripts/assistant-log/reader-role.test.ts`·`reader-role-before-logs.test.ts`(0049 전 DB), `scripts/prod-read/*.test.ts`.
- 코드 자리: `scripts/assistant-log/reader-role.ts`(표 목록·정책·확인), `setup.ts`(있는 표 고르기·줄 세기·확인), `download.ts`(기록 표 권한 없을 때 안내), `README.md`(심바 손작업 화면 글자, 팀 사용법), `scripts/prod-read/`(`prod-read.ts`, `args.ts`, `sql-guard.ts`, `run-query.ts`, `format.ts`, `redact.ts`), `package.json`의 `prod-read`.

## 20. 묶음 바-10: 레시피 고르게 쓰기 — 생성 규칙 10과 최근 사용 횟수 (B3-82·B3-83, be, 2026-12-13)

- 상태: 구현됨 (2026-12-13). 서버만 바뀐다(빌드 8 그대로, 20.6). 운영 push는 QA3-09 뒤 따로 허락(decisions 466행).
- 근거: decisions 462·464~469행, `docs/tickets-v3.md` 바-10(B3-82 0~13번, B3-83 1~7번, ★27~32), `SPEC.md` 3장 규칙 10·"우선순위"·"조합이 없을 때".
- 실제 사용자 풀(468행): 이 장에는 개수만 적는다. 레시피 목록·값과 그 분석은 저장소 밖(`~/jipbap-private/`)에만 있다. 테스트는 이름·값을 지어낸 "닮은 풀"(`domain/testing/lookalike-pool.ts`, 469행)을 쓴다.

### 20.1 0번 재확인 (실제 풀, 지금 코드의 하루 조합 단계로 셈)

- 규칙 3까지 넣어 기준을 통과하는 하루 조합(점심 + 저녁 + 간식 하나) **7개**, 거기 쓰이는 레시피 **5개**. 467행 리더십 계산과 같다. 두 끼 레시피는 생성이 받는 한 끼 몫(저장값의 반, `perMealValue`)으로 셌다. 반으로 나누지 않고 세면 7개·6개가 되므로 운영 생성(`loadRecipePool`이 반으로 나눔)과 같은 쪽은 7개·5개다.
- 통과 조합에 들던 해산물 레시피 하나가 나오지 않는 원인은 **규칙 3**이다: 그 레시피와 기준을 통과하는 짝이 모두 해산물이다. 규칙 3을 끄면 통과 레시피에 그 하나만 더해진다.
- 주 단백질이 다르게 저장된 것으로 보이는 레시피 1개: 어느 조합으로도 기준을 통과하지 못해 규칙 3의 7개·5개를 바꾸지 않는다. 분류를 소·돼지·닭·해산물·두부 다섯으로 바꿔 넣어 봐도 통과 조합 7개·5개, 생성 결과의 벗어난 날 수(시드마다 3날)가 같다. 규칙 4에서는 바뀐 분류의 횟수만 옮겨 간다. 이 풀은 해산물 메뉴가 많아 규칙 10이 해산물을 4회 넘게 넣으므로, 어느 쪽이든 규칙 4는 이미 지켜지지 않는다.

### 20.2 바뀐 규칙과 우선순위 (B3-82)

- **규칙 10**: 채울 칸이 허락하면 대상 메뉴는 한 주에 1번 이상 나온다. 대상 = 활성(숨기지 않음, 일요일 초안이면 싫어하는 재료로 빼지 않음) 점심·저녁 레시피를 **메뉴 이름**으로 묶은 것. 간식은 들지 않는다(Q-V3-64 A). 평가에서 "별로"가 "또 먹을래"보다 많은 이름은 대상에서 빠진다(Q-V3-63 A — 나올 수는 있고 평가 무게대로 덜 나온다).
- **새 우선순위**: 반드시 지킬 것(규칙 1·2·3·7, 치팅) > 10 > 9 > 5 > 4 > 6 > 평가. 옛 순서는 5 > 4 > 6 > 9 > 평가였다. 바꾼 이유는 462행(추가한 레시피가 안 쓰이면 이해하기 어렵다). 영양이 모자란 날은 지금 하루 판정("기준 벗어남", `domain/day-verdict.ts`)으로 표시되고 새 경고는 없다.
- **칸보다 대상이 많을 때**: 최근 4주에 덜 나온 메뉴부터 넣는다(20.4). 최근 횟수가 같은 무리를 다 넣을 수 없으면 그 무리에서 "몇 개 이상"만 정하고, 어느 것인지는 뒤 규칙(9·5·4·6·평가)과 시드가 고른다. 점심만·저녁만 레시피는 그 끼니 칸 수도 따진다(그 끼니 칸이 모두 외식이면 대상이 아니다). 그대로 둔 날(대화 예외 뒤 새로 짜기, v2 Q61)에 이미 나온 메뉴는 칸을 쓰지 않고 "나왔다"로 센다(★32).
- **넣을 수 없을 때**: 규칙 2·3 때문에 고른 메뉴를 모두 넣는 한 주가 없으면, 줄의 앞(덜 나온 메뉴)부터 하나씩 "넣어도 한 주가 있는가"를 확인하며 다시 고른다. 그래도 안 되면 규칙 10 없이 옛 생성과 같은 묶음으로 만든다. 거절이 새로 생기는 길은 없다(거절은 지금처럼 규칙 1·2·3·7을 지키는 한 주가 없을 때뿐).
- **규칙 9**: 같은 이름 2번까지. 이제 규칙 5보다 앞이라, 2번을 넘기지 않고 만들 수 있으면 영양을 양보한다. 넘길 수밖에 없으면 넘긴 횟수가 가장 적은 식단이다(지금 문장 그대로).
- **규칙 5**: 그 안에서 (벗어난 날 수, 벗어난 정도의 합)이 가장 작은 식단. 규칙 4·6·평가는 규칙 10·9·5가 같은 수준인 식단들 가운데서만 작동한다.

### 20.3 찾는 법 (`domain/week-balance.ts`, `generate-week-plan.ts`)

- 생성은 네 단계다: ① 하루 조합(`day-options.ts`, 규칙 1·3·7과 그날 규칙 5 비용) → ② 앞뒤 주 경계·거절 판단(`week-graph.ts`) → ③ **고르게**(`week-balance.ts`, 규칙 10 > 9 > 5) → ④ 남은 길에서 규칙 4 > 6 > 평가(`week-search.ts`). ③이 새로 생겼고 ④는 규칙 9를 ③에 넘겼다(`repeatsSettled`).
- ③은 날마다 "(그날 조합 묶음, 지금까지 메뉴별 횟수)"를 한 칸으로 하는 그래프를 월요일부터 만든다. 횟수를 칸에 담아 일요일에서 "대상이 다 나왔나", "규칙 9를 몇 번 넘겼나"를 정확히 안다. 규칙 9 초과 상한을 0부터 올려 처음 한 주가 생기는 값을 쓰고, 거꾸로 올라가며 규칙 5 비용이 가장 낮은 길만 남긴다.
- 빠르게 하려고: 먼저 날마다 60칸만 남기는 좁혀 찾기를 하고, 그 비용이 하한과 같으면 그대로 쓴다. 아니면 그 비용을 기준으로 빠짐없이 찾는다(칸 30,000·넘어가 보기 180,000 한도).
- **정확하지 않을 수 있는 경우**: 빠짐없이 찾기가 한도를 넘으면 500칸 좁혀 찾기를 한 번 더 하고 둘 중 나은 쪽을 쓴다. 이때 규칙 10·9는 지키고 규칙 5가 가장 좋은 값이 아닐 수 있다. 시드 풀에 단백질 185·200 g처럼 거의 모든 날을 못 맞추는 기준과, 메뉴가 아주 많은 풀(겸용 30개)이 여기에 든다. 시드 풀 200 g은 500칸으로 100개 시드 모두 한도를 크게 올려 구한 가장 좋은 값과 같았다. 실제 사용자 풀과 기본 기준의 시드 풀은 빠짐없이 찾기로 끝난다.
- 같은 입력·같은 시드면 결과가 같다(B3-82 11번).

### 20.4 최근 사용 횟수 (B3-83, `data/week-store.ts` `loadRecentMenuCounts`)

- 만들 주(`weekStart`) **바로 앞 4주**(앞 월요일 4개)의 저장된 식단(확정·초안 모두)에서 **점심·저녁의 레시피 칸**을 **메뉴 이름**으로 센다. 남은 끼니 칸(B3-26)도 레시피 칸이라 든다. 간식·치팅·외식·스킵, 5주 전, 만들 주 자신은 세지 않는다. 식단이 없는 주는 0이다.
- 사용자 조건을 식단과 레시피 두 쪽에 건다(다른 계정 식단은 세지 않음, `data/week-plan.b3-83.test.ts`의 두 계정 테스트).
- 섞임 검사 (B3-83 1번, 0aaad75, BUG-BA10-1): `scripts/mixing-e2e/check.ts`가 Y 확정 뒤(X·Y 둘 다 12-07 주 식단이 있음) 12-14 주의 `loadRecentMenuCounts`를 E2E DB에서 직접 불러, X·Y 각자의 식단만 센 값과 같고 둘을 합친 값과는 다른지 확인한다(215 → 216). 이 값은 응답에 없고 서버 시드가 무작위라 함수를 직접 부른다(`server-only`만 그 프로세스에서 빈 모듈로 바꿈). 그래서 서버가 함수에 사용자를 바로 넘기는지는 이 줄이 아니라 같은 테스트 파일의 다섯 길 테스트가 본다. 시험 갈래(커밋 안 함): 사용자 조건 둘을 모두 빼면 이 확인이 실패하고, 하나만 빼면 통과한다(칸의 레시피가 늘 자기 것이라 남은 조건 하나로 걸러짐).
- 이름으로 세므로 같은 이름의 점심용·저녁용 레시피는 합쳐지고, 지운 레시피라도 이름이 같은 새 레시피가 있으면 그 횟수로 든다.

### 20.5 적용하는 길과 적용하지 않는 길

| 길 | 코드 | 새 규칙 |
|---|---|---|
| 일요일 초안 예약 작업 | `data/sunday-draft.ts` `createSundayDraft` | 적용 |
| 식단 없는 주를 처음 짜기 | `data/week-plan.ts` `regenerateWeekPlan` (저장된 식단 없음) | 적용 |
| 새로 짜기 (앱) | `POST /api/weeks/[weekStart]/plan/regenerate` → `regenerateWeekPlan` | 적용 |
| 대화 새로 짜기 (`regenerate_week`) | `data/assistant/actions.ts` → `regenerateWeekPlan` | 적용 |
| 대화 예외 뒤 나머지 새로 짜기 (`keepPastDays`) | 같음 | 적용 (그대로 둔 날 메뉴는 나온 것으로 셈) |
| 끼니 교체 후보 | `domain/swap-candidates.ts` | 적용 안 함 (★29) |
| 외식·스킵 해제 뒤 채우기 | `domain/refill-meal.ts` | 적용 안 함 |
| 남은 끼니 넣기 | `data/leftover.ts` | 적용 안 함 |

- `generateWeekPlan`을 부르는 곳은 `data/week-plan.ts`와 `data/sunday-draft.ts` 둘뿐이고 둘 다 최근 횟수를 넘긴다. 적용하지 않는 셋은 `generateWeekPlan`을 부르지 않아 결과가 그대로다(기존 테스트가 바뀌지 않고 통과).
- 확정된 주는 지금처럼 새로 짜기가 거절되고, 다음 주 식단이 이미 있으면 일요일 초안이 건드리지 않는다(바뀌지 않음).

### 20.6 빌드 8 영향과 운영 반영 뒤

- 응답 모양이 바뀌지 않는다. `domain/api-responses.ts`, 생성 결과 타입(`ok`·`plan`·`days`·`missedDays`)은 그대로다. 그래서 빌드 8에서도 push만으로 일요일 초안·새로 짜기·대화 새로 짜기가 새 규칙을 쓴다.
- **이미 있는 초안 주는 사용자가 새로 짜기를 해야 바뀐다.** 운영 반영 전에 만들어진 초안(예: 12-14~20 주)은 옛 규칙으로 저장돼 있고, 서버가 저장된 식단을 다시 만들지 않는다.
- 새로 짜기 뒤 알림의 "가장 가까운 메뉴로 채웠습니다"는 이제 "모든 레시피를 넣으면서 가장 가까운 식단"이라는 뜻이 된다. 문구 판단은 D3-39(designer).

### 20.7 측정과 테스트

- 생성 한 번 시간(각 시드 20개 평균, 다른 에이전트 작업으로 컴퓨터가 바쁜 때 잰 값이라 넉넉히 본다): 실제 사용자 풀 수십 ms, 시드 풀 기본 기준 수십 ms, 겸용 30개 풀 약 1초(2초 안). 시드 풀 단백질 185·200 g은 수백 ms.
- 테스트: `domain/generate-week-plan.b3-82.test.ts`(B3-82 0~11번, ★32, 4번은 작은 풀에서 규칙 1·2·3·7·10·9를 지키는 모든 식단을 테스트가 직접 다 세어 비교), `data/week-plan.b3-83.test.ts`(최근 횟수 4건, 다섯 길 5건). 생성 반복 검사가 느려져 `vitest.config.ts`의 `testTimeout`을 120초로 올렸다.
- 우선순위가 바뀌어 기대를 고친 기존 테스트: `generate-week-plan.b09`(규칙 4: 해산물은 규칙 10이 강제하는 5회), `b10`(규칙 5 > 4·6은 그 메뉴가 규칙 10 대상이 아닐 때로, 10 > 5 테스트 추가, 드문 한 주 풀 모양), `b11`(외식 양옆 반복은 메뉴 5개 풀로), `b2-14`(예 메뉴를 바꿈, 모든 메뉴 "별로"는 대상에서 빠져 평가 전과 다름), `b24`(5·6번 "규칙 5를 지키고 9를 양보" → "9를 지키고 5를 양보"), `b3-24`(4번 통과 개수 다시 잼). 고친 이유는 각 파일 머리와 테스트 이름에 있다.
- 대화 회귀 스냅숏(`app/api/assistant/proposals/__snapshots__/regression.b3-36.test.ts.snap`, B3-36) 5개를 `-u`로 고쳤다(리더십 승인 2026-12-13): B2-19 회식·외식, B2-19 스킵 한 끼, B2-20 초안인 주·식단 없는 주 새로 짜기(시드 4242), B2-31·32 기억해 둔 끼니. 이유: 생성 규칙 10이 의도한 메뉴 변화(새로 짠 주의 메뉴와 그에 따른 영양·장보기·바뀐 칸 내용)뿐이고 응답의 키·모양은 그대로다.
- `domain/daily-combos.ts`(휴지통 확인 창의 기준 조합 수)는 고치지 않았다. 셈 규칙이 그대로다(B3-82 13번).

## 21. 묶음 바: 개발 DB의 개발용 관리자 계정 (B3-56, C-11, be, 2026-12-14)

- 상태: **구현됨, 개발 DB에 계정 있음 (2026-12-14).** 새 주소·마이그레이션 없음. 운영에는 나가는 것이 없다(명령과 테스트뿐). 남은 것은 심바의 SB3-04 1번(비밀번호를 암호 앱에 넣기, 안내는 `scripts/dev-admin/README.md` "심바: 비밀번호 관리자에 넣기").

### 21.1 계정

- 개발 DB(`.env.local`의 개발용 Supabase)의 `dev-admin@example.com`, 이름 "개발관리자". 승인됨, `role = 'admin'`, AI 꺼짐, 자동 담기 꺼짐. 승인 API처럼 기본 재료·레시피·설정을 그 사람의 것으로 받았다.
- AI를 켜지 않은 이유: 이 계정으로 실제 AI가 불리지 않게 한다. 실제 AI 확인은 지금처럼 `~/jipbap-dev`의 `dev-tester@example.com`(8.16)이다.
- 앱으로 로그인하면 설정에 사용자 관리(승인 화면)가 보인다(`/api/me`의 `role: "admin"`). 다른 승인된 사람(예: dev-tester)의 AI·자동 담기 스위치를 켜고 끈다(`PUT /api/admin/users/{userId}/features`).

### 21.2 비밀번호 (B3-56 2번)

- 명령이 무작위 24글자(18바이트 base64url)로 만들고 **저장소 밖 `~/jipbap-dev/dev-admin.json`**(폴더 0700, 파일 0600, `test-account.json`과 같은 모양: `purpose`·`email`·`password`·`createdAt`)에만 쓴다. 권한이 넓거나 실제 경로가 저장소 안이면 읽지도 쓰지도 않는다.
- 명령은 비밀번호를 화면·로그에 내지 않는다. DB에는 로그인 라이브러리의 해시만 있다. 심바는 `pnpm dev-admin copy`(클립보드, `pbcopy`)로 받아 암호 앱에 넣는다(SB3-04 1번).
- 팀(qa)이 이 계정으로 로그인할 때는 그 파일에서 읽고, 비밀번호를 출력·보고하지 않는다.

### 21.3 명령 (`scripts/dev-admin/`)

| 명령 | 하는 일 |
|------|---------|
| `pnpm dev-admin setup` | 계정이 없으면 이메일 가입(로그인 라이브러리, 줄을 직접 넣지 않음) → 승인됨·관리자. 있으면 승인됨·관리자인지만 맞춘다(비밀번호 그대로). 끝에 실제 이메일 로그인으로 확인. 파일이 있으면 그 비밀번호를 쓰고, 없으면 새로 만들어 **파일을 먼저 쓴 뒤** DB에 넣는다. 계정은 있는데 파일이 없으면 아무것도 바꾸지 않고 멈춘다 |
| `pnpm dev-admin setup --new-password` | 새 비밀번호로 바꾸고 그 계정의 세션을 모두 끊는다. 심바는 암호 앱 항목도 바꾼다 |
| `pnpm dev-admin check` | 있음·승인됨·관리자·파일의 비밀번호로 로그인되는지만 본다. 확인 로그인의 세션(사용자 에이전트 `jipbap-dev-admin-check`)만 바로 지운다 |
| `pnpm dev-admin copy` | 파일의 비밀번호를 클립보드에. DB에 접속하지 않는다 |

### 21.4 운영 DB 거절 (B3-56 3번)

- 대상은 늘 `.env.local` 글의 `DATABASE_URL_SESSION`이다. 파일을 직접 읽고 셸 환경 변수는 보지 않는다(`node --env-file`은 이미 있는 환경 변수를 덮어쓰지 않아, 셸에 운영 주소가 있으면 그쪽으로 갈 수 있다).
- Supabase 세션 풀러 모양이어야 한다(`db/production/target.ts`와 같은 검사).
- **운영 프로젝트 ref는 `~/.jipbap/assistant-log-reader.env`(SB3-04 7번에서 심바가 만든 운영 읽기 파일)에서 읽는다.** 대상 ref가 그것과 같으면 거절하고, 그 파일이 없거나 운영용이 아니면 "운영인지 확인하지 못함"으로 거절한다(모르면 멈춤). Vercel·GitHub Actions 안에서도 거절한다. 거절 문장에는 주소·비밀번호·ref가 없다.
- 운영 DB에 이 계정이 없는지 직접 세어 보지는 못했다: 팀의 운영 읽기(`prod-read`)는 `user` 표를 읽지 않는다(19.12). 이 계정은 이 명령으로만 생기고, 명령은 개발 DB에서만 돌았다.

### 21.5 개발 DB 초기화와 다시 만들기 (B3-56 5번)

- 개발 DB를 초기화하는 기존 명령은 `pnpm db:restore:dev <백업 폴더> --yes`(백업으로 데이터를 바꿈, README 5-2-2 "데이터 백업과 복원")다. 사용자 표(`user`·`account`)도 백업 내용으로 바뀐다.
  - 이 계정을 만든 뒤 뜬 개발 DB 백업을 넣으면 **남는다**(비밀번호 해시도 같아 그대로 로그인된다).
  - 운영 백업이나 이 계정 전의 백업을 넣으면 **지워진다**.
- 지워졌으면 `pnpm dev-admin setup`을 다시 돌린다. 파일의 비밀번호를 그대로 써서 다시 만들므로 심바의 암호 앱 항목은 그대로 맞다.
- `pnpm db:migrate`·`pnpm db:seed`는 사용자 줄을 지우지 않아 계정이 남는다. E2E 초기화(`pnpm e2e:db:reset`)는 이 PC의 로컬 E2E DB만 비우므로 상관없다(그 DB의 관리자는 E2E 고정 계정이다).

### 21.6 확인

- 테스트(메모리 DB, 개발·운영 DB에 닿지 않음):
  - `scripts/dev-admin/dev-admin.b3-56.test.ts`: 1번(앱 로그인 → `/api/me` role admin → `GET /api/admin/users` 200, 기본 레시피 받음, AI·자동 담기 꺼짐, 가입 세션 남지 않음), 확인 로그인의 세션만 지움, 4번(그 계정으로 X의 AI·자동 담기 `PUT …/features` 200, 줄이 바뀜), 5번(지워진 뒤 같은 비밀번호로 다시 만듦, 다시 돌려도 비밀번호 그대로·관리자 되돌림, `--new-password`는 옛 비밀번호와 옛 세션을 끊음), 다른 관리자는 건드리지 않음.
  - `scripts/dev-admin/target.test.ts`: 3번(운영 ref와 같음, 운영 ref 모름 세 가지, Vercel, CI, `.env.local` 없음·주소 없음·트랜잭션 풀러·로컬 DB·모양 아님은 거절, 셸 환경 변수 무시, 거절 문장에 주소·비밀번호·ref 없음).
  - `scripts/dev-admin/password-file.test.ts`: 2번(0700·0600, 넓은 권한·저장소 안이면 거절, 기본 자리가 저장소 밖).
- 개발 DB (be, 2026-12-14):
  - `setup` 첫 실행에서 계정을 만들었고, 다시 돌리면 "이미 있어 맞춤(비밀번호 그대로)", `check`는 네 가지 모두 "예".
  - 운영 거절: 운영 읽기 파일이 없는 홈으로 돌리면 `production-unknown`으로 멈추고 아무 파일도 쓰지 않았다. 운영 읽기 파일의 ref를 개발 ref로 바꾼 가짜 홈으로 돌리면 `same-as-production`으로 멈췄다.
  - 실제 HTTP: HEAD 0d61866의 깨끗한 worktree에서 `next dev`(개발 DB, AI 키는 빼고 띄움)를 띄웠다. 파일의 비밀번호로 `POST /api/auth/sign-in/email` 200 → `/api/me` 200 `approved`·`admin` → `GET /api/admin/users` 200(10명). dev-tester의 자동 담기 켜기·끄기와 AI 끄기·켜기 `PUT …/features`는 넷 다 200이고 목록 값이 그대로 따라 바뀌었다. 처음 값(AI 켜짐·자동 담기 꺼짐)으로 되돌렸고 로그아웃했다. worktree는 지웠다.
  - 앱 화면(시뮬레이터)으로 승인 화면을 열어 보지는 않았다. 앱은 `/api/me`의 `role`만 보고 사용자 관리를 보인다. 화면 확인은 qa가 4번을 볼 때 한다.
