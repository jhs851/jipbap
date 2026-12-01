# Apple·Google 로그인 켜기: 서버 환경 변수와 심바가 할 일

- 작성: be, 2026-12-01. 대상 티켓: B3-04(Apple), B3-05(Google), F3-02·03(앱).
- 서버 코드: `data/auth.ts`. 앱 코드: `mobile/src/auth/social-sign-in.ts`.
- 근거는 Better Auth 1.7.29 소스(`node_modules/@better-auth/core/dist/social-providers/apple.mjs`, `google.mjs`, `oauth2/verify-id-token.mjs`)를 직접 읽은 것이다. Apple 문서 중 일부(토큰 취소, client secret)는 페이지 본문을 받지 못해 **미확인**으로 적었다.

## 1. 결론: Vercel 환경 변수에 넣을 값

앱은 OS 로그인 창(Apple: `expo-apple-authentication`, Google: `@react-native-google-signin/google-signin`)으로 **ID 토큰**을 받아 서버에 보낸다. 서버는 그 토큰의 서명·발급자·받는 쪽(aud)·만료만 검사한다. 그래서 **지금 넣을 값에는 비밀이 없다.**

| 변수 | 넣을 값 | 비밀인가 | 이유 |
|---|---|---|---|
| `APPLE_CLIENT_ID` | `com.jhs851.jipbap` (앱 번들 ID) | 아니오 | 서버는 Apple ID 토큰의 aud를 `appBundleIdentifier`(코드의 `IOS_BUNDLE_ID` = 번들 ID)와 비교한다. 이 값이 있으면 라이브러리는 `clientId`를 aud 검사에 쓰지 않는다 (`apple.mjs`의 `audience`). 그래도 이 변수가 비면 Apple 로그인이 꺼지므로(503 `PROVIDER_UNAVAILABLE`) 값은 넣는다. 네이티브 앱의 Apple 식별자는 번들 ID다. 웹 로그인용 Services ID는 쓰지 않는다 |
| `APPLE_CLIENT_SECRET` | **지금은 비워 둔다** | (나중에) 예 | ID 토큰 검사에는 쓰지 않는다. 쓰는 곳은 인가 코드 교환과 **토큰 취소(계정 지우기, B3-15)**뿐이다. 4장 |
| `GOOGLE_CLIENT_ID` | Google Cloud의 **iOS 유형 OAuth 클라이언트 ID**. 심바가 만든 값(2026-12-01, 공개 값): `1019875264328-3omq2leatg1flig463fvku6lohkp48o9.apps.googleusercontent.com` | 아니오 (앱 안에도 들어 있다) | 앱이 `GoogleSignin.configure({ iosClientId })`만 쓰므로(웹 클라이언트 ID 없음) ID 토큰의 aud가 iOS 클라이언트 ID다. 서버는 aud를 이 값과 비교한다 (`google.mjs`의 `audience: options.clientId`). 앱의 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`와 같은 값이다. 여럿이면 쉼표로 잇는다 |
| `GOOGLE_CLIENT_SECRET` | **비워 둔다** | — | 네이티브 ID 토큰 로그인에는 필요 없다. iOS 유형 클라이언트에는 비밀 값이 없고, ID 토큰은 Google의 공개 키로 검사한다. 라이브러리가 비밀 값을 요구하는 곳은 웹 리디렉션 로그인의 인가 주소 만들기와 토큰 새로 받기뿐이다 (`google.mjs` 59행 `CLIENT_ID_AND_SECRET_REQUIRED`, 105행). 우리는 둘 다 쓰지 않는다 |

- 넣는 곳: Vercel 프로젝트 > Settings > Environment Variables, 환경 **Production**. 개발 서버(`pnpm dev`)에서 시험하려면 `.env.local`에도 같은 이름으로 넣는다.
- 값이 비밀이 아니므로 채팅에 나와도 사고는 아니다. 그래도 습관대로 화면에서 바로 붙여 넣는다.
- 환경 변수는 **새 배포부터** 적용된다.
  - 다음 main push의 파이프라인 배포에 들어간다.
  - 바로 적용하려면 Vercel > Deployments > 가장 최근 배포 > Redeploy를 누른다 (자동 배포를 꺼 두었어도 손으로 하는 Redeploy는 된다).

## 2. 심바가 할 일 순서

### 2-1. Apple

1. Apple Developer > Certificates, Identifiers & Profiles > Identifiers > `com.jhs851.jipbap`을 연다. **Sign In with Apple**이 체크돼 있는지 본다.
   - 앱 설정에 `ios.usesAppleSignIn: true`가 있어(`mobile/app.json`) EAS 빌드가 켜 줬을 것으로 본다 (**미확인**).
   - 꺼져 있으면 체크하고 Save. 그다음 새 빌드가 필요하다 (fe).
2. Vercel Production 환경 변수 `APPLE_CLIENT_ID` = `com.jhs851.jipbap`.
3. `APPLE_CLIENT_SECRET`은 넣지 않는다. B3-15(계정 지우기)에서 다시 정한다 (4장).

### 2-2. Google

iOS 유형 OAuth 클라이언트는 심바가 만들었다 (2026-12-01). Client ID(공개 값): `1019875264328-3omq2leatg1flig463fvku6lohkp48o9.apps.googleusercontent.com`

1. **서버**: Vercel 프로젝트 > Settings > Environment Variables > 환경 **Production**에서 `GOOGLE_CLIENT_ID`를 넣는다.
   - 없으면 **Add New** > Key `GOOGLE_CLIENT_ID`, Value에 위 Client ID.
   - **이미 다른 값이 있으면** 그 변수의 … > Edit에서 기존 값 뒤에 쉼표를 붙이고 위 Client ID를 더한다. 예: `<기존 값>,1019875264328-3omq2leatg1flig463fvku6lohkp48o9.apps.googleusercontent.com`. 서버는 쉼표로 나눠 모두 aud로 받는다 (`data/auth.ts`의 `socialFromEnv`).
   - 개발 서버에서 시험하려면 `.env.local`에도 `GOOGLE_CLIENT_ID=`로 같은 값을 넣는다.
   - `GOOGLE_CLIENT_SECRET`은 넣지 않는다 (1장 표).
   - 저장한 뒤 새 배포가 있어야 적용된다: 다음 main push의 파이프라인 배포, 또는 Vercel > Deployments > 가장 최근 배포 > **Redeploy**.
2. **앱**: 같은 값을 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`로 앱 빌드에 넣는다 (fe, eas.json의 production·development `env` 또는 EAS 환경 변수).
3. **iOS URL scheme**: 이 클라이언트의 scheme은 Client ID를 뒤집은 값(`com.googleusercontent.apps.1019875264328-3omq2leatg1flig463fvku6lohkp48o9`)이다. Google Cloud 화면의 "iOS URL scheme"과 같은지 확인해 fe에게 알린다.
   - `@react-native-google-signin/google-signin`은 앱 설정 플러그인에 이 값(`iosUrlScheme`)이 있어야 iOS에서 로그인 창이 돌아온다.
   - 지금 `mobile/app.json` plugins에 이 플러그인 설정이 보이지 않는다 (**fe 확인 필요**).
4. OAuth 동의 화면(OAuth consent screen)은 기본 범위(openid, email, profile)만 쓰므로 Google의 앱 확인(verification)이 필요 없다 (be 조사, `docs/v3-research-auth-public.md`).

### 2-3. 확인

배포 뒤 실기기의 새 빌드에서 Apple·Google로 로그인해 본다. 처음이면 "신청서 전" 화면이 나와야 한다 (B3-04·05 1번).
- 서버가 503 `PROVIDER_UNAVAILABLE`을 주면 그 수단의 `…_CLIENT_ID`가 그 배포에 없는 것이다.
- 401이나 `INVALID_TOKEN` 계열이면 aud가 맞지 않는 것이다 (Google이면 iOS 클라이언트 ID인지 확인).

## 3. nonce: 보내지 않아도 된다 (be 판단)

- **라이브러리 동작 (1.7.29 소스)**
  - 앱이 `idToken.nonce`를 보내면, 서버는 토큰 안의 nonce가 그 값과 같은지(Apple은 그 값의 SHA-256과 같아도 됨) 본다.
  - 보내지 않으면 nonce를 검사하지 않는다 (`verify-id-token.mjs`: `if (nonce && …)`).
  - 서명, 발급자(`https://appleid.apple.com` / Google), aud, 만료는 늘 검사한다. Apple 토큰은 발급 1시간 안(`maxTokenAge: "1h"`)이어야 한다.
- **nonce가 막는 것**: 다른 곳에서 얻은 ID 토큰을 그대로 다시 보내 로그인하는 것(재전송). 서버가 nonce를 **자기가 만들어 기억해 둔 값**과 비교할 때 효과가 있다.
- **이 구조에서는 효과가 작다.**
  - 이 라이브러리의 ID 토큰 로그인은 앱이 보낸 nonce와 토큰 안의 nonce를 비교할 뿐이고, 서버가 미리 만든 값과 묶지 않는다. 토큰을 훔친 사람은 nonce도 함께 보낼 수 있다.
  - 토큰의 aud가 우리 번들 ID / iOS 클라이언트 ID라서, 다른 앱이 정상 경로로 받은 토큰은 우리 서버에서 통하지 않는다.
  - 토큰은 OS 로그인 창에서 앱으로, 다시 HTTPS로 서버로만 간다. 남는 위험은 "기기나 통신에서 1시간 안의 토큰을 훔친 경우"이고, 그때는 nonce도 같이 훔친다.
- **결론**: aud·만료·서명 검사로 충분하다. nonce를 의무로 두지 않는다.
- 나중에 nonce를 제대로 쓰려면 서버가 먼저 nonce를 발급하고(새 API) 로그인 때 그 값을 소모하는 구조가 필요하다. 지금 규모(초대제)에서는 하지 않는다.
- 앱에 `expo-crypto`를 더할 필요도 없다.

## 4. `APPLE_CLIENT_SECRET`은 B3-15에서 정한다 (미리 적어 둠)

- Apple은 Sign in with Apple을 쓰는 앱이 계정을 지울 때 토큰을 취소(REST `auth/revoke`)하기를 요구한다 (App Store 심사 지침 5.1.1(v) 관련. **이번에 문서 본문을 받지 못해 미확인**).
- 취소에 필요한 것 (일반 지식, **미확인**)
  - `client_id`: 네이티브 앱이면 번들 ID
  - `client_secret`: Apple 개발자 계정에서 만든 Sign in with Apple 키(.p8)로 서명한 JWT. ES256, `iss`=Team ID, `sub`=client_id, `aud`=`https://appleid.apple.com`, **최대 6개월 만료**
  - 취소할 `token`(refresh 또는 access token): 앱이 로그인 때 받은 **authorization code**를 서버가 Apple과 교환해야 얻는다. 지금 앱은 ID 토큰만 보내므로, 취소를 하려면 앱이 authorization code도 보내야 한다 (fe·be 함께, B3-15).
- **be 제안 (B3-15 때)**: `APPLE_CLIENT_SECRET`에 6개월짜리 JWT를 넣어 두면 만료 때마다 바꿔야 한다.
  - 대신 `.p8` 키 내용(`APPLE_PRIVATE_KEY`, 비밀), `APPLE_KEY_ID`, `APPLE_TEAM_ID`를 넣고 서버가 쓸 때마다 짧은 JWT를 만든다.
  - 그때 심바가 Apple Developer > Keys에서 Sign in with Apple 키를 만들어 받는다. 키 파일은 한 번만 내려받을 수 있다.
- Google 연결 끊기(`oauth2.googleapis.com/revoke`)는 토큰만 있으면 되고 비밀 값이 필요 없다. 다만 지금은 ID 토큰만 받으므로, 끊을 access token이 없다. B3-15에서 같이 정한다.

## 5. 함께 고친 것: 앱의 쿠키 실린 POST (2026-12-01)

- **문제** (fe 발견): 앱은 Origin 머리글 대신 `expo-origin: jipbap://`를 싣는다. 서버에 이를 받는 설정이 없어 로그아웃·비밀번호 바꾸기 등 쿠키 실린 POST가 403 `MISSING_OR_NULL_ORIGIN`이었다.
- **재현**: `data/auth.expo-origin.test.ts`. 테스트 환경에서는 라이브러리가 출처 검사를 기본으로 끄기 때문에, 그동안 테스트로는 드러나지 않았다.
- **고침**
  - `data/auth-app-origin.ts`: `expo-origin`을 Origin으로 옮긴다. 브라우저 Origin이 있으면 건드리지 않는다.
  - `trustedOrigins: ["jipbap://"]`
  - `advanced.disableOriginCheck: false`: 테스트도 운영처럼 검사한다.
  - `@better-auth/expo`의 서버 플러그인 대신 그중 필요한 부분(머리글 옮기기)만 옮겼다. 앱 쪽 패키지를 루트 의존성으로 더하지 않으려는 것이다.
- **개발 Metro 주소**: 개발용 빌드는 `jipbap://<Metro 주소>`를 실을 수 있다 (`expo-linking`의 `createURL`이 hostUri를 붙임). `jipbap://` 패턴이 이것도 받는다 (라이브러리의 `matchesOriginPattern`으로 확인, 테스트 있음).
  - `exp://`(Expo Go)는 넣지 않았다. 우리는 Expo Go를 쓰지 않는다.

## 6. 계정 삭제 때 토큰을 실제로 취소하기 (B3-15 후속, F3-11 심사 제출 전 필수)

리더십 결정(2026-12-01): 후속 티켓(B3-20)으로 둔다. 심사 제출(F3-11) 전에 끝낸다. **Apple만 한다(Google 취소는 하지 않음, 리더십 결정).**

- **서버 구현됨 (B3-20, `v3/after-b`)**: `POST /api/me/apple-authorization`(`app/api/me/apple-authorization/route.ts`), 교환·저장 `data/apple-authorization.ts`, 교환 함수 `exchangeAppleAuthorizationCode`(`data/social-token-revocation.ts`). 테스트는 가짜 Apple 응답(`data/apple-authorization.b3-20.test.ts`).
- 남은 것: fe가 로그인 직후 코드를 보내는 새 빌드, 심바의 6-4, be의 운영 확인.

### 6-1. 지금 상태 (B3-15)

- 취소 함수는 있다: `data/social-token-revocation.ts`. 계정 삭제·거절·신청서 전 정리가 모두 부른다.
- 그런데 **취소할 토큰이 없다.**
  - 앱은 로그인 때 ID 토큰만 보낸다.
  - 라이브러리는 ID 토큰 로그인에서 본문의 `idToken.accessToken`·`refreshToken`만 저장한다(1.7.29 `api/routes/sign-in.mjs`).
  - 그래서 account 줄의 두 칸이 비고, 취소는 늘 "건너뜀 — 저장된 토큰 없음"으로 기록된다.
- 키가 없는 환경에서는 지금처럼 건너뛰고 기록한다(바꾸지 않음).

### 6-2. Apple (필수: App Store 지침 5.1.1(v)의 "Sign in with Apple 토큰 취소")

- **앱이 보낼 값 (fe)**
  - `expo-apple-authentication`의 `signInAsync` 결과에 있는 `authorizationCode`.
  - 이 값은 5분 안에 한 번만 쓸 수 있다(Apple 문서, **미확인**).
  - 로그인이 성공한 직후 새 주소(아래)로 보낸다. 로그인 요청 본문에 섞지 않는다: 라이브러리의 본문 검사가 모르는 칸을 버린다.
- **서버 (be)**: 새 주소 `POST /api/me/apple-authorization` `{ code }`
  - 세션만 본다(신청서 전·대기도 부를 수 있다. 신청 취소도 취소 대상이기 때문이다).
  - 서버가 `POST https://appleid.apple.com/auth/token`(`grant_type=authorization_code`, `client_id` = 번들 ID, `client_secret` = 4장의 ES256 JWT, `code`)으로 바꾼다.
  - 받은 `refresh_token`을 그 사람의 apple account 줄 `refresh_token` 칸에 둔다. 취소 함수는 이미 refresh token을 먼저 쓴다.
  - 키가 없으면 교환하지 않는다. 응답은 `{ ok: true, stored: false }`이고 기록만 남긴다. 앱은 결과와 상관없이 다음 화면으로 간다(로그인을 막지 않음).
  - refresh token은 비밀이다. 응답·로그에 싣지 않는다. 백업에는 account 표와 함께 들어간다(age 암호화).
  - 테스트: 가짜 fetch로 교환·저장, 키 없음 건너뜀, 다른 사람의 apple 줄에 쓰지 않음, 삭제 때 그 토큰으로 취소 요청이 나감.
- **이미 Apple로 가입한 사람**: 저장된 refresh token이 없다. 앱이 다음 Apple 로그인 때 코드를 보내면 채워진다. 그 전에 지우면 지금처럼 건너뛴다(기록 남음).

### 6-3. Google (하지 않음 — 리더십 결정, 아래는 검토 기록)

- `GoogleSignin.getTokens()`의 access token은 1시간짜리라, 저장해도 삭제 때는 이미 끝나 있을 가능성이 크다(**미확인**: 끝난 access token의 revoke 결과).
- 오래 쓸 refresh token을 받으려면 다음이 필요하다(서버 교환):
  - Google Cloud에 **웹 유형** OAuth 클라이언트를 만든다.
  - 앱 `configure({ webClientId, offlineAccess: true })`로 `serverAuthCode`를 받는다.
  - 서버에 `GOOGLE_CLIENT_SECRET`(웹 클라이언트의 비밀 값)을 둔다.
- **be 추천**: Apple만 먼저 한다. Google은 리더십이 따로 정한다(이득이 작고 비밀 값과 클라이언트가 하나 더 는다).

### 6-4. 심바가 할 일 순서 (Apple)

1. Apple Developer > Certificates, Identifiers & Profiles > **Keys** > + 를 누른다.
2. 이름(예: `jipbap-siwa`)을 넣고 **Sign in with Apple**을 체크한다. Configure에서 Primary App ID로 `com.jhs851.jipbap`을 고른다. Register를 누른다.
3. **Download**로 `.p8` 파일을 받는다. **한 번만 받을 수 있다.** 같은 화면의 **Key ID**(10자)를 적어 둔다.
4. Membership 화면에서 **Team ID**(10자)를 적어 둔다.
5. Vercel > Settings > Environment Variables > **Production**에 셋을 넣는다.
   - `APPLE_TEAM_ID` = Team ID
   - `APPLE_KEY_ID` = Key ID
   - `APPLE_PRIVATE_KEY` = `.p8` 파일 내용 전체. 여러 줄 그대로 붙여 넣는다(`\n`으로 이어 붙여도 서버가 줄바꿈으로 바꾼다).
   - 셋 다 Sensitive로 둔다. 채팅에 붙여 넣지 않는다.
6. 새 배포 뒤 be가 운영 로그에서 "[계정 삭제] Apple 토큰 취소: 취소함"을 시험 계정으로 확인한다.
7. `.p8` 파일은 저장소 밖 안전한 곳(암호 관리자)에 둔다. 잃으면 키를 새로 만들고 3~5를 다시 한다.

### 6-5. 순서와 담당

be(주소·교환·테스트) → fe(로그인 직후 코드 보내기, 새 빌드) → 심바(6-4) → be(운영 확인) → F3-11.
