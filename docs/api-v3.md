# API 문서 (v3): 계정

- 상태: **컨펌됨 (2026-12-01, decisions)**. 구현하면서 이 문서를 고쳐 간다.
- v2 앱용 API(`docs/api-v2.md`)는 그대로이고, 전환 뒤에는 모두 아래 1장의 세션 검사를 먼저 거친다. 데이터는 그 사용자의 것만 읽고 쓴다.
- 공통 규칙(JSON, `Content-Type`, 본문 16 KB, 2.3의 주소 값 검사)은 api-v2 2장 그대로다.

## 1. 세션 싣는 법

| 누가 | 어떻게 | 비고 |
|---|---|---|
| 앱 | `Cookie: <Better Auth 세션 쿠키>` | Expo 플러그인이 SecureStore에 둔 값을 `authClient.getCookie()`로 꺼내 싣는다 |
| 확장 | `Authorization: Bearer <확장 토큰>` | 확장이 쓰는 주소에서만 받는다: 장보기 목록, 재료별 쿠팡 상품, 오늘, 보여줄 주 |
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
| (비밀번호 바꾸기 `/change-password`에서 지금 비밀번호가 틀림) | `INVALID_PASSWORD` (1.7.29 소스 확인, 테스트는 B3-19에서) | 400 |
| (계정 삭제 `/delete-user`에서 비밀번호가 틀림) | `INVALID_PASSWORD` (1.7.29 소스 확인, 테스트는 B3-15에서). 로그인 실패의 `INVALID_EMAIL_OR_PASSWORD`(401)와 코드·상태가 다르다 | 400 |
| `too_many_attempts` (로그인·신청 요청 한도, B3-16) | 없음 (본문은 `{ message }`뿐). **HTTP 429로 가른다.** 남은 초는 `X-Retry-After` 머리글 | 429 |
| `application_invalid` (이메일 신청) | `APPLICATION_INVALID` (우리 훅이 만듦). 본문에 `errors: [{ field, code }]`가 우리 주소와 같은 모양으로 온다 (B3-03) | 400 |

나머지 라이브러리 주소의 코드는 구현하면서 이 표에 더한다. 우리 주소(3.2)는 아래 표의 `reason` 그대로다.

| 코드 | HTTP | 언제 | 앱이 할 일 |
|---|---|---|---|
| `unauthenticated` | 401 | 세션·확장 토큰이 없음, 망가짐, 끝남(로그아웃·90일·삭제·재설정). **전환 뒤 모드에서만** 온다. 전환 전 모드(마이그레이션 B 전)에서는 세션 없는 요청을 v2처럼 처리한다 (B3-02, 구현됨) | 로그인 화면 |
| `invalid_credentials` | 401 | 이메일 또는 비밀번호가 틀림(어느 쪽인지 말하지 않음). 라이브러리 주소에서는 `INVALID_EMAIL_OR_PASSWORD` | "이메일 또는 비밀번호가 맞지 않아요" |
| `temporary_password_expired` | 401 | 임시 비밀번호가 24시간을 넘김 | "심바에게 다시 받으세요" |
| `too_many_attempts` | 429 | 로그인·신청·연결 코드 요청 한도(B3-16). v2의 같은 이름을 다시 씀. `Retry-After` 머리글 | 기다리라는 안내 |
| `email_in_use` | 422 | 이메일 신청인데 같은 이메일의 계정이 있음. 라이브러리 코드 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`(상태 422, 설계의 409에서 라이브러리 값으로 바꿈) | 원래 방법으로 로그인 안내 |
| `email_in_use_other_method` | 401 (라이브러리 `OAUTH_LINK_ERROR`) | Apple·Google 로그인인데 같은 이메일의 계정이 있고, 그 로그인이 이메일을 "확인 안 됨"으로 줘서 잇지 못함(드묾). 확인된 이메일이면 **자동으로 이어지고** 이메일 계정의 비밀번호는 무효화된다(설계 3장) | 원래 방법으로 로그인 안내 |
| `application_invalid` | 400 | 신청서 항목 오류. `errors`: `name`(`required`, `too_long` — 30자 초과), `age14`(`required`), `terms`(`required`, `outdated_version`) | 칸마다 문구 |
| `application_incomplete` | 403 | Apple·Google로 들어왔지만 신청서를 아직 안 냄 | 신청서 화면 |
| `pending_approval` | 403 | 신청자(승인 대기) | 승인 대기 화면 |
| `password_change_required` | 403 | 임시 비밀번호로 들어와 아직 새 비밀번호를 안 정함 | 새 비밀번호 화면 |
| `not_admin` | 403 | 관리자 주소를 심바가 아닌 계정이 부름 | (앱은 이 주소를 심바에게만 보임) |
| `ai_disabled` | 403 | AI를 부르는 주소인데 그 사용자의 AI가 꺼짐 | AI 꺼짐 안내 |
| `ai_consent_required` | 403 | AI가 켜졌지만 지금 문구 버전의 첫 사용 동의가 없음 | 동의 화면 |
| `auto_cart_disabled` | 403 | 자동 담기용 확장 요청인데 그 사용자의 자동 담기가 꺼짐 | 확장이 "모두 담기"를 숨김 |
| `reauthentication_required` | 403 | 계정 삭제인데 비밀번호도, 10분 안의 다시 로그인도 없음 | 비밀번호 입력 또는 다시 로그인 |
| `no_password_login` | 400 | Apple·Google로만 가입한 계정에 임시 비밀번호를 만들려 함 | (단추를 숨김) |
| `pairing_code_invalid` | 400 | 확장 연결 코드가 없음·만료(10분)·이미 씀 | "앱에서 새 코드를 받으세요" |
| `provider_unavailable` | 503 | 서버에 Apple·Google 키 설정이 없음(그 수단만 실패) | 다른 수단 안내 |

없애는 코드: `ai_locked`(B3-13). 남기는 코드: `too_many_attempts`(위). v2의 데이터 거절 코드(`invalid_input`, `not_found` 등)는 그대로다.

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
| 계정 삭제 (본인, 신청 취소 포함) | `POST /api/auth/delete-user` `{ password? }` | 있음 | 비밀번호 또는 10분 안 다시 로그인(설계 6장). 성공하면 그 사람의 모든 데이터가 지워진다 |

### 3.2 우리 주소

| 주소 | 세션·상태 | 본문 → 결과 |
|---|---|---|
| `GET /api/me` | 세션만(상태 무관) | → `{ ok: true, me: { name, email, providers: ("email"\|"apple"\|"google")[], status: "incomplete"\|"pending"\|"approved", role: "user"\|"admin", aiEnabled, aiConsent: { required: boolean, version }, autoCartEnabled, mustChangePassword, pendingApplicants?: number } }`. `pendingApplicants`는 관리자에게만(265행 ③). **B3-03 구현**: `aiConsent`(B3-13)와 `pendingApplicants`(B3-12) 밖의 칸이 온다. 타입은 `domain/api-responses.ts`의 `MeView` |
| `POST /api/me/application` | 세션만(상태 무관) | `{ name, age14: true, termsVersion }` → `{ ok: true, status: "pending" }`. 오류는 400 `application_invalid`. 이미 낸 사람(대기·승인)은 200 `{ ok: false, reason: "already_applied" }`이고 아무것도 바꾸지 않는다 (B3-03, 구현됨) |
| `POST /api/me/ai-consent` | 승인됨 | `{ version }` → `{ ok: true }`. 지금 버전이 아니면 400 `invalid_input` |
| `DELETE /api/me/ai-consent` | 승인됨 | → `{ ok: true }` (동의 거둠, 다음 AI 요청부터 `ai_consent_required`) |
| `GET /api/admin/applicants` | 관리자 | → 신청자 목록(신청 시각 순): `{ userId, name, email, provider, appliedAt }` |
| `POST /api/admin/applicants/{userId}/approve` | 관리자 | → `{ ok: true }`. 기본 레시피 19·재료 23·설정 복사와 상태 변경이 한 트랜잭션. 이미 승인됐으면 아무것도 안 하고 `{ ok: true }` |
| `POST /api/admin/applicants/{userId}/reject` | 관리자 | → `{ ok: true }`. 계정과 신청 정보를 바로 지움(같은 수단으로 재신청 가능), 소셜이면 토큰 취소 |
| `GET /api/admin/users` | 관리자 | → 승인된 사용자 목록: `{ userId, name, approvedAt, aiEnabled, autoCartEnabled, hasPassword, aiThisMonth: { calls, approxUsd } }` (이번 달 = 한국 1일 00:00부터) |
| `PUT /api/admin/users/{userId}/features` | 관리자 | `{ aiEnabled?: boolean, autoCartEnabled?: boolean }` → `{ ok: true }`. 다음 요청부터 바로 적용 |
| `POST /api/admin/users/{userId}/temporary-password` | 관리자 | → `{ ok: true, temporaryPassword }` (한 번만). 그 사람의 세션·확장 토큰이 모두 끝난다. 비밀번호 없는 계정이면 `no_password_login` |
| `POST /api/extension/pairing-code` | 승인됨 + `autoCartEnabled` (묶음 라 전까지 심바만, 265행 ④) | → `{ ok: true, code, expiresAt }` (8자리, 10분) |
| `POST /api/extension/token` | 없음 (코드가 증명) | `{ code }` → `{ ok: true, token, expiresAt }`. 실패는 `pairing_code_invalid`·`too_many_attempts` |
| `DELETE /api/extension/token` | 확장 토큰 | → `{ ok: true }` (확장 로그아웃) |

- 관리자 주소에 쓰는 `{userId}`는 Better Auth의 사용자 id(문자열)다. 없는 id는 200 `{ ok: false, reason: "not_found" }`(v2 레시피 id와 같은 규칙)이다.
- 내보내기 주소는 없다(Q-T3-2 C). 심바는 AI·자동 담기를 끄는 것으로 대신한다.
- v2 잠금 주소(`/api/ai-lock/*`)는 B3-13에서 지운다.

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
