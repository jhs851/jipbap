# v3 자료: 인증 방식 조사 (be, 2026-11-29)

v2에서 로그인을 검토하다 v3로 미루면서 보관한 조사 결과다(`docs/decisions.md` 2026-11-29 "로그인과 사용자별 데이터 구조를 v3로"). v3 착수 때 버전·가격을 다시 확인한다.

## 결론 (be 추천)

- 라이브러리: **Better Auth** — MIT 무료, 사용자·세션 테이블을 우리 Supabase Postgres에 Drizzle 스키마로 둠, 공식 Expo 플러그인과 브라우저 확장 가이드. 지금 스택 결정(Supabase 키를 브라우저에 내보내지 않음, Data API 끔)을 바꾸지 않음.
- 로그인 수단: **이메일 + 비밀번호** — 메일 서비스·도메인 불필요, App Store 4.8과 무관.
- 문 닫기: **가입 기능 끔(`emailAndPassword.disableSignUp: true`) + 관리자 스크립트로 계정 생성**. 환경 변수는 AI 허용 목록 하나.
- 로그인 유지: 90일 추천(기본 7일, 하루마다 연장).

## 후보 비교

| | Better Auth | Supabase Auth | Clerk | Auth.js v5 |
|---|---|---|---|---|
| 상태 | 1.7.29, MIT. Vercel이 2026-07-07 인수, MIT 유지 | @supabase/ssr 0.12.7 | @clerk/nextjs 7.10.10 | 아직 beta(5.0.0-beta.32). 2025-09-22부터 Better Auth 팀이 보안 패치만, 새 프로젝트엔 Better Auth 권장 |
| Next 16 | `/api/auth/[...all]` 하나, 서버 액션은 `nextCookies()`, proxy.ts는 `getSessionCookie`로 존재만 확인 | proxy.ts가 매 요청 토큰 갱신 | proxy.ts에 `clerkMiddleware` | beta |
| Expo | `@better-auth/expo`, SecureStore, `Cookie` 헤더 | 미확인 | 공식 SDK | 공식 가이드 없음 |
| Chrome 확장 | 공식 가이드: `host_permissions` + 서버 `trustedOrigins`에 확장 ID. 웹 로그인 쿠키를 그대로 씀(서드파티 쿠키 차단 시 예외, 실험 필요) | 미확인 | `syncHost` | 없음 |
| 비용 | 0원 | 무료 50,000 MAU | 운영은 자체 도메인 필요(`*.vercel.app` 불가), Allowlist 유료, 패스키 Pro | 0원 |
| 데이터 | 우리 Postgres(user, session, account, verification) | Supabase `auth` 스키마 | Clerk 서버 | 우리 DB |
| 스택 충돌 | 없음 | Supabase 주소·공개 키 필요 → stack.md 3.12·4.6 결정 뒤집음 | 공개 키 + 도메인 구매 | — |

## 로그인 수단

- 이메일+비밀번호(추천): 재설정은 지금은 관리자 스크립트, 공개 때 메일 서비스 필요.
- 매직 링크: 메일 서비스 필요. Resend 무료는 도메인 인증 없이는 내 주소로만 발송 → 가족 계정엔 도메인 구매.
- 소셜: Google만 쓰면 App Store 공개 때 4.8로 Apple 로그인도 필요.
- 패스키: 나중에 추가 수단으로. iOS 앱은 Apple 연결 도메인 설정 필요(미확인).

## 문 닫기 선택지

| | 구현량 | 나중에 공개로 여는 비용 | 위험 |
|---|---|---|---|
| (가) 가입 허용 목록(환경 변수) | 중간 | 작음 | 이메일 확인 없으면 허용 주소로 남이 먼저 가입(선점) |
| (나) 가입 끔 + 관리자 생성 (추천) | 가장 작음 | 중간(가입 화면·확인·재설정 메일 새로) | 가장 낮음 |
| (다) 누구나 가입 + AI 허용 목록만 | 작음 | 0 | 공개 운영 부담(개인정보, 봇 가입, DB 500 MB) 즉시 발생 |

## "누구인가" 확인 구조 개요

- 화면·서버 액션·Route Handler(Expo JSON API, 확장) 모두 `data/auth.ts`(server-only) 한 함수로 세션 확인. 미로그인: 화면 `/login`, 서버 액션 `{ ok:false, reason:"unauthenticated" }`, Route Handler 401.
- proxy.ts는 쿠키 존재만 보고 `/login`으로 돌려보냄(DB 조회 안 함). 레시피 id 404 처리는 같은 파일에 유지.
- data/ 함수에 `userId`를 명시 인자로, 입구만 만들 수 있는 브랜드 타입 `UserId`. 모든 질의에 `user_id` 조건, 고유 제약은 `(user_id, …)`. PGlite로 사용자 두 명 섞임 검사.
- Cache Components: 세션 읽기는 `<Suspense>` 안. 캐시는 `userId`를 `use cache` 인자로.
- Better Auth 테이블에도 `.enableRLS()`.

## 미확인

- Data API를 끈 상태의 Supabase Auth 동작.
- `disableSignUp: true`일 때 admin `createUser`로 계정 생성 가능 여부(구현 첫 단계에서 PGlite로 확인).
- MV3 서비스 워커 fetch에 쿠키가 실제로 실리는지.
- Auth.js 2026-07 보안 권고 원문.
- Clerk Invite-only 무료 여부, Clerk·Supabase Expo SDK 세부.
- iOS 패스키용 Apple 연결 도메인 파일을 `jipbap.vercel.app`에 둘 수 있는지.

## 걱정

- 운영 데이터를 사용자별로 옮기는 마이그레이션은 모든 고유 제약을 바꾼다. 무료 요금제라 자동 백업이 없으니 옮기기 전 덤프 필요.
- 로그인도 Supabase 일시 정지 영향을 받는다.

## 출처 (2026-11-29 확인)

- Next.js 16.4.6 설치 문서: `node_modules/next/dist/docs/01-app/02-guides/authentication.md`, `authentication-with-cache-components.md`
- https://better-auth.com/blog/authjs-joins-better-auth (2025-09-22)
- https://vercel.com/blog/vercel-acquires-better-auth (2026-07-07)
- https://www.better-auth.com/docs/integrations/next , /docs/integrations/expo , /docs/guides/browser-extension-guide , /docs/concepts/database , /docs/reference/options , /docs/plugins/magic-link , /docs/plugins/passkey , /docs/plugins/admin
- https://supabase.com/pricing , https://supabase.com/docs/guides/auth/server-side/nextjs , https://supabase.com/docs/guides/auth/auth-smtp
- https://clerk.com/pricing , https://clerk.com/docs/guides/development/deployment/vercel , https://clerk.com/docs/guides/sessions/sync-host
- https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
- https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies
- https://developer.apple.com/app-store/review/guidelines/ (4.8)
