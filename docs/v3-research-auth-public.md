# v3 조사: 공개용 계정 (be, 2026-12-01)

v3를 **공개**(가입 공개, App Store, 확장 외부 배포)하기로 했고, 계정 묶음(다)을 가장 먼저 한다(decisions.md 2026-12-01 "v3 범위·순서"). 이 문서는 `docs/v3-auth-research.md`(2026-11-29, "가입 끔 + 관리자가 계정 생성" 전제)를 **공개 가입** 기준으로 다시 본 것이다. 구현은 하지 않았고, 실제 가입·결제·호출도 하지 않았다. 아래 출처의 확인 날짜는 모두 2026-12-01이다.

## 0. 결론 (be 추천, 결정은 심바)

| 항목 | 추천 | 한 줄 이유 |
|---|---|---|
| 라이브러리 | **Better Auth** 유지 | 사용자·세션 표를 우리 Postgres(Drizzle)에 두고, 이메일 인증·재설정·계정 삭제·요청 한도·캡차·Apple·카카오가 모두 내장이다. 지금의 "Supabase 키를 앱에 내보내지 않음, Data API 끔" 결정을 바꾸지 않는다 |
| 가입·로그인 | **이메일+비밀번호(이메일 인증 필수) + Apple로 로그인**. 카카오는 다음 단계 | Apple 로그인은 아이폰에서 가장 쉽다. 카카오·Google을 더하는 순간 App Store 4.8이 Apple 로그인(또는 같은 조건의 로그인)을 요구하므로 처음부터 넣어 둔다 |
| 메일 | **Resend + 우리 도메인** | 무료 월 3,000통(하루 100통). 도메인을 사야 남에게 보낼 수 있다 |
| 사용자별 데이터 | **모든 표에 `user_id`**, 가입 때 시드 레시피·재료를 그 사용자 것으로 복사 | 레시피·재료에 사용자의 검색어·상시 재고·쿠팡 상품이 섞여 있어 공용으로 두기 어렵다. 공유(V3-5)는 "복사해 가기"로 나중에 |
| 막는 곳 | **서버 코드**(모든 data/ 함수가 `UserId`를 받음) + RLS는 켠 채 정책 없음(Data API 차단용) | 앱은 Supabase에 소유자 계정으로만 접속하므로 RLS가 우리 질의를 막지 못한다 |
| AI 잠금 | **AI_LOCK_CODE 없앰 → 로그인 + 사용자별 AI 한도** | 공개 앱에서 공용 코드는 나눠 줄 수 없다 |
| 운영 요금제 | 공개 시작부터 **Supabase Pro($25/월) + Vercel Pro($20/월)** | 무료 Supabase는 1주 쓰지 않으면 멈추고 자동 백업이 없다. Vercel 이용 약관이 Hobby를 "개인적 또는 비상업적 사용"으로 묶는다(4.1) |
| 가장 큰 비용 | **AI** | 사용자 1,000명이 v2처럼 쓰면 월 수천 달러. 사용자별 한도가 공개 전 필수다 |

## 1. 가입·로그인 방식

### 1.1 App Store 심사 지침 (https://developer.apple.com/app-store/review/guidelines/ , 페이지 "Last Updated: October 16, 2026"은 요약에서 읽음)

- **4.8 Login Services**: 앱의 주 계정을 만들거나 로그인하는 데 서드파티·소셜 로그인(Google, Facebook 등)을 쓰면, **다음 조건을 갖춘 다른 로그인도 함께** 내놓아야 한다.
  - 이름과 이메일만 모은다.
  - 이메일을 숨길 수 있다.
  - 동의 없이 광고용으로 앱 사용을 수집하지 않는다.
- 사실상 "Apple로 로그인"이 이 조건을 맞춘다. **예외**는 "자기 회사의 계정 체계만 쓰는 앱"이다. 그래서 이메일+비밀번호만 쓰면 Apple 로그인이 필요 없다. 카카오는 지침 예시 목록에 없지만 "서드파티·소셜 로그인"에 든다고 본다(미확인: 심사에서 다르게 볼 수 있음).
- **5.1.1(v) 계정 삭제**: 계정을 만들 수 있는 앱은 **앱 안에서 계정 삭제를 시작**할 수 있어야 한다. https://developer.apple.com/support/offering-account-deletion-in-your-app/ 의 내용:
  - 계정 기록과 개인 데이터 전체를 지우는 선택지를 준다. 비활성화만으로는 부족하다.
  - 웹에서 마무리해야 하면 그 페이지로 바로 가는 링크를 둔다.
  - 즉시 지우지 않아도 되지만, 걸리는 시간과 완료를 알린다.
  - 전화·메일·상담으로 돌리면 안 된다.
  - **Apple로 로그인을 쓰면 REST API로 사용자 토큰을 취소**해야 한다.
  - 한국에 있는 개발자는 새 Services ID를 등록할 때 서버 간 알림 주소를 둬야 한다.
  - 일부러 어렵게 만들면 심사에서 떨어진다.
- 주의: 지침 본문 4.8·5.1.1(v)의 문장은 도구가 긴 페이지를 요약한 데서 읽었다. 구현 전에 원문을 한 번 더 확인한다.

### 1.2 방식 비교

| 방식 | 사용자 경험 | 필요한 것 | App Store | 비고 |
|---|---|---|---|---|
| 이메일 + 비밀번호 | 가입 폼, 메일 인증 | 메일 발송(인증·재설정) + 도메인 | 단독이면 4.8 예외 | 봇 가입·비밀번호 재사용 위험 → 캡차·요청 한도 |
| Apple로 로그인 | 아이폰에서 한 번 누르면 끝, 이메일 숨김 가능 | Apple Developer 계정(SB-01에서 이미 가입), Services ID, 키(.p8), 돌아올 HTTPS 주소 | 4.8 조건을 맞춤 | 이메일은 **첫 로그인 때만** 온다(Better Auth 문서). 계정 삭제 때 토큰 취소 필요. 안드로이드는 웹 흐름 |
| 카카오 | 한국 사용자에게 익숙 | 카카오 개발자 앱, 이메일 동의는 **비즈 앱**만 | 넣으면 Apple 로그인 필요 | 이메일 없이 가입하는 경우를 처리해야 한다 |
| Google | 익숙 | Google Cloud OAuth 클라이언트 | 넣으면 Apple 로그인 필요 | 한국 1인 식단 앱에서는 카카오보다 덜 쓰일 것으로 봄(미확인) |

- 추천 순서: **1차는 이메일+비밀번호 + Apple**, 2차는 카카오. Apple을 1차에 넣는 이유는 아이폰 사용자가 대부분이고, 2차에 카카오를 더할 때 4.8을 다시 손보지 않아도 되기 때문이다.
- 패스키는 나중에 추가 수단으로 둔다. 연결 도메인 설정이 필요하다.

### 1.3 메일 발송 (이메일 인증·비밀번호 재설정·삭제 확인)

| 서비스 | 무료 | 유료 | 비고 (https://resend.com/pricing 등, 2026-12-01) |
|---|---|---|---|
| **Resend (추천)** | 월 3,000통, **하루 100통**, 도메인 3개 | Pro $20/월 5만 통, 넘으면 1,000통당 $0.90, 하루 한도 없음 | 도메인 인증 없이는 내 주소로만 보낼 수 있다(지난 조사). **도메인 구매 필요** |
| Supabase 기본 메일 | 시간당 2통, 팀원 주소로만 | — | 문서가 운영용이 아니라고 함. 자체 SMTP를 붙이면 기본 시간당 30통 (https://supabase.com/docs/guides/auth/auth-smtp) |

- 공개 첫날 가입이 몰리면 하루 100통에 걸린다. 그때 Pro로 올린다.
- 도메인: 메일 보내는 사람 주소와 SPF·DKIM 설정에 우리 도메인이 필요하다. `jipbap.vercel.app`은 DNS를 우리가 못 만진다. 도메인 값은 연 1~3만 원대로 보지만 **미확인**이다.

### 1.4 라이브러리 후보와 지금 스택에 붙는 모양

| | Better Auth (추천) | Supabase Auth | Clerk |
|---|---|---|---|
| 데이터 | 우리 Postgres에 `user`·`session`·`account`·`verification` 표 (Drizzle) | Supabase `auth` 스키마 | Clerk 서버 |
| Next.js 16 / Vercel | `/api/auth/[...all]` 하나. 서버 함수는 세션 확인 함수 하나로 | 서버에서 쓰려면 Supabase 주소·키, 앱에서 쓰려면 공개 키를 내보냄 → **stack.md의 "키를 내보내지 않음·Data API 끔" 결정을 뒤집음** | `clerkMiddleware`, 공개 키 |
| Expo 앱 | `@better-auth/expo`, 세션을 SecureStore에. 네이티브 idToken 로그인은 문서상 **Google·Apple·Facebook만**(카카오 페이지는 idToken 길을 따로 적어 두어 서로 다름, 미확인) | Apple은 `expo-apple-authentication` → `signInWithIdToken`, 카카오도 idToken 길 있음 | 공식 SDK |
| Chrome 확장 | 공식 가이드: `host_permissions` + 서버 `trustedOrigins`에 확장 ID | 공개 키로 직접 | `syncHost` |
| 이메일 인증·재설정 | 내장. 메일 보내는 함수만 우리가 씀(Resend) | 내장, 자체 SMTP 필요 | 내장, 메일도 Clerk가 보냄 |
| 계정 삭제 | `deleteUser`(기본 꺼짐), `beforeDelete`·`afterDelete` 훅 | API 있음 | 있음 |
| 요청 한도·캡차 | 내장 요청 한도(운영 기본 10초 100회, 이메일 로그인 10초 3회). 저장소를 **database로** 둬야 서버리스에서 맞다. 캡차 플러그인(Turnstile, hCaptcha, reCAPTCHA, Vercel BotID) | IP당 5분 30회 등 내장 | 내장 |
| 비용 | 0원 | Supabase 요금제 안(무료 MAU 5만) | 무료 월 5만 MRU, Pro $25/월부터, 넘으면 사용자당 $0.02 |
| 버전 | **미확인** (npm 403, 변경 기록 404. 지난 조사 1.7.29) | — | — |

- Better Auth를 유지하는 이유: 데이터가 우리 DB에 남아 사용자별 마이그레이션·계정 삭제·백업이 한 곳에서 끝난다. 앱과 확장에 Supabase 키를 내보내지 않는다. 비용이 0원이다.
- Supabase Auth는 지난 조사의 "미확인"(Expo·카카오)이 이번에 풀렸다(둘 다 지원). 그래도 스택 결정을 뒤집는 대가가 크다.

## 2. 사용자별 데이터

### 2.1 표마다 할 일

| 표 | 지금 | 바꾸는 것 |
|---|---|---|
| `settings` | `id = 1` 한 줄 고정 | `user_id`를 기본 키로. 가입 때 기본값 한 줄 |
| `recipes` | 고유 제약 없음 | `user_id` not null. 가입 때 시드 19개 복사 |
| `ingredients` | `ingredients_name_unique (name)`. 영양 값(공용 사실)과 상시 재고·쿠팡 검색어(사용자 취향)가 한 줄에 섞임 | `user_id` 추가, 고유 `(user_id, name)`. 가입 때 시드 23개 복사(영양 값 포함) |
| `recipe_ingredients` | 레시피·재료 연결 | 직접 두지 않음. 같은 사용자의 레시피·재료인지 data/ 함수가 검사 |
| `weekly_plans` | `weekly_plans_week_start_unique (week_start)` | `user_id`, 고유 `(user_id, week_start)` |
| `plan_items`, `shopping_checks`, `meal_ratings` | 식단(`plan_id`)에 매달림 | 식단을 거쳐 정해짐(직접 두지 않음). 질의는 식단의 `user_id`로 거름 |
| `remembered_meals` | 날짜·끼니 기본 키 | `user_id`를 기본 키에 더함 |
| `ingredient_coupang_products` | 재료 기본 키 | 재료를 거쳐 정해짐 |
| `recipe_idempotency_keys` | 키 기본 키 | `user_id` 추가(다른 사용자 키와 섞이지 않게) |
| `ai_unlock_failures` | AI 잠금 실패 기록 | **지움** (AI 잠금을 없애므로) |
| 새 표 | — | Better Auth 4개, `ai_usage`(사용자·날짜별 호출 수와 토큰), 요청 한도 표(Better Auth database 저장) |

- 모든 `user_id`는 `user.id`를 `on delete cascade`로 가리킨다. 계정 삭제 한 번에 그 사용자의 줄이 모두 지워진다.
- **레시피 풀은 사용자별**(추천).
  - 공용 시드를 두고 사용자가 고친 것만 따로 두는 방식도 있다. 하지만 지금 재료 한 줄에 사용자 취향(상시 재고, 쿠팡 검색어·상품)이 섞여 있어 "공용 + 덮어쓰기" 표를 새로 짜야 한다. 식단·장보기 질의도 모두 두 겹이 된다.
  - 시드 19개와 재료 23개를 사용자마다 복사해도 몇십 줄이라 크기 문제가 없다.
  - 시드 영양 값을 바로잡을 때(B2-28처럼)는 "아직 사용자가 고치지 않은 시드 줄"만 마이그레이션이 고친다.
- **V3-5 레시피 풀 공유**와의 관계: 사용자별 풀 위에 "남의 레시피를 내 풀로 복사해 오기"로 붙이면 데이터 모델이 바뀌지 않는다. 공유 링크·공개 목록은 V3-5에서 정한다.

### 2.2 RLS로 막을지, 서버 코드로 막을지

- 앱의 DB 접속은 서버(Vercel 함수)가 **소유자 계정**으로 한다(db/README "RLS"). Postgres의 RLS는 테이블 소유자에게 기본으로 적용되지 않는다. 그래서 RLS만으로는 우리 서버의 실수를 막지 못한다.
  - 소유자에게도 걸려면 `FORCE ROW LEVEL SECURITY`와, 요청마다 `set local`로 사용자를 심는 설정이 필요하다.
  - 트랜잭션 모드 풀러에서 이 설정은 트랜잭션마다 해야 하고, 모든 질의를 트랜잭션으로 감싸야 한다.
- **추천: 서버 코드로 막는다.**
  - 지난 조사의 구조 그대로다: 입구(Route Handler)만 세션에서 `UserId` 브랜드 타입을 만들고, 모든 data/ 함수가 `userId`를 인자로 받아 모든 질의에 조건을 건다.
  - PGlite 테스트에서 사용자 두 명의 데이터가 섞이지 않는지 표마다 검사한다.
  - RLS는 지금처럼 **켜고 정책 없이** 둔다. Supabase Data API로는 아무도 못 읽게 하는 방어선이다.
- 나중에 RLS까지 겹으로 두고 싶으면 위 `set local` 방식을 시험한다(v3 범위 밖 추천).

### 2.3 심바의 기존 데이터를 첫 사용자로

1. 공개 전, 운영 DB 백업(지금 자동화의 age 백업)을 먼저 만든다.
2. 마이그레이션 A: Better Auth 표를 만들고, 기존 표에 `user_id`를 **비워 둘 수 있게** 더한다(배포 중인 옛 코드가 그대로 돈다).
3. 심바가 새 앱에서 가입한다. Apple이나 이메일 중 쓸 것으로 하고, 이 계정이 첫 사용자가 된다.
4. 마이그레이션 B(데이터): `user_id`가 빈 모든 줄을 그 사용자로 채운다.
   - 사용자를 어떻게 고를지: 자동 운영에 맞게 "user 표에 정확히 한 명일 때만 채우고, 아니면 실패"로 한다. 사람이 id를 적지 않는다.
   - `settings`의 `id = 1` 줄도 그 사용자 줄로 옮긴다.
5. 마이그레이션 C: `not null`로 바꾸고 고유 제약을 `(user_id, …)`로 바꾼다. AI 잠금 표를 지운다.
6. 순서 주의: B는 심바 가입 뒤라야 한다. 자동 운영(CI 통과 → 백업 → 마이그레이션 → 배포)과 맞추려면 A와 B·C를 서로 다른 배포로 나눈다. 심바의 가입 확인을 사이에 두는 것은 리더십 확인 사항이다.

### 2.4 지금의 문 세 개를 어떻게 바꾸나

| 지금 | 바꾸는 것 |
|---|---|
| **AI_LOCK_CODE**: 공용 코드로 만든 unlockKey, 만료 없음, 기기에 저장 | 없앤다. AI 주소는 로그인한 사용자만 쓰고, 사용자별 한도(3.3)를 본다. 앱의 잠금 화면·설정의 코드 입력은 로그인으로 바뀐다(fe·designer) |
| **앱용 API**: 로그인 없음, 주소를 알면 누구나 | 모든 주소가 세션을 요구한다(오늘·보여줄 주처럼 데이터가 없는 것만 예외 검토). 앱은 Better Auth 세션 쿠키를 SecureStore에 두고 요청에 싣는다 |
| **쿠팡 확장**: 잠금 없음(Q-EXT6), 쿠팡 상품 주소만 받음 | 로그인 필요. Better Auth 확장 가이드(웹 로그인 쿠키를 `host_permissions`로 씀)를 먼저 시험한다. MV3 서비스 워커에서 쿠키가 실리는지는 **미확인**(지난 조사에서도 미확인)이다. 안 되면 확장 전용 토큰(앱에서 발급, 기간 짧게)으로 간다. 외부 배포(Chrome 웹 스토어)는 심사·개인정보 처리방침이 필요하다 |
| **예약 작업**(일요일 초안, DB 깨우기): Vercel Cron, 비밀 머리글 | 일요일 초안이 **사용자마다** 돈다. 한 함수에서 모두 돌리면 시간 한도에 걸리므로 사용자별로 나눠 큐처럼 돌리는 설계가 필요하다(사용자 수가 늘면). AI 판정 비용도 사용자 수만큼 는다 |

## 3. 공개 운영에 필요한 서버 기능

### 3.1 계정 삭제 (App Store 필수)

- Better Auth `deleteUser`(기본 꺼짐)를 켠다. 본인 확인은 비밀번호, 최근 로그인(기본 1일), 메일 링크 중 하나다.
- `beforeDelete` 훅에서 할 일:
  - Apple 토큰 취소(Apple REST API)
  - 우리 표 정리: `on delete cascade`라 user 줄만 지우면 함께 지워진다. 훅에서는 확인과 기록만 한다.
- 앱: 설정에 "계정 삭제"를 두고, 걸리는 시간과 완료를 알린다(즉시 지움).
- 백업: 암호화 백업은 90일 남는다(운영 자동화 설계). 지운 계정의 데이터가 백업에는 90일 남는다는 것을 개인정보 처리방침에 적는다. 이 방식이 법적으로 괜찮은지는 **미확인**이라 법률 확인이 필요하다.

### 3.2 가입 남용과 요청 한도

- **이메일 인증 필수**(`requireEmailVerification`). 인증 전에는 로그인이 안 된다. 이미 가입한 주소로 다시 가입해도 성공처럼 보여 주소 존재를 숨긴다(Better Auth 기본 동작).
- **캡차**: 가입·이메일 로그인·재설정에 Cloudflare Turnstile(무료) 또는 Vercel BotID.
- **요청 한도**: Better Auth 내장을 `storage: "database"`로 둔다. 메모리 저장은 서버리스에서 맞지 않는다고 문서가 말한다. IP는 Vercel의 `X-Forwarded-For`를 쓴다.
  - 앱용 API 전체의 한도는 지금처럼 Vercel 방화벽 규칙(8.2)에 사용자 기준 한도를 더한다. Upstash 같은 새 서비스는 쓰지 않고 DB 표로 센다.

### 3.3 사용자별 AI 사용 한도

- `ai_usage` 표에 사용자·날짜별로 호출 수·입력/출력 토큰·추정 비용을 남긴다. 지금도 호출마다 `usage`를 로그에 남기므로 그것을 저장하면 된다.
- 한도의 예(심바가 정함): 하루 문장 20개, 월 추정 $1까지 같은 식이다. 넘으면 `ai_quota_exceeded`로 거절하고 앱이 남은 양을 보여 준다.
- 기준은 토큰 비용 합(달러)이 정확하다. 사용자에게 보여 주기는 "문장 수"가 쉽다. 둘 다 저장하고 한도는 비용으로 거는 것을 추천한다.
- 일요일 판정(예약 작업)도 한도에 넣을지 정한다. 추천은 한도 밖 + 사용자당 주 1회다.

## 4. 비용 어림 (월, 2026-12-01 가격)

### 4.1 서비스 요금제 한계

| 서비스 | 무료 한계 | 다음 요금제 | 출처 |
|---|---|---|---|
| Supabase | DB 500 MB, MAU 5만, egress 5 GB, **1주 쓰지 않으면 멈춤, 자동 백업 없음** | Pro $25/월: 디스크 8 GB, MAU 10만, egress 250 GB, 매일 백업 7일, 멈추지 않음 | https://supabase.com/pricing |
| Vercel | Hobby: 함수 호출 월 100만, Active CPU 월 4시간, 전송 100 GB, 넘으면 살 수 없음 | Pro $20/월(좌석), 사용량 포함 크레딧 $20, 호출 100만 넘으면 100만당 $0.60 | https://vercel.com/pricing |
| Resend | 월 3,000통, 하루 100통 | Pro $20/월 5만 통 | https://resend.com/pricing |
| Apple Developer Program | SB-01에서 **이미 가입**(TestFlight에 쓰는 중) | 연회비는 이미 내는 중이라 공개로 새로 드는 비용이 아니다 | — |
| Chrome 웹 스토어 등록 | — | 한 번 $5 (**미확인**) | — |
| 도메인 | — | 연 1~3만 원대 (**미확인**) | — |

- **Vercel Hobby는 공개 서비스에 쓰지 않는다.** Vercel 이용 약관(https://vercel.com/legal/terms , "Last Updated October 19, 2026") 4장 "Hobby Plan"은 이렇게 쓴다: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." 같은 장에서 Vercel은 Hobby 프로젝트를 "with or without notice" 내릴 수 있다고 한다.
  - 약관은 "commercial"을 따로 정의하지 않는다. 그래서 무료 공개 앱이 "비상업적"인지는 해석에 달렸다.
  - 남이 가입해 쓰는 공개 서비스는 "personal" 사용이 아니다. 나중에 유료화·광고 가능성도 있다. 그리고 내려지면 서비스 전체가 멈춘다. 그래서 be는 **공개 시점에 Pro($20/월)로 올리는 것을 추천**한다.
  - 요금·Hobby·공정 사용 안내 페이지(https://vercel.com/docs/plans/hobby , https://vercel.com/docs/limits/fair-use-guidelines)에는 이 문장이 없고 약관에만 있다.
  - 이 결론은 be의 약관 읽기다. 법률 판단이 필요하면 po의 정책 조사(Q-V3-P10)와 함께 전문가에게 확인한다.
- DB 크기 어림: 한 사용자가 1년 쓰면 식단 칸 약 1,100줄, 평가·체크·기억이 몇백 줄, 레시피·재료 복사 몇십 줄이다. 줄당 수백 바이트로 보면 1 MB 안쪽이다(어림). 1,000명이어도 1 GB 안쪽이라 Pro 8 GB로 충분하다.

### 4.2 사용자 수별 어림

가정:
- **AI를 쓰는 사용자 비율 50%**
- AI를 쓰는 사용자 한 명은 v2 수준(월 약 $2.6, api-v2 13.8) + 대화형 "보통"(월 $5.11, `docs/v3-research-be.md` 1.4, 캐시 있음) = 월 약 **$7.7**
- 앱 요청은 하루 사용자당 50번

| 사용자 | 앱 요청 (월) | Vercel | Supabase | 메일 | AI (한도 없음) | AI (한도 월 $1/명) | 합계 (한도 있음) |
|---|---|---|---|---|---|---|---|
| 10 | 약 1.5만 | **Pro $20** (약관) | **Pro $25** (멈춤·백업 때문) | 무료 | 약 $39 | $5 | 약 **$50** |
| 100 | 약 15만 | Pro $20 (포함 크레딧 안) | Pro $25 | 무료 | 약 $385 | $50 | 약 **$95** |
| 1,000 | 약 150만 | Pro $20 (+ 호출이 100만 넘는 만큼 100만당 $0.60) | Pro $25 | 가입 몰리면 Pro $20 | 약 $3,850 | $500 | 약 **$545~565** |

- 연간 고정비(도메인)는 따로다. Apple Developer는 SB-01부터 이미 내고 있다.
- **AI가 비용의 대부분**이다. 한도 없이 1,000명이 심바처럼 쓰면 월 수천 달러가 나온다. 공개 전에 사용자별 한도(3.3)를 반드시 두고, 무료 한도의 크기와 유료화 여부를 정해야 한다(유료화는 v3 범위 밖, 심바 결정).
- AI 비율·사용량 가정이 가장 크게 흔들린다. 공개 뒤 `ai_usage`로 실제 값을 보고 한도를 고친다.

## 5. 크기와 순서 (묶음 다)

### 5.1 티켓 어림 (반나절 크기 기준, 총 약 30개)

| 담당 | 수 | 내용 |
|---|---|---|
| be | 약 14 | Better Auth 설치·표(1), 이메일 가입·인증·재설정 + Resend(2), Apple 로그인(1~2), 세션 확인 입구와 `UserId`(1), 표별 `user_id` 마이그레이션 A·B·C와 심바 데이터 옮기기(3), data/ 함수 전부에 `userId`와 두 사용자 섞임 테스트(2~3), AI 잠금 → 로그인 + AI 한도(1~2), 계정 삭제(1), 요청 한도·캡차(1), 예약 작업 사용자별(1) |
| fe | 약 9 | 로그인·가입·인증 대기·재설정 화면, Apple 로그인(네이티브), 세션 보관·로그아웃, 잠금 화면 걷어내기, 계정 삭제, AI 한도 표시, 확장 로그인, Maestro 흐름 |
| designer | 약 4 | 가입·로그인·재설정·삭제·한도 화면, 첫 실행 흐름(V3-4 온보딩과 맞춤) |
| po | 약 2 | 티켓·인수 조건, 개인정보 처리방침·이용 약관 초안 범위 |
| 심바 | — | Apple 로그인 키·Services ID(Developer 계정은 SB-01에서 이미 있음), 카카오(2차), 도메인·Resend 가입, Supabase Pro 결제, 첫 계정 가입 |

### 5.2 순서

1. Better Auth + 이메일 가입(개발 DB) → 2. `user_id` 마이그레이션 A + data/ 함수 `userId` → 3. 앱 로그인 화면 → 4. 심바 데이터 옮기기(B·C) → 5. Apple 로그인, 계정 삭제, AI 한도, 요청 한도·캡차 → 6. 확장 로그인 → 7. 공개(App Store 심사, 확장 외부 배포).

### 5.3 위험

- **모든 data/ 함수와 테스트가 바뀐다.** 가장 큰 작업이다. 함수 하나라도 `user_id` 조건을 빠뜨리면 남의 데이터가 보인다. 두 사용자 섞임 테스트를 표·주소마다 둔다.
- **운영 마이그레이션이 데이터를 옮긴다.** 백업이 자동이어도 A·B·C를 나눠 배포하고, B는 심바 가입 뒤에 한다.
- **확장 로그인**(MV3 쿠키)이 미확인이다. 안 되면 토큰 방식으로 바꾸는 작업이 는다.
- **App Store 심사**: 계정 삭제, 4.8, 개인정보 처리방침, 건강 관련 문구가 걸릴 수 있다. 심사 반려는 일정을 늘린다.
- **AI 비용**: 한도 없이 열면 하루 만에 큰 비용이 날 수 있다. 한도는 공개 전 필수다.
- **법·개인정보**: 공개 서비스는 개인정보 처리방침·이용 약관이 필요하다. 몸 정보(N1)가 들어오면 민감 정보 동의가 더 필요할 수 있다. 팀 밖 확인(법률)이 필요하다(**미확인**).
- **Supabase 무료 멈춤**: 공개 뒤 1주 쓰는 사람이 없으면 멈춘다. Pro로 올리는 결정이 공개 전에 필요하다.

## 6. 미확인

- Better Auth 최신 버전(npm 403, 변경 기록 404)
- Better Auth Expo에서 카카오 네이티브 idToken 로그인: Expo 페이지는 Google·Apple·Facebook만, 카카오 페이지는 idToken 길이 있다고 해 서로 다르다
- MV3 확장 서비스 워커에서 로그인 쿠키가 실리는지
- 4.8에서 카카오가 "서드파티 로그인"으로 취급되는지(지침 예시에 없음). 4.8·5.1.1(v) 원문(이번에는 요약으로 읽음)
- Chrome 웹 스토어 등록비·도메인 가격, 무료 공개 앱이 Vercel 약관의 "non-commercial"에 드는지(약관에 정의 없음)
- 지운 계정의 데이터가 백업에 90일 남는 것의 법적 문제

## 7. 출처 (모두 2026-12-01 확인)

- https://developer.apple.com/app-store/review/guidelines/ (4.8, 5.1.1(v); 요약으로 읽음)
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
- https://www.better-auth.com/docs/authentication/email-password , /docs/authentication/apple , /docs/authentication/kakao , /docs/plugins/generic-oauth , /docs/concepts/rate-limit , /docs/concepts/users-accounts , /docs/integrations/expo , /docs/plugins/captcha
- https://supabase.com/pricing , https://supabase.com/docs/guides/auth/auth-smtp , https://supabase.com/docs/guides/auth/social-login/auth-apple , https://supabase.com/docs/guides/auth/social-login/auth-kakao , https://supabase.com/docs/guides/auth/rate-limits
- https://vercel.com/pricing , https://vercel.com/docs/plans/hobby , https://vercel.com/docs/limits/fair-use-guidelines , https://vercel.com/legal/terms (4장 Hobby Plan)
- https://resend.com/pricing , https://clerk.com/pricing
- 지난 조사: `docs/v3-auth-research.md` (2026-11-29)

## 8. 초대제로 바뀐 뒤 덧붙임 (2026-12-01)

decisions.md 2026-12-01 두 행에 따라 v3는 **전체 공개가 아니라 초대제**가 됐다. 앱은 App Store에 올리지만 가입은 막는다. 쓰려는 사람이 가입을 신청하고 심바가 승인한다. 로그인은 이메일·Apple·Google이고 카카오는 없다. AI와 쿠팡 자동 담기는 사용자마다 켜며, 기본값은 꺼짐이다. 그래서 위 1~5장 중 아래는 바뀐다.

- **빠지는 것**: 카카오(1.2), 사용자별 AI 비용 한도(3.3), 캡차(3.2).
- **바뀌는 것**: 4장 비용표의 AI 열. AI를 켜 준 사람 수만큼만 든다. 심바 한 명이면 api-v2 13.8의 월 약 $2.6에 대화형을 더한 값이다.
- **그대로인 것**: 이메일 인증·재설정 메일, 계정 삭제(App Store), 요청 한도(database 저장), 사용자별 데이터, Vercel 약관(4.1).

### 8.1 Google 로그인에 Google의 OAuth 앱 확인이 필요한가

출처는 모두 2026-12-01 확인이다.
- https://support.google.com/cloud/answer/13463073
- https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- https://support.google.com/cloud/answer/15549945
- https://support.google.com/cloud/answer/7454865

- **앱 확인(verification)은 필요 없다.** 우리는 로그인에 `openid`, `email`, `profile`만 쓴다. 문서: "If your app utilizes only non-sensitive scopes, it is not mandatory for your app to complete the app verification process."
- **사용자 100명 한도도 걸리지 않는다.**
  - 미확인 앱의 "새 사용자 100명" 한도는 확인받지 않은 민감·제한 범위를 요청할 때의 것이다(15549945).
  - 앱이 "Testing" 상태여도, 이름·이메일·프로필만 요청하면 시험 사용자 목록에 없어도 되고 경고도 뜨지 않는다. 7일 만료도 없다(15549945).
  - 다만 "Testing" 상태의 시험 사용자 100명 한도와 이 예외가 어떻게 겹치는지는 문서가 설명하지 않는다. 그래서 **"In production"(Publish app)으로 두는 것을 추천**한다.
- **브랜드 확인(brand verification)은 선택이다.** 동의 화면에 앱 이름·로고를 보이려면 필요하다(External + Published + 이름·로고 표시일 때).
  - 조건: 승인된 도메인을 Google Search Console에서 확인한다. 홈페이지가 공개돼 있어야 하고, 같은 도메인에 개인정보 처리방침이 있어야 한다. 자동 검사는 보통 몇 분, 수동은 2~3 영업일이다.
  - 하지 않으면 동의 화면에 우리 앱 이름·로고가 확인된 표시로 나오지 않는다(로그인 자체는 된다).
  - 우리 도메인과 처리방침 페이지가 생긴 뒤에 하면 된다.
- 문서끼리 어긋나는 곳: 7454865에는 "사용자용 앱을 내기 전에 확인을 받아야 한다"는 일반 문장도 있다. 범위별로 더 구체적인 13463073과 브랜드 확인 페이지를 따랐다. 구현 때 Google Cloud 콘솔에서 실제 상태를 확인한다.
- 그 밖: Google 로그인을 넣으면 App Store 4.8 때문에 Apple 로그인도 있어야 한다. Apple 로그인은 이미 넣기로 했다.

### 8.2 Supabase 무료의 "1주 미사용 정지"에 매일 도는 예약 작업이 "사용"으로 치나

출처: https://supabase.com/docs/guides/platform/project-pausing , https://supabase.com/pricing (2026-12-01).

- 문서의 정의: "A Free plan project is considered inactive if it does not receive sufficient user database activity over the past week." 숫자 기준은 없다. 다만 이렇게 쓴다: "Typically a few user requests to the database each day over the previous week is enough to keep the project from being paused."
- 활동으로 드는 예: 대시보드 방문, "making API calls to your project or sending requests via your connected application."
- **예약 작업(자동 질의)이 "user database activity"로 치는지는 문서가 말하지 않는다 → 미확인.**
  - 우리는 v1부터 매일 03:00 `/api/cron/wake-db`(vercel.json, B-22)가 DB에 질의한다. "하루 몇 번의 요청이면 충분하다"는 문장에 기대면 충분할 수도 있다.
  - 하지만 문서가 "user"라고 쓰므로 보장은 없다.
  - v1 B-22 4번(실행 로그 확인)은 심바가 2026-12-01 12시대에 보기로 했고, 정지가 실제로 막혔는지는 아직 기록이 없다.
- 정지되면 경고 메일이 약 1주 전에 오고, 1년 안에는 되살릴 수 있다. **유료 요금제는 정지되지 않는다.**
- be 의견: 초대제로 몇 명이 쓰면 매일 실제 사용자 요청이 생겨 정지 걱정이 줄어든다. 확실히 하려면 (가) Supabase 지원에 묻거나, (나) Pro로 올린다. 고정비는 "나중에 정함"(decisions)이므로 지금은 B-22 기록과 경고 메일을 지켜보는 것으로 충분하다.

### 8.3 묶음 다 티켓 다시 어림 (초대제, be 몫)

반나절 크기 기준이다. 5.1의 be 약 14개를 초대제로 다시 셌다.

| 티켓 | 수 | 메모 |
|---|---|---|
| Better Auth 설치와 표, 세션 확인 입구·`UserId` | 2 | 그대로 |
| 이메일 가입·인증·재설정 + Resend | 2 | 그대로. 가입 = "가입 신청" |
| Apple 로그인 | 1 | 그대로 |
| **Google 로그인** | 1 | 새로. 앱 확인 불필요(8.1) |
| **가입 신청 상태** (신청·승인·거절, 승인 전에는 세션이 있어도 앱 API를 막음) | 1 | 새로. Better Auth admin 플러그인(역할·차단)을 쓸지 우리 칸 하나로 할지 첫 티켓에서 정함 |
| **심바 승인 API** (신청 목록, 승인·거절, 심바만 부름) + 승인 때 시드 레시피·재료·설정 복사 | 2 | 새로 |
| **사용자별 기능 켜기** (AI, 쿠팡 자동 담기. 기본 꺼짐) + AI 주소·확장의 자동 담기에서 검사 | 1~2 | 새로. AI_LOCK_CODE 걷어내기를 함께 한다 |
| `user_id` 마이그레이션 A·B·C + 심바 데이터 옮기기 | 3 | 그대로 |
| data/ 함수 전부 `userId` + 두 사용자 섞임 테스트 | 3 | 그대로 |
| 계정 삭제 (+ Apple·Google 토큰 취소) | 1 | 그대로 |
| 요청 한도 (database 저장) | 1 | 캡차는 뺌 |
| 일요일 초안 사용자별 | 1 | 그대로 (AI 판정은 AI 켠 사용자만) |
| 확장 로그인 | 1 | 그대로 |
| ~~사용자별 AI 비용 한도~~, ~~캡차~~ | − | 뺌 |
| **합계** | **약 20~21** | 5.1의 약 14개는 데이터 옮기기·섞임 테스트를 낮게 잡았다. 초대제로 늘어난 몫(신청·승인·기능 켜기, Google)은 약 4~5개다 |

- fe·designer·po 몫은 따로 어림해야 한다. 가입 신청 대기 화면, 심바 전용 승인 화면, 기능 켜기 표시, Google 로그인 버튼이 더해진다.
- 위험은 5.3과 같다. 더해지는 것: 승인 전 사용자가 세션을 가진 채 앱 API를 부르는 길을 모두 막아야 한다(입구에서 한 번에 검사). 심바만 부를 수 있는 관리 주소가 처음 생긴다(역할 검사와 테스트).
