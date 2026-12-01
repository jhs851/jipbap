# v3 계정 설계 (B3-00, be, 2026-12-01)

- 상태: **컨펌됨 (2026-12-01, decisions 맨 아래 행).** 같은 이메일은 설계 초안의 "잇지 않음"에서 "자동으로 잇기 + 비밀번호 무효화"로 바뀌었다(3장).
- 범위: `docs/tickets-v3.md` 묶음 다(계정). decisions.md 2026-12-01 행들을 따른다.
  - 초대제: 가입 신청 → 심바 승인.
  - 로그인 수단: 이메일·Apple·Google.
  - 가입 메일 없음.
  - 작은 결정 8개.
  - Q-T3-1 A: 임시 비밀번호.
  - Q-T3-2 C: 내보내기 없음.
- 근거 조사: `docs/v3-research-auth-public.md`(R-5), `docs/v3-auth-research.md`.
- API(새 주소·거절 사유 코드)는 `docs/api-v3.md`에 따로 적었다 (B3-00 5번).
- 인수 조건 대조는 맨 끝 9장.

## 0. 먼저 알아 둘 말 (프론트엔드 개발자를 위한 풀이)

- **세션**: "이 요청을 보낸 사람이 누구인가"를 서버가 기억하는 방법이다.
  - 로그인하면 서버가 DB의 `session` 표에 줄 하나(누구, 언제까지)를 만들고, 그 줄을 가리키는 긴 무작위 값(세션 토큰)을 앱에 준다.
  - 앱은 다음 요청마다 그 값을 보낸다(쿠키 머리글). 서버는 DB에서 그 값을 찾아 사람을 알아낸다.
  - 로그아웃은 그 줄을 지우는 것이다. 그래서 서버가 언제든 끊을 수 있다.
  - JWT처럼 값 안에 정보를 넣어 두고 서버가 DB를 안 보는 방식과 다르다.
- **쿠키와 토큰**: 둘 다 "세션 값을 실어 보내는 그릇"이다.
  - 브라우저는 쿠키를 알아서 붙인다. 앱(React Native)과 확장의 서비스 워커는 그렇지 않아서, 저장해 둔 값을 직접 머리글에 넣어야 한다.
  - 쿠키로 넣으면 `Cookie: …`, 토큰으로 넣으면 `Authorization: Bearer …`다.
- **OAuth / 소셜 로그인 (Apple, Google)**: 비밀번호를 우리가 받지 않고, Apple·Google이 "이 사람은 이 계정이 맞다"는 서명된 증명서를 준다.
  - 이 증명서가 **ID 토큰**(JWT)이다. 우리 서버는 Apple·Google의 공개 키로 서명을 검사하고, 그 안의 계정 번호(`sub`)로 사람을 찾거나 만든 뒤 우리 세션을 만든다.
  - 아이폰 앱은 화면을 웹으로 넘기지 않고 OS의 로그인 창(Apple은 `expo-apple-authentication`)으로 ID 토큰을 받는다. 그것을 우리 서버에 보내는 "네이티브 ID 토큰" 방식을 쓴다.
- **비밀번호 저장**: 원문을 저장하지 않고 되돌릴 수 없는 해시만 저장한다. Better Auth 기본은 scrypt다. 로그인 때 입력값을 같은 방식으로 해시해 비교한다.

## 1. 선택, 이유, 버린 대안 (B3-00 1번)

### 1.1 로그인 라이브러리: Better Auth 1.7.x

- **선택**: Better Auth.
  - 2026-12-01 기준 안정판은 1.7.29다(npm `latest`, GitHub "Latest" 2026-11-28). 1.8.0은 아직 beta다.
  - 설치는 B3-01에서 그때의 1.7.x 최신으로 정확한 버전을 고정한다.
- **이유**
  - 사용자·세션 표가 우리 Supabase Postgres에 Drizzle 스키마로 들어온다. 계정 삭제·백업·마이그레이션이 한 DB에서 끝난다.
  - 이메일+비밀번호, Apple·Google(네이티브 ID 토큰 포함), 요청 한도(DB 저장), 계정 삭제 훅, 관리자 기능(역할, 다른 사람의 비밀번호 설정, 세션 끊기)이 내장이다.
  - 앱과 확장에 Supabase 키를 내보내지 않는다는 v1·v2 스택 결정을 그대로 지킨다. 비용은 0원이다.
- **버린 대안**
  - Supabase Auth: 앱에 Supabase 주소·공개 키를 내보내야 해 스택 결정을 뒤집는다. 사용자 표가 `auth` 스키마로 따로 간다.
  - Clerk: 데이터가 Clerk 서버에 있고, 사용자 수에 따라 돈이 든다.
  - 직접 구현: 비밀번호 해시·세션·Apple 서명 검사를 우리가 짜야 해 위험하다.

### 1.2 신청·승인 상태를 어디에 두나: `user` 표의 추가 칸

- **선택**: Better Auth `user` 표에 우리 칸을 더한다(`additionalFields`, 모두 `input: false`).
  - `input: false`는 가입 요청 본문이나 소셜 프로필로는 이 칸을 못 정한다는 뜻이다. 서버만 쓴다.
  - 더할 칸: `status`(`incomplete` 신청서 전 / `pending` 승인 대기 / `approved`), `appliedAt`, `approvedAt`, `aiEnabled`, `autoCartEnabled`, `mustChangePassword`, `tempPasswordExpiresAt`. 역할 `role`은 1.3.
- **이유**: 세션을 확인할 때 Better Auth가 사용자 줄을 함께 읽어 오므로, 상태 검사에 추가 질의가 없다. 승인·AI 끄기가 **다음 요청부터 바로** 적용되도록 세션 쿠키 캐시를 끈다(`cookieCache` 꺼짐 = 요청마다 DB에서 세션과 사용자를 읽음). 사용자가 몇 명이라 DB 부담은 없다.
- **버린 대안**
  - 별도 표 `members`: 상태를 볼 때마다 한 번 더 읽는다. 라이브러리 표와 분리돼 깔끔하지만 이득이 작다.
  - admin 플러그인의 "차단(ban)"으로 신청자를 표현: 차단은 세션을 모두 끊어서, 신청자가 "승인 대기" 화면을 볼 수 없다.
- 동의 기록(가입 동의·AI 첫 사용 동의, 버전·시각·거둠)은 이력이 필요하므로 따로 `consent_records` 표에 둔다(2장).
  - **B3-03 구현에서 바꿈**: 가입 동의와 만 14세 확인은 `user`의 칸(`age14_confirmed_at`, `terms_agreed_version`, `terms_agreed_at`)에 둔다. 이메일 신청은 라이브러리가 사용자 줄을 넣는 바로 그 insert에 이 값이 들어가야 "신청서 없는 계정"이 생기지 않는다(라이브러리의 Drizzle 연결은 기본으로 트랜잭션을 쓰지 않고, 연결 1개짜리 풀에서 훅이 따로 질의하면 멈출 수 있다). 가입 동의는 한 번 정해지고 거두지 않으므로 이력이 필요 없다. `consent_records`는 AI 동의(B3-13)에만 쓴다.
  - DB 제약 `user_application_check`: 대기·승인인 줄은 신청 시각·만 14세 확인·동의 버전·동의 시각이 반드시 있다. 트리거 `user_status_forward_only`: 상태는 앞으로만(신청서 전 → 대기 → 승인) 간다. 승인을 거두는 길이 DB에도 없다(B3-03 6번). 지우기(계정 삭제)는 된다.

### 1.3 관리자(심바 계정) 구분: Better Auth admin 플러그인의 `role = 'admin'`

- **선택**: admin 플러그인을 켜고 심바 계정의 `user.role`을 `admin`으로 둔다. 기본값은 `user`다.
  - 마이그레이션 B가 심바 계정에 넣는다(4장). 환경 변수 `adminUserIds`는 쓰지 않는다.
  - 서버의 승인 API(우리 주소)는 `role === 'admin'`을 검사한다.
  - 비밀번호 재설정·세션 끊기·계정 지우기는 플러그인의 서버 함수(`setUserPassword`, `revokeUserSessions`, `removeUser`)를 쓴다.
- **이유**: 남의 비밀번호를 바꾸고 세션을 끊는 일은 라이브러리 안쪽(해시 방식, 세션 표)을 알아야 한다. 문서로 공개된 함수를 쓰는 편이 안전하다.
- **주의**:
  - 플러그인은 `/api/auth/admin/*` 주소도 연다. 관리자만 부를 수 있지만 앱은 이 주소를 쓰지 않고 우리 주소(`/api/admin/*`)만 쓴다.
  - "다른 사람으로 들어가기(impersonate)"는 역할 권한에서 빼서 끈다(1.7.29 소스 확인, 10장).
- **버린 대안**
  - 환경 변수의 관리자 이메일: 이메일을 바꾸거나 Apple 숨김 주소면 맞지 않는다. 키 값을 바꾸려면 재배포가 필요하다.
  - 우리 칸 `isAdmin`: 플러그인 함수를 쓰려면 어차피 `role`이 필요하다.

### 1.4 앱이 세션을 어디에 보관하나: Expo SecureStore (Keychain)

- **선택**: Better Auth Expo 플러그인(`@better-auth/expo`, `expoClient({ storage: SecureStore })`)이 세션 쿠키를 iOS Keychain에 저장한다.
  - 앱의 기존 요청 함수(`request-api`)는 `authClient.getCookie()`로 꺼내 `Cookie` 머리글에 싣는다.
  - 서버 `trustedOrigins`에 앱 스킴(`jipbap://` 등)을 넣는다.
  - Expo 문서가 SDK 55 기준으로 쓰여 있다. 우리 앱은 SDK 58이므로 맞는지 F3-01에서 확인한다(**미확인**).
- **이유**: v2 AI 잠금 값도 SecureStore에 두었다(F2-23). 같은 보관소이고, 앱 밖에서 읽히지 않는다.
- **버린 대안**: AsyncStorage(암호화 없음), 메모리만(앱을 닫으면 로그아웃).

### 1.5 로그인 유지 기간: 90일, 쓰면 늘어남 (B3-00 6번)

- 세션 만료 `expiresIn` 90일(팀 기본값). `updateAge` 1일이라, 하루에 한 번 이상 쓰면 그때부터 다시 90일이다.
- 그래서 **마지막으로 쓴 날에서 약 90일 동안 아무것도 안 하면** 로그인이 끝난다. 기본 7일에서 바꾼다.
- 확장 토큰(1.6)도 같은 90일이다.

### 1.6 쿠팡 PC 확장 로그인: 앱에서 받은 연결 코드 → 확장 전용 토큰

- **선택**: 앱의 설정(심바 계정, 자동 담기 켜진 사용자)에서 "확장 연결"을 누르면 8자리 연결 코드가 보인다. 코드는 10분 뒤 만료되고 한 번만 쓸 수 있다.
  - 확장 팝업에 코드를 넣으면 확장이 `POST /api/extension/token`으로 바꿔 **확장 전용 토큰**(무작위 32바이트)을 받는다. `chrome.storage.local`에 둔다.
  - 이후 `Authorization: Bearer <토큰>`으로 부른다.
  - 서버는 토큰의 SHA-256만 저장하고(`extension_tokens`), 90일·마지막 사용 시각을 둔다.
  - 이 토큰은 **확장이 쓰는 주소에서만** 받는다: 장보기 목록, 재료별 쿠팡 상품, 오늘·보여줄 주.
- **이유**
  - 웹 화면을 걷어내서(F2-30) 확장이 쿠키를 빌려 올 "웹 로그인 화면"이 없다.
  - Apple·Google 로그인을 확장 안에서 하려면 `chrome.identity` 웹 흐름을 새로 붙여야 한다.
  - 코드 방식은 심바가 어떤 수단으로 가입했든 같다.
  - MV3 서비스 워커의 쿠키 동작(R-5 미확인)을 시험할 필요가 없다. Better Auth 확장 가이드는 Plasmo 기반에 쿠키를 쓴다고만 하고 전송 방식은 적혀 있지 않다(2026-12-01).
- **끝나는 때** (B3-18 4번):
  - 확장의 로그아웃(`DELETE /api/extension/token`)
  - 계정 삭제(`on delete cascade`)
  - 비밀번호 재설정(임시 비밀번호를 만들 때 그 사용자의 확장 토큰도 지움)
  - 90일 미사용
- **구현 (B3-18)**: 표 `extension_tokens`(`0027`, `kind` = `pairing`·`token`, SHA-256 hex만). 함수는 `data/extension-tokens.ts`, 입구는 `data/access.ts`의 `resolveExtensionAccess`·`app/api/_shared/run-api.ts`의 `runExtensionApi`.
  - 90일은 "마지막 사용에서 90일"이다: 토큰을 쓸 때마다 `expires_at`을 지금 + 90일로 민다.
  - 연결 코드 → 토큰 한도는 로그인 라이브러리의 `rate_limit` 표를 같이 쓴다(키 `extension-token:<IP>`, 10분에 10번, 맞든 틀리든).
  - 앱 로그아웃(`/api/auth/sign-out`)은 확장 토큰을 끝내지 않는다(이 기기 세션만). 확장은 자기 로그아웃으로 끝낸다.
  - 심바가 자동 담기를 끄면(`PUT …/features`) 그 사람의 확장 코드·토큰을 지운다(리더십 결정 B, 결정 ④: 확장은 자동 담기가 켜진 사람만). 그래서 "확장에 로그인했지만 모두 담기는 못 씀" 상태는 없다.
- **버린 대안**
  - R-5의 "쿠키 시험 → 안 되면 토큰": 쿠키를 받을 웹 로그인 화면이 없어 시험의 전제가 사라졌다.
  - Better Auth bearer 플러그인(세션 토큰을 그대로 머리글로): 확장에 세션을 새로 만들어 줄 공개 서버 함수가 문서에 없다(**미확인**). 이것도 결국 연결 코드가 필요하다.

### 1.7 접근을 어디서 막나: 서버 코드, 입구 한 곳 (R-5 2.2)

- **선택**: 모든 Route Handler가 지금의 `runApi`처럼 한 함수 `requireAccess(request, need)`(이름은 B3-02)를 먼저 부른다. 이 함수가 아래 순서로 검사하고 `UserId`(브랜드 타입)를 돌려준다. 거절 코드는 `docs/api-v3.md` 2장에 있다.
  1. 세션 또는 확장 토큰이 있는가 → 없으면 `unauthenticated`
  2. `mustChangePassword`인가 → 그러면 비밀번호 바꾸기·내 상태만 됨, 나머지는 `password_change_required`
  3. `status`가 `incomplete`인가 → 신청서·내 상태·신청 취소만 됨, 나머지는 `application_incomplete`
  4. `pending`인가 → 내 상태·신청 취소·로그아웃만 됨, 나머지는 `pending_approval`
  5. 관리자 주소인가 → `role !== 'admin'`이면 `not_admin`
  6. AI를 부르는 주소인가 → `aiEnabled`가 아니면 `ai_disabled`, 지금 문구 버전의 동의가 없으면 `ai_consent_required`
- `data/` 함수는 모두 `userId: UserId`를 첫 인자로 받는다. 모든 질의에 사용자 조건을 건다.
  - `UserId`는 `requireAccess`만 만들 수 있는 타입이라, 입구를 거치지 않고는 data 함수를 부를 수 없다.
  - PGlite로 두 사용자 섞임 검사를 표·주소마다 둔다(B3-09~11).
- RLS는 지금처럼 **켜고 정책 없이** 둔다(Data API로는 아무도 못 읽음). 서버는 소유자 계정으로 붙으므로 RLS가 우리 질의를 막지 않는다. 이것은 알고 고른 것이다.
- **버린 대안**
  - RLS를 주 방어로: 소유자에게도 걸려면 `FORCE`와 요청마다 `set local`이 필요하다. 트랜잭션 모드 풀러에서는 모든 질의를 트랜잭션으로 감싸야 한다.
  - proxy.ts에서 막기: 세션 확인에 DB 조회가 필요하다. proxy는 쿠키 존재만 보는 곳이라 실제 판정은 입구에서 한다.

## 2. 표마다 "누구의 것" (B3-00 2번)

| 표 | 누구의 것 | 바꾸는 것 (C 기준) |
|---|---|---|
| `settings` | `user_id` 직접 (기본 키) | `id = 1` 고정 줄 → `user_id`가 기본 키 (B3-11, `0021`). 승인 때 기본값 한 줄 |
| `recipes` | `user_id` 직접 | not null. 승인 때 기본 레시피 19개 복사(265행 ⑤) |
| `ingredients` | `user_id` 직접 | 고유 `ingredients_name_unique (name)` → `(user_id, name)`. 승인 때 기본 재료 23개 복사(영양 값 포함) |
| `recipe_ingredients` | 레시피를 거쳐 | 칸 없음. 레시피와 재료가 같은 사용자의 것인지 data 함수가 검사(B3-10) |
| `weekly_plans` | `user_id` 직접 | 고유 `(week_start)` → `(user_id, week_start)` (B3-09에서 앞당김, `0020`) |
| `plan_items` | 식단을 거쳐 | 칸 없음. 고른 레시피가 같은 사용자의 것인지 검사 |
| `shopping_checks` | 식단을 거쳐 | 칸 없음. 재료가 같은 사용자의 것인지 검사 |
| `meal_ratings` | 식단을 거쳐 | 칸 없음 |
| `remembered_meals` | `user_id` 직접 | 기본 키 `(date, slot)` → `(user_id, date, slot)` (B3-11, `0021`) |
| `ingredient_coupang_products` | 재료를 거쳐 | 칸 없음 |
| `recipe_idempotency_keys` | `user_id` 직접 | 기본 키 `key` → `(user_id, key)`, `user_id` not null (B3-11, `0021`). 조회는 B3-10부터 `(user_id, key)`. 같은 키를 다른 사용자가 보내면 새 요청으로 다룬다(키 비교에 사용자 포함) |
| `ai_unlock_failures` | — | **지운다** (C). AI 잠금을 걷어내므로(B3-13) |
| **새** `user`, `session`, `account`, `verification` | Better Auth | `user`에 1.2·1.3의 칸. `account`에 로그인 수단(이메일 비밀번호 해시, Apple·Google 계정 번호). `verification`은 쓰지 않지만 라이브러리가 만든다 |
| **새** `rate_limit` | Better Auth (요청 한도, DB 저장) | 사용자 것이 아님(IP·주소 기준). B3-16 |
| **새** `consent_records` | `user_id` 직접 | AI 첫 사용 동의(B3-13): 문구 버전, 동의 시각, 거둔 시각. 가입 동의는 `user` 칸에 둔다(1.2, B3-03에서 바꿈) |
| **새** `ai_usage` | `user_id` 직접 | 호출마다 한 줄: 시각, 길(대화·초안·일요일 판정), 입력·출력·캐시 토큰, 대략 금액. 월 합계는 질의로(B3-14) |
| **새** `extension_tokens` | `user_id` 직접 | 토큰 해시, 만든 시각, 마지막 사용, 만료. 연결 코드도 같은 표에 `kind = 'pairing'`(10분)으로 |
| **새** `app_state` | 서버 전체(한 줄) | `multi_user_since`: 마이그레이션 B가 채운다. 비어 있으면 "전환 전"(4장) |

- 모든 `user_id`는 `user.id`를 `on delete cascade`로 가리킨다. 계정 삭제·거절 때 `user` 한 줄을 지우면 위 줄이 모두 함께 지워진다(B3-15 1·4번: 한 트랜잭션).
- 시드: 예전에는 `pnpm db:seed`·운영 setup·배포 자동화가 시드를 "주인 없는 줄"로 넣었다. v3에서는 그럴 수 없으므로(설정의 기본 키가 `user_id`, C 뒤에는 모든 `user_id`가 not null) 시드는 **코드 안의 한 사람 기본값**이다(B3-11, 리더십 A안).
  - `seedUserDefaults(db, userId)`: 그 사람의 재료 23·레시피 19·설정을 없는 것만 넣는다. 승인 때 복사(B3-12), 테스트 준비물, E2E 초기화가 쓴다.
  - `seedDatabase(db)`(공용 시드 단계): 아무것도 넣지 않고 "건너뜀"을 돌려준다. 계정이 생긴 DB는 사람마다 이미 데이터가 있고, 계정이 없는 빈 DB는 데이터를 줄 사람이 없다.
  - deny 경로라 호출부(`db/ci/run.ts`, `db/production/setup.ts`)는 그대로 둔다. 그래서 배포 로그가 "시드: 새로 넣은 재료 0개, 레시피 0개, 설정 기본값 이미 있음"으로 찍힌다. 계정이 없는 빈 DB에서도 "이미 있음"이라 문구가 조금 어긋난다. 리더십이 받아들인 것이다.
- 관리자 표시: `user.role`(1.3).

## 3. 이메일 신청과 Apple·Google 신청이 겹칠 때, Apple 숨김 이메일 (B3-00 6번)

- 이메일 정리: 앞뒤 공백을 떼고 소문자로 바꿔 저장·비교한다(`A@x.com `과 `a@x.com`은 같음). Better Auth의 처리와 별개로 우리 before 훅에서 한 번 더 한다(B3-01 3번).
- **우리 이메일은 "확인되지 않은" 이메일이다.** 가입 메일을 보내지 않으므로(264행) 이메일로 신청한 사람이 그 주소의 주인인지 아무도 확인하지 않았다.
- **같은 이메일은 자동으로 잇는다** (2026-12-01 심바 컨펌, decisions). 위험을 알고 고른 것이다.
  - 위험: 누가 남의 이메일로 먼저 이메일 신청을 해 두면, 진짜 주인이 Apple·Google로 들어올 때 그 계정에 이어진다.
  - **팀 기본값 안전장치**: Apple·Google(이메일을 확인해 주는 로그인)이 이메일+비밀번호 계정에 이어지는 순간, 그 계정의 **비밀번호를 무효화**한다. 먼저 가입해 둔 사람의 비밀번호가 진짜 주인 계정에 남지 않는다.
  - 그 뒤 비밀번호를 다시 쓰려면 심바의 임시 비밀번호 흐름(7장)을 거친다.
- Better Auth 1.7.29에서 확인한 구현(소스 `oauth2/link-account.mjs`, 2026-12-01):
  - 소셜 로그인의 이메일이 기존 사용자와 같고, ① 그 로그인이 이메일을 확인했다고 하거나(`emailVerified`, Apple·Google ID 토큰의 `email_verified`) 신뢰 목록(`trustedProviders`)에 있고, ② **기존 사용자의 이메일이 확인돼 있어야**(`requireLocalEmailVerified`, 기본 `true`) 이어진다.
  - 우리 이메일 계정은 확인되지 않았으므로 기본값이면 잇지 않는다. 그래서 `accountLinking.requireLocalEmailVerified: false`로 둔다. `disableImplicitLinking`은 끈 채(기본 false)다. `trustedProviders`는 쓰지 않는다(Apple·Google이 스스로 확인 표시를 주므로).
  - 잇기는 `internalAdapter.linkAccount` → `createWithHooks("account")`로 저장된다. 그래서 `databaseHooks.account.create.after`가 불린다.
  - 이 훅에서 새 줄이 `apple`·`google`이고 같은 사용자에게 `credential`(이메일+비밀번호) 줄이 있으면, 그 줄의 `password`를 비운다(null).
  - 비밀번호가 빈 계정의 이메일 로그인은 `invalid_credentials`다. 실제 동작은 B3-05 테스트로 확인한다.
  - 이으면 Better Auth가 그 사용자를 `emailVerified = true`로 바꾼다(위 소스 224행). 이 값은 우리 로직에 쓰지 않는다.
  - 이어진 계정의 상태(신청서 전·대기·승인)와 데이터는 그대로다.

| 상황 | 처리 | 응답 |
|---|---|---|
| 이메일 신청, 같은 이메일의 계정(어느 수단이든)이 이미 있음 | 새 계정을 만들지 않음 | 422 `email_in_use` (라이브러리 코드 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) "이미 이 이메일로 신청한 계정이 있어요. 원래 방법으로 로그인하세요" |
| Apple·Google 로그인, 같은 이메일의 이메일+비밀번호 계정이 있음 | **이어서** 그 계정으로 들어감. 그 계정의 비밀번호는 무효화 | 200 (세션). 앱은 평소처럼 진행 |
| Apple·Google 로그인, 같은 이메일의 계정이 있지만 그 로그인이 이메일을 "확인 안 됨"으로 줌 (드묾) | 잇지 않음, 새 계정도 만들지 않음 | `email_in_use_other_method`: 라이브러리 값 401 `OAUTH_LINK_ERROR`를 그대로 보낸다 (B3-05에서 409 대신 라이브러리 값으로 바꿈, api-v3 2장) |
| Apple로 들어온 계정에 같은 사람이 Google로 들어옴 (Apple이 실제 이메일을 준 경우) | 이어짐. 비밀번호가 없으므로 무효화할 것 없음 | 200 |
| 같은 Apple·Google 계정으로 다시 로그인 | 계정 번호(`sub`)로 찾음. 이메일과 상관없음 | 같은 계정, 상태 그대로 |
| 로그인한 뒤 다른 수단을 직접 잇기 | v3에서 열지 않음 | — |

- 로그인 실패는 "이메일 또는 비밀번호가 틀림" 한 코드로 둔다(B3-01 1번).
- **Apple이 이메일을 숨길 때**: Apple은 `…@privaterelay.appleid.com` 중계 주소를 준다. 이 주소를 그대로 이메일로 저장한다.
  - 승인 화면에서 심바는 신청서의 **이름**과 로그인 수단 표시("Apple, 이메일 숨김")로 알아본다(B3-04 3번). 그래서 신청서의 이름은 필수다.
  - Apple은 이름·이메일을 **첫 로그인 때만** 준다. 두 번째부터는 `sub`로만 찾으므로 실패하지 않는다(B3-04 4번).
- **소셜 신청의 신청서**: Apple·Google로 처음 들어오면 Better Auth가 계정을 바로 만든다. 그래서 우리 상태는 `incomplete`(신청서 전)로 시작한다.
  - 앱이 신청서(이름, 만 14세 이상, 처리방침 동의)를 받아 `POST /api/me/application`으로 보내면 `pending`이 된다.
  - 이메일 신청은 가입 요청 본문에 같은 칸을 함께 보내고, 빠지면 before 훅이 계정을 만들지 않는다(B3-03 2번).
  - 이름은 앞뒤 공백을 뗀 뒤 1~30자다(글자 수 = 코드 포인트, B3-03 2번의 상한). 검사는 `domain/account.ts`의 `checkApplication` 하나를 이메일 신청 훅과 `POST /api/me/application`이 함께 쓴다.
  - 가입 동의 문구 버전은 `domain/account.ts`의 `TERMS_VERSION`(지금 `2026-12-01`)이다. 처리방침 문구를 바꾸면 이 값을 바꾼다. 앱이 옛 버전을 보내면 `outdated_version`이다.
  - 이메일 신청 본문의 `termsVersion`은 앱이 보여 준 버전이고, 저장 칸 이름은 `termsAgreedVersion`이다(라이브러리가 본문과 같은 이름의 서버 전용 칸을 "바꿀 수 없는 칸"으로 거절하므로 이름을 달리 둠).
  - `incomplete`로 24시간 넘게 남은 계정은 매일 예약 작업이 지운다(소셜 로그인만 하고 떠난 사람의 정보를 남기지 않음).
    - **구현 (B3-15 8번)**: 새 예약 작업을 만들지 않고 매일 도는 `/api/cron/wake-db`(B-22, 한국 12시)에 붙였다. 예약 작업 수는 그대로 2개(wake-db, sunday-draft)라 Vercel Hobby의 예약 작업 개수 제한과 상관없다. 비밀 값(`CRON_SECRET`) 없이는 돌지 않는다.
    - 깨우기가 끝난 뒤 `data/account-housekeeping.ts`가 만들어진 지 24시간이 지난(`created_at < 지금 - 24시간`) 신청서 전 계정을 지운다. 세션·로그인 수단은 외래 키로 함께 지워진다. 신청자·승인된 사용자는 지우지 않는다.
    - 같은 자리에서 상태별 계정 수를 센다(낯선 신청 감시, 리더십 결정 (a)). 로그 한 줄에 개수만 남긴다: `[계정 정리] 신청서 전 24시간 지난 계정 N개 지움. 지금 계정: incomplete …, pending …, approved …`. 이메일·이름은 남기지 않는다.
    - 정리가 실패해도 깨우기 응답은 200이고 실패가 로그에 남는다. Apple·Google 토큰 취소(3번)는 계정 삭제 서버와 함께 붙인다.

## 4. 마이그레이션 A·B·C의 배포 순서와 기존 앱 (B3-00 3번)

지금 심바의 TestFlight 빌드(로그인 없음)를 "옛 빌드", 로그인 화면이 든 빌드를 "새 빌드"라 부른다. 운영 배포는 자동이다(CI 통과 → 암호화 백업 → 마이그레이션 → 배포).

| 단계 | 운영에 나가는 것 | 옛 빌드 | 새 빌드 |
|---|---|---|---|
| 1. **A 배포** (B3-06과 B3-01~05·16의 서버 코드) | Better Auth 표와 우리 새 표, 기존 표에 `user_id`(빈칸 허용). 로그인·신청 주소 열림. `app_state.multi_user_since`는 비어 있음 = **전환 전 모드** | **그대로 된다.** 전환 전 모드에서는 세션이 없는 앱용 API 요청을 v2처럼 처리한다(기존 줄 = 주인 없는 줄). AI 잠금도 그대로 | (아직 없음) |
| 2. **새 빌드** (F3-01~04, TestFlight) | — | 심바가 새 빌드를 설치하면 사라진다 | 로그인·신청 화면. 전환 전 모드에서 로그인한 사람은 상태가 `pending`이라 "승인 대기" 화면만 본다 |
| 3. **심바 가입** (진행 순서 5, SB3-01 4번) | 심바가 새 빌드에서 이메일·Apple·Google 중 하나로 신청한다 | — | 심바도 **"승인 대기" 화면**을 본다. 문구는 "곧 데이터를 연결해요" 쪽으로 designer가 정한다(D3). B 배포가 끝날 때까지(보통 10~30분) |
| 4. **B 배포** (B3-07) — 심바가 "가입함"을 알린 뒤에만 커밋 | 데이터 마이그레이션(아래) + **전환 뒤 모드** 코드. 모든 앱용 API가 승인된 세션을 요구(B3-02·03의 검사 켜짐) | 401 `unauthenticated`. 옛 빌드는 더 쓰지 않는다 | 승인 대기가 풀리고 지난 식단·레시피가 그대로 보인다(SB3-01 5번) |
| 5. **data 함수 사용자 조건** (B3-09·10·11) | 질의마다 `user_id` 조건 | — | 겉보기 변화 없음(사용자가 심바 한 명) |
| 6. **C 배포** (B3-08) | 빈칸 금지, 고유 조건 `(user_id, …)`, 시드 단계 변경. **B와 같은 배포(한 번의 merge)로 나간다** (아래 "B와 C를 한 배포로"). `ai_unlock_failures` 삭제는 B3-13과 함께 | — | 변화 없음 |
| 7. 승인 화면(B3-12 이후) | 둘째 사용자부터 승인 가능 | — | — |

- **A의 마이그레이션 파일 (B3-06, 작성됨·적용 안 함)**: `0015_auth_tables`(계정 표·요청 한도 표), `0016_app_state`(전환 전/뒤 모드 한 줄), `0017_user_application`(신청서 칸, 상태 앞으로만 트리거), `0018_owner_columns`(사용자별 표 여섯의 `user_id`, 빈칸 허용, `user` 삭제 때 함께 지움).
  - AI 동의·AI 사용량·확장 토큰 표는 A에 넣지 않는다. 새 표라 B 뒤 각 티켓(B3-13·14·18)의 마이그레이션으로 더해도 기존 앱에 영향이 없다.
  - 테스트 `db/migration-a.b3-06.test.ts`: 0014까지 적용한 DB(지금 운영 상태)에 운영 모양 데이터를 넣고 A를 적용해, 표마다 줄과 값이 같고 `user_id`가 비었고 전환 전 모드이며 v2 data 함수가 그대로 읽는지 본다.
- **B와 C를 한 배포로** (리더십 결정, `v3/after-b`):
  - 이 브랜치를 main에 merge하면 대기 중인 0019(B)·0020·0021(설정·기억·중복 방지 키의 키)·0022(C)가 함께 나간다.
  - 자동화(`db/ci/run.ts`)가 부르는 drizzle `migrate`는 대기 중 마이그레이션 전부를 트랜잭션 하나로 적용한다 (drizzle-orm 0.45.4 `pg-core/dialect.js`의 `migrate`, 2026-12-01 코드 확인). 그래서 어느 하나가 실패하면 B까지 모두 되돌아간다. 시드 단계는 그 트랜잭션 밖이다.
  - 0021·0022는 처음에 빈 주인이 있으면 이유(`[마이그레이션 0021]`, `[마이그레이션 C] 주인이 빈 줄이 있습니다`)를 남기고 실패한다.
  - 테스트 `db/migration-c.b3-08.test.ts`: A 상태 DB(운영 모양 데이터 + 계정 한 명)에 B~C를 한 번에 적용, B 뒤 빈 주인이 남은 경우 C 실패와 전체 되돌림, 0014 상태 DB에 A~C를 한 번에 적용하면 계정이 없어 B에서 멈추고 A도 적용되지 않음.
- **전환 전/뒤 모드를 무엇으로 가르나**: `app_state.multi_user_since`가 비었는가. B 마이그레이션 SQL이 채우고, 한 번 채우면 되돌리지 않는다.
  - "승인된 사용자 수가 0인가" 같은 계산으로 가르지 않는다. 심바 계정이 지워지면 다시 아무나 열리는 길이 생기기 때문이다.
- **B 마이그레이션이 하는 일** (한 트랜잭션):
  1. `user` 표에 사람이 **정확히 한 명**이 아니면 실패한다(배포가 멈추고 리더십이 본다).
  2. 그 사람을 `status = approved`, `role = admin`, `aiEnabled = true`, `autoCartEnabled = true`로 둔다.
  3. 모든 표의 `user_id`가 빈 줄을 그 사람으로 채운다. `settings`의 `id = 1` 줄을 그 사람 줄로 옮긴다.
  4. `multi_user_since`를 지금 시각으로 채운다.
  - 사람 id를 커밋에 적지 않는다(개인정보, 자동 배포).
- **B가 "정확히 한 명"에서 실패했을 때** (2026-12-01 심바 컨펌):
  1. 배포가 멈춘다. 데이터는 하나도 옮겨지지 않았다(트랜잭션).
  2. be가 리더십에 낯선 계정의 목록을 보고한다: 만든 시각, 로그인 수단, 신청서 이름. 이메일 전체는 보고에 쓰지 않는다.
  3. 리더십이 심바에게 확인한다. "심바 계정이 어느 것인지, 나머지를 지워도 되는지".
  4. 확인되면 be가 **그 계정들을 지우는 마이그레이션**을 B 앞에 넣는다. 지울 계정은 id 대신 "심바가 아닌 것"으로 고르는 조건(만든 시각 범위 등)으로 적어 커밋에 개인정보를 남기지 않는다. 이 마이그레이션도 지운 뒤 "정확히 한 명"을 검사한다.
  5. B를 다시 돌린다.
- **위험**: A 배포부터 B 배포 사이에 가입 주소는 인터넷에 열려 있다. 누군가 자동으로 신청하면 B의 "정확히 한 명"이 실패한다. 실패는 안전한 쪽이다(아무 데이터도 옮기지 않음). 그때는 리더십이 그 신청을 지울지 정한다. 요청 한도(B3-16)가 A와 함께 나가 빈도를 줄인다.
- **AI 잠금 전환**:
  - B 뒤 B3-13까지는 AI 주소가 "승인된 세션 + 지금의 AI 잠금 값"을 함께 본다. 심바 기기에 잠금 값이 남아 있으므로 그대로 쓴다.
  - B3-13에서 잠금을 걷어내고 `aiEnabled` + AI 동의로 바꾼다.

### 4.1 일요일 초안을 사용자마다 (B3-17, `v3/after-b`)

- 대상: `findSundayDraftUsers`가 `status = 'approved'`인 사용자 전원을 만든 순서로 돌려준다. 신청자·신청서 전 계정은 빠진다.
- AI 판정(싫어하는 재료, Q32 B): 사람마다 `ai_enabled`이고 AI 첫 사용 동의가 있을 때만 판정기를 넘긴다. 아니면 AI를 부르지 않고 판정 실패와 같이 만든다(팀 기본값).
  - 동의 확인은 확인 지점 함수 하나 `data/ai-consent.ts`의 `hasCurrentAiConsent`다. B3-13에서 그 함수 안만 consent_records 조회(거두지 않은 동의 가운데 버전이 받는 목록 안)로 바꿨다.
- 한 사람이 실패해도 다음 사람은 돈다. 하나라도 실패면 응답이 500이다. 로그에는 "사용자 n/전체"와 결과만 남기고 id·이메일은 남기지 않는다.
- **한 번 실행에 몇 명까지 되나 (어림)**:
  - 한 사람 몫(AI 없음): 질의 20~30번. 트랜잭션 모드 풀러 왕복 한 번에 20~40 ms로 잡으면 **약 1초**다. 식단 생성(순수 함수, 시드 여러 번)은 수십 ms다.
  - 한 사람 몫(AI 판정 있음): 위에 Claude 호출 한 번(짧은 판정, 출력 작음)을 더해 **약 5~15초**다.
  - 함수 한 번의 시간 한도를 300초로 보면 AI 없는 사람은 **약 200명**, AI 판정하는 사람은 **약 20명**까지 된다. 한도가 60초라면 약 50명·4명이다.
  - **미확인**: 이 프로젝트의 Vercel 함수 시간 한도(Hobby, Fluid compute 여부)를 이번에 확인하지 못했다. 위 두 값으로 범위를 적었다. 이 주소에는 `maxDuration`을 두지 않았다(기본값).
  - 지금은 초대제라 사용자가 몇 명이고 AI는 심바만 켜져 있어 넉넉하다. 사람 수가 수십 명을 넘거나 AI 켠 사람이 늘면 사용자별로 나눠 부르는 큐(R-5 2.4)를 다시 본다. 그때까지는 한도에 걸리면 뒤 사람이 빠지므로, 로그의 "사용자 n/전체"가 끝까지 찍혔는지로 확인한다.

## 5. 세션 없이 부를 수 있는 API (B3-00 4번)

전환 뒤 모드에서 **아래만** 세션 없이 열린다. 그 밖의 모든 `app/api/**` 주소는 세션(확장 주소는 확장 토큰도)을 요구한다. B3-02의 자동 테스트는 `app/api` 아래 `route.ts`를 모두 찾아 이 목록과 대조한다(주소 목록을 손으로 적지 않는다).

| 주소 | 이유 |
|---|---|
| `GET /api/today` | 한국 날짜만 준다. 사용자 데이터가 없다 |
| `GET /api/week-to-show` | 주소의 날짜로 보여줄 주를 계산할 뿐이다 |
| `/api/auth/*` (Better Auth: 이메일 가입·로그인, Apple·Google 로그인, 세션 보기, 로그아웃) | 로그인 자체. 요청 한도(B3-16)가 걸린다. 세션이 필요한 하위 주소(비밀번호 바꾸기, 계정 삭제, 관리자 함수)는 라이브러리가 스스로 세션을 본다 |
| `POST /api/extension/token` | 연결 코드를 토큰으로 바꾸는 곳. 코드가 곧 증명이다. 요청 한도가 걸린다. 같은 주소의 `DELETE`(확장 로그아웃)는 확장 토큰이 있어야 한다 (B3-18, `SESSIONLESS`의 `extension_token`) |
| `/api/[...path]` (없는 주소의 404) | 지금처럼 |
| `GET /api/cron/wake-db`, `GET /api/cron/sunday-draft` 등 예약 작업 | 세션이 아니라 **예약 작업 비밀 값**(`CRON_SECRET`)으로만 열린다(v2 B2-15 11번). 세션이 있어도 비밀 값이 없으면 거절 |

- **요청 한도 (B3-16, 구현됨)**: Better Auth 내장 한도를 `storage: "database"`(`rate_limit` 표)로 켠다. Vercel 함수 여러 대가 같은 표를 보므로 함께 센다(테스트: 인스턴스 둘이 한 DB에서 합쳐 걸림).
  - 같은 IP·같은 주소의 **모든 시도**(맞든 틀리든)를 센다. 이메일·Apple·Google 로그인: 10분에 10번. 이메일 신청: 1시간에 5번. 그 밖의 `/api/auth/*`는 라이브러리 기본(10초에 100번).
  - IP는 `x-forwarded-for`다. Vercel은 이 머리글을 덮어써 클라이언트가 속일 수 없다(Vercel 문서 "Request headers", 2026-12-01 확인).
  - 넘으면 429와 `X-Retry-After`(초). 이미 로그인한 기기의 세션 보기·앱 API는 이 한도와 상관없다(주소가 다름).
  - 버린 대안: 틀린 시도만 세기. 라이브러리에 없는 기능이라 직접 만들어야 하고, 사람이 10분에 10번 넘게 로그인할 일이 없어 이득이 작다.
- 승인 대기·신청서 전 사용자는 세션이 있어도 3장·1.7의 허용 주소(내 상태, 신청서, 신청 취소, 로그아웃)만 된다.
- **구현 (B3-02)**: 입구는 `data/access.ts`의 `resolveApiAccess`이고, `app/api/_shared/run-api.ts`의 `runApi`(AI 주소의 `runAiApi`도 이것을 거친다)가 일보다 먼저 부른다. 세션 없이 열리는 오늘·보여줄 주만 `runPublicApi`를 쓴다.
  - 세션이 살아 있으면 그 사용자(`UserId`), 아니면 전환 전 모드에서는 `legacy`(v2처럼), 전환 뒤 모드에서는 401 `unauthenticated`다. `app_state` 줄이 없으면 전환 뒤로 본다(닫힌 쪽).
  - **(B3-09, `v3/after-b`)** B 뒤 코드에서는 legacy 길을 없앴다. 세션이 없으면 모드와 상관없이 401이고 `app_state`를 읽지 않는다. `runApi`의 일은 `UserId`를 받는다 (`docs/api-v3.md` 4장).
  - 쿠키 머리글이 없으면 로그인 라이브러리를 부르지 않는다(옛 빌드 요청은 `app_state` 한 번만 읽는다).
  - **빠뜨리지 않는 테스트** (`app/api/session-required.b3-02.test.ts`): `app/api` 아래 `route.ts`를 파일 시스템에서 모두 찾아 내보낸 메서드(GET·POST·PUT·PATCH·DELETE)마다 세션 없이, 망가진 쿠키·다른 서버의 쿠키·끝난 세션으로 부른다. 이 장의 표에 있는 주소만 예외 목록(`SESSIONLESS`)에 있고, 그 밖의 주소는 새로 생겨도 자동으로 401을 요구받는다. 예외 목록의 주소가 실제로 있는지도 본다.
  - "사용자 데이터에 닿지 않는다"는 그 테스트가 Drizzle의 질의 기록으로 본다: 세션 없는 거절은 `app_state`만, 쿠키가 있는 거절은 `app_state`·`session`·`user`만 읽는다.
  - E2E 초기화(`db/e2e/reset-database.ts`)는 표를 비운 뒤 `app_state`를 **전환 뒤 모드**로 넣고, 고정 계정(`db/e2e/account.ts`)을 로그인 라이브러리로 가입·승인해 그 사람의 시드를 넣는다(`v3/after-b`, api-v3 4.4). 백업은 `app_state`도 담는다.
- 운영 주소의 안내 페이지(`app/page.tsx`)는 API가 아니라 공개 그대로다.

## 6. 계정 삭제의 본인 확인 (B3-00 7번)

가입 메일이 없으므로 메일 링크는 쓰지 않는다(264행). Better Auth `deleteUser`(`/api/auth/delete-user`)가 받는 두 가지 확인 중 하나를 요구한다.

| 로그인 수단 | 본인 확인 | 앱 흐름 |
|---|---|---|
| 이메일+비밀번호가 있는 계정 | **지금 비밀번호**를 다시 입력 | 설정 → 계정 삭제 → 비밀번호 입력 → 확인 |
| Apple·Google로만 들어온 계정 | **10분 안에 다시 로그인한 세션**("fresh session") | 설정 → 계정 삭제 → "본인 확인을 위해 다시 로그인" → Apple·Google 창 → 바로 삭제 확인 |

- `session.freshAge`를 10분으로 둔다(기본 1일). 이 값은 라이브러리의 다른 "민감한 동작"에도 같이 쓰이지만, 우리는 계정 삭제 말고 쓰지 않는다.
- 둘 다 없으면 403 `reauthentication_required`이고 아무것도 지우지 않는다(B3-15 2번).
- 지우기 전 훅(`beforeDelete`)에서 할 일:
  - Apple이면 Apple REST API로 토큰을 취소하고, Google이면 연결을 끊는다(토큰 revoke).
  - 실패해도 삭제는 계속하고 실패를 서버 기록에 남긴다(B3-15 3번).
- 우리 표는 `on delete cascade`로 함께 지워진다(2장).
- 신청자의 신청 취소, 심바의 거절도 같은 삭제를 쓴다. 거절은 관리자 함수 `removeUser`라 본인 확인이 없다.
- 심바 계정도 지울 수 있다(B3-15 6번). 그 뒤에는 승인 화면을 볼 계정이 없다(README 운영 안내).
- **구현 (B3-15)**
  - 본인 확인: `data/auth-core.ts`의 before 훅이 라이브러리보다 먼저 본다. 비밀번호가 있는 계정은 본문에 비밀번호가 있어야 하고(맞는지는 라이브러리), 비밀번호 없는 계정은 세션이 10분 안이어야 한다(`session.freshAge` 10분). 아니면 403 `REAUTHENTICATION_REQUIRED`. 라이브러리 기본(400 `SESSION_EXPIRED`, 비밀번호 계정도 10분 안이면 통과)보다 좁다.
  - 지우기: `beforeDelete`가 `data/account-deletion.ts`의 `deleteAccount`를 부른다. 토큰 취소 → 한 트랜잭션(지운 번호 기록 → 식단 → 레시피 → user). 식단 칸·평가 → 레시피, 레시피 재료 → 재료가 `restrict`라 user 한 줄만 지우면 cascade 순서에 걸린다(테스트로 확인). 그 뒤 라이브러리의 삭제는 지울 줄이 없어 쿠키만 지운다. 거절(`rejectApplicant`)·신청서 전 정리도 같은 함수다.
  - 지운 계정 번호: `deleted_accounts`(번호·시각만, `0026`). 복원(`db/backup/backup-data.ts`의 `restoreBackup`)은 이 표를 비우지 않고 백업의 줄을 더한 뒤, 끝나기 전에 그 번호의 계정을 다시 지운다. 90일 지난 줄은 매일 `wake-db`가 지운다. `db/production/restore.ts`는 고치지 않았다(같은 함수를 부름).
  - 토큰 취소: `data/social-token-revocation.ts`. Apple은 `APPLE_TEAM_ID`·`APPLE_KEY_ID`·`APPLE_PRIVATE_KEY`로 쓸 때마다 5분짜리 client_secret(ES256)을 만든다. 키가 없거나 취소할 토큰(refresh·access)이 account 줄에 없으면 건너뛰고 기록한다. **지금 앱은 ID 토큰만 보내 토큰이 저장되지 않으므로 실제로는 늘 건너뛴다** (B3-20: Apple은 앱이 로그인 직후 authorization code를 `POST /api/me/apple-authorization`으로 보내면 서버가 refresh token을 저장해 실제로 취소한다. Google 취소는 하지 않는다(리더십 결정). `docs/ops-setup-social-login.md` 6장) (10장 마지막 줄 확인됨: 네이티브 ID 토큰 로그인은 refresh token이 없다. 라이브러리는 본문 `idToken.accessToken`·`refreshToken`이 오면 저장한다).

## 7. 임시 비밀번호의 저장과 만료 (Q-T3-1 A, B3-19)

- 심바가 승인 화면에서 "비밀번호 재설정"을 누르면 서버가 한 트랜잭션으로 이렇게 한다.
  1. 무작위 임시 비밀번호(12자, 헷갈리는 글자 0/O·1/l 뺌)를 만든다.
  2. admin 플러그인 `setUserPassword`로 **해시만** 저장한다. 원문은 DB·서버 기록 어디에도 남지 않고 응답에 **한 번만** 실린다.
  3. `mustChangePassword = true`, `tempPasswordExpiresAt = 지금 + 24시간`으로 둔다.
  4. `revokeUserSessions`로 그 사람의 모든 세션을 끊고, 그 사람의 확장 토큰도 지운다.
- 만료: 이메일 로그인 before 훅이 `mustChangePassword`이고 `tempPasswordExpiresAt`이 지났으면 거절한다.
  - 거절 코드는 401 `temporary_password_expired`다. 맞는 임시 비밀번호여도 마찬가지다.
  - 경계는 "만든 시각 + 24시간 정각부터 못 씀"이다(B3-19 3번).
  - 심바가 다시 재설정하면 새 24시간이다.
- 임시 비밀번호로 로그인한 세션은 1.7의 2단계에 걸린다. 비밀번호 바꾸기(`/api/auth/change-password`, 지금 비밀번호 = 임시 비밀번호)와 내 상태만 되고, 나머지는 403 `password_change_required`다.
  - 바꾸면 after 훅이 두 칸을 지우고 다른 세션을 끊는다(`revokeOtherSessions`).
- Apple·Google로만 가입한 사람에게는 비밀번호가 없다. 재설정 주소는 400 `no_password_login`이고, 승인 화면은 단추를 숨긴다(B3-19 4번).
- **구현 (B3-19)**: admin 플러그인은 켜지 않았다(B3-12부터 역할은 `user.role`을 직접 읽음). 1.7.29 소스(`plugins/admin/routes.mjs`)의 `setUserPassword`는 비밀번호 수단이 없으면 새로 만들어 버리고 우리 트랜잭션 밖에서 돈다. 그래서 `data/admin.ts`의 `issueTemporaryPassword`가 라이브러리의 해시 함수(`auth.$context.password.hash`, 로그인과 같은 scrypt)로 해시만 만들고, 비밀번호 바꾸기·두 칸·세션 지우기를 Drizzle 한 트랜잭션으로 한다. 원문은 `domain/temporary-password.ts`가 만들고 응답에만 싣는다.
  - 만료 훅은 `data/auth-core.ts`의 이메일 로그인 before 훅이다. 비밀번호 확인 전에 거절하므로 틀린 비밀번호도 `TEMPORARY_PASSWORD_EXPIRED`다(그 이메일에 끝난 임시 비밀번호가 있다는 것이 드러나지만, 계정은 승인제라 남이 얻을 것이 작다).
  - 비밀번호 바꾸기 after 훅은 앱이 `revokeOtherSessions`를 빠뜨려도 지금 세션 말고는 끊는다.

## 7.1 동의 문구 버전을 올리는 순서 (운영 안내, designer 33.6 요청)

가입 동의 문구(`TERMS_VERSION`, 처리방침)와 AI 첫 사용 동의 문구(`aiConsent.version`, B3-13)는 **앱에 든 문구와 서버의 버전이 짝**이다. 서버가 버전만 올리고 앱 문구가 그대로면 옛 문구를 보고 새 버전에 동의한 기록이 생긴다.

designer 요청은 "앱 먼저, 서버 나중"이다. 다만 지금 서버는 **지금 버전 하나만** 받는다(`checkApplication`이 같은 글자인지 본다). 그래서 앱을 먼저 내면 새 앱이 보낸 새 버전이 `outdated_version`으로 거절되고, 서버를 먼저 올리면 옛 앱이 거절된다. 어느 한쪽만 먼저 내면 그 사이 신청이 막힌다. 그래서 세 단계로 한다.

1. **서버: 새 버전을 "받는 버전"에 더한다** (옛 버전도 계속 받음). 저장은 앱이 보낸 버전 그대로 한다. 앱 문구는 아직 옛것이라 옛 버전으로 동의가 기록된다(정확함).
2. **앱: 새 문구와 새 버전을 담아 낸다** (TestFlight·App Store). 새 앱으로 동의한 사람은 새 버전으로 기록된다.
3. **서버: 옛 앱이 다 사라진 뒤(심바가 판단) 옛 버전을 받는 목록에서 뺀다.** 옛 앱으로 신청하면 `outdated_version`이 오고, 앱은 업데이트 안내를 보인다.

- AI 동의는 "받는 목록 안의 버전에 동의했는가"를 본다(B3-13 2번). 3단계에서 옛 버전을 목록에서 빼면 옛 버전 동의자는 다음 AI 사용 전에 다시 동의한다. 이것은 의도한 동작이다(팀 기본값, B3-14 2번).
- **구현 (B3-13)**: 두 동의 모두 "받는 버전 목록 + 보낸 버전 저장"이다.
  - 가입 동의: `domain/account.ts`의 `TERMS_VERSIONS`(받는 목록)와 `TERMS_VERSION`(가장 새 버전). `checkApplication`이 목록 안인지 보고, 이메일 신청 훅·`POST /api/me/application`이 보낸 버전을 그대로 저장한다.
  - AI 동의: `domain/ai-consent.ts`의 `AI_CONSENT_VERSIONS`(받는 목록·유효한 동의)와 `AI_CONSENT_VERSION`(`/api/me`가 알려 주는 지금 문구 버전). 1단계에서는 목록에 새 버전을 더하고 `AI_CONSENT_VERSION`은 옛 버전에 둔다. 2단계(새 앱이 나감) 뒤 `AI_CONSENT_VERSION`을 새 버전으로, 3단계에서 목록에서 옛 버전을 뺀다. 옛 버전 동의자는 3단계부터 다시 동의한다.
  - **`/api/me`의 `aiConsent.version`이 새 버전으로 바뀌는 때: 2단계가 끝난 뒤(새 앱이 나간 뒤) 서버 배포 한 번**이다. 1단계와 2단계 동안에는 옛 버전이 온다. 그래서 2단계 직후 잠깐은 새 앱(새 버전)이 서버보다 앞선다. 앱의 "버전이 다르면 업데이트 경고창" 규칙은 **앱 버전이 서버 버전보다 옛것일 때만** 경고창이고, 앱이 더 새것이면 그대로 동의 시트를 띄워 자기 버전을 보낸다(서버는 1단계부터 받는다). 버전 값은 날짜 글자(`YYYY-MM-DD`)라 글자 비교로 앞뒤를 정한다.
  - 앱은 동의할 때 `/api/me`의 값이 아니라 **자기가 보여 준 문구의 버전**을 보낸다. 1단계 동안 옛 앱이 `/api/me`를 따라 새 버전을 보내는 일을 막기 위해서다(design-v3 03 52행과 다름, fe·designer에 알림).

## 8. 거절 사유 코드와 옛 코드

새 코드·HTTP 상태·새 주소는 `docs/api-v3.md`에 있다. 옛 코드는 이렇게 한다.
- `ai_locked`(403): **B3-13에서 없앤다.** AI 잠금 대신 `ai_disabled`·`ai_consent_required`를 쓴다.
- 잠금 풀기 주소(`/api/ai-lock/unlock`, `/api/ai-lock/status`): B3-13에서 지웠다(표는 `0025_drop_ai_unlock_failures`). 옛 빌드가 부르면 없는 주소의 404 JSON이다(서버 오류가 아님, B3-13 5번). 옛 빌드는 이미 B 뒤에 401이다.
- `too_many_attempts`(429): **남긴다.** 이제 로그인·신청·연결 코드의 요청 한도(B3-16)에 같은 이름을 쓴다. 앱의 기존 문구를 그대로 쓸 수 있다.

## 9. 인수 조건 대조

| B3-00 | 위치 |
|---|---|
| 1 선택·이유·버린 대안 (라이브러리, 신청·승인 상태, 관리자, 앱 세션 보관, 확장 로그인, 막는 곳) | 1.1, 1.2, 1.3, 1.4, 1.6, 1.7 |
| 2 표마다 누구의 것 (목록 12개 + 새 표) | 2장 |
| 3 A·B·C 순서, 옛 빌드, 심바가 가입하는 빌드·시점, 가입 뒤 B 전까지의 화면 | 4장 |
| 4 세션 없이 부를 수 있는 API, 예약 작업 비밀 값 | 5장 |
| 5 새 주소와 거절 코드의 이름·HTTP 상태, `ai_locked`·`too_many_attempts` | `docs/api-v3.md`, 8장 |
| 6 로그인 유지 90일, 같은 이메일 겹침, Apple 숨김 이메일 | 1.5, 3장 |
| 7 계정 삭제 본인 확인 (메일 없음) | 6장 |
| 8 심바 컨펌과 decisions 행 | 컨펌 뒤 리더십이 적는다 |

## 10. 미확인 (구현 첫 티켓에서 확인)

- ~~admin 플러그인의 impersonate를 끌 수 있는지~~ → **확인됨 (1.7.29 소스)**: 역할 권한(`ac`, `roles`)으로 admin 역할에서 `impersonate`를 뺀다. 우리 admin 역할은 `user: [list, get, set-password, delete]`, `session: [list, revoke]`만 갖는다.
- Better Auth Expo 플러그인이 Expo SDK 58에서 그대로 되는지. 문서는 SDK 55 기준이다. **선언 확인**(npm, 2026-12-01): `@better-auth/expo@1.7.29`의 peer는 `expo-secure-store >=12.5`, `expo-linking >=7`, `expo-constants >=17`, `expo-network >=8.0.7`, `expo-web-browser >=14`라 SDK 58 모듈(58.x)과 맞는다. 실제 빌드·실행은 F3-01에서 확인한다 (1.4).
- ~~확인 안 된 이메일을 주는 소셜 로그인의 오류 모양, 비밀번호를 비운 계정의 이메일 로그인 결과~~ → **확인됨 (B3-05 테스트)**: 401 `OAUTH_LINK_ERROR`, 비밀번호를 비운 계정은 401 `INVALID_EMAIL_OR_PASSWORD`(틀린 비밀번호와 같음).
- ~~이메일 가입 요청에 신청서 칸을 실을 때 훅에서 본문을 읽는 방법~~ → **확인됨 (B3-03)**: before 훅이 `ctx.body`를 읽어 검사한다. 본문 칸 이름이 서버 전용 사용자 칸과 같으면 라이브러리가 `FIELD_NOT_ALLOWED`로 거절하므로 저장 칸 이름을 달리 둔다.
- **B3-04 구현에서 더함**: Apple ID 토큰에 이메일이 없으면(두 번째 로그인) 라이브러리는 로그인을 거절한다(`USER_EMAIL_NOT_FOUND`). 그래서 Apple의 `getUserInfo`를 바꿔, 이미 이어진 Apple 계정(sub)이면 그 사용자의 이메일을 쓴다(`data/auth.ts`의 `appleUserInfo`). 처음 보는 sub에 이메일도 없으면 그대로 거절이다. 실제 Apple이 두 번째 로그인 토큰에 이메일을 넣는지는 SB3-01 1번 뒤 실기기로 확인한다.
- `setUserPassword`·`revokeUserSessions`·`removeUser`를 우리 승인 API(서버)에서 부를 때 관리자 세션 머리글을 그대로 넘기면 되는지. 문서 예시는 모두 `headers`를 넘긴다 (1.3, 7장).
- ~~Apple 토큰 취소에 필요한 값(refresh token)을 Better Auth가 `account` 표에 저장하는지~~ → **확인됨 (B3-15, 1.7.29 `api/routes/sign-in.mjs`)**: ID 토큰 로그인은 본문의 `idToken.accessToken`·`idToken.refreshToken`만 저장한다. 앱이 ID 토큰만 보내므로 지금은 없다. Apple은 authorization code를 서버가 교환해야 refresh token을 얻는다(남은 일, B3-15 보고).

## 11. 출처 (모두 2026-12-01 확인)

- https://registry.npmjs.org/better-auth/latest (1.7.29), https://github.com/better-auth/better-auth/releases (v1.7.29 Latest, v1.8.0-beta.12 Pre-release)
- https://www.better-auth.com/docs/plugins/admin , /docs/concepts/session-management , /docs/concepts/users-accounts (account linking, deleteUser, changePassword) , /docs/concepts/database (additionalFields) , /docs/concepts/hooks , /docs/concepts/rate-limit , /docs/plugins/bearer , /docs/guides/browser-extension-guide , /docs/integrations/expo , /docs/authentication/apple , /docs/authentication/email-password
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
- 앞선 조사: `docs/v3-research-auth-public.md` (R-5), `docs/v3-auth-research.md`
