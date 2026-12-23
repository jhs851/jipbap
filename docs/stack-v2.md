# v2 기술 스택 (앱·API)

- 이 문서는 be와 fe가 절을 나눠 쓴다 (v2-Q50). **fe 절(F2-00)**: 이 문서의 "fe 절". **be 절(B2-00)**: 이 문서 맨 끝의 "be 절: 서버와 앱용 API" (be-1~be-10). 남의 절은 고치지 않는다. API의 모양은 `docs/api-v2.md`(be)에 있다.
- 상태: **fe 절은 심바 컨펌 (2026-11-29, F.12), be 동의 (F.9).** 컨펌 전에는 앱 구현(F2-01 이후)을 시작하지 않는다.

---

## fe 절: 앱 스택과 앱 테스트 방식 (F2-00)

- 작성: fe, 2026-11-29. 조사일도 같은 날이다. 버전은 이날 npm 레지스트리의 `latest`와 수정 시각, 문서는 페이지에 적힌 수정일 기준이다(날짜가 없는 페이지는 "날짜 없음"이라고 적었다). 출처는 F.10.
- 전제(정해진 것): iOS는 Expo(React Native) (v2-Q2), 배포는 TestFlight 내부 테스트 (117행), 새 기능은 앱에만 만들고 웹은 앱이 따라잡으면 걷어낸다 (122행·Q47), 서버(Next.js on Vercel)는 남는다. 앱은 서버의 JSON API(`docs/api-v2.md`)를 부른다.
- 읽는 사람: 심바(React·TS는 강하고 React Native는 처음), be, designer, qa. React Native(RN)에서 웹과 다른 점은 풀어서 적었다.
- **심바가 고를 것은 F.2의 Q-APP1~Q-APP6이다.** 전부 추천대로면 "Q-APP 추천대로"라고 답하면 된다. 나머지(F.3)는 fe가 정했고 이유와 버린 대안을 적었다.

### F.0 React Native를 처음 볼 때 알아 둘 것 (웹과 다른 다섯 가지)

1. **DOM이 없다.** `<div>`·`<button>` 대신 `View`·`Text`·`Pressable`을 쓰고, 이것이 진짜 iOS 화면 부품(UIView 등)으로 그려진다. CSS 파일도 없고 스타일은 JS 객체다(`StyleSheet`). 레이아웃은 Flexbox만 있고 기본 방향이 세로(`column`)다.
2. **"Expo Go"와 "개발용 빌드"가 다르다.** Expo Go는 앱스토어에서 받는 범용 앱이라 위젯·알림 확장처럼 앱마다 다른 네이티브 설정이 필요한 기능을 못 쓴다. 이 프로젝트는 위젯(expo-widgets는 Expo Go 미지원)이 꼭 필요하므로 처음부터 **개발용 빌드(development build: 이 앱 전용으로 빌드한 디버그 앱)**를 쓴다.
3. **화면 이동은 파일 기반 라우터**(Expo Router)다. Next의 App Router처럼 `app/` 폴더의 파일이 화면이 된다. 다만 서버 컴포넌트는 없고 전부 클라이언트다. 데이터는 `fetch`로 서버 API를 부른다.
4. **JS 코드는 앱 안에 묶여 들어간다.** 웹처럼 배포하면 바로 바뀌지 않는다. 앱을 바꾸려면 다시 빌드해서 TestFlight에 올린다.
5. **테스트 도구가 다르다.** 웹의 Playwright·Vitest 대신 단위 테스트는 Jest(Expo 프리셋), 화면을 조작하는 테스트는 Maestro 같은 모바일 도구를 쓴다 (F.6).

### F.1 한눈에 보기

| 항목 (F2-00 1번 목록) | 선택 (제안) | 한 줄 이유 | 심바 결정 |
|---|---|---|---|
| Expo SDK | **SDK 58** (`expo` 58.1.0, React Native 0.88, React 19.3.0, 2026-10-15 출시) | 지금 최신 안정판. 위젯·네이티브 탭이 이 버전에서 가장 잘 갖춰졌다 | 아니오 |
| 저장소 안의 위치 | 이 저장소에 `mobile/` 폴더를 pnpm workspace 패키지로 추가 | 타입을 그대로 가져다 쓰고 1인이 저장소 하나만 돌본다 | **Q-APP1** |
| 화면 이동과 탭 (I3) | Expo Router 58 + `NativeTabs`(iOS 진짜 탭 막대) + 네이티브 `Stack`(밀어서 뒤로 가기) | "네이티브 같은 전환"을 직접 만들지 않고 iOS 부품을 그대로 쓴다 | 아니오 |
| 스타일링 | `StyleSheet` + 토큰 파일 하나 (Expo 기본 템플릿 방식) | 의존성 0, RN의 기본 모델을 그대로 배운다 | **Q-APP2** |
| 서버를 부르는 방법 | `fetch` + TanStack Query 5 (`@tanstack/react-query` 5.108.4) | "다시 나타남"에 다시 읽기, 쓰기 중·실패 상태, 쓰기 뒤 다시 읽기를 직접 만들지 않는다 | **Q-APP3** |
| 기기에 값을 기억하는 방법 (보던 주, "열어봄") | ~~`expo-sqlite/kv-store`~~ → **`expo-file-system`의 동기 파일 읽기·쓰기** (2026-11-29 바꿈, decisions.md 163행, F.3) | 앱이 뜨는 순간 동기로 읽어 깜빡임 없이 보던 주를 그린다 | 아니오 (바꾼 것은 심바 선택) |
| 위젯 (I2) | `expo-widgets` 58.0.30 (JSX로 쓰고 Swift 불필요). 앱이 일주일 치 "타임라인"을 넘긴다 | 위젯은 스스로 서버를 못 부른다. 앱이 미리 넘긴 값으로 자정마다 바뀐다 | 아니오 |
| 알림 (I1) | `expo-notifications` 58.1.10 로컬 알림. 일요일 P1 알림만 서버 발송을 쓸지 고른다 | 평가 요청·월요일 알림은 로컬로 된다. 일요일 "초안 준비됨"만 기기가 모르는 사실이 있다 (F.4) | **Q-APP4** |
| 진동 (I4) | `expo-haptics` 58.0.8 | Expo 기본 모듈, iOS Taptic Engine 그대로 | 아니오 |
| 빌드와 TestFlight 업로드 | EAS Build(Expo의 클라우드 빌드) + `--auto-submit`(EAS Submit) | 맥의 Xcode 버전·인증서를 손으로 다루지 않는다. 무료 요금제 안 | **Q-APP5** |
| 앱 테스트 방식 | 단위·화면: `jest-expo` 58 + React Native Testing Library 14. 조작 테스트: Maestro(iOS 시뮬레이터) | 웹 Playwright 자리를 Maestro가, Vitest 자리를 Jest가 맡는다 | **Q-APP6** |
| 검사 명령 | `pnpm --filter mobile check`(타입·린트·Jest), `pnpm --filter mobile e2e`(Maestro) | v1의 `pnpm check` / `pnpm e2e` 나눔과 같다 | 아니오 |
| 확인 기기 | 작은 화면 **iPhone SE (3rd generation) 375×667pt**, 큰 화면 **iPhone 17 Pro Max 440×956pt** (시뮬레이터) + 심바의 **iPhone Duo** 안쪽·바깥 화면 (F.7) | iOS 27이 지원하는 가장 작은 폭과 가장 큰 폭 | 아니오 (iPhone Duo는 141행) |

### F.2 심바가 고를 항목 (Q-APP1~Q-APP6)

#### Q-APP1. 앱 코드를 어디에 두나 (저장소 구조)

be의 Q-API2(앱이 타입을 어떻게 가져가나)와 맞물린다.

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. 이 저장소에 `mobile/` 하나 추가 (추천)** | 루트(Next 서버)는 그대로 두고 `pnpm-workspace.yaml`에 `packages: [mobile]`만 더한다. 앱은 `mobile/` 안에 자기 `package.json`·`node_modules`를 갖는다 | v1 코드·Vercel 설정·웹 E2E 경로를 하나도 옮기지 않는다. 앱이 `domain/`의 타입을 `import type`으로 바로 쓴다(타입 어긋남이 없다). 커밋 하나에 API와 앱 변경을 같이 담을 수 있다 | 루트가 "앱이면서 작업 공간 루트"라 모노레포 교과서 모양은 아니다. 루트 `tsconfig.json`·Biome·Vitest의 검사 범위에서 `mobile/`을 빼는 설정을 한 번 해야 한다(F.7의 R3). Vercel이 설치할 때 `mobile/`의 RN 의존성까지 받을 수 있어 배포 빌드가 느려질 수 있다(**미확인**, F2-01에서 확인) |
| 나. 모노레포 정석 재배치 | `apps/web`(Next), `apps/mobile`(Expo), `packages/domain`(순수 함수·타입)으로 옮기고 Turborepo 같은 작업 실행기를 얹는다. Expo 모노레포 가이드(2026-11-17)가 권하는 모양이다 | 지금 업계에서 가장 흔한 모양. 경계가 폴더로 드러난다 | v1 코드 전체를 옮기고 Vercel의 루트 폴더, 웹 E2E, `db/` 스크립트 경로를 다 고친다. 그런데 웹 화면은 곧 걷어낸다(Q47). 옮기는 일이 v2 기능에 주는 것이 없다 |
| 다. 앱 저장소를 따로 | 새 저장소에 Expo 앱만 둔다 | 서로의 설정이 섞이지 않는다. Vercel 빌드에 영향 없음 | 타입을 복사하거나(be Q-API2 B: 곧 어긋난다) OpenAPI로 만들어야 한다(Q-API2 C: 도구 하나 더). 저장소·이슈·검사가 두 벌 |

- 추천: **가**. 1인 규모에서 저장소 하나가 가장 가볍고, 웹 걷어내기(F2-30) 뒤에는 루트가 "서버 + `mobile/`"만 남아 자연스럽게 정리된다. 나는 웹을 걷어낸 뒤 다시 볼 수 있다(그때는 옮길 것이 적다).
- 폴더 이름: `mobile/`. `app/`은 Next가 쓰고, `apps/`는 여러 앱을 담는 폴더 이름이라 하나만 있을 때 헷갈린다.
- 가·나 공통 주의: Expo 모노레포 가이드는 "한 앱 안에 React가 두 벌이면 실행 오류"라고 적는다. 루트(Next)는 `react` 19.3.1, Expo 58 템플릿은 19.3.0이다. pnpm의 기본(격리 설치, SDK 54부터 Expo가 지원)이면 앱마다 자기 React 하나만 보므로 괜찮다고 판단하지만 실제로는 F2-01에서 `pnpm why react`로 확인한다(**미확인**).
- `domain/`의 **함수**(타입 말고)를 앱이 가져다 쓰는 것은 지금은 하지 않는다. 앱은 계산 결과를 API에서 받는다(F2 공통 조건). 쓸 만한 것은 날짜 더하기 정도인데, `domain/`이 `./x.ts`처럼 확장자를 붙여 import하는 방식을 Metro(Expo 번들러)가 읽는지 **미확인**이다. `import type`은 빌드 때 지워지므로 이 문제가 없다. F2-01에서 한 번 시험해 결과를 적는다.

#### Q-APP2. 스타일링

v1은 Tailwind 4 `@theme`에 토큰 14개(두 벌)를 두었다(`docs/design.md` 1.3~1.5). RN에는 CSS가 없으므로 같은 토큰을 어떻게 옮기느냐의 문제다. 어느 쪽이든 "인라인 hex 금지, 토큰만", "명세에 없는 값은 존재하지 않게"는 지킨다.

| 선택지 | 내용 (조사일 버전) | 장점 | 단점 |
|---|---|---|---|
| **가. `StyleSheet` + 토큰 파일 (추천)** | `mobile/` 안의 토큰 파일 하나에 `light`/`dark` 두 벌을 TypeScript 객체로 적고(`as const`), 화면 모드는 RN의 `useColorScheme()`로 고른다. Expo SDK 58 기본 템플릿이 이 방식이다(템플릿 `constants/theme.ts`) | 의존성 0. RN의 진짜 스타일 모델을 배운다. 토큰 이름이 타입이라 없는 토큰은 컴파일 오류다. 위젯(SwiftUI 수정자)·NativeTabs처럼 className이 안 먹는 곳에도 같은 객체를 넘길 수 있다 | 클래스 한 줄이 아니라 객체를 쓴다. 화면 모드 전환이 JS 다시 그리기로 일어난다(화면 4개라 문제 없다고 본다) |
| 나. Uniwind 1.14.0 (2026-11-17) | Tailwind 4를 RN에 붙이는 도구. `className="bg-surface"`처럼 v1과 같은 문법. 기본으로 기기 화면 모드를 따른다(`adaptiveThemes`) | v1 웹과 같은 사고방식. Tailwind 4 지원 | 번들러(Metro)에 변환 단계가 하나 더 들어가 문제가 나면 원인 찾기가 어렵다(RN 처음인 심바에게 층이 하나 더). NativeTabs·위젯·`@expo/ui`에는 className이 안 먹어 결국 가의 토큰 객체도 필요하다. 유료 판(Pro)이 있는지 **미확인** |
| 다. NativeWind | 4.2.7(안정, **Tailwind 3**) 또는 5.0.0-rc.1(Tailwind 4, 시험판) | RN Tailwind에서 가장 오래되고 자료가 많다 | 안정판은 Tailwind 3이라 v1의 v4 `@theme`를 그대로 못 쓴다. v5는 아직 rc다 |

- 추천: **가**. 이유: (1) 앱 화면의 상당 부분이 iOS 기본 부품(탭 막대, 내비게이션 막대, 시트)이라 스타일을 직접 칠할 곳이 웹보다 적다. (2) 위젯·탭에는 어차피 토큰 객체가 필요하다. (3) RN을 처음 배울 때 번들러 변환 층이 없는 쪽이 오류를 읽기 쉽다.
- 버린 대안: Tamagui 3.3(자체 디자인 시스템과 컴파일러를 함께 들여와야 한다. design.md가 모양을 정하는 프로젝트와 맞지 않는다), Unistyles 3.9(StyleSheet를 확장하는 좋은 도구지만 가로 충분한 규모에 네이티브 모듈이 하나 는다), `DynamicColorIOS`로 색마다 두 벌을 넣는 방식(모드 전환에 다시 그리기가 필요 없지만 iOS 전용 불투명 값이라 위젯·계산에 넘길 수 없다. F2-01에서 필요해지면 토큰 파일 안에서만 바꿀 수 있다).
- 토큰의 출처: 웹을 걷어내면 `mobile/`의 토큰 파일이 유일한 출처가 된다. 값은 designer의 D2-00·D2-01이 정한다(iOS 기본 색을 쓸지, v1 토큰을 그대로 쓸지는 designer 몫). fe는 명세에 없는 값을 만들지 않는다.
- 글꼴: v1은 Pretendard를 CDN에서 받았다. 앱에서는 글꼴 파일을 앱에 넣어야 한다(`expo-font`). Pretendard를 넣을지, iOS 기본 글꼴(San Francisco + Apple SD 산돌고딕 Neo)을 쓸지는 designer(D2-00) 몫이라 여기서 정하지 않는다.

#### Q-APP3. 서버 데이터를 어떻게 들고 있나

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. TanStack Query 5.108.4 (추천)** | 읽기는 `useQuery`, 쓰기는 `useMutation`. 앱이 앞으로 나올 때(`AppState` 'active') 다시 읽기를 `focusManager`에 한 번 연결한다(TanStack 공식 RN 안내) | F2-07 "다시 나타남"의 다시 읽기, 쓰기 중 표시, 실패 시 값 유지(공통 조건 V5), 쓰기 뒤 관련 화면 다시 읽기(예: 교체 → 장보기·위젯)를 직접 만들지 않는다. be가 지적한 "연속 저장 순서"(api-v2 5.2: 앱의 fetch는 줄을 세우지 않는다)를 `useMutation`의 `scope`(같은 scope의 쓰기를 하나씩 보낸다)로 풀 수 있다 | 라이브러리 하나와 "쿼리 키" 개념을 새로 배운다. 기능이 많아 다 쓰지 않는다 |
| 나. 직접 만든 작은 훅 | `fetch` + `useState`/`useEffect`로 화면마다 읽고, `AppState` 리스너와 재시도·순서 보장을 직접 쓴다 | 의존성 0. 동작이 전부 눈에 보인다 | 위 기능을 손으로 만들면 경쟁 상태(늦게 온 응답이 새 값을 덮음) 같은 실수가 생기기 쉽다. 화면 4개 + 위젯 + 알림 재예약이 같은 데이터를 보므로 공유 캐시가 결국 필요해진다 |

- 추천: **가**. v1에서 버렸던 이유(서버 컴포넌트가 데이터를 내려줘서 필요 없음)가 앱에서는 사라졌다. 앱은 v1의 T2 "나"(클라이언트가 API를 부르는 구조)에 해당하고, v1 stack.md 5장이 그때의 도구로 적어 둔 것이 TanStack Query다.
- 버린 대안: Expo Router 데이터 로더(SDK 58에서 안정판. 하지만 로더는 **Expo 서버**에서 돌아 운영 앱에는 Expo 서버를 따로 배포해야 한다. 우리 서버는 Next on Vercel이라 서버가 두 개가 된다), SWR 2(같은 역할, RN의 앱 포커스 연결 안내가 TanStack 쪽이 공식이다), React 19 `use()` + Suspense만으로 하기(무효화·다시 읽기 수단이 없다), oRPC/tRPC 클라이언트(be Q-API1이 A면 해당 없음).
- 오프라인 보관(I8, 있으면 좋음)은 지금 하지 않는다. 필요해지면 TanStack Query의 캐시 보관 플러그인을 더할 수 있다.

#### Q-APP4. 일요일 P1 알림을 서버가 보낼까 (B2-09를 할까)

근거는 F.4. 결론만 먼저: **끼니 뒤 평가 요청과 월요일 재알림은 로컬 알림으로 된다. 일요일 알림도 로컬로 되지만, "예약 작업이 실제로 초안을 만들었는지"는 기기가 모른다.**

| 선택지 | 내용 | B2-09 | 대가 |
|---|---|---|---|
| **가. 전부 로컬 (추천)** | 앱이 열릴 때마다(그리고 확정·교체·평가 뒤) 앞으로의 알림을 다시 예약한다. 일요일 알림 시각은 예약 작업 시각의 **다음 정시 이후**(api-v2 10.4: Hobby 예약 작업은 지정한 시의 0~59분 사이에 돈다) | 하지 않는다 | 예약 작업이 **실패한 일요일**에도 "초안 준비됨"이 온다. 눌러 보면 B2-15 8번대로 "식단 없음"과 새로 짜기 버튼이 보여 손으로 짤 수 있다. F2-22 1번 "초안이 만들어지기 전에 오지 않는다"는 정상일 때만 지켜지므로 po가 문장에 "예약 작업이 실패한 경우 제외"를 더해야 한다 |
| 나. 일요일 알림만 서버 발송, 나머지 로컬 | 예약 작업이 초안을 만든 **뒤** Expo 푸시 서비스로 보낸다. 서버가 상태를 알므로 "초안 준비됨 / 확정하세요 / 이미 확정이면 안 보냄"을 정확히 고른다 | 한다 | be: 기기 토큰 저장 테이블, 등록 API, 발송 코드(api-v2 10.3 초안). fe: 푸시 권한·토큰 등록. Apple 푸시 키를 EAS에 등록(SB-01 7번). Expo 푸시 서비스는 무료(FAQ 2026-11-02). 알림이 정시보다 최대 59분 늦다 |
| 다. 전부 서버 발송 | 평가 요청도 서버가 보낸다 | 한다 | 나의 대가 + 끼니마다 예약 작업이 하나씩(점심·저녁 2개). 로컬로 되는 일을 서버로 옮길 이유가 없다 |

- 추천: **가**. 꼭 필요한 기능을 "가장 가벼운 방식"으로(98행). 실패해도 결과가 해롭지 않고(손으로 짜면 된다), 예약 작업 실패는 v1 DB 깨우기와 같은 원인(DB 연결)이라 드물다. 나는 일요일 흐름이 몇 번 돌아 본 뒤에도 거짓 알림이 거슬리면 그때 더할 수 있다(앱 쪽 알림 코드는 그대로이고 일요일 예약만 서버로 옮긴다).
- 가를 고르면: B2-09는 하지 않고 상태 줄에 "F2-00 결론: 로컬 알림. 하지 않음"을 적는다. po가 F2-22 1번 문장을 고친다.

#### Q-APP5. 빌드는 어디서 하나

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. EAS Build 클라우드 + 자동 제출 (추천)** | `eas build -p ios --profile production --auto-submit` 한 줄. Expo 서버가 빌드하고 App Store Connect에 올린다. 인증서·프로비저닝 프로파일은 EAS가 만들어 Expo 서버에 보관한다 | 맥의 Xcode 버전과 무관. 인증서를 손으로 다루지 않는다. 무료 요금제: **월 iOS 15회**(매월 초기화, 초과 과금 없음), 빌드 시간 제한 45분 | 무료는 "낮은 우선순위"라 붐빌 때 **90분 넘게 기다릴 수 있다**(요금 페이지). Expo 계정이 필요하다(SB-01 6번) |
| 나. 맥에서 직접 빌드 | `eas build --local`(같은 설정, 내 맥에서 빌드) 또는 Xcode. 올리기는 `eas submit` | 기다림 없음, 횟수 제한 없음(로컬 빌드가 무료 횟수에 들어가는지는 **미확인**) | 맥의 Xcode가 SDK 58 요구(**Xcode 26.4 이상**)를 맞춰야 한다. 이 맥은 지금 **Xcode 26.2**다(2026-11-29 `xcodebuild -version`). 인증서 문제를 맥에서 풀어야 한다 |

- 추천: **가**. TestFlight에 올리는 빈도는 90일 갱신과 기능 묶음 배포 정도라 월 15회면 남는다. 기다림은 "올려 두고 나중에 받는" 일이라 견딜 만하다.
- **(2026-11-29 정정, decisions.md 140행)** 처음에는 "시뮬레이터용 개발 빌드는 맥에서 만든다(`npx expo run:ios`), 그래서 Xcode를 26.4 이상으로 올려야 한다"고 적었다. 그런데 이 맥은 **iMac 2019(Intel)**라 macOS Tahoe를 받을 수 없고, 그래서 Xcode 26.4를 설치할 수 없다(지금 macOS 15.8.2, Xcode 26.2). 나의 "맥에서 직접 빌드"는 이 맥에서 불가능하다. 바뀐 길:
  - **모든 빌드는 EAS 클라우드**에서 한다(클라우드 빌드 서버의 Xcode 27.1, iOS 27 SDK). 맥의 Xcode 버전과 무관하다.
  - **개발용 빌드는 실기기용**으로 만든다: `eas build -p ios --profile development`. 심바의 아이폰에 설치하고, JS는 맥에서 띄운 Metro(`pnpm --filter mobile start`)가 같은 와이파이로 보낸다. 실기기 설치에는 Apple 개발자 등록(SB-01 1~5번, 끝남)과 아이폰의 개발자 모드가 필요하다.
  - **시뮬레이터 확인(Maestro)**: EAS 클라우드에서 시뮬레이터용 빌드(`ios.simulator: true`)를 받아 이 맥 Xcode 26.2의 시뮬레이터(iOS 26.3)에 설치하는 우회를 F2-01에서 시험한다. 결과는 F.10. 안 되면 Maestro가 맡을 흐름은 실기기 확인 목록으로 옮긴다(decisions.md 140행).
- 버린 대안: EAS Workflows로 빌드·제출 자동화(`testflight` 작업. main에 push할 때마다 빌드하면 무료 횟수를 금방 쓴다. 무료 요금제에서 Workflows 사용량 한도는 **미확인**), EAS Update(앱을 다시 빌드하지 않고 JS만 바꿔 보내는 기능, 무료 월 1,000명. 편하지만 설정이 하나 더 늘고 TestFlight 90일 만료는 막지 못한다. 써 보고 필요하면 backlog).

#### Q-APP6. 앱 테스트 방식 (웹 Playwright E2E의 자리)

근거와 "무엇이 자동이고 무엇이 실기기 확인인지"는 F.6.

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. Jest 단위·화면 테스트 + Maestro 조작 테스트 (추천)** | 화면 로직·상태(빈 화면, 로딩, 오류, 저장 실패)는 `jest-expo` + RNTL로 API를 가짜로 바꿔 빠르게. 티켓의 대표 흐름은 Maestro(YAML로 화면을 누르고 글자를 확인하는 도구)로 iOS 시뮬레이터에서, be가 주는 테스트 서버(api-v2 7.2: PGlite + 오늘 고정 머리글)에 붙여 돌린다 | v1 F4의 "인수 조건을 테스트로 남긴다"를 그대로 이어 간다. Expo 문서가 E2E로 안내하는 도구가 Maestro다(2026-11-18). 앱 코드를 고치지 않고 화면의 글자·접근성 이름으로 찾는다 | 도구가 둘(Jest, Maestro)이다. Maestro는 Java 17 이상이 필요하다(Maestro 설치 안내 기준, 이번에 원문은 다시 확인하지 않음. 이 맥에 17.0.14가 있다). 시뮬레이터가 맥을 무겁게 쓴다 |
| 나. Jest만 + 실기기 확인 | 조작 테스트 없이 Jest 화면 테스트만 남기고 흐름은 확인 기록으로 | 준비가 적다 | 탭 이동·다시 나타남(F2-07)·화면 전환을 자동으로 다시 확인할 길이 없다. qa가 같은 확인을 손으로 반복한다 |
| 다. Jest + Detox 20.51 | Detox는 앱 내부와 동기화하는 회색 상자 도구 | 기다림 처리가 정밀하다 | 앱 빌드 설정과 테스트 러너 설정이 더 많다. 2026년 비교 글들은 새 Expo 프로젝트에 Maestro를 권하는 쪽이 많다(업체 글이 섞여 있어 참고만) |

- 추천: **가**, 범위는 v1처럼 좁게. Maestro는 티켓마다 대표 조건 위주, 계산이 맞는지는 be의 `domain/` 테스트와 API 테스트에 맡긴다.
- 버린 대안: Vitest로 앱 테스트(Expo 문서가 안내하지 않고, RN 네이티브 모듈 가짜(mock)가 `jest-expo` 프리셋에만 있다. 그래서 저장소에 러너가 Vitest(서버)·Jest(앱) 두 개가 된다), Appium(여러 언어·기기용이라 무겁다), 클라우드 기기 농장(돈이 든다).
- 티켓 번호 규칙(v1 F4)은 **이어 간다**: Jest는 `describe("F2-03 1번 ...")`, Maestro는 파일 이름 `f2-03-1.yaml`과 흐름 이름에 티켓·조건 번호를 적는다.

### F.3 fe가 정한 항목 (선택, 이유, 버린 대안)

| 항목 | 선택 | 이유 | 버린 대안 |
|---|---|---|---|
| Expo SDK | **SDK 58**. 설치할 때 `npx expo install`이 SDK에 맞는 버전을 고정한다. 조사일 버전: `expo` 58.1.0, `expo-router` 58.0.33, `react-native` 0.88.1, `react` 19.3.0 (기본 템플릿 `expo-template-default` 58.0.36 기준) | 최신 안정판(2026-10-15). NativeTabs가 정식 경로(`expo-router/native-tabs`)로 올라왔다. 지원 iOS 16.4 이상 | SDK 57(NativeTabs가 아직 `unstable-` 경로), SDK 59 canary(시험판) |
| 화면 이동 (I3) | Expo Router의 `NativeTabs`로 탭 4개, 탭 안은 네이티브 `Stack`. 레시피 수정 같은 "안으로 들어가기"는 `Stack`의 밀어 넣기 전환(오른쪽에서 들어오고 왼쪽 가장자리를 밀면 뒤로, `gestureEnabled` 기본 켬) | iOS가 그리는 진짜 탭 막대와 전환이라 "네이티브 같은"이 아니라 네이티브다. iOS 26부터 탭 막대가 Liquid Glass 모양이 된다 | JS로 그리는 탭(`expo-router`의 기본 `Tabs`, 모양은 자유롭지만 iOS 기본 모양·동작을 흉내 낸다), JS 스택(`js-stack`, Expo 문서가 성능을 포기한다고 적음) |
| NativeTabs의 제약 (designer에게) | 탭 막대의 바탕색·그림자는 iOS 18 이하에서만 바꿀 수 있다(iOS 26부터 Liquid Glass 고정). 탭 아이콘은 SF Symbols 이름(`sf`)으로 준다. 탭 높이를 잴 수 없다. 탭을 실행 중에 늘리고 줄이지 않는다 | NativeTabs 문서(2026-11-10) | - |
| 바텀 시트·확인 창 | 확인 창은 iOS 기본 `Alert`. 바텀 시트는 화면 명세(v2)를 본 뒤 Stack의 `formSheet` 표현 또는 `@expo/ui`로 정한다 | D2-00 전이라 모양이 정해지지 않았다. Expo Router Stack 문서(2026-11-17)의 표에 `sheetAllowedDetents`가 Android 전용으로 적혀 있어 iOS 높이 조절이 되는지 **미확인** | 시트 라이브러리를 지금 고르기 |
| 진동 (I4) | `expo-haptics`의 `impactAsync`(가벼움~무거움 5단계), `notificationAsync`(성공·경고·오류), `selectionAsync`(고르기). 어느 동작에 무엇을 쓸지는 D2-01 3번 목록 | Expo 기본 모듈. iOS는 **저전력 모드, 설정에서 시스템 햅틱 끔, 카메라 사용 중, 받아쓰기 중**에는 진동이 나지 않는다(문서). F2-13 2번과 맞는다 | 웹 Vibration API(웹 쪽이라 해당 없음) |
| 위젯 (I2) | `expo-widgets`. 위젯은 `'widget'` 표시가 붙은 JSX 컴포넌트로 쓰고 `@expo/ui/swift-ui`로 그린다. **위젯 안에서는 서버를 부를 수 없다**(문서: 위젯 실행 환경에 비동기 작업·import 없음). 그래서 앱이 이번 주 식단을 읽을 때마다 `updateTimeline`으로 **남은 날마다 "그날 자정(한국 시간)부터 보일 값"**을 미리 넘긴다 | F2-16 2번(화요일 아침에 앱을 안 열어도 화요일 세 끼)이 iOS 타임라인으로 된다. 잠금 화면 크기(`accessoryRectangular` 등)도 같은 위젯 하나로 된다 | Swift로 위젯 따로 쓰기(이 프로젝트가 Expo를 고른 이유를 버린다), 위젯이 서버를 직접 부르기(expo-widgets에서 안 된다) |
| 위젯 갱신 시점 (F2-16 3번) | 앱 밖(웹 화면, 쿠팡 확장)에서 오늘 식단이 바뀌면 **다음에 앱이 앞으로 나올 때** 위젯에 반영된다 | 앱만 위젯에 값을 줄 수 있다. 웹은 곧 걷어내고, 확장은 식단을 바꾸지 않는다 | 백그라운드 작업(`expo-background-task`)으로 주기적으로 읽기: iOS가 실행 시각을 정하고(기본 12시간, 최소 15분, 보장 없음) 시뮬레이터에서 안 돈다. 써 보고 필요하면 더한다. 서버가 조용한 푸시로 깨우기: B2-09가 필요하다 |
| 위젯 데이터용 API | be의 `GET /api/today/summary`(api-v2 10.2)는 **위젯 때문에는 필요 없다**. 위젯 값은 앱이 이미 읽은 주 식단에서 그날 칸과 판정을 골라 만든다 | 위젯이 서버를 부르지 않으므로 | - |
| 위젯을 누르면 | 앱이 열린다. 특정 화면(예: 오늘)으로 바로 가는 주소를 위젯에 붙이는 방법은 expo-widgets 문서에서 찾지 못했다(Live Activity에만 `url`이 있음) → **미확인**, F2-15에서 확인 | - | - |
| 서버 주소 | 빌드 종류마다 환경 변수 `EXPO_PUBLIC_API_BASE_URL`을 `eas.json`의 빌드 설정(profile)에 둔다. 개발용 빌드는 개발용 서버(로컬 `pnpm dev` 또는 Vercel Preview, api-v2 7.2), 운영 빌드는 운영 주소 | F2-01 5번. `EXPO_PUBLIC_`이 붙은 값은 앱 안에 그대로 들어가 누구나 볼 수 있으므로 **비밀 값은 넣지 않는다**(운영 주소는 공개라 괜찮다, T8). AI 잠금 코드는 앱에 넣지 않고 심바가 입력한 값을 `expo-secure-store`(기기 암호화 저장소)에 둔다(F2-23에서) | 주소를 코드에 하드코딩 |
| 응답 처리 | `fetch` 위에 얇은 함수 하나를 두고 api-v2 2.2의 표대로 나눈다: 본문 `ok:false` + 그 API의 사유 목록 안 → 거절, 나머지(500, 네트워크 실패, JSON 아님, 모르는 사유) → 예상 못 한 오류 | be 2.2와 같다(fe 동의) | 응답을 Zod로 다시 검증(우리 서버, 같은 저장소의 타입이라 이중 작업) |
| 기기에 기억 (보던 주, 고른 요일, "열어봄") | **`expo-file-system` 58.0.15의 동기 파일 API** (`new File(Paths.document, …)`의 `textSync()`·`writeSync()`). **(2026-11-29 바꿈, decisions.md 163행)** 처음 선택은 `expo-sqlite/kv-store`였지만 개발용 빌드에 expo-sqlite가 없어 새 빌드가 필요했다. expo-file-system은 `expo`가 이미 빌드에 넣어 두어 새 빌드 없이 쓸 수 있고, 같은 동기 읽기라 첫 화면이 깜빡이지 않는다. 값은 `mobile/src/viewed-week/viewed-week-storage.ts` 파일 하나에만 있어 저장소를 바꾸려면 그 파일만 고친다. "보던 주"는 값과 함께 **고른 날짜**를 저장해 v1 F5 규칙을 그대로 쓴다. 앱을 완전히 닫아도 남는다(Q52) | 앱이 뜨는 첫 그리기 전에 동기로 읽어 "오늘 주 → 보던 주"로 깜빡이지 않는다. 새 빌드가 필요 없다 | `expo-sqlite/kv-store`(새 빌드 필요, 처음 선택), AsyncStorage 3.1(비동기라 첫 화면이 한 번 바뀐다), MMKV 4.3(네이티브 모듈이 하나 는다), 주소(라우터 파라미터)만(앱을 닫으면 사라진다) |
| 앱 안 상태 | 컴포넌트 안 `useState`, 보던 주·고른 요일처럼 탭을 넘나드는 값은 Context 하나(kv-store와 연결). 전역 스토어 없음 | v1과 같은 판단. 서버 데이터는 TanStack Query가 든다 | Zustand 5, Jotai |
| 폼 | 레시피 폼·설정 폼은 `useState`로 값을 들고 저장 때 객체로 보낸다. 저장 실패 때 값이 남는다(공통 조건). **대화 입력칸(T1)은 비제어 입력**(`defaultValue` + ref) | RN에는 `<form action>`이 없다. 제어 입력(`value`를 넘기는 입력)은 iOS에서 네이티브 칸을 JS 값에 맞추느라 받아쓰기·한글 조합을 끊은 이력이 있다(RN PR #19687, 2018에 고침). 대화 입력은 받아쓰기가 주 입력이라 위험을 피한다 | React Hook Form 7(폼 2개라 필요 없음. 레시피 폼이 지저분해지면 다시 올린다) |
| React Compiler | 켬 (`app.json`의 `experiments.reactCompiler: true`, SDK 58 기본 템플릿이 켜 둔다) | v1 F3과 같은 판단, 템플릿 기본값 | 끔 |
| TypeScript | 루트와 같은 **TypeScript 7.0.2**로 `mobile/`도 검사해 본다. Expo 58 템플릿 기본은 6.0.3이다 | 저장소 안 버전 하나. 앱 코드는 Babel이 타입을 지우므로 빌드에는 TS 버전이 상관없고 `tsc` 검사만 쓴다 | 막히면(예: `expo/tsconfig.base`의 옵션을 7이 거부) 자동으로 6으로 내리지 않고 **멈춰서 보고**한다(v1 T6과 같은 규칙) |
| 린트·포맷 | Biome 2.6 (루트 설정을 `mobile/`도 쓴다). `noBarrelFile` 등 v1 규칙 유지, `mobile/`에서 `db/`·`data/` import 금지(`noRestrictedImports`) | 도구 하나 | ESLint + `eslint-plugin-react-native`(TS 7 문제, v1 T6과 같은 이유). **한계**: Biome의 접근성 규칙은 웹 DOM(`aria-*`)용이라 RN의 `accessibilityLabel`을 검사하지 못한다. 이름은 RNTL의 `getByRole(…, { name })`과 Maestro로 메운다 |
| 접근성 이름 (공통 조건 "VoiceOver가 읽는 이름") | 누르는 곳마다 `accessibilityRole`과 `accessibilityLabel`(보이는 글자가 이름이면 생략)을 준다. 시뮬레이터의 Accessibility Inspector로 확인 | RN의 접근성 속성이 VoiceOver에 그대로 간다 | - |
| 검사 명령 | `pnpm --filter mobile check` = `tsc --noEmit` + `biome check mobile` + `jest`. `pnpm --filter mobile e2e` = `JIPBAP_SIM_APP=<EAS 시뮬레이터 빌드 app> mobile/scripts/maestro.sh all`이 서버와 DB까지 띄우고 흐름을 돈다. 기기는 iOS 26 런타임 (`mobile/README.md` "Maestro"). 루트 `pnpm check`는 지금처럼 서버만 검사한다(be 공통 조건을 건드리지 않는다) | v1처럼 빠른 검사와 느린 검사(시뮬레이터·서버 필요)를 나눈다 | 루트 `pnpm check`에 앱 검사를 합치기(be의 공통 조건이 앱 실패로 깨진다. 합칠지는 웹을 걷어낸 뒤 다시 본다) |

### F.4 알림: 로컬 알림으로 되는가 (F2-00 2번)

**로컬 알림**은 앱이 "이 시각에 이 문구로 울려라"를 iOS에 미리 맡겨 두는 것이다. 서버도, 푸시 토큰도 필요 없다(expo-notifications 문서: 로컬 알림은 Expo Go에서도 된다). **서버 발송(푸시)**은 서버가 Apple 푸시 서비스(APNs)를 거쳐 보낸다. 로컬 알림의 약점은 두 가지다. (1) 문구는 예약할 때 정해지고 울리는 순간에 앱 코드가 돌지 않는다(문서에 로컬 알림 직전에 코드를 돌리는 방법이 없다). (2) 앱이 한 번에 맡겨 둘 수 있는 알림은 **64개**다(Apple 포럼의 Apple 직원 답변. 문서 원문은 **미확인**).

방법: 앱이 앞으로 나올 때마다, 그리고 앱에서 확정·교체·외식/스킵·평가를 할 때마다 "앞으로 울릴 알림"을 전부 지우고(`cancelAllScheduledNotificationsAsync`) 지금 아는 식단으로 다시 예약한다. 날짜·시각 예약은 `DATE`·`WEEKLY`(iOS에서는 달력 트리거로 동작) 트리거를 쓴다. 한 주에 최대 평가 14개 + 일요일 1개 + 월요일 1개 = 16개라 64개 안이다.

| 알림 | 기기 안에서 판단할 수 있나 | 결론 |
|---|---|---|
| 끼니 뒤 평가 요청 (F2-19) | 오늘 점심이 레시피 칸인가(외식·스킵·치팅이면 안 보냄, 2번), 이미 평가했나(4번), 교체로 메뉴가 바뀌었나(5번): 전부 앱이 가진 주 식단 데이터로 판단한다. 바뀌는 일은 모두 앱 안에서 일어나므로(웹은 손대지 않고 곧 걷어냄, 확장은 식단을 바꾸지 않음) 바뀔 때 다시 예약하면 맞다 | **로컬로 된다** |
| 월요일 "아직 확정 안 함" (Q31 추천안) | 확정은 앱에서만 한다. 확정하면 취소, 아니면 월요일 아침에 울린다 | **로컬로 된다** |
| 일요일 "이미 확정이면 안 보냄" (Q42 추천안) | 확정할 때 그 주의 일요일 알림을 취소한다 | **로컬로 된다** |
| 일요일 "초안 준비됨" vs "이미 있음, 확정하세요" (Q29 추천안) | 앱이 마지막으로 열렸을 때 다음 주 식단이 있었으면 "확정하세요", 없었으면 "초안 준비됨"으로 예약한다 | **로컬로 된다. 단 하나만 모른다**: 예약 작업이 그날 실제로 초안을 만들었는지. 실패한 날에도 "초안 준비됨"이 온다 → Q-APP4 |

- 일요일 알림 시각: Vercel Hobby 예약 작업은 지정한 시의 0~59분 사이에 돈다(be 조사, api-v2 10.4). 로컬 알림은 **작업 시각의 다음 정시 이후**로 둔다. 시각은 Q28(심바).
- 약점: 앱을 일주일 내내 열지 않으면 그 사이 예약은 마지막에 열었을 때의 정보로 울린다. 일요일 확정·장보기를 앱으로 하는 흐름에서는 적어도 일요일과 그 주에 앱이 열리므로 문제가 작다고 본다.
- 평가 요청 알림에서 앱을 열지 않고 "또 먹을래 / 별로"를 고르기(D2-08 3번): 알림 버튼(카테고리 액션)은 iOS에서 된다. 하지만 버튼을 눌렀을 때 **앱을 열지 않고** 서버에 저장하는 코드가 도는지는 **미확인**이다(문서: 앱이 꺼진 상태에서 버튼에 반응해 코드를 돌리는 기능은 Android만 적혀 있다). 확실한 길은 버튼을 누르면 앱이 열리며 저장하는 것(`opensAppToForeground: true`)이다. 실기기에서 F2-19 때 확인한다. designer는 두 모양 중 무엇이든 될 수 있게 D2-08을 써 주기를 요청한다.
- 결론 (F2-00 2번): **v2-Q6의 두 알림은 기기 안 로컬 알림으로 된다. 일요일 알림의 "초안이 만들어진 뒤에만"을 예약 작업이 실패한 날까지 지키려면 서버 발송이 필요하다.** Q-APP4 가(추천)면 B2-09는 하지 않는다. 나면 B2-09를 일요일 알림 범위로 한다.

### F.5 받아쓰기 (F2-00 5번, Q34의 근거)

- 결과: **미확인.** 이 조사는 실기기 없이 했다. iOS 키보드의 받아쓰기(마이크 버튼)는 iOS가 입력칸(UITextField/UITextView)에 기본으로 주는 기능이고, RN `TextInput`은 그 입력칸을 그대로 쓴다. 그래서 된다고 보지만, 확인한 문서·이슈는 없다. 찾은 것은 반대 방향의 기록뿐이다: 제어 입력이 받아쓰기를 끊던 버그(RN PR #19687, 2018에 고침)와 제어 입력의 커서 튐(RN 이슈 #44157, iOS 17).
- 할 일: F2-01의 첫 개발용 빌드를 심바의 아이폰에 올린 날 "비제어 입력칸에서 받아쓰기로 한 문장 넣기"를 확인해 이 절에 결과를 적는다(1분). 실기기 설치에는 Apple 개발자 등록(SB-01)이 필요하다. 그 전에 하려면 무료 Apple 계정으로 Xcode에서 7일짜리 설치를 할 수 있다(v2-plan 5.1).
- 함께 알아 둘 것: 받아쓰기 중에는 iOS가 진동을 내지 않는다(expo-haptics 문서). 대화 입력 화면의 진동 설계(D2-12)에 영향이 있다.

### F.6 앱 테스트 방식 (F2-00 3번)

| 확인할 것 | 방법 | 자동 / 실기기 |
|---|---|---|
| 화면 상태(빈 화면, 로딩, 오류, 저장 실패), 문구, 거절 사유별 문구, 입력값 유지 | Jest(`jest-expo`) + RNTL 14. API 응답을 가짜로 바꿔 렌더링. 탭·화면 이동은 `expo-router/testing-library`의 `renderRouter`와 `toHavePathname` | 자동 (`pnpm --filter mobile check`) |
| 접근성 이름 | RNTL `getByRole("button", { name: "확정" })`로 찾는다(이름이 없으면 테스트가 못 찾는다) | 자동 |
| 티켓의 대표 흐름 (식단 → 확정 → 장보기, 교체, 외식, 체크, 레시피, 설정, 탭 이동, 같은 날 다시 열기) | Maestro, iOS 시뮬레이터 두 대(F.7)에서 테스트 서버(PGlite + `X-E2E-Today` 머리글)를 붙여서 | 자동 (`pnpm --filter mobile e2e`) |
| 밝은 화면 / 어두운 화면 | 시뮬레이터 화면 모드를 바꿔 Maestro로 스크린샷을 남기고 눈으로 대조 | 반자동 |
| 글자 잘림·겹침 (공통 조건) | 확인 기기 두 대의 스크린샷 | 반자동 |
| 진동 (I4, F2-13) | 시뮬레이터는 진동이 없다 | **실기기만** |
| 알림이 정해진 시각에 오는가, 누르면 어디로 가는가 (F2-17·19·22) | 로직(무엇을 언제 예약하나)은 Jest로 예약 목록을 검사. 실제로 울리는 것은 기기에서 | 예약 목록은 자동, 울림은 **실기기** |
| 위젯 모양·갱신 (F2-15·16) | 위젯에 넘기는 값(타임라인)은 Jest로 검사. 홈·잠금 화면 모양과 자정 전환은 기기에서 | 값은 자동, 모양·전환은 **실기기**(시뮬레이터에서도 볼 수 있으나 위젯을 놓는 조작은 손으로) |
| 쿠팡 앱 열기와 "열어봄" (F2-08 2번) | 시뮬레이터에 쿠팡 앱이 없다 | **실기기만** |
| 받아쓰기 (F2-24 5번) | | **실기기만** |
| TestFlight 설치, 다시 나타남(쿠팡 다녀오기) | | **실기기만** |
| 계산이 맞는가 (생성, 판정, 합산) | be의 `domain/` 테스트와 API 테스트 | 앱에서 하지 않는다 |

- **실기기 확인은 심바의 손이 필요하다.** fe는 에이전트라 아이폰을 만질 수 없다. fe는 실기기 확인 목록(무엇을 하고 무엇이 보이면 통과인지)을 티켓마다 만들고, 심바가 해 본 결과를 확인 기록에 적는다. 이 손일이 v2에서 가장 큰 비용이라는 점을 알고 고르기를 바란다.
- 테스트 이름 규칙: v1 F4를 이어 간다 (Q-APP6).
- 웹 E2E 명령(`pnpm e2e`)과 앱 Maestro는 같은 PGlite DB(포트 54329)를 쓰므로 동시에 돌리지 않는다(api-v2 7.2). **(웹 E2E는 v2에서 걷어냄, F2-30. 지금은 앱 Maestro와 확장 E2E가 같은 DB를 쓰고 테스트 잠금이 막는다)**

### F.7 확인 기기와 90일 갱신 (F2-00 4번·6번)

**확인 기기** (공통 조건 "확인 기기 두 가지"):

| 이름 | 기종 (시뮬레이터) | 화면 크기 (pt) | 고른 이유 |
|---|---|---|---|
| 작은 화면 | iPhone SE (3rd generation) | 375 × 667 | iOS 27이 지원하는 가장 좁은 폭(iOS 27 지원 기종은 iOS 26과 같다: iPhone 11 이후 + SE 2·3세대, MacRumors 2026-09-14). 홈 버튼이 있어 위아래 안전 영역이 다른 모양이다. v1의 360보다 넓다(iOS에 360 폭 기기가 없다) |
| 큰 화면 | iPhone 17 Pro Max | 440 × 956 | 지금 가장 큰 화면(6.9인치 2868×1320 픽셀 ÷ 3배율). v1의 430보다 넓다 |
| 실기기 (펼친 화면) | 심바의 **iPhone Duo** 안쪽 화면 (폴더블, 7.6″, 1878 × 2670 픽셀) | 약 **626 × 890** (3배율이라 가정한 계산. **미확인**) | 가장 넓은 폭. 진동·알림·위젯·받아쓰기·쿠팡 |
| 실기기 (접은 화면) | 심바의 **iPhone Duo** 바깥 화면 (5.4″, 1398 × 2034 픽셀) | 약 **466 × 678** (3배율 가정. **미확인**) | 접은 채 한 손으로 쓰는 화면. 폭은 17 Pro Max보다 넓고 높이는 SE와 비슷하다 |

- 두 시뮬레이터는 이 맥에 이미 있다(2026-11-29 `xcrun simctl list devicetypes`). **iPhone Duo 시뮬레이터는 이 맥의 Xcode 26.2에 없다**(같은 날 확인). 그래서 Duo의 두 화면은 실기기에서만 본다.
- iPhone Duo 화면 값의 출처: Apple iPhone Duo 기술 사양(픽셀·인치, 2026-11-29 조회). Apple은 pt(배율)를 적지 않아 위 pt는 3배율로 나눈 값이다. 실제 값은 첫 실기기 설치 때 앱에서 `useWindowDimensions()`로 재어 이 표에 적는다.
- **안쪽·바깥 둘 다 맞춘다** (decisions.md 141행): 접고 펼 때 앱 창 크기가 실행 중에 바뀐다. 화면 코드는 크기를 한 번 읽어 고정하지 않고 `useWindowDimensions()`/flex로 그린다. 세로 고정(`orientation: portrait`)은 그대로다. 안쪽 화면(폭 약 626)의 배치(내용 최대 폭 등)는 화면 명세(v2)에 없다(1.1 "iPad 전용 배치는 없다"만 있다) → designer 몫으로 보고했다.

**TestFlight 90일** (v2-plan 5.3): 내부 테스트 빌드는 올린 날부터 90일 동안만 설치·실행된다. 만료 전에 새 빌드를 올려야 한다.

- 다시 올리는 일: **fe 몫**. 리더십이 만료 2주 전쯤 fe에게 맡기면 fe가 Q-APP5의 빌드 명령 한 줄을 돌린다(빌드 번호는 EAS가 자동으로 올린다: `appVersionSource: remote` + `autoIncrement`). 심바는 TestFlight 앱에서 "업데이트"만 누른다.
- 만료 날짜를 보는 곳: TestFlight 앱의 그 빌드 화면(남은 날짜), App Store Connect의 TestFlight 탭. 첫 배포(F2-02) 때 만료 날짜를 이 문서와 README에 적는다.
- 알림을 잊지 않게: 리더십이 `docs/decisions.md` 또는 일정에 만료일을 적어 둔다. 자동화(EAS Workflows 예약 빌드)는 backlog 후보.

### F.8 심바 몫 준비 (SB-01 6·7번에 더할 것)

po가 SB-01에 옮겨 적는다.

1. **Expo 계정**을 만든다(무료). EAS Build·Submit에 필요하다(Expo Submit 문서). 만든 뒤 이 맥에서 `eas login`을 한 번 한다(로그인 정보는 맥에만 남고 저장소에 들어가지 않는다).
2. **App Store Connect API 키**: 첫 빌드 때 `eas credentials -p ios`가 만들어 Expo 서버에 보관하게 하는 것을 권한다(EAS가 묻는 대로 Apple 계정으로 한 번 로그인). 키 파일을 직접 받으면 저장소 밖에 둔다.
3. ~~Xcode를 26.4 이상으로 올린다.~~ **삭제 (2026-11-29, decisions.md 140행)**: 이 맥(iMac 2019, Intel)은 macOS Tahoe를 받을 수 없어 Xcode 26.4를 설치할 수 없다. 빌드는 모두 EAS 클라우드(Xcode 27.1)에서 하므로 맥의 Xcode는 26.2 그대로 둔다(F.2 Q-APP5의 정정). 번호는 다른 문서가 4·5번을 가리키므로 비워 둔다.
4. Q-APP4가 나면: Apple 푸시 키(APNs)를 EAS에 등록한다(`eas credentials`가 안내).
5. Maestro 설치(Q-APP6 가): fe가 F2-01에서 설치한다(Java 17은 이미 있다). 심바 몫 아님.

### F.9 be에게 / be와 맞출 것 (F2-00 7번, B2-00 8번)

`docs/api-v2.md` 12장 끝의 "fe와 맞춰야 하는 것"에 대한 fe의 답:

| be 항목 | fe 답 |
|---|---|
| 2.2 거절·예상 못 한 오류 구분 (본문으로 나눔) | **동의.** 앱의 응답 처리 함수가 그 표대로 나눈다 (F.3) |
| 5.2 연속 저장 순서 (앱 fetch는 줄을 세우지 않음) | **동의, 앱이 맡는다.** TanStack Query `useMutation`의 `scope`로 같은 품목·같은 칸의 쓰기를 하나씩 보낸다 (Q-APP3 가). 나면 손으로 줄을 세운다 |
| 7.2 `X-E2E-Today` 머리글, 테스트 서버 재사용 | **동의.** Maestro 테스트가 그 서버를 쓴다. 개발용 빌드의 테스트 모드에서만 머리글을 붙인다 |
| 8.3 확장 호출 위치 | 앱과 무관, F2-27에서 본다 |
| 10.2 위젯이 서버를 직접 부르나 | **부르지 않는다.** expo-widgets 위젯 안에서는 비동기 작업이 안 된다. 앱이 주 식단을 읽고 타임라인으로 넘긴다. **`GET /api/today/summary`는 위젯 때문에는 만들지 않아도 된다** |
| 10.3 로컬 알림 결론 | F.4. Q-APP4 가(추천)면 B2-09 하지 않음 |
| Q-API2 타입 가져가기 | Q-APP1 가(추천)와 같은 뜻이다. 앱은 `domain/`(그리고 be가 API 결과 타입을 두는 곳)에서 **`import type`만** 쓴다. 함수 import는 Metro 확인(F2-01) 전까지 하지 않는다 |
| Q-API1 | REST(A)에 동의. 앱은 주소 문자열과 `import type`으로 충분하다 |

fe가 be에게 요청하는 것:

- **R1. API 결과 타입을 한 곳에.** 앱이 `import type`할 수 있게, 엔드포인트별 응답 타입(`{ ok: true, view: WeekPlanView } | …`)을 서버 전용 코드(`db/`, `data/`, `server-only`)를 끌어오지 않는 파일에 두기를 요청한다. 타입만 가져와도 TypeScript는 그 파일이 import하는 타입을 따라가므로, 그 파일이 `data/`를 import하면 앱의 `tsc`가 서버 코드까지 검사하게 된다.
- **R2. 주 식단 읽기(4.1)에 그날 판정이 들어 있기를.** 위젯 값을 앱이 계산하지 않고 고르기만 하려면 날마다 하루 합계와 판정이 응답에 있어야 한다(지금 `WeekPlanView`에 있으면 그대로).
- **R3. 루트 설정에서 `mobile/` 빼기 (Q-APP1 가일 때).** 루트 `tsconfig.json`의 `include`가 `**/*.ts`라 `mobile/`까지 Next 타입 검사에 들어간다. `exclude`에 `mobile`을, Vitest·Biome 범위도 함께 맞추는 일을 F2-01에서 fe가 한다. be 공통 조건(`pnpm check` 통과)에 걸리므로 be가 동의해 주기를 요청한다.

- be 동의 (be, 2026-11-29): **R1·R2·R3 모두 동의.**
  - R1: API 응답 타입(`{ ok: true, view: … } | 거절 | UnexpectedFailure`)을 `domain/`의 새 파일 하나(예: `domain/api-responses.ts`)에 모은다. `domain/`은 `db/`·`data/`·`server-only`·Next를 import하지 않는다는 것이 이미 순수성 테스트(`domain/purity.test.ts`)로 지켜지므로 그 파일도 같은 검사 아래 둔다. 한 가지: `domain/settings-input.ts`·`recipe-input.ts`가 `zod`를 import하므로 타입을 따라가면 `mobile/`의 `tsc`에도 `zod` 타입이 필요하다(`mobile/` 개발 의존성에 같은 버전 4.6.7). 파일은 B2-01에서 만든다.
  - R2: 이미 그렇다. `WeekPlanView.plan.days[].verdict`에 날마다 합계·상태·사유가 들어 있다(`docs/archive/api.md` 13장, `docs/api-v2.md` 4.1).
  - R3: 동의. 루트 `pnpm check`(타입·Biome·Vitest)는 지금 범위(`app/`, `data/`, `domain/`, `db/` 등) 그대로 통과해야 하고, `mobile/`은 자기 검사 명령을 갖는다. `mobile/`이 `domain/`을 import하는 것은 괜찮고, 루트 쪽이 `mobile/`을 import하지 않는다.

### F.10 미확인 사실

| 무엇 | 어디까지 찾았나 | 언제 확인하나 |
|---|---|---|
| iOS 키보드 받아쓰기가 앱 입력칸에서 되는지 | F.5. 문서·이슈에 확인 문장 없음 | F2-01 첫 실기기 설치 (아직 설치 전) |
| ~~Metro가 `domain/`의 `./x.ts` 확장자 import를 읽는지~~ | **확인 (F2-01, 2026-11-29)**: `domain/date.ts`의 `addDays`를 값으로 import해 `expo export --platform ios`로 묶으니 오류 없이 묶였다(`domain/date.ts`·`settings.ts`가 번들에 들어감). 시험 코드는 되돌렸다. 앱에서 함수 import를 시작할지는 따로 정한다 | 끝 |
| ~~TypeScript 7이 `expo/tsconfig.base`와 맞는지~~ | **확인**: TS 7.0.2로 `tsc --noEmit` 통과. 단 TS 6부터 `types` 기본값이 비어 `mobile/tsconfig.json`에 `"types": ["jest"]`를 적었다. `expo install --check`는 "typescript ~6.0.3 권장"이라는 경고만 낸다 | 끝 |
| Node 26·pnpm 12와 Expo CLI 58 | **설치·`expo export`·Jest는 됨.** `expo start`(Metro 개발 서버)와 실기기 연결은 아직 못 해 봄. 이 맥의 watchman(Homebrew)이 깨져 있다(boost 라이브러리 없음). Jest는 `watchman: false`로 피했고 `expo export`는 영향 없었다 | 첫 실기기 설치 |
| ~~pnpm 격리 설치에서 React가 섞이지 않는지~~ | **확인**: 처음에는 `@expo/metro-runtime`의 react-dom 피어가 루트의 19.3.1로 붙어 경고가 났다 → 앱에 `react-dom` 19.3.0을 적어 해결. 앱 번들의 React는 19.3.0 한 벌(소스맵 확인), 루트는 19.3.1 그대로. 또 pnpm이 expo-router의 선택 피어(reanimated 4.8.0 등 SDK 58과 다른 판)를 자동 설치해 네이티브 모듈로 연결되던 것을 SDK 58 판(4.7.1, gesture-handler 3.3.0, worklets 0.13.0)으로 고정했다 | 끝 |
| Vercel 배포 빌드가 `mobile/` 의존성까지 설치하는지 | **설치한다** (pnpm은 작업 공간 루트에서 `pnpm install`이면 모든 패키지를 설치한다. 앱 쪽 약 720개 패키지가 늘었다). 빌드는 깨지지 않는다(로컬 `pnpm build` 통과, 설치 스크립트가 막힌 `@parcel/watcher`는 `allowBuilds`에 false로 적음). 실제 배포 시간 차이는 첫 push 뒤 확인 | 첫 push |
| ~~EAS 시뮬레이터 빌드를 이 맥(Xcode 26.2, iOS 26.3 시뮬레이터, Intel)에 넣고 Maestro를 돌릴 수 있는지~~ | **된다 (2026-11-29)**: EAS 클라우드 시뮬레이터 빌드(Xcode 27.1, iphonesimulator27.1 SDK, 최소 iOS 16.4)가 x86_64·arm64를 함께 담아 이 맥의 iOS 26.3 시뮬레이터(iPhone SE 3세대)에 설치·실행되고, Maestro 2.13.0 흐름 `mobile/.maestro/f2-01-tabs.yaml`(앱 열기, 탭 4개 이동)이 통과했다(약 1분 50초). 첫 빌드는 EAS 기본 Node 22가 루트 `engines`(node 26.x)에 막혀 실패 → `eas.json`에 node 26.13.1·pnpm 12.23.0을 적어 해결. 빌드 대기·시간 약 8분 | 끝 |
| iPhone Duo의 실제 pt 크기 (F.7) | Apple 사양은 픽셀만 적음 | 첫 실기기 설치 |
| iOS 로컬 알림 64개 한도의 Apple 문서 원문 | Apple 포럼의 Apple 직원 답변만 | 영향 작음 (16개만 씀) |
| 알림 버튼을 앱을 열지 않고 처리하는 코드가 iOS에서 도는지 | expo-notifications 문서에 Android만 적힘 | F2-19 실기기 |
| 위젯을 누르면 특정 화면으로 가는 방법 | expo-widgets 문서에 홈 위젯 주소 지정 없음 | F2-15 |
| iOS에서 Stack 시트의 높이 조절(`sheetAllowedDetents`) | Stack 문서 표에 Android 전용으로 적힘 | 화면 명세(v2) 뒤 |
| `eas build --local`이 무료 횟수에 들어가는지, Workflows 무료 한도 | 요금·청구 문서에 없음 | Q-APP5 나를 고를 때만 |
| Uniwind 유료 판 유무 | 소개·테마 문서에 없음 | Q-APP2 나를 고를 때만 |
| ~~SDK 58 범위(I1~I4)에 Xcode 27이 필요한지~~ | 맥에서 빌드하지 않게 되어(F.2 Q-APP5 정정) 더 볼 필요가 없다. EAS 클라우드가 Xcode 27.1을 쓴다 | 닫음 |

### F.11 출처 (2026-11-29 확인)

- Expo changelog (SDK 58: 2026-10-15, SDK 57: 2026-06-30, SDK 56: 2026-05-21) https://expo.dev/changelog
- Expo SDK 58 발표 글 (RN 0.88, NativeTabs 안정, expo-notifications 변경, Xcode 27 기능) https://expo.dev/changelog/sdk-58
- Expo SDK 버전 표 (SDK 58: RN 0.88, React 19.3.0, Node 22.13+, iOS 16.4+, Xcode 26.4+), 날짜 없음 https://docs.expo.dev/versions/latest/
- Expo 요금 (무료: iOS 15회, 낮은 우선순위·90분 넘는 대기, 45분 제한, Update 1,000 MAU) https://expo.dev/pricing
- Expo Plans (한도 매월 초기화, 무료는 초과 과금 없음), 2026-11-02 https://docs.expo.dev/billing/plans/
- Expo Submit iOS (유료 Apple 계정, Expo 계정, `--auto-submit`, API 키), 2026-11-02 https://docs.expo.dev/submit/ios/
- Expo 모노레포 가이드, 2026-11-17 https://docs.expo.dev/guides/monorepos/
- expo-widgets (SDK 58, ~58.0.30), 날짜 없음 https://docs.expo.dev/versions/latest/sdk/widgets/
- expo-notifications (SDK 58, ~58.1.10), 날짜 없음 https://docs.expo.dev/versions/latest/sdk/notifications/
- Expo 푸시 FAQ (무료, 초당 600개), 2026-11-02 https://docs.expo.dev/push-notifications/faq/
- expo-haptics (~58.0.8, 진동이 나지 않는 조건), 날짜 없음 https://docs.expo.dev/versions/latest/sdk/haptics/
- expo-background-task (기본 12시간, 최소 15분, 시뮬레이터 불가), 날짜 없음 https://docs.expo.dev/versions/latest/sdk/background-task/
- expo-sqlite kv-store (동기 API, AsyncStorage 대체), 날짜 없음 https://docs.expo.dev/versions/latest/sdk/sqlite/
- Expo 데이터 저장 안내, 2026-06-03 https://docs.expo.dev/develop/user-interface/store-data/
- Expo Router NativeTabs, 2026-11-10 https://docs.expo.dev/router/advanced/native-tabs/
- Expo Router Stack, 2026-11-17 https://docs.expo.dev/router/advanced/stack/
- Expo Router 데이터 로더 (Expo 서버에서 돈다), 2026-11-02 https://docs.expo.dev/router/web/data-loaders/
- Expo 단위 테스트 (jest-expo, RNTL, SDK 58은 Jest 30), 2026-11-02 https://docs.expo.dev/develop/unit-testing/
- Expo Router 테스트 (`renderRouter`, RNTL 14), 2026-10-16 https://docs.expo.dev/router/reference/testing/
- Expo E2E (Maestro, Workflows), 2026-11-18 https://docs.expo.dev/build-reference/e2e-tests/
- Expo 제어 입력 안내, 2026-07-09 https://docs.expo.dev/guides/controlled-components/
- TanStack Query React Native 안내 (focusManager·onlineManager) https://tanstack.com/query/latest/docs/framework/react/react-native
- React Native `DynamicColorIOS` https://reactnative.dev/docs/dynamiccolorios
- RN PR #19687 (제어 입력이 받아쓰기를 끊던 문제 수정) https://github.com/facebook/react-native/pull/19687 , RN 이슈 #44157 https://github.com/facebook/react-native/issues/44157
- Uniwind 문서 https://docs.uniwind.dev/ , 테마 https://docs.uniwind.dev/theming/basics
- NativeWind (v5 시험판 안내) https://www.nativewind.dev/
- Apple 포럼, 로컬 알림 64개 한도 (Apple 직원 답변) https://developer.apple.com/forums/thread/811171
- iOS 27 지원 기종, MacRumors 2026-09-14 https://www.macrumors.com/2026/09/14/ios-27-compatible-iphones/
- Maestro vs Detox 비교 글(2026, 업체 글 포함, 참고만) https://www.pkgpulse.com/guides/detox-vs-maestro-vs-appium-react-native-e2e-testing-2026
- npm 레지스트리 (2026-11-29 조회): expo 58.1.0, expo-router 58.0.33, react-native 0.88.1, expo-widgets 58.0.30, expo-notifications 58.1.10, expo-haptics 58.0.8, expo-sqlite 58.0.18, @expo/ui 58.0.30, jest-expo 58.0.16, @testing-library/react-native 14.1.0, @tanstack/react-query 5.108.4, eas-cli 27.11.0, nativewind 4.2.7 (5.0.0-rc.1), uniwind 1.14.0, tamagui 3.3.3, react-native-unistyles 3.9.0, react-native-mmkv 4.3.2, @react-native-async-storage/async-storage 3.1.1, detox 20.51.4, expo-template-default 58.0.36 (typescript ~6.0.3, react 19.3.0)

### F.12 컨펌 기록

심바가 컨펌하면 리더십이 채운다. `docs/decisions.md`에도 같은 내용을 적는다. **이 표가 본문과 다르면 이 표가 기준이다.**

| 항목 | 심바 결정 | 날짜 |
|---|---|---|
| Q-APP1 저장소 구조 | 가. 같은 저장소에 `mobile/` (pnpm workspace). 웹을 걷어낼 때 구조를 다시 본다. 별도 저장소 안은 도구 충돌이 F2-01에서 심하면 다시 본다 | 2026-11-29 (decisions.md 138행) |
| Q-APP2 스타일링 | 가. `StyleSheet` + 토큰 파일 | 2026-11-29 (138행) |
| Q-APP3 서버 데이터 | 가. TanStack Query 5 | 2026-11-29 (138행) |
| Q-APP4 일요일 알림 (B2-09) | 가. 전부 로컬 알림. B2-09(서버 발송) 하지 않음 | 2026-11-29 (138행) |
| Q-APP5 빌드 위치 | 가. EAS 클라우드 빌드 + TestFlight 자동 제출. **이어서 정정**: 이 맥은 Xcode 26.4를 못 받으므로 개발용 빌드도 EAS 클라우드(실기기용)로 하고, Maestro는 클라우드 시뮬레이터 빌드를 이 맥 Xcode 26.2 시뮬레이터에 넣는 우회를 F2-01에서 시험한다. SB-01 7번 삭제 | 2026-11-29 (138·140행) |
| Q-APP6 앱 테스트 방식 | 가. jest-expo + Maestro (Maestro는 위 우회가 되는 경우. 안 되면 실기기 확인 목록, 140행) | 2026-11-29 (138·140행) |
| F.3 fe가 정한 항목 | 추천대로 (138행 "모두 fe 추천대로") | 2026-11-29 (138행) |
| 확인 기기의 실기기 | iPhone Duo, 안쪽·바깥 화면 둘 다 맞춘다 (F.7) | 2026-11-29 (141행) |

### F.13 위젯·알림 구현에서 확인한 것 (F2-15·F2-16·F2-17, fe 2026-11-30)

F.3·F.4에서 **미확인**이던 것과 티켓이 "스택 문서에 적어라"고 한 것. 확인 날짜는 2026-11-30, 출처는 표 아래.

| 항목 | 결과 | 근거 |
|---|---|---|
| 위젯을 누르면 특정 화면 (F.3 미확인, design-v2 10.5·8장 22번) | **된다.** `@expo/ui`의 `widgetURL` 수식어(설치한 58.0.30에 있음)로 위젯에 `jipbap://today`를 붙이고, 앱의 `src/app/+native-intent.tsx`가 그 주소를 식단 탭("/")으로 바꾸며 "오늘이 속한 주·오늘"을 보던 주로 만든다. 실기기 확인은 남음 | `@expo/ui` `src/swift-ui/modifiers/widgets.ts`, Expo Router "Customizing links" |
| 위젯이 앱을 열지 않고 바뀌는 방식 (F2-16 2·4·5번) | 앱이 식단을 읽을 때마다 오늘부터 앱이 아는 마지막 날까지 날마다 **00:00, 점심 시각, 17:00, 저녁 시각**(한국 시각)의 칸을 `updateTimeline`으로 넘긴다. WidgetKit은 칸마다 그 칸의 시각에 그린다(TimelineEntry.date: "The date for WidgetKit to render a widget"). 아는 마지막 날 다음 자정 칸은 "받지 못함"(design-v2 10.4). 이번 주와 **다음 주**를 함께 읽으므로 일요일 밤 자정을 넘어도 다음 주 월요일(또는 "식단 없음")이 보인다 | Apple TimelineEntry.date, expo-widgets 58 문서 "Timeline widget" |
| F2-16 5번 "늦어도 언제까지 바뀌나" | 칸의 시각(00:00)이 기준이다. 칸이 바뀌는 것은 앱이 미리 넘긴 타임라인이라 위젯 다시 읽기 예산(하루 40~70번)을 쓰지 않는다. Apple 문서에 "그 시각에서 몇 분 안"이라는 보장 숫자는 없다(**미확인**). 실기기에서 00:30에 바뀌어 있는지 본다 | Apple "Keeping a widget up to date" |
| 앱 밖(웹 화면)에서 오늘 식단이 바뀌면 (F2-16 3번) | **다음에 앱이 앞으로 나올 때** 반영된다(F.3 그대로). 앱이 다시 나타나면 TanStack Query가 이번 주·다음 주를 다시 읽고, 값이 바뀌었으면 타임라인을 다시 넘긴다. 앱이 앞에 있을 때의 다시 읽기는 예산에 들어가지 않는다("The widget's containing app is in the foreground") | Apple "Keeping a widget up to date" |
| iOS 로컬 알림 예약 한도 (F2-17 5번, F.4 미확인) | **앱마다 동시에 맡겨 둘 수 있는 알림 요청 64개.** Apple 직원 답(2026-01): "there is a limit of 64 for how many simultaneous notification requests can be active/pending at one time per app. This is a system limit and there is no way around it." `UNUserNotificationCenter` API 문서 본문에는 숫자가 없다(**문서 원문은 여전히 미확인**). 이 앱은 한 주 최대 평가 14 + 일요일 1 = 15개, 다음 주까지 읽어 둔 때 최대 29개라 한도 안이다. 다시 예약할 때 전부 지우고 다시 넣는다(`rescheduleNotifications`, F2-19·F2-22가 채움) | Apple Developer Forums thread 811171 |
| 원격 알림 권한 | 로컬 알림만 쓰므로 expo-notifications 설정에 `enableRemoteNotifications: false`. 앱에 `aps-environment`(푸시) 권한이 들어가지 않는다(prebuild로 확인) | expo-notifications 58.1.10 config plugin |
| 일요일 알림의 시간대 (F2-22 8번) | **한국 시각 기준.** 알림은 "한국 16:00의 순간"(UTC 07:00)을 날짜 트리거로 예약한다(`mobile/src/time/kst-instant.ts`). 폰의 시간대를 바꿔도 같은 순간에 울린다(폰 시계로는 다른 시각으로 보인다). 서버의 오늘(한국 날짜, B2-01)과 맞춘 선택이다. 실기기 확인은 남음 | expo-notifications `DATE` 트리거(정해진 순간) |
| 앱의 "오늘" (F2-07 7번, qa BUG2-08) | **서버의 한국 날짜를 따른다.** 폰 시계로 정하지 않는다. 앱이 뜨거나 다시 나타날 때 `GET /api/week-to-show`(api-v2 3장)의 `today`로 오늘·보던 주·고른 요일을 정하고(`mobile/src/viewed-week/fetch-week-to-show.ts`), 이 읽기가 실패하면 오늘을 모르므로 오류 화면이다(design-v2 1.3·1.17). 폰의 시간대·시계를 바꿔도 "오늘"은 같다 | design-v2 1.3, api-v2 3장 |
| "싫어하는 재료를 빼지 못함"을 알림 문구에 넣을 수 있나 (F2-22 7번) | **넣을 수 없다.** 로컬 알림은 앱이 미리 문구를 정해 맡기고 울리는 순간에 앱 코드가 돌지 않는다(F.4). 초안이 판정에 실패했는지는 예약 작업(15시)이 돈 뒤에야 서버만 안다. 그래서 알림 문구는 그대로 두고 초안 화면의 "주 안내" 줄로 알린다(design-v2 2.3, 11.1) | F.4 |
| 일요일 알림을 언제 다시 예약하나 (F2-22) | 권한이 허용으로 바뀔 때, 이번 주·다음 주 식단 값이 바뀔 때(확정·새로 짜기 뒤, 앱이 다시 나타나 다시 읽을 때, 날짜가 바뀔 때) 목록 전체를 다시 만든다. 다음 주를 확정하면 다시 만든 목록에서 그 일요일 알림이 빠진다(Q42 A의 "취소"). 이미 온 알림은 그대로다 | `mobile/src/notifications/notification-schedule-sync.tsx` |
| 평가 요청 알림의 버튼 (F2-19, design-v2 11.2·8장 24번) | **나 방식(앱을 열며 저장)으로 만들었다.** 카테고리 `rating`의 두 버튼에 `opensAppToForeground: true`. 앱이 열리면 그 주·요일로 가고, 다시 읽은 식단의 그 칸 레시피가 알림에 실은 레시피와 같을 때만 저장한다. 가 방식(앱을 열지 않고 저장)은 iOS에서 앱이 꺼진 채 버튼에 반응해 코드를 돌리는 방법이 expo-notifications 문서에 없어(F.4) 쓰지 않았다. 실기기에서 버튼이 보이고 앱이 열리며 저장되는지 확인은 남음 | expo-notifications `setNotificationCategoryAsync` |
| 위젯 확장의 서명 | expo-widgets 설정이 위젯 확장(`com.jhs851.jipbap.ExpoWidgetsTarget`)과 앱 그룹(`group.com.jhs851.jipbap`)을 만들고 EAS의 `appExtensions`에 등록한다. 실기기용 빌드(개발용·운영)는 EAS가 이 확장의 프로비저닝 프로파일과 앱 그룹을 Apple에 새로 만든다(처음 한 번 Apple 계정 로그인이 필요할 수 있다, **미확인**) | expo-widgets `plugin/src/ios/withEasConfig.ts` |

- 출처 (2026-11-30 확인): Apple TimelineEntry.date (developer.apple.com/documentation/widgetkit/timelineentry/date), Apple "Keeping a widget up to date" (developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date), Apple Developer Forums "Does UNNotificationRequest have a 64-notification scheduling limit?" (developer.apple.com/forums/thread/811171), Expo Widgets SDK 58 문서 (docs.expo.dev/versions/v58.0.0/sdk/widgets, 2026-11-03 수정), Expo Router "Customizing links" (docs.expo.dev/router/advanced/native-intent, 2026-09-25 수정).

### F.14 AI 잠금 풀기 값을 두는 곳 (F2-23 6번, fe 2026-11-30)

| 항목 | 선택 | 이유 | 버린 대안 |
|---|---|---|---|
| 저장소 | `expo-secure-store` 58.0.3 (iOS Keychain). 리더십 결정 | Keychain 항목은 그 앱(번들 ID·팀)만 읽는다. 다른 앱과 파일 공유·백업 파일의 일반 영역(앱 문서 폴더)에 들어가지 않는다 | `expo-file-system` 파일(F.3의 보던 주처럼): 앱 문서 폴더라 iTunes·Finder 백업 파일의 일반 영역에 평문으로 들어간다 |
| 접근 등급 | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (iOS `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`) | 아이폰 잠금이 풀린 동안만 읽히고, 다른 기기로 옮겨 가지 않는다(iCloud 키체인·다른 기기 백업 복원에 따라가지 않음). 새 아이폰에서는 코드를 다시 넣는다 (Q24는 "그 기기에서") | `AFTER_FIRST_UNLOCK`(잠긴 화면에서도 읽힘. 앱이 잠긴 화면에서 AI를 부를 일이 없다), `WHEN_UNLOCKED`(백업 복원으로 다른 기기에 따라간다) |
| 무엇을 두나 | 서버가 준 풀기 값(`unlockKey`, api-v2 9.2)과 "다시 잠김" 표시. **잠금 코드 자체는 두지 않는다** (F2-23 5번) | 값이 새어도 코드를 바꾸면 끝난다 (api-v2 9.2) | 코드를 두고 매번 보내기 |
| 모듈이 없는 빌드 | `requireOptionalNativeModule("ExpoSecureStore")`로 알아채고 불러오지 않는다(불러오기만 해도 앱이 멈춘다). 그 빌드에서는 늘 잠김이고, 맞는 코드를 넣어도 "저장하지 못했습니다" (리더십 결정, sf-symbol과 같은 방식) | 2026-11-30까지의 시뮬레이터 빌드에는 없다. 실기기 개발용 빌드는 2026-11-30 새로 만든 빌드부터 있다 | - |
| 코드 | `mobile/src/ai-lock/ai-lock-storage.ts` 한 파일. 바꾸려면 이 파일만 고친다 | - | - |

- 앱을 지웠다 다시 설치해도 Keychain 항목은 남을 수 있다(iOS 동작). 그 아이폰에서는 다시 설치해도 풀린 채일 수 있다. Maestro 흐름은 `clearKeychain`으로 지우고 시작한다.
- 출처: Apple "kSecAttrAccessibleWhenUnlockedThisDeviceOnly" (developer.apple.com/documentation/security/ksecattraccessiblewhenunlockedthisdeviceonly), Expo SecureStore SDK 58 (docs.expo.dev/versions/v58.0.0/sdk/securestore). 이번 작업에서 웹으로 다시 열어 보지 못했다(설치한 패키지의 타입 주석 `WHEN_UNLOCKED_THIS_DEVICE_ONLY`로 등급 이름과 뜻만 확인). **미확인**: 위 두 문서 원문 재확인.

### F.15 카메라 찍기·사진 고르기: 라이브러리·판·HEIC·EXIF·권한 (F3-65 0번·F3-68 1·5번, fe-바4 제안 2026-12-12, **컨펌됨 (심바, 2026-12-12, A)**)

design-v3 60장(D3-35)의 "사진으로 채우기"와 api-v3 15장(B3-70 `POST /api/ingredients/nutrition-photo`)을 앱에서 잇는 새 네이티브 모듈의 스택이다. **컨펌됨 (심바, 2026-12-12, Q-P1 A: `expo-image-picker` 58.0.10 + `expo-image-manipulator` 58.0.16).** 구현(F3-65·F3-67·F3-68)은 리더십이 맡길 때 시작한다. 조사는 설치 없이 했다(`mobile/`은 건드리지 않음): Expo SDK 58 문서, Expo API의 SDK 58 권장 판, 설치된 `expo` 58.1.0의 `bundledNativeModules.json`, Expo 저장소 `sdk-58` 가지의 iOS 소스(Swift)와 config plugin 소스, 설치된 `@expo/config-plugins` 58.0.14, Apple 문서, main에서 만든 iOS 프로젝트(`expo prebuild` 결과, 스크래치패드)의 `Podfile.lock`·entitlements·`PrivacyInfo.xcprivacy`. 기준은 E.15와 같다: **로컬 네이티브 빌드를 접었으므로(decisions 396행) 네이티브 코드는 1월 빌드의 EAS에서 처음 컴파일된다 → "남이 같은 조합으로 컴파일해 본 판, 우리 Swift는 가장 적게".**

#### F.15.1 고른 것 (추천안 = Q-P1 A)

| 항목 | 선택 | 근거 |
|---|---|---|
| 찍기·고르기 | **`expo-image-picker` 58.0.10** (정확한 판 고정, 레포 관례) | Expo API `api.expo.dev/v2/sdks/58.0.0/native-modules` = `~58.0.10`, 설치된 `expo` 58.1.0의 `bundledNativeModules.json`도 `~58.0.10`, npm의 58 줄 최신도 58.0.10(2026-10-01). 찍기는 iOS 시스템 카메라(`UIImagePickerController`), 고르기는 iOS 시스템 사진 고르기(`PHPickerViewController`, 한 장) — design 60.2 "카메라·사진 고르기 화면은 시스템 것"과 그대로 맞는다. 자르기(`allowsEditing`)는 쓰지 않는다(60.2) |
| 줄이기·JPEG로 바꾸기·회전 반영·정보 떼기 | **`expo-image-manipulator` 58.0.16** | Expo API·`bundledNativeModules.json` = `~58.0.16`, npm 58 줄 최신 58.0.16(2026-10-28). HEIC를 읽고, 회전을 그림에 반영하고, 긴 변을 줄이고, JPEG로 새로 만든다(F.15.2) |
| 같은 조합을 누가 컴파일했나 | Expo 저장소 `sdk-58` 가지의 `apps/native-component-list`가 두 패키지를 모두 쓰고 `react-native` 0.88.2다(Expo가 SDK 58 시험에 쓰는 앱). 우리는 RN 0.88.1 | E.15.1과 같은 판단 |
| 따라 들어오는 네이티브 | `expo-image-loader`(~58.0.3, 두 패키지의 의존성), manipulator의 podspec 의존성 **`SDWebImageWebPCoder` → `SDWebImage/Core` ~5.17, `libwebp` ~1.0** | main의 `Podfile.lock`(prebuild)에 셋 다 아직 없다 → 새 pod 다섯 개: ExpoImagePicker, ExpoImageManipulator, ExpoImageLoader, SDWebImage(+WebPCoder), libwebp. SDWebImage는 WebP 저장용이고 우리는 JPEG만 쓴다 — 이것이 Q-P1 B를 따로 둔 이유다 |
| 액션 시트 | RN 기본 `ActionSheetIOS` | 새 모듈 아님. design 60.0 "fe가 고름" |
| 설정 열기 | RN 기본 `Linking.openSettings` | 새 모듈 아님. 51.6과 같음 |
| 보낸 뒤 임시 파일 지우기 | 이미 있는 `expo-file-system` 58.0.15 | 두 모듈은 앱 캐시 폴더(`ImagePicker/`, `ImageManipulator/`)에 사본을 남긴다. 보낸 뒤(성공·실패·그만두기 모두) 둘 다 지운다 — 60.8 "찍은 사진은 집밥에 저장하지 않습니다"를 기기 안에서도 지키기 위해서다 |

**버린 대안**

| 대안 | 버린 이유 |
|---|---|
| `expo-image-picker`만 (줄이기 없이) | ① 줄이는 옵션이 없다. 찍은 사진은 원래 크기 JPEG(48MP 카메라 기본 24MP 등)라 3 MiB 한도(api-v3 15.3)를 넘기 쉽다. ② 고르기는 기본 설정에서 **HEIC 원본 파일을 그대로 복사**한다(소스 `MediaHandler.swift` fast path, `ImageUtils.readDataAndFileExtension`의 `heic` → `.heic`). `base64: true`로 JPEG를 받을 수는 있지만 크기는 그대로다. 두 가지 모두 서버가 받지 못한다 |
| `expo-camera` 58.0.14 (앱이 그리는 카메라 화면) | 카메라 화면·셔터·미리보기를 우리가 그려야 한다. design 60.2는 시스템 카메라다. 고르기는 따로 image-picker가 또 필요하다. 바코드 읽기 등 쓰지 않는 네이티브가 크다 |
| `react-native-image-picker`, `react-native-vision-camera` 등 Expo 밖 라이브러리 | Expo SDK 58 권장 목록 밖이라 `expo install --check`의 판 확인을 못 받고, SDK 58과 같이 컴파일한 기록을 찾을 이유가 없다. Expo 모듈로 다 된다 |
| 사진 고르기에 `preferredAssetRepresentationMode: "compatible"`(iOS가 HEIC를 JPEG로 바꿔 줌) | 크기는 그대로라 어차피 줄여야 한다. 줄이는 단계에서 JPEG가 되므로 두 번 바꿀 일이 없다 |

#### F.15.2 보내는 사진 만드는 순서 (F3-65 3번, design 60.2, api-v3 15.3·15.5)

be가 실제 AI 확인에 쓴 사진(api-v3 15.7: HEIC → JPEG 품질 85, 긴 변 1568 px, 회전 반영, 메타데이터 없음, 226 KB)과 같게 만든다.

1. **찍기**: `requestCameraPermissionsAsync()`(F.15.3) → `launchCameraAsync({ mediaTypes: ["images"], quality: 1, exif: false, base64: false })`. 소스상 카메라 사진은 `originalImage.fixOrientation()`으로 **세운 그림**을 JPEG(`jpegData`)로 쓴다 → `.jpg`. Expo 문서: "On iOS, camera-captured images do not include GPS tags".
2. **고르기**: `launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false, base64: false })`(`allowsMultipleSelection` 기본 false = 한 장). 소스상 기본값(`preferredAssetRepresentationMode` Swift 기본 `.current`, `quality` 1)이면 **원본 파일을 그대로 복사**한다 → HEIC면 `.heic`, 위치 정보(EXIF GPS)·회전 정보가 **그대로 들어 있다**. 그래서 3번이 꼭 필요하다.
3. **줄이고 JPEG로**: `ImageManipulator.manipulate(uri, { maxWidth: 1568, maxHeight: 1568 })` → `renderAsync()` → `saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true })`.
   - HEIC 읽기: 로컬 파일은 ImageIO(`CGImageSourceCreateWithURL`)로 읽는다 — iOS가 HEIC를 푼다.
   - 회전: 줄이는 길(`CGImageSourceCreateThumbnailAtIndex` + `kCGImageSourceCreateThumbnailWithTransform: true`)이 EXIF 회전을 **그림에 굽는다**("Bake the EXIF orientation into the pixels"). 1568보다 작아 줄이지 않는 길은 `UIImage(data:)` 뒤 `manipulate`가 늘 붙이는 `ImageFixOrientationTransformer`가 세운다. 어느 길이든 결과 그림은 서 있다.
   - 정보 떼기: 저장은 `UIImage.jpegData(compressionQuality:)`로 **풀어 놓은 그림(CGImage)에서 JPEG를 새로 만든다**. 원본의 EXIF·GPS·XMP 사전을 넘기는 코드가 없다(`imageData(from:format:compression:)`, `saveImage`). 그래서 위치 정보가 따라가지 않는다고 판단한다 — **실제 결과 파일의 바이트는 F3-65에서 확인한다**(F.15.6). 서버도 한 번 더 뗀다(api-v3 15.5, 이중 장치).
   - 크기: 긴 변 1568 px, 품질 0.85 → 보통 수백 KB(be 두부 226 KB). base64로 약 4/3배가 돼도 본문 4.3 MB·사진 3 MiB 한도 안이다. 메모리: `maxWidth/maxHeight`를 주면 원본 전체를 풀지 않고 줄이며 읽는다(문서 "reduces peak memory use for large photos").
4. **보내기**: `{ unit, photo: { mediaType: "image/jpeg", base64 } }`. PNG로 보낼 일은 없다(늘 JPEG로 새로 만든다).
5. **지우기**: 1·2의 사본과 3의 결과 파일을 `expo-file-system`으로 지운다.

#### F.15.3 권한 설정 (F3-68 1번, design 60.8)

`app.json`의 `plugins`에 더한다(1월 빌드에 들어감):

```json
[
  "expo-image-picker",
  {
    "cameraPermission": "포장지의 영양성분표를 찍어 AI로 재료 영양 값을 읽을 때 카메라를 씁니다. 찍은 사진은 집밥에 저장하지 않습니다.",
    "photosPermission": "앨범에서 고른 영양성분표 사진을 AI로 읽어 재료 영양 값을 채울 때 씁니다. 고른 사진은 집밥에 저장하지 않습니다.",
    "microphonePermission": false
  }
]
```

- 문구는 D3-35 5번(60.8 표) 그대로다. `expo-image-manipulator`에는 config plugin이 없다(`app.plugin.js` 없음) — 넣을 것 없음.
- **마이크 문구 빼기**(60.8 "마이크 권한은 넣지 않는다"): 플러그인은 값을 주지 않으면 `NSMicrophoneUsageDescription`에 영어 기본 문구를 **넣는다**. `false`를 주면 `@expo/config-plugins`의 `applyPermissions`가 Info.plist에서 그 키를 **지운다**(설치된 58.0.14 `build/ios/Permissions.js`: `permissions[permission] === false` → `delete infoPlist[permission]`). 문서의 `false` 설명은 Android(`RECORD_AUDIO` 막기)만 말하지만, iOS에서도 지우는 것을 소스로 확인했다. 마이크는 동영상 찍기에서만 검사한다(`requiresMicrophonePermission`), 우리는 사진만이다.
- `NSCameraUsageDescription`은 반드시 있어야 한다: 소스의 `CameraPermissionRequester`는 키가 없으면 `RCTFatal`(앱 멈춤)이다. 플러그인이 넣으므로 문제없다.
- `NSPhotoLibraryAddUsageDescription`은 넣지 않는다(앨범에 저장하지 않음, 60.8). 플러그인도 이 키를 다루지 않는다.

**사진 고르기에 권한 창이 뜨는가 (F3-68 1번) — 소스·문서로는 "뜨지 않는다", 시뮬레이터 확인은 F3-68에서**

- `launchImageLibraryAsync`는 `allowsEditing`이 거짓이면 `PHPickerViewController`(`PHPickerConfiguration(photoLibrary: .shared())`, 한 장)를 띄운다(`ImagePickerModule.swift` `launchImagePicker` → `launchMultiSelectPicker`). 사진(이미지) 처리 길(`handleImage(from: PHPickerResult)`)은 `NSItemProvider`로만 읽고 **사진 보관함 권한을 요청하지도 확인하지도 않는다**. 권한 상태를 보는 곳은 동영상 길(`handleVideo`)뿐이고, 거기서도 상태를 읽기만 한다.
- Apple "Delivering an enhanced privacy experience in your photos app": PHPicker를 쓰면 "The user doesn't need to explicitly authorize your app to select photos". Expo 문서: "No permissions request is necessary for launching the image library" ("Requires `Permissions.MEDIA_LIBRARY` on iOS 10 only" — 우리 최소 iOS는 그보다 훨씬 높다). 60.8이 말한 "원본 HEIC를 그대로 받으면 권한을 묻는 경우"는 Expo 문서상 **동영상**(`videoExportPreset: Passthrough`) 이야기이고 사진은 해당 없다.
- 그래도 `photosPermission` 문구는 넣는다(60.8 결정). 넣지 않아도 플러그인이 영어 기본 문구를 넣으므로, 넣는다면 한국어여야 한다. 뜨지 않으면 화면에 나올 일이 없는 문구다.
- 이 결과는 **iOS 판과 무관하게** PHPicker의 동작이다(iOS 14부터). 1월 빌드의 iOS 27 시뮬레이터에서 실제로 뜨지 않는지 F3-68에서 본다.

**카메라 권한 흐름 (F3-68 2~4번)**

- `launchCameraAsync`는 권한이 없으면 창을 띄우지 않고 `MissingCameraPermissionException`으로 거절한다(소스). 그래서 "사진 찍기"를 누르면 먼저 `requestCameraPermissionsAsync()`(처음이면 iOS 권한 창) → `granted`면 카메라, 아니면 60.8 알림 줄 + **아이폰 설정 열기**.
- 설정에서 켜고 돌아오면 `AppState`가 `active`가 될 때 `getCameraPermissionsAsync()`로 다시 읽어 알림 줄을 없앤다(60.8). iOS는 카메라 권한을 바꾸면 앱을 다시 시작시킬 수 있다(일반 iOS 동작) — 그 경우에도 폼 입력은 4.6 그대로다(**미확인**, 1월 빌드 실기기).
- **시뮬레이터(카메라 없음)**: 소스의 `launchLegacyImagePicker`는 `UIImagePickerController.isSourceTypeAvailable(.camera)`를 보지 않고 `sourceType = .camera`를 넣는다. UIKit은 카메라가 없는 기기에서 이 값을 넣으면 예외를 던지는 것으로 알려져 있어 **앱이 멈출 수 있다**(**미확인**). 60.8의 "이 기기에서는 카메라를 쓸 수 없습니다" 줄을 보이려면 카메라를 열기 **전에** JS에서 카메라 없음을 알아야 한다. 새 모듈 없이(설치된 것으로) 알아내는 방법은 F3-68 구현 때 정하고, 새 모듈이 필요해지면 멈추고 보고한다.

#### F.15.4 새 entitlement·privacy manifest·App Privacy (F3-65 0번, F3-68 5번)

- **새 entitlement: 없다.** iOS에서 카메라·사진 고르기는 Info.plist 사용 목적 문구만 필요하다. Apple "Requesting authorization to capture and save media": 카메라는 `NSCameraUsageDescription` 키, entitlement는 "In macOS, you also need to enable the following entitlements"(macOS만). `expo-image-picker` 플러그인은 `withInfoPlist`(사용 목적 문구)와 Android 설정만 고치고 entitlements를 건드리지 않는다(플러그인 소스). manipulator는 플러그인이 없다. 지금 앱의 entitlements(prebuild): `applesignin`, `healthkit`, `application-groups` — 그대로다.
  - 그래서 **이 모듈 때문에 대화 모드 빌드(decisions 336행)가 필요하지는 않다.** 프로비저닝 프로파일의 기능 목록이 바뀌지 않는다. 다만 1월 빌드에 같이 들어가는 다른 것(웹뷰·`web-data-store` 등, E.15)의 판단은 그쪽 절을 따른다.
- **privacy manifest(`PrivacyInfo.xcprivacy`)**: Expo는 앱의 manifest를 모든 pod의 것과 합쳐 만든다.
  - `expo-image-picker`·`expo-image-manipulator` iOS 소스에는 자기 `PrivacyInfo.xcprivacy`가 없고, 이유를 적어야 하는 API(UserDefaults, 파일 시각, 부팅 시각, 남은 용량, 활성 키보드)를 쓰지 않는다(`sdk-58` 소스 검색. 파일 크기는 `fileSizeKey`로 읽어 해당 없음).
  - `SDWebImage`는 자기 manifest에 **파일 시각(`NSPrivacyAccessedAPICategoryFileTimestamp`, `C617.1`)** 하나를 적는다(SDWebImage 저장소 `WebImage/PrivacyInfo.xcprivacy`). 지금 앱 manifest(prebuild)에 이미 `FileTimestamp` `C617.1`이 있다 → **새 종류·새 이유 없음.** 수집 데이터(`NSPrivacyCollectedDataTypes`)는 비어 있고 추적 없음. SDWebImage는 Apple의 "흔히 쓰는 서드파티 SDK" 목록에 있어 manifest·서명이 필요한 SDK인데, pod이 manifest를 함께 싣는다(서명 확인은 **미확인**, 1월 빌드 업로드 때 App Store Connect 경고로 보임).
- **App Privacy(App Store Connect) — po(PO3-08·PO3-10)에게 넘길 것**: 기기 권한(카메라)은 App Privacy 항목이 아니다. 바뀔 수 있는 것은 **사진 데이터**: 사진이 기기를 떠나 서버를 거쳐 Anthropic으로 가고, 집밥 서버는 저장하지 않는다(api-v3 15.5). Apple 정의의 "수집"(실시간 처리에 필요한 시간보다 오래 남김)에 드는지는 Anthropic 쪽 보관(처리방침 4장)에 달려 있어 po가 판단한다(design 60.11과 같음). 기기 안 사본은 F.15.2 5번대로 지운다. F3-66 3번 개인정보 보고서와의 대조는 1월 빌드 업로드 뒤다.

#### F.15.5 1월 빌드에 들어간다 (F3-65 0번)

- 두 모듈은 네이티브라 **지금 앱(빌드 8)에는 없고, JS만 바꾸는 길로 켤 수 없다.** 1월 빌드(decisions 428행: 묶음 바의 새 기능을 모두 넣고 한 번만 빌드)에 들어간다. 그 빌드의 다른 새 네이티브(E.15: `react-native-webview`, 로컬 `web-data-store`)와 함께 EAS에서 처음 컴파일된다.
- 빌드 8에서 사진으로 채우기 칸은 보이지 않게 한다: `requireOptionalNativeModule("ExponentImagePicker")`·`("ExpoImageManipulator")`가 없으면 칸을 그리지 않는다(F.14 Keychain 모듈과 같은 방식, 불러오기만 해도 앱이 멈추는 것을 피함). 1단계 서버(B3-71)도 빌드 8의 사진 요청을 받지 않으므로 둘이 맞는다.
- 1월 빌드 전에 앱 밖에서 볼 수 있는 것(F3-65·F3-68 안에서): `npx expo install --check`의 두 줄, `expo prebuild` 뒤 Info.plist에 카메라·사진 문구가 D3-35 5번 그대로이고 **마이크 키가 없음**, `Podfile.lock`에 새 pod 다섯이 잡힘(`pod install`은 HTTP/1.1 길, E.15.6), `expo export --platform ios`, jest(권한 거부·설정 다녀옴·빌드 8에서 칸 없음·임시 파일 지움). 시뮬레이터에서 사진 고르기·HEIC·권한 창 없음·결과 파일에 EXIF 없음은 **1월 빌드의 시뮬레이터 빌드가 나온 뒤**(F3-65 4번, F3-68 6번).
- 앱 안에서만 보이는 것(1월 빌드 실기기, SB3-04 3번 ⑤): 카메라 권한 창과 실제 찍기, 거부 → 설정 → 돌아와 찍기, 찍은 사진이 서서 읽히는가.

#### F.15.6 심바 컨펌 질문

| # | 질문 | 선택지 | 추천과 트레이드오프 |
|---|---|---|---|
| Q-P1 | 사진을 줄이고 JPEG로 바꾸고 정보를 떼는 데 무엇을 쓰나 (찍기·고르기는 셋 다 `expo-image-picker` 58.0.10) | **A. `expo-image-manipulator` 58.0.16** / B. 우리 로컬 Expo 모듈 하나(`mobile/modules/` 아래, Swift 약 40줄: ImageIO로 줄이며 회전 굽기 + `CGImageDestination`으로 메타데이터 없이 JPEG) / C. `expo-camera` 58.0.14로 앱이 카메라 화면을 그리고 + A | **A 추천.** Expo가 SDK 58 시험 앱에서 같이 컴파일하는 판이라 한 번뿐인 1월 빌드의 컴파일 위험이 가장 작고, 우리 Swift가 늘지 않는다. 대가: 쓰지 않는 WebP용 `SDWebImage`·`libwebp`(C 라이브러리) pod이 따라와 빌드가 조금 길어지고 앱이 조금 커진다(크기 **미확인**). 정보 떼기가 "새로 만든 JPEG라 원본 정보가 따라가지 않는다"는 소스 판단이라 결과 파일로 확인해야 한다. **B**: 서드파티 pod이 없고 "메타데이터를 넣지 않는다"를 우리 코드로 직접 보장한다. 대신 이 Mac에서 컴파일하지 못하는 우리 Swift가 1월 빌드에 하나 더 들어가(이미 `web-data-store`가 있음) 틀리면 빌드 전체가 실패한다. **C**: design 60.2(시스템 카메라)와 다르고 카메라 화면을 새로 만들어야 해 반나절 티켓에 맞지 않는다 |

나머지(F.15.1~F.15.5)는 fe가 정했다. 사진 고르기 권한 문구를 넣는 것, 마이크 문구를 빼는 것, 정확한 판 고정은 design 60.8과 레포 관례를 따른 것이라 질문하지 않는다.

#### F.15.7 미확인

1. 결과 JPEG에 EXIF·GPS가 정말 없는가: 소스상 원본 정보를 넘기지 않지만 실제 바이트는 F3-65에서 본다(위치 정보가 든 사진을 시뮬레이터에 넣고 결과 base64의 APP1을 검사). 서버가 한 번 더 떼므로 새도 AI로 가지는 않는다(api-v3 15.5).
2. 사진 고르기에 권한 창이 뜨지 않는가: 소스·Apple·Expo 문서로는 뜨지 않음. iOS 27 시뮬레이터에서 F3-68 1번으로 확인.
3. 시뮬레이터에서 `launchCameraAsync`가 앱을 멈추는가, 새 모듈 없이 카메라 없음을 알 수 있는가(F.15.3).
4. 두 모듈과 SDWebImage·libwebp가 EAS(Xcode 27.1)에서 컴파일되는가: 이 Mac에서는 못 본다(decisions 396행). Expo `native-component-list`가 RN 0.88.2로 같이 쓰는 것까지가 근거다. 두 패키지 GitHub 이슈의 iOS 빌드 실패는 찾아보지 않았다.
5. 새 pod 때문에 앱이 얼마나 커지는가.
6. SDWebImage manifest·서명이 App Store Connect 업로드에서 경고 없이 지나가는가.
7. 카메라 권한을 설정에서 바꾼 뒤 iOS가 앱을 다시 시작하는가, 그때 폼이 어떻게 되는가(실기기).
8. pnpm에서 `expo-image-loader`(두 패키지의 의존성)가 자동 연결로 잡히는가: Expo는 SDK 54부터 전이 의존성 네이티브 모듈을 잡는다고 보지만 `Podfile.lock`으로 확인한다(F.15.5).

#### F.15.8 출처 (2026-12-12 확인)

- Expo ImagePicker SDK 58 문서 `docs.expo.dev/versions/v58.0.0/sdk/imagepicker/` (2026-09-15 수정): 권장 판 ~58.0.10, 플러그인 옵션, "No permissions request is necessary for launching the image library", "On iOS, camera-captured images do not include GPS tags", iOS 시뮬레이터에 카메라 없음.
- Expo ImageManipulator SDK 58 문서 `docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/` (2026-09-15 수정): 권장 판 ~58.0.16, `manipulate`·`saveAsync`(`format` 기본 JPEG, `compress`, `base64`), `maxWidth`/`maxHeight` 읽기 옵션. 메타데이터·회전·HEIC는 문서에 없어 소스로 확인했다.
- Expo API `api.expo.dev/v2/sdks/58.0.0/native-modules`: `expo-image-picker` `~58.0.10`, `expo-image-manipulator` `~58.0.16`, `expo-camera` `~58.0.14`. 설치된 `mobile/node_modules/expo/bundledNativeModules.json`도 같다. npm: 58.0.10(2026-10-01), 58.0.16(2026-10-28)이 58 줄 최신.
- Expo 저장소 `sdk-58` 가지 소스: `packages/expo-image-picker/ios/ImagePickerModule.swift`·`MediaHandler.swift`·`ImageUtils.swift`·`ImagePickerPermissionRequesters.swift`·`ImagePickerOptions.swift`·`plugin/src/withImagePicker.ts`·`package.json`(58.0.10)·`CHANGELOG.md`, `packages/expo-image-manipulator/ios/ImageManipulatorModule.swift`·`ImageManipulatorUtils.swift`·`ImageDownsampling.swift`·`ExpoImageManipulator.podspec`·`package.json`(58.0.16), `apps/native-component-list/package.json`.
- 설치된 `@expo/config-plugins` 58.0.14 `build/ios/Permissions.js` (`false`면 Info.plist 키 삭제).
- SDWebImage 저장소 `WebImage/PrivacyInfo.xcprivacy`, SDWebImageWebPCoder `SDWebImageWebPCoder.podspec`(0.15.0, `SDWebImage/Core ~> 5.17`, `libwebp ~> 1.0`).
- Apple "Requesting authorization to capture and save media"(AVFoundation), Apple "Delivering an enhanced privacy experience in your photos app"(PhotoKit).
- main에서 만든 iOS 프로젝트(prebuild, 스크래치패드 `ios-from-main`): `Podfile.lock`, `app/*.entitlements`, `app/PrivacyInfo.xcprivacy`. 웹뷰가 들어가기 전 상태일 수 있다.

#### F.15.9 F3-65 구현 결과 (fe-바4, 2026-12-13)

- **의존성**: `mobile/package.json`에 `expo-image-picker` 58.0.10·`expo-image-manipulator` 58.0.16(정확한 판). `pnpm-lock.yaml`에 두 패키지와 `expo-image-loader`가 더해졌다. `npx expo install --check`에 두 줄이 나오지 않는다(권장 판과 같음). **네이티브 모듈이라 1월 EAS 빌드에서 처음 들어간다. 그 전 빌드(빌드 8·지금 시뮬레이터 앱)에서는 칸이 보이지 않는다.**
- `app.json` 플러그인은 F.15.3 그대로 넣었다. `npx expo config --type introspect`로 본 결과: `NSCameraUsageDescription`·`NSPhotoLibraryUsageDescription`이 60.8 문구 그대로, `NSMicrophoneUsageDescription` **없음**, entitlements는 `application-groups`·`healthkit`·`applesignin` 그대로(새 것 없음).
- 칸 숨김: `nativeAvailability.photoFill` = `ExponentImagePicker`와 `ExpoImageManipulator`가 모두 있을 때. 두 모듈은 부를 때 `require`한다(`mobile/src/photo-fill/take-photo.ts`).
- **카메라 없음 알기 (F.15.3·F.15.7 3번)**: 이미 든 `expo-application`의 `getIosApplicationReleaseTypeAsync()`가 `SIMULATOR`면 카메라를 열지 않고 60.8 "이 기기에서는 카메라를 쓸 수 없습니다" 줄. 새 모듈은 필요 없었다. 그래서 시뮬레이터에서 `launchCameraAsync`를 부르지 않는다(멈출 수 있는 길을 피함, 멈추는지 자체는 여전히 **미확인**).
- 액션 시트: 이미 있는 `showOptionsSheet`(`ActionSheetIOS`). `ActionSheetIOS`는 항목 아이콘을 그리지 못해 60.0 표의 `camera`·`photo.on.rectangle` 아이콘이 시트에 없다(designer 판단 필요, F3-65 보고).
- 임시 파일: 고른·찍은 사본과 줄인 JPEG를 base64를 읽은 뒤 `expo-file-system` `File.delete()`로 지운다(성공·실패 모두, 그만두기 전에 이미 지움).
- 시간 한도: `timeout.photoRead` 60초(새 토큰). 서버는 50초.
- Maestro: 앱 변형 `photo`(`EXPO_PUBLIC_E2E_FAKE_PHOTO=1`)가 네이티브 대신 16 px JPEG를 쓴다(`mobile/src/photo-fill/e2e-fake-photo.ts`, 사진 찍기는 카메라 없음). 운영·EAS 빌드에는 값이 없다. 판독 답은 E2E 서버의 가짜 AI 대본(`e2e/ai-scripts/f3-65.json`, 단위마다 다른 답).
- 아직 못 본 것(1월 시뮬레이터 빌드·실기기): 실제 사진 고르기, HEIC → JPEG, 결과 JPEG에 EXIF·GPS가 없는지(F.15.7 1번), 사진 고르기에 권한 창이 없는지(F.15.7 2번), 실제 찍기.

#### F.15.10 F3-68 카메라·사진 권한 확인 결과 (fe-바4, 2026-12-14)

1. **권한 창 문구 (1번)**: `npx expo config --type introspect`의 `ios.infoPlist`에서 `NSCameraUsageDescription`·`NSPhotoLibraryUsageDescription`이 design-v3 60.8 표 문구와 글자 하나까지 같다. `NSMicrophoneUsageDescription`은 없다(`microphonePermission: false`). `NSPhotoLibraryAddUsageDescription`도 없다(앨범에 저장하지 않음).
2. **사진 고르기에 권한 창이 뜨는가 (1번, 코드로 본 결과)**: `expo-image-picker` 58.0.10의 `launchImageLibraryAsync`는 `allowsEditing: false`이면 `PHPickerViewController`(iOS 14+)를 띄우고(`ios/ImagePickerModule.swift` `launchImagePicker` → `launchMultiSelectPicker`), 그 길에서 `PHPhotoLibrary.requestAuthorization`을 부르지 않는다(권한 요청은 `requestMediaLibraryPermissionsAsync`에만 있고 앱은 부르지 않는다). 사진 정보는 `exif: false`, `mediaTypes: ["images"]`라 라이브 사진의 `PHAssetResource` 길도 타지 않는다. **그래서 권한 창이 뜨지 않을 것으로 본다.** 실제로 뜨지 않는지는 네이티브 모듈이 든 빌드(1월 시뮬레이터 빌드·실기기)에서 **미확인**이다. 뜨더라도 문구는 60.8 그대로다(1번).
3. **찍기 (2·3·4번)**: 처음 **사진 찍기** → `requestCameraPermissionsAsync`(iOS 권한 창) → 허용이면 `launchCameraAsync`. 거부·설정에서 꺼 둠이면 `camera_denied` → 60.8 알림 줄과 **아이폰 설정 열기**(`Linking.openSettings`), 앱이 다시 나타날 때(`AppState` `active`) `getCameraPermissionsAsync`로 다시 읽어 허용이면 줄을 지운다. 사진 고르기는 카메라 권한과 상관없이 그대로 된다. jest(`mobile/src/photo-fill/photo-fill.test.tsx` F3-68 묶음)로 거부 줄·설정 열기·돌아와 지워짐·고르기 그대로를 확인했다. 실제 권한 창과 실제 찍기는 1월 빌드 실기기(SB3-04 3번 ⑤) 몫으로 **미확인**.
4. **시뮬레이터 (6번)**: 카메라가 없어 **사진 찍기**는 카메라를 열지 않고 "이 기기에서는 카메라를 쓸 수 없습니다" 줄(Maestro `f3-65` 캡처 `f3-65-no-camera`). 지금 시뮬레이터 앱(빌드 8 네이티브)에는 두 모듈이 없어, Maestro는 가짜 사진 변형으로만 돈다 — 시뮬레이터에서 권한 창 자체는 **미확인**(1월 시뮬레이터 빌드에서 처음 볼 수 있다).
5. **App Privacy·privacy manifest (5번, PO3-08·PO3-10에 넘김)**:
   - App Privacy: 새로 생기는 수집은 **Photos or Videos**(사진을 AI로 보내 읽음, 저장하지 않음)이고 PO3-10이 이미 더했다(`docs/app-store-connect.md` 1.5). 카메라 권한 자체는 App Privacy 항목이 아니다. 더할 것 없음.
   - privacy manifest: 세 패키지(`expo-image-picker` 58.0.10, `expo-image-manipulator` 58.0.16, `expo-image-loader` 58.0.3)에 `PrivacyInfo.xcprivacy`가 없고, iOS 소스에서 required reason API(`UserDefaults`, 파일 시각, `systemUptime`, 디스크 용량)를 grep으로 찾지 못했다. 앱 `app.json`에 `ios.privacyManifests` 설정도 없다. **앱 쪽에서 privacy manifest에 더할 것은 찾지 못했다.** 최종 판단은 1월 EAS 빌드의 개인정보 보고서(F3-66 3번, Xcode Organizer "Generate Privacy Report")와 대조해 PO3-08이 한다.
6. **EAS 빌드 필요**: 두 모듈은 네이티브라 1월 EAS 빌드에서 처음 들어간다. 그 전 빌드(빌드 8·지금 시뮬레이터 앱)에서는 칸이 보이지 않는다(F.15.9).

---

### F.16 EAS 빌드 기록 (F3-55, C-14, fe 2026-12-14)

래퍼(`mobile/scripts/eas-build.sh`)는 검사한 커밋과 빌드 기록(`eas build:view`의 `gitCommitHash`)의 커밋이 같을 때만 성공으로 끝나고 아래 모양의 한 줄을 찍는다. 운영 빌드(TestFlight에 오르는 것)는 그 줄을 여기에 그대로 옮기고, 끝에 이번 달 횟수(`eas-build.sh count`, n/15)를 붙인다. 다르면 래퍼가 실패로 알리고 그 빌드는 쓰지 않는다(`mobile/README.md` "EAS 빌드 래퍼").

```
기록 줄: <날짜> · <프로필> · 빌드 <id 앞 8자> · 커밋 <검사한 커밋 7자> (검사 = 빌드) · 이번 달 n/15
```

- F3-55에서는 가짜 eas로만 확인했다(`mobile/scripts/eas-build.test.sh`). 실제 빌드로 처음 쓴 것은 F3-66(12월에 함, 505행)이다.

**기록**

```
기록 줄: 2026-12-23 · production · 빌드 0ac58bb9 · 커밋 7183067 (검사 = 빌드) · 이번 달 15/15
```

- 운영 빌드 `0ac58bb9-43ec-4649-8322-a7ab77b9db96`, 빌드 번호 9(8 → 9), 버전 1.0.0, 끝난 시각 2026-12-23 20:14(KST). `--auto-submit`으로 App Store Connect 제출 "Submitted"(제출 `0aa4b765-8417-4ed1-9db8-bffaf568cd39`). 같은 커밋의 시뮬레이터 빌드는 `906c4432-4ec7-4d95-b21c-0d417565b2a2`(`~/jipbap-sim-app/2026-12-23/app.app`).
- 7183067은 5445a41(운영 push 끝) 뒤의 문서 커밋 하나(qa-report-v3)라 앱 내용은 5445a41과 같다. 5445a41로 돌린 첫 시도는 검사하는 사이 7183067이 생겨 래퍼가 올리기 전에 멈췄다(C-14 장치, 빌드 횟수 안 씀). 7183067은 아직 push하지 않았다.
- 15/15는 청구 기준 `eas account:usage jhs851`의 iOS 값이다(빌드 전 13/15). 메모: 래퍼 `count`는 같은 때 17번으로 찍는다 — 실패(ERRORED)한 빌드 2개를 세고 달을 이 맥의 시간대로 나눠 11-30 UTC 빌드 하나가 들어가는 것으로 보인다(추정). 고치지 않았다(리더십 2026-12-23).
- 두 빌드 모두 EAS 기록에 `Resolved "production" environment`, 그 환경의 `EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY`를 불러옴. 운영 ipa와 시뮬레이터 앱 둘 다 Info.plist `CFBundleURLSchemes`에 `kakao` + 32자 스킴, `LSApplicationQueriesSchemes` `kakaokompassauth`·`kakaolink`·`kakaoplus`, JS 번들에 같은 키 1건(키 값은 적지 않는다).
- **TestFlight 90일**: 올린 날 2026-12-23 → 만료 2027-03-23 무렵, 알림 날(+76일) **2027-03-09**. 빌드 8 기준 02-22 알림은 이 날로 바뀐다(F3-66 6번, 리더십 인계).

**시뮬레이터 빌드로 본 것 (F3-66 2번, 가진 캡처만)** — 캡처·흐름 사본 `~/jipbap-captures/f3-66/`

- 카카오톡 공유 (F3-75·QA3-11이 넘긴 것): EAS 시뮬레이터 앱을 JS 번들 교체 없이 그대로 설치하고(maestro.sh `SKIP_APP=1`, 임시 흐름·시작 상태는 저장소에 넣지 않고 지움) iPhone SE (3rd generation), 기본 글자·밝은 화면, 20:06에 돌렸다.
  - "식단 메뉴"에 **"오늘 저녁 카카오톡 공유 / 돼지 목살 구이 + 밥"**이 보이고 누를 수 있다 — **됨** (`f366-01-menu.png`).
  - 카카오톡이 없는 시뮬레이터에서 누르면 카카오 웹 공유가 accounts.kakao.com 로그인 화면으로 열린다. 키 오류 화면은 없다 — **됨** (`f366-03-web-share.png`). 로그인 뒤 카드 보내기 화면은 계정이 없어 **미확인** → 실기기 SB3-04 3번 ⑦.
  - 관찰: 그 웹 화면의 한글이 모두 네모로 나왔다(시뮬레이터 웹 화면 글꼴 문제로 보임, 추정·미확인). 실기기에서 같은지 함께 본다.
- **웹뷰 담기·저장 화면 (D3-36 미확인 줄용, 2026-12-24 밤)** — 캡처 `~/jipbap-captures/f3-66/webview/<모드>/`, 재현 도구 `…/webview/harness/`
  - 방법: 같은 시뮬레이터 앱(`~/jipbap-sim-app/2026-12-23/app.app`)에 maestro.sh가 **HEAD(6147050) JS를 넣어** 돌렸다. 그래서 빌드 9 코드가 아니라 **0aa322f·0d8e2d2(키보드 위 틈 고침)가 들어간 코드**다. 웹뷰가 싣는 쿠팡 주소만 임시 패치로 로컬 가짜 쿠팡(127.0.0.1:9301~9304, 상품 화면은 `extension/e2e/mobile-cart/fixtures/mobile-product.*`)으로 돌렸고, 패치는 표준 검사 worktree에만 걸고 저장소에 넣지 않았다(`harness/fake-coupang.patch`). 실제 쿠팡·실제 AI 접속 없음, 새 EAS 빌드 없음. 시작 상태는 `e2e/app-prepare/f3-73.ts`(2026-12-06).
  - 모드: iPhone 17 Pro Max(Duo 접은 대용) 밝은·어두운·AX5, iPhone SE (3rd generation) 밝은·AX5. 저장 `s00`~`s16`(확인 중·여는 중·상품 아님·상품 아님+키보드·새 상품·1개의 양 없는 판·저장 알림·같은 상품·같은 상품+키보드·메뉴·1개의 양 고치기 키패드/입력/완료·쿠팡 로그인), 담기 `c01`~`c11`(확인·③ 확인 중·③ 진행 판 1·2번째·결과 위/아래·로그인 판·닫은 뒤).
  - 찍음: Pro Max 밝은·어두운·AX5, SE 밝은 — 저장·담기 전부. SE AX5 — 담기 전부, 저장은 `s06b`까지.
  - **SE AX5에서 본 것(고치지 않음, 디자이너 판단)**: ① 1개의 양 판을 끝까지 내려도 "저장" 단추 아래쪽이 화면 밖으로 잘린다(`se-ax5/s06b-amount-panel-scrolled.png`, 자동 누르기가 단추 가운데를 못 눌러 이후 캡처 없음 `x-fail-save-button-cut.png`). ② ③ 진행 판의 안내 문구 "…쿠팡 화면은 누를 수 없습니다."가 화면 아래로 잘린다(`se-ax5/c05-running-1.png`). Pro Max AX5에서는 둘 다 화면 안에 들어온다.
  - 관찰: 키보드 올라온 막대(고친 코드)는 Pro Max에서 약 60pt(`s04`·`s11`, 509행 고친 값과 맞음, 눈대중). 가짜 웹 화면 한글 일부가 네모로 나온다(카카오 웹 공유와 같은 시뮬레이터 글꼴 문제로 보임). 결과 화면의 목살 "크기를 고르지 못해…" 경고는 가짜 상품 화면 탓이다. SE AX5 `s03`은 웹뷰가 아직 비어 있을 때 찍혔다.
  - 못 함: Duo 편 화면·레일(시뮬레이터 없음), 실제 쿠팡 화면 모양·패스키/iOS 암호 제안, 머리 `xmark`가 실기기에서 닫히는지(실제 쿠팡 페이지 필요), 빌드 9 코드 그대로의 키보드 막대(번들을 바꾸지 않으면 가짜 쿠팡 패치를 걸 수 없음), m.coupang 주소 이동(경로가 안 탐).
- **미확인 (이번에 하지 않음)**: QA3-06·QA3-08이 넘긴 웹뷰·카메라 흐름, F3-73 재고 확인 줄 캡처.

**운영 빌드 개인정보 보고서 (F3-66 3번 → PO3-08)**

Xcode Organizer의 "Generate Privacy Report"는 archive가 필요한데 EAS는 ipa를 준다. 그래서 운영 ipa(`0ac58bb9`)를 풀어 안의 `PrivacyInfo.xcprivacy` 23개를 모두 읽어 합쳤다(같은 원천을 읽은 것이지 Xcode 보고서 자체는 아니다).

| 묶음 | 추적 | 이유를 적는 API (이유 코드) | 수집 데이터 |
|---|---|---|---|
| 앱 자신 (`PrivacyInfo.xcprivacy`) | 없음 | UserDefaults(CA92.1·C56D.1), FileTimestamp(C617.1), SystemBootTime(35F9.1) | 없음 |
| React·React Native 의존(boost·folly·glog·SocketRocket, cxxreact·timing, 위젯 확장 안 사본 포함) | 없음 | FileTimestamp(C617.1), UserDefaults(CA92.1), SystemBootTime(35F9.1) | 없음 |
| expo-file-system | 없음 | FileTimestamp(0A2A.1·3B52.1), DiskSpace(E174.1·85F4.1) | 없음 |
| expo-application / expo-constants / expo-notifications | 없음 | FileTimestamp(C617.1) / UserDefaults(CA92.1) / UserDefaults(CA92.1) | 없음 |
| GoogleSignIn | 없음 | UserDefaults(CA92.1) | Name, EmailAddress, PhoneNumber, CoarseLocation, UserID(앱 기능·분석), DeviceID(분석), OtherUsageData(분석), OtherDataTypes(앱 기능·분석) — 모두 linked, 추적 아님 |
| GTMSessionFetcher / GoogleUtilities | 없음 | UserDefaults(CA92.1) / FileTimestamp(C617.1)·UserDefaults(C56D.1) | 없음 |
| **KakaoSDKCommon (새)** | 없음 | UserDefaults(CA92.1) | **OtherDataTypes** (linked, 추적 아님, 앱 기능) |
| Alamofire, AppAuthCore, GTMAppAuth, FBLPromises, Promises | 없음 | 없음 | 없음 |

- `react-native-webview`·사진 모듈(expo-image-picker·manipulator)은 자기 manifest가 없다(F.15.4·E.15와 같음). ipa 안에서 SDWebImage 이름의 manifest는 찾지 못했다(F.15.4가 예상한 것과 다름, 원인 미확인 — 앱 manifest에 같은 FileTimestamp C617.1은 있다).
- PO3-08이 볼 것: 카카오 SDK가 적은 OtherDataTypes(앱 기능)와 App Privacy 입력(PO3-12 4번)의 대조, GoogleSignIn 항목은 전 빌드부터 있던 것. 판단은 po 몫이다.

#### F.16.1 빌드 9 실기기 한 번 안내 (F3-66 4번 = SB3-03 12번 + SB3-04 3번, fe 2026-12-23)

**미리 따라가 본 방법**: 시뮬레이터 빌드 `906c4432`(같은 커밋 7183067의 네이티브)에 E2E 서버·가짜 AI를 붙여 iPhone SE에서 돌렸다(`maestro.sh` — captures/ga-shopping·f3-73-confirm·f3-67·f3-70·f3-45-settings와 레시피 추가 화면 임시 캡처 흐름(저장소에 넣지 않고 지움), 카카오 공유는 EAS JS 번들 그대로). 캡처는 `$TMPDIR` 실행 폴더에만 두었다. 표시:
- 표시 없음: 시뮬레이터 화면에서 그 글자를 직접 봤다.
- **[미리 못 봄]**: 실제 쿠팡(시뮬레이터에서도 실제 쿠팡에 접속하는 것은 심바 허락 사항이라 열지 않았다), 카메라, 카카오톡 앱, TestFlight, Duo 레일처럼 실기기에만 있는 것. 앱 글자는 코드(`coupang-save-text.ts`, `cart-run-text.ts`, Info.plist)에서 옮겼다.

**뺀 것 (팀이 보거나 실기기가 아니어도 되는 것)**
- SB3-03 12번 ⑦ 설정에 PC 줄 없음 — 시뮬레이터 설정 화면으로 본다(F3-45 흐름). 이번 실행은 그 흐름의 뒤쪽 다시 로그인 단계에서 멈췄지만, PC 줄을 보는 단계와는 상관없다.
- SB3-04 3번 ① 기초대사량 숫자 — 팀이 `prod-read`로 몸 정보를 읽고 시뮬레이터에서 같은 계산을 본다.
- SB3-04 3번 ② 재료 지우기 — 시뮬레이터 흐름(f3-61)으로 봤다. 실기기에만 있는 동작이 아니다.
- SB3-04 3번 ③ 대화로 새 메뉴 추천 — 실제 AI 확인은 팀이 `~/jipbap-dev`로 했다(B3-69). 아래 5번에서 말로 시키기를 한 번 쓴다.
- SB3-03 12번 ④ 품절 건너뛰기 — 따로 하지 않는다. 2번 결과에 품절 줄이 나오면 그때 본다(일부러 품절 상품을 찾지 않는다).
- 카카오 웹 화면의 한글 네모 — 카카오톡이 깔린 아이폰에서는 그 웹 화면이 뜨지 않는다. 6번에서 카카오톡 대신 웹 화면이 뜰 때만 그 화면을 찍어 달라고 적었다.
- 다크·큰 글자·캡처 세부, 권한 창 문구 대조(Info.plist로 했다), 카메라 권한 거부 흐름(jest로 대신함).

---

**심바 안내 (이대로 건넨다)**

모든 단계 공통: **화면이 이 글과 다르면 거기서 멈추고 보이는 화면을 알려 주세요.** 끝나면 번호마다 "됨 / 안 됨 / 미확인" 한 단어로 알려 주시면 됩니다.

**실제 쿠팡 장바구니에 상품이 담깁니다 (2번).** 담긴 상품은 3번에서 쿠팡 장바구니를 열어 지우거나 그대로 사시면 됩니다.

**0. 준비**
- 아이폰의 TestFlight 앱에서 "집밥"을 눌러 빌드 **1.0.0 (9)**를 설치(또는 업데이트)합니다. [미리 못 봄]
- 집밥을 열고 평소처럼 로그인되어 있는지 봅니다.

**1. 쿠팡 상품 저장 (접은 화면으로 시작)** ← 가장 먼저 합니다. **"안 됨"이면 2번부터는 하지 않고 멈춥니다.**
1. 아래 탭 **장보기**를 누릅니다.
2. 살 것 중에서 아래에 **쿠팡 상품 저장**(파란 글자)이 있는 품목 하나를 고르고, 그 글자를 누릅니다. 그런 품목이 없으면, **저장한 상품 바꾸기**가 있는 품목을 하나 골라 그 글자를 누릅니다(나중에 같은 상품을 다시 고르면 됩니다).
3. 전체 화면이 열리고 맨 위 가운데에 **{품목 이름} 상품 저장**이 보입니다. 아래 막대에 잠깐 **쿠팡 화면을 여는 중…**이 보이고, 그 위에 쿠팡 화면이 뜹니다. [미리 못 봄]
   - 쿠팡 로그인 화면이 나오면 로그인합니다.
4. 쿠팡 화면 아래에 **쿠팡앱으로 보기** 덮개가 뜨면 그 덮개의 **X**를 손으로 한 번 눌러 닫습니다. **X가 화면 오른쪽 끝에 가려 눌리지 않으면** 그대로 스크린샷을 찍고 1번은 "안 됨"입니다. [미리 못 봄]
5. 쿠팡 검색 결과에서 상품 하나를 눌러 상품 화면을 엽니다. 아래 막대에 **지금 보는 상품**과 상품 이름, 오른쪽에 **이 상품 저장**이 보입니다(저장한 상품 바꾸기로 들어왔다면 **이 상품으로 바꾸기**). [미리 못 봄]
6. 이 화면에서 **스크린샷을 한 장** 찍습니다(아래 판 높이를 팀이 잽니다).
7. **이 상품 저장**(또는 **이 상품으로 바꾸기**)을 누릅니다. 아래 판이 **{품목 이름}에 이 상품을 저장합니다**로 바뀌고, **1개에 든 양** 칸이 나옵니다. 상품 이름에 적힌 무게나 개수를 넣고 **저장**을 누릅니다. (품목에 따라 1개에 든 양 칸 없이 **이 품목은 수량을 채우지 않아 1개에 든 양을 넣지 않습니다.**가 보일 수 있습니다. 그때는 그대로 **저장**을 누릅니다.) [미리 못 봄]
8. 화면이 닫히고 장보기 그 품목 칸에 **{품목 이름}에 쿠팡 상품을 저장했습니다.**(바꾸기였다면 **{품목 이름}의 쿠팡 상품을 바꿨습니다.**)가 보이면 됩니다. 그 칸에 **쿠팡에서 저장한 상품 열기**가 생깁니다. [미리 못 봄]
9. 폰을 **펼치고** 같은 품목의 **저장한 상품 바꾸기**를 눌러 4번(덮개 X)만 한 번 더 봅니다. 맨 위 오른쪽 **X**(닫기)도 가리지 않고 한 번에 눌러 닫히는지 봅니다. 펼친 화면에서도 스크린샷을 한 장 찍고 **X**로 닫습니다(저장하지 않고 닫으면 아무것도 바뀌지 않습니다). [미리 못 봄]
- 결과: **1-가** 접은 화면 저장 / **1-나** 펼친 화면 덮개 X·닫기

**2. 모두 담기 (실제 장바구니에 담김)**
1. 장보기 맨 위의 **모두 담기 (숫자)**를 누릅니다.
2. **쿠팡 장바구니 담기** 화면에 **장바구니에 n개 품목을 담을까요?**와 품목 줄이 보입니다. 줄마다 **−**, 숫자, **+**가 있습니다.
3. 담을 것을 줄이려면, 아래 세 가지만 남기고 나머지 줄은 **−**를 눌러 **0**으로 둡니다.
   - 1번에서 저장한 품목: 1
   - **계란**: 1 (저장한 상품이 계란 1271064981일 때 옵션 표의 크기 줄을 봅니다)
   - **두부**: 줄이 있으면 **5**로 둡니다(큰 묶음과 1모가 섞여 담기는지 봅니다)
   - 계란이나 두부 줄이 없으면 그 항목은 "미확인"입니다. 아래 **재고 확인** 묶음은 0 그대로 둡니다.
4. 아래 **담기 시작**을 누릅니다. 맨 위에 **담는 중 k / n**, 아래에 **담는 동안 집밥 앱을 켜 두세요. 쿠팡 화면은 누를 수 없습니다.**가 보입니다. 끝날 때까지 앱을 켜 둡니다. [미리 못 봄]
5. 끝나면 첫 줄 **k개 담음**(실패·남음·품절이 있으면 뒤에 붙음)과 품목별 결과 줄이 보입니다. 이 화면의 **스크린샷을 한 장** 찍습니다. [미리 못 봄]
   - 두부 줄이 `두부 · 4개 묶음 1개 + 1모` 꼴이면 2-다는 "됨"입니다. 다른 모양이면 그대로 찍어 주세요.
   - `· 품절이라 담지 않음` 줄이 있으면 함께 찍힙니다(없으면 신경 쓰지 않습니다).
- 결과: **2-가** 저장한 상품이 담김 / **2-나** 계란 / **2-다** 두부 섞어 담기

**3. 장바구니 열기와 지우기**
1. 2번 결과 화면의 **쿠팡 앱에서 장바구니 열기**를 누릅니다. **쿠팡 앱**이 열리는지, **Safari(웹)**가 열리는지 봅니다. [미리 못 봄]
2. 열린 쿠팡 장바구니에서 2번에 담긴 상품을 지우거나 그대로 둡니다(사셔도 됩니다). 쿠팡 화면의 글자는 팀이 미리 보지 못했습니다. [미리 못 봄]
3. 집밥으로 돌아와 결과 화면의 **닫기**를 누릅니다.
4. Safari를 열고 주소 칸에 아래 주소를 붙여 넣고 이동합니다. "쿠팡에서 열겠습니까?" 같은 창이 뜨면 **열기**를 누릅니다. 쿠팡 앱의 **장바구니 화면**이 열리는지 봅니다. [미리 못 봄]
   ```
   coupang://webview?url=https%3A%2F%2Fcart.coupang.com%2FcartView.pang
   ```
- 결과: **3-가** 1번 단추가 연 것(쿠팡 앱 / 웹) / **3-나** 4번 주소로 쿠팡 앱 장바구니가 열림

**4. 포장지 사진으로 채우기 (말로 시키기 기록 켜기 포함)**
1. 아래 탭 **레시피** → 오른쪽 위 동그란 **+**를 누릅니다. 맨 위 가운데에 **레시피 추가**가 보입니다.
2. 아래로 내려 **재료 1** 칸의 **재료 · 고르기**를 누르고, 뜬 목록 맨 위 **+ 새 재료 만들기**를 누릅니다. 단위 칸이 **g**가 아니면 **g**로 바꿉니다.
3. 그 재료 줄 안의 **사진으로 채우기**를 누릅니다.
4. **AI 사용 동의** 화면에 **AI 사용 동의 내용이 바뀌었습니다**가 보입니다. 아래로 내려 **선택 항목**의 **말로 시키기 기록 남기기**를 **켜고**, 맨 아래 **동의하고 계속**을 누릅니다.
   - 이 화면이 뜨지 않고 바로 5번으로 가면: 4번은 넘어가고, 다 끝난 뒤 **설정** 탭 → AI 묶음 아래 **말로 시키기 기록 남기기** 스위치를 켭니다(켜면서 확인 창이 나오면 켜는 쪽을 누릅니다. 그 창은 미리 보지 못했습니다 — [미리 못 봄]).
5. **사진 찍기 / 사진에서 고르기 / 취소** 창이 뜹니다. **사진 찍기**를 누릅니다.
6. 카메라 권한 창이 뜹니다. 문구: **"포장지의 영양성분표를 찍어 AI로 재료 영양 값을 읽을 때 카메라를 씁니다. 찍은 사진은 집밥에 저장하지 않습니다."** **허용**을 누릅니다. [미리 못 봄 — 문구는 빌드 9 Info.plist에서 확인]
7. 집에 있는 아무 포장지의 **영양성분표**를 찍습니다. 칼로리·단백질·탄수화물·지방 칸이 채워지고 **사진에서 읽어 영양 칸을 채웠습니다.**로 시작하는 줄이 보이면 됩니다. [미리 못 봄 — 시뮬레이터는 가짜 사진으로 같은 줄까지 봄]
8. 같은 재료 줄의 **사진으로 채우기**를 한 번 더 눌러 **사진에서 고르기**를 누릅니다. **권한 창 없이** 앨범이 열리면 됩니다. 사진은 고르지 않고 닫아도 됩니다. [미리 못 봄]
9. 왼쪽 위 **< 레시피**를 누르고, **입력한 내용을 버릴까요?** 창에서 **버리기**를 누릅니다(레시피는 저장되지 않습니다). [창 글자는 코드에서 확인]
- 결과: **4-가** 동의 화면에서 기록을 켜고 동의(또는 설정에서 켬) / **4-나** 찍어서 채워짐 / **4-다** 고르기는 권한 창 없음

**5. 말로 시키기 한 번**
1. 아무 탭에서 아래 **말로 시키기**를 누르고 아무 문장이나 한 번 보냅니다(예: `이번 주 수요일 저녁 외식`). 그 문장이 식단을 바꾸면 결과 화면에서 되돌리거나 그대로 두셔도 됩니다.
2. 기록이 남았는지는 팀이 봅니다. 할 일은 보내는 것까지입니다.
- 결과: **5** 보냄

**6. 카카오톡 카드 (14시 전이면 "오늘 점심", 14시부터 "오늘 저녁")**
1. 아래 탭 **식단** → 왼쪽 위 동그란 **…**를 누릅니다. **새로 짜기** 아래에 **오늘 저녁 카카오톡 공유**와 그 끼니 메뉴 이름이 보입니다.
2. 그것을 누릅니다. 카카오톡이 열리면 **나와의 채팅**(또는 고르신 방)으로 보냅니다. 카카오톡 화면 글자는 팀이 미리 보지 못했습니다. [미리 못 봄]
   - 카카오톡 대신 카카오 웹 화면(로그인)이 뜨면 그 화면을 스크린샷으로 찍고 멈춰 주세요. 시뮬레이터에서는 그 화면 한글이 네모로 나왔습니다.
3. 받은 카드에 제목 **오늘 저녁**, 메뉴 이름, **그림**이 보이는지 봅니다. [미리 못 봄]
4. 카드의 **집밥 앱 소개** 버튼을 누르면 집밥 웹 첫 화면(jipbap.vercel.app)이 열리는지 봅니다. [미리 못 봄]
- 결과: **6-가** 보내짐 / **6-나** 카드에 끼니·메뉴·그림 / **6-다** 집밥 앱 소개로 웹 첫 화면

**알려 주실 것**: 1-가, 1-나, 2-가, 2-나, 2-다, 3-가(쿠팡 앱/웹), 3-나, 4-가, 4-나, 4-다, 5, 6-가, 6-나, 6-다 — 번호마다 "됨 / 안 됨 / 미확인". 스크린샷은 1번에서 2장, 2번에서 1장입니다(6-2 웹 화면이 뜬 경우 1장 더).

## be 절: 서버와 앱용 API (B2-00)

- 작성: be, 2026-11-29. 상태: **제안, 심바 컨펌 전.** API의 모양(주소, 입력, 결과, 거절 사유)은 `docs/api-v2.md`에 있고, 이 절은 그 바탕이 되는 기술 선택을 TEAM.md 형식(선택, 이유, 버린 대안)으로 적는다.
- 조사 날짜: 2026-11-29. 버전은 같은 날 npm 레지스트리의 `latest`와 배포 날짜, 문서는 페이지의 갱신 날짜를 적었다.
- 정해져 있는 전제 (다시 정하지 않는다): 서버는 Next.js(16.4.6) on Vercel Hobby 유지(122행), 로그인 없음(117행, v3), AI 기능만 비밀 코드 잠금이고 서버도 거절(117·120행), 웹 화면은 앱이 따라잡으면 걷어냄(122행, Q47), DB는 v1 그대로(Supabase + Drizzle).

### be-1. 앱용 API를 만드는 방식

- **선택**: Next.js **Route Handler**(`app/api/**/route.ts`)로 만든 REST 모양 JSON API. 새 라이브러리를 넣지 않는다. Route Handler 하나는 `data/` 함수 하나만 부른다 (v1 서버 액션과 같은 규칙).
- **이유**
  - 엔드포인트가 20개 남짓이고 검증·판정·결과 타입이 이미 `data/`·`domain/`에 있다. 라이브러리가 대신해 줄 일(검증, 타입 생성)이 대부분 이미 되어 있다.
  - 이미 있는 `/api/cron/wake-db`(B-22)와 같은 방식이다. 설치된 Next 16.4.6 문서(`02-guides/backend-for-frontend.md`)가 이 용도("Backend for Frontend", 공개 엔드포인트)로 안내하는 기본 도구다.
  - 앱(Expo), Chrome 확장, `curl`, Vercel 로그 어디서나 주소가 그대로 읽힌다. 확장은 타입 공유 없이 `fetch`만으로 쓴다.
  - 웹을 걷어낸 뒤에도 그대로 남는다 (서버 액션은 웹 화면과 함께 사라진다).
- **버린 대안**
  - **oRPC 1.16.7** (2026-11-28): 함수 하나를 정의하면 입력 검증, 타입 있는 클라이언트, REST 주소, OpenAPI 문서가 함께 생긴다. Next Route Handler 하나에 붙고 Zod 같은 Standard Schema를 받는다 (orpc.dev "Getting started"). 지금 가장 앞선 후보지만, 2.0이 `2.0.0-beta.53`(2026-11-23)까지 와 있고 공식 시작 안내도 `@beta` 설치를 보여 준다. 곧 큰 버전이 바뀐다. 엔드포인트가 크게 늘어 앱 쪽 타입 실수가 문제가 되면 옮긴다: `data/` 함수는 그대로이고 Route Handler 층만 바뀐다.
  - **tRPC 11.32.2** (2026-11-27): App Router에서는 `app/api/trpc/[trpc]/route.ts`에 fetch 어댑터를 붙인다 (trpc.io Next.js 어댑터 문서). 타입 공유가 가장 매끄럽지만 앱이 서버 라우터의 타입을 import해야 해서 같은 저장소가 전제이고, 주소가 RPC 모양이며 OpenAPI를 기본으로 내지 않는다. 확장·문서 쪽이 약하다.
  - **Hono 4.13.23** (2026-11-26)를 Route Handler 하나에 넣기: 라우팅·미들웨어가 깔끔하지만 Next 안에 라우터를 하나 더 두는 셈이다.
  - **ts-rest**: 마지막 배포가 3.52.1(2025-03-04)로 1년 넘게 멈춰 있다.
  - **v1 서버 액션을 앱에서 부르기**: 서버 액션의 주소·형식은 Next 내부 구현이라 앱이 기대면 안 된다.

### be-2. 앱과 타입을 나누는 방법

- **선택 (fe의 저장소 구조 결정과 맞물림)**: 같은 저장소(pnpm workspace)라면 앱이 `domain/`의 타입과 순수 함수를 직접 import한다. 다른 저장소라면 `docs/api-v2.md` 12장 Q-API2의 B·C 중에서 고른다.
- **이유**: `domain/`은 DB·Next를 import하지 않는다는 것이 테스트로 지켜진다(v1 `domain/purity.test.ts`). 그대로 앱에 가져가면 타입이 어긋날 길이 없다.
- **확인할 것 (fe)**: `domain/`은 `./x.ts`처럼 확장자를 붙여 import하고 Zod 4.6.7을 쓴다. Expo 번들러(Metro)가 이대로 읽는지 **미확인**.
- **버린 대안**: 타입 파일 손 복사(곧 어긋난다), OpenAPI 생성 + openapi-typescript 7.13.0(도구가 하나 더. be-1이 oRPC면 자연히 생긴다).

### be-3. 입력 검증

- **선택**: v1과 같은 Zod 4(4.6.7). 새 스키마를 따로 쓰지 않는다. Route Handler는 **주소의 값**(주 = 월요일 날짜, 칸 날짜, 끼니, id)과 "본문이 JSON 객체인가"만 검사하고, 본문 안의 항목 검사는 v1 `data/` 함수(`parseSettingsInput`, `parseRecipeInput` 등)가 지금처럼 한다.
- **이유**: v1 함수가 이미 폼 글자와 숫자를 둘 다 받고 항목별 오류 코드를 낸다. 두 번 검사하면 규칙이 두 곳에 생긴다. 다만 v1 `getWeekPlanView`·`getShoppingListView`는 월요일이 아닌 값에 예외를 던지므로(넘긴 쪽의 실수로 봄) 공개 API에서는 그 앞에서 막아 `invalid_input`으로 바꿔야 한다 (B2-01 3번).
- **버린 대안**: API 전용 Zod 스키마를 새로 쓰기(중복), 검증 없이 넘기기(`"abc"`가 500이 된다).

### be-4. 오류와 거절

- **선택**: v1의 "거절은 값으로" 그대로. 모든 응답 본문에 `ok`가 있다. `data/`의 규칙 거절은 200 + `{ ok: false, reason }`, API 층의 거절(잘못된 주소 값, AI 잠금, 요청 제한)은 4xx + 같은 모양, 예상 못 한 오류는 500 + `{ ok: false, reason: "unexpected" }`. 앱은 HTTP 상태가 아니라 본문의 `reason`으로 나눈다 (`docs/api-v2.md` 2.2).
- **이유**: 결과 JSON이 v1 서버 액션의 결과와 글자까지 같다. 사유 코드(R4)를 새로 만들지 않는다.
- **버린 대안**: 사유마다 4xx 상태 (`docs/api-v2.md` Q-API3 B), RFC 9457 "Problem Details" 형식(`type`, `title` 등. 표준이지만 사유 코드 하나면 되는 1인용에 항목이 많다).

### be-5. 캐시

- **선택**: 모든 API 응답에 `Cache-Control: no-store`. 앱용 쓰기는 `revalidatePath`를 부르지 않는다. `data/` 읽기에 `use cache`를 붙이지 않는다는 지금 상태를 유지한다.
- **이유**: 앱은 Next 캐시와 무관하고, 웹 화면은 요청마다 DB를 읽으므로(`use cache` 0건) 앱에서 바꾼 것이 웹을 다시 열면 바로 보인다. Cache Components에서 요청 값·DB를 안 읽는 GET Route Handler는 빌드 때 굳어 버리므로(설치된 Next 문서 `15-route-handlers.md` "With Cache Components"), 모든 GET이 요청 때 도는지 `pnpm build` 출력의 `ƒ (Dynamic)`으로 확인한다.
- **버린 대안**: 읽기 API에 CDN 캐시(`s-maxage`): 사용자 1명이라 이득이 없고, 캐시된 응답은 검사·요청 제한을 거치지 않는다 (Next BFF 가이드 Security 절).

### be-6. 로그인 없는 공개 API의 최소 방어

- **선택**: Vercel 방화벽(WAF) 요청 제한 규칙 1개를 `/api/`에 건다 (예: IP당 60초에 120회, 429). CORS 허용 머리글은 붙이지 않는다. 쓰기는 `Content-Type: application/json`만 받고 본문은 16 KB까지.
- **이유**: Hobby는 월 함수 호출 100만 회를 넘으면 기능이 최대 30일 멈춘다(v1 stack.md 7장). 방화벽은 함수가 돌기 전에 끊는다. WAF 요청 제한은 Hobby에서도 프로젝트당 1개, IP 기준, 고정 창 10초~10분, 허용 요청 100만 회 포함이다 (Vercel "WAF Rate Limiting", 2026-08-28). 코드·비용이 없고 대시보드 설정이다. CORS를 열지 않으면 다른 웹사이트가 심바의 브라우저로 응답을 읽거나 JSON 쓰기를 보낼 수 없다. 앱과 확장은 CORS 검사를 받지 않는다.
- **버린 대안**: `@vercel/firewall` 1.2.6의 `checkRateLimit`(코드 안에서 같은 규칙을 쓰는 SDK, Vercel 문서 2026-07-23. 대시보드 규칙 하나로 충분하다), Upstash Redis + `@upstash/ratelimit` 2.2.3(외부 가입과 비밀 값이 더 생긴다), 서버 메모리 카운터(인스턴스마다 따로 세고 다시 뜨면 0, Next BFF 가이드 "Rate limiting").

### be-7. AI 잠금 검증

- **선택**: 코드 확인 API가 `unlockKey = HMAC-SHA256(AI_LOCK_CODE, "jipbap-ai-unlock-v1")`을 돌려주고, 앱은 그 값을 보관해 AI API에 `Authorization: Bearer`로 보낸다. 서버는 다시 계산해 시간이 일정한 비교(v1 `cron-auth.ts` 방식)로 확인한다. 코드는 무작위 20자 이상. 잠금 풀기 실패는 DB에 기록해 10분에 10번이면 10분간 잠금 풀기를 멈춘다 (`docs/api-v2.md` 9장).
- **이유**: DB 저장 없이 Q24 A(계속 풀림)와 Q26 A(코드를 바꾸면 모두 다시 잠김)가 저절로 된다. 실패 횟수를 DB에서 세는 것은 Vercel 함수 인스턴스가 여러 개라서다. Node 26의 `node:crypto`만 쓴다.
- **버린 대안**: 발급 토큰을 DB에 저장(기기별 해제가 되지만 1인용에 과함), 매 요청에 코드 자체를 보냄(기기에 코드가 남는다), JWT(만료·서명 형식이 필요 없는 값에 라이브러리와 형식이 는다).
- 환경 변수: `AI_LOCK_CODE` (Vercel Production. Preview에는 다른 값). `.env.example`에 이름만 넣는 일은 B2-16이 한다.

### be-8. 예약 작업 (P1, 그리고 서버 발송 알림이 필요할 때)

- **선택**: v1 B-22와 같은 `vercel.json` `crons` + `CRON_SECRET`. P1은 `/api/cron/sunday-draft`.
- **확인한 제약**: Hobby 예약 작업은 작업당 하루 1회, **시각 정확도는 정시 + 최대 59분**, 프로젝트당 100개 (Vercel "Usage & Pricing for Cron Jobs", 2026-07-15). 일정은 UTC로 적는다. 같은 문서가 Cron Jobs를 legacy로 표시하고 Schedules로 옮기라고 안내한다(v1 decisions 89행에서 backlog로 둔 그 건).
- **이유**: 주 1회(P1)는 한도 안이고, 로컬 알림을 작업 시각의 다음 정시 뒤로 두면 "초안 전에 알림이 오지 않는다"가 지켜진다. 서버 발송 알림(B2-09)이면 최대 59분 늦는 것이 단점이라 로컬 알림 쪽이 낫다 (fe F2-00 결론을 따른다).
- **버린 대안**: Vercel Schedules(시간대 지정이 되지만 v1과 방식이 갈린다. 두 작업을 함께 옮기는 일은 backlog 그대로), 외부 예약 서비스(가입이 하나 더).

### be-9. 테스트

- **선택**: Route Handler를 `handleXxx(request, deps)` 함수로 두고 Vitest + PGlite 메모리 DB로 `Request` → `Response`를 검사한다 (v1 B-22 모양). 앱 테스트·수동 확인은 v1 E2E 준비물(PGlite 서버 `pnpm e2e:db`, `E2E_TODAY`, `db/e2e/prepare.ts`)을 그대로 쓰고, 테스트 도중 날짜 바꾸기는 쿠키 대신 머리글 `X-E2E-Today`를 같은 조건(고정이 켜졌을 때만, Vercel에서는 무시)으로 더한다.
- **이유**: 새 DB·새 도구가 없다. 웹 E2E 준비물과 같은 것을 쓰므로 웹 E2E가 지금처럼 돈다 (be 공통 조건).
- **버린 대안**: 앱 테스트용 Supabase 프로젝트(무료 2개가 개발·운영에 쓰였다, decisions 79행), API마다 실제 서버를 띄워 HTTP로 검사(느리고 `pnpm check`에 넣기 어렵다. 앱 테스트가 그 역할을 한다).

### be-10. 새로 들어오는 의존성과 환경 변수

| 무엇 | 언제 | 메모 |
|---|---|---|
| 의존성 | 없음 (B2-00 ~ B2-16 범위) | AI 서비스 SDK는 B2-17에서 제안. 서버 발송 알림이면 `expo-server-sdk` 8.0.0(2026-10-22)이 B2-09에서 후보 |
| `AI_LOCK_CODE` | B2-16 | Vercel Production(과 Preview는 다른 값). 저장소·커밋 메시지에 값 없음 |
| AI 서비스 비밀 키 | B2-17 | Vercel 환경 변수에만 |
| Vercel 방화벽 요청 제한 규칙 | B2-01 배포 전 | 심바가 대시보드에서 만든다 (`docs/api-v2.md` 8.2의 값) |

### be 출처 (2026-11-29 확인)

- 설치된 Next.js 16.4.6 문서: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`(Cache Components에서의 GET, Route Resolution), `01-app/02-guides/backend-for-frontend.md`(공개 엔드포인트, Rate limiting, Access to protected resources의 캐시 주의, Server Actions는 줄 세워 실행됨)
- Vercel, WAF Rate Limiting (last_updated 2026-08-28). https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
- Vercel, Rate Limiting SDK (2026-07-23). https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk
- Vercel, Usage & Pricing for Cron Jobs (2026-07-15). https://vercel.com/docs/cron-jobs/usage-and-pricing
- oRPC, Getting started. https://orpc.dev/docs/getting-started
- tRPC, Next.js adapter. https://trpc.io/docs/server/adapters/nextjs
- npm 레지스트리 `latest` (2026-11-29 조회): @orpc/server 1.16.7 (2026-11-28, beta 태그 2.0.0-beta.53 2026-11-23), @trpc/server 11.32.2 (2026-11-27), hono 4.13.23 (2026-11-26), @ts-rest/core 3.52.1 (2025-03-04), @vercel/firewall 1.2.6 (2026-10-05), @upstash/ratelimit 2.2.3 (2026-11-26), openapi-typescript 7.13.0 (2026-02-11), expo-server-sdk 8.0.0 (2026-10-22), zod-openapi 6.0.3 (2026-11-24)

### be 미확인

- Metro가 `domain/`의 `.ts` 확장자 import를 그대로 읽는지 (fe 확인).
- ~~Chrome 확장 콘텐츠 스크립트의 교차 출처 요청 제한의 현재 원문~~ → **확인됨 (2026-11-30).** Chrome 문서 "Cross-origin network requests": "Cross-origin requests are always treated as such in content scripts, even if the extension has host permissions"(수정일 없음). fe 확인 실험(E.8)에서 콘텐츠 스크립트의 `fetch`는 막히고 서비스 워커는 된다. be 확인 실험(api-v2 5.5)에서 서비스 워커의 `PUT`(JSON 본문)·`DELETE`도 사전 확인 없이 응답을 읽었다(`Origin: chrome-extension://…`이 붙는다). 서버에 CORS 허용은 더하지 않는다.
- Drizzle 트랜잭션 안에서 v1 `data/` 함수를 다시 부를 때 savepoint로 동작하는지 (B2-21에서 확인).

### be–fe 합의 기록

- fe 요청 R1·R2·R3 (fe 절 F.9): **be 동의 (2026-11-29).** 내용은 F.9의 "be 동의" 줄. 요약: R1 응답 타입은 `domain/`의 새 파일(서버 전용 import 없음, 순수성 테스트 대상, `zod` 타입은 `mobile/`도 필요), R2는 이미 `WeekPlanView.plan.days[].verdict`에 있음, R3 루트 검사 범위에서 `mobile/` 제외에 동의.
- fe 결정 반영: 위젯은 서버를 직접 부르지 않는다. 그래서 `docs/api-v2.md` 10.2의 `GET /api/today/summary`는 위젯용으로는 만들지 않는다.
- fe의 `docs/api-v2.md` 동의(2.2 거절 구분, 5.2 연속 저장 순서, 7.2 `X-E2E-Today`, 8.3 확장 호출 위치, Q-API2): (아직 없음)
- 쿠팡 확장 절 E.7의 be 요청 (B2-23·B2-34, **be 답 2026-11-30**):
  - 품목의 모양: `ShoppingItemView.coupangProduct: { url; unitAmount: number | null; fillQuantity: number | null } | null` (`domain/coupang-product.ts`의 `ShoppingCoupangProduct`, `domain/api-responses.ts`의 `ShoppingListResponse`로 따라온다). 상시 재고는 `fillQuantity: null`, 단위 없는 재료는 `unitAmount: null`. 저장하지 않은 품목은 `null`이고 `coupangUrl`(검색)은 언제나 온다 (api-v2 5.1).
  - 쓰기 API: `PUT`·`DELETE /api/ingredients/{ingredientId}/coupang-product` (api-v2 5.5). 응답 타입 `SaveCoupangProductResponse`·`RemoveCoupangProductResponse`.
  - 주소 검사: fe 의견대로 `www.coupang.com/vp/products/`로 맞추고 `itemId`·`vendorItemId`를 지킨다. 그 밖의 추적 값은 버린다. B2-23 6번 때문에 모바일 주소와 `coupang.com`도 받는다. 짧은 주소(`link.coupang.com`)는 받지 않는다 (Q-EXT4).
  - 루트 검사 범위(`tsconfig.json`·`biome.json`·`vitest.config.ts`)에서 `extension/`을 빼는 것: **be 동의** (R3의 `mobile/`과 같은 이유). 루트 설정 파일은 be가 고치지 않으니 F2-28에서 fe가 고친다.
  - 주의(fe): 품목에 필수 칸이 하나 늘어서, `mobile/src/shopping/testing/shopping-fixtures.ts`처럼 `ShoppingItemView`를 손으로 만드는 곳은 `coupangProduct: null`을 더해야 타입 검사가 통과한다.

---

## 쿠팡 확장 절: PC Chrome 확장 스택 (F2-27)

> **PC 확장 삭제됨 (2026-12-11, F3-45 — decisions 390행 ②, 403·404행).** Chrome(PC) 확장의 빌드 대상(WXT·React)과 PC에만 쓰던 코드는 저장소에 없다. `extension/`에 남은 것은 **앱 웹뷰 주입이 쓰는 순수 모듈**(`src/mobile-cart/`, `src/content/add-to-cart.ts`·`bundle-option.ts`, `src/cart-timing.ts`·`cart-targets.ts`, `src/webview/`)과 그 테스트·가짜 페이지 e2e·`no-page-*` 검사·주입 파일 생성(`build-inject`)뿐이다. 아래 E.0~E.14는 **기록**이고, PC 확장을 말하는 문장은 구현 기준이 아니다. 무엇을 지우고 남겼는지는 E.16.

- 작성: fe, 2026-11-29. 조사도 같은 날 했다. 버전은 이날 npm 레지스트리의 `latest`와 그 판의 배포일이고, 문서에 수정일이 없으면 "날짜 없음"으로 적었다. 출처는 E.9.
- 상태: **심바 컨펌 완료 (2026-11-30, Q-EXT1~7, E.10).** 아래 본문의 "남은 질문"·"추천"은 제안 당시의 글이다. 결정은 E.10 표가 기준이다.
  - 정해진 것(decisions.md 2026-11-29): **Q-EXT2 = 쿠팡 페이지 안에 끼워 넣기**(fe 추천은 사이드 패널이었다), **Q-EXT4 = 확장 화면에서 저장**(fe 추천), **Q60 = 채울 수량 규칙**(po 추천 B).
  - 남은 질문: Q-EXT1·Q-EXT3·Q-EXT6·Q-EXT7 네 개(E.2). Q-EXT2 결정에 맞춰 Q-EXT1·3·7의 선택지와 이유를 다시 썼다. Q-EXT6은 그대로다. 모두 추천대로 하려면 "Q-EXT 추천대로"라고 답하면 된다.
  - 나머지(E.3)는 fe가 정했고, 이유와 버린 대안을 함께 적었다.
- 전제(정해진 것이라 다시 정하지 않는다): 반자동이고 "장바구니 담기"는 사용자가 누른다(Q4). 쿠팡 약관 원문은 대조하지 않는다(Q3). PC Chrome을 먼저 하고 iOS Safari는 그 뒤에 한다(Q14). 설치는 본인만 한다(개발자 모드, decisions.md 2026-11-29 "구조는 준비하되 문은 닫아 둔다" 줄과 로그인 v3 줄). 확장은 웹 화면을 쓰지 않고 서버 API와 자체 화면을 쓴다(decisions.md "v2부터 새 기능은 iOS 앱에만" 줄). 확장 전용 API는 두지 않는다(api-v2 5.1). 로그인은 v3에 하므로 확장은 인증 없이 앱 API를 부른다.
- **Q20 B (decisions.md 2026-11-29)**: 품목마다 자주 사는 쿠팡 상품을 한 번 저장해 둔다. 품목을 누르면 그 상품 화면을 열고 수량을 채워 둔다. 담기는 사용자가 누른다. 상품을 저장하지 않은 품목은 쿠팡 검색을 연다(SPEC 9장 v2).
- **바뀜 (decisions.md 2026-11-30 "모두 담기" 행, F2-41)**: 목록 위 "모두 담기" 단추 하나로만 확장이 쿠팡 "장바구니 담기"를 누른다. 품목 하나를 누르는 동작(F2-29·F2-39)은 그대로 담기를 누르지 않는다. 흐름·안전장치·간격·담은 기록은 E.11.
- 관련 티켓 (po가 Q20 B로 고친 판, 2026-11-29): 상품 주소와 "상품 1개의 양" 저장은 B2-23(be), 채울 수량 계산은 B2-34(be, 규칙은 Q60), 상품 저장·바꾸기·지우기는 F2-38(fe, Q-EXT4로 확장 안에 둔다), 상품 화면 열고 수량 채우기는 F2-39(fe), 저장하지 않은 품목의 검색은 F2-29.

### E.0 Chrome 확장을 처음 볼 때 알아 둘 것 (웹과 다른 네 가지)

1. **확장은 여러 조각으로 되어 있다.**
   - `manifest.json`: 권한과 조각 목록을 적는다.
   - 서비스 워커(background): 화면이 없다. 30초쯤 쉬면 잠들고, 메시지가 오면 다시 깬다.
   - 콘텐츠 스크립트: 쿠팡 페이지 **안에서** 도는 코드다. 페이지 DOM은 같이 쓰지만 JS는 따로 돈다("격리된 세계"). 그래서 쿠팡의 스크립트가 바꿔 둔 전역 함수나 프로토타입은 우리 코드에 영향을 주지 않는다.
   - 이 확장은 Q-EXT2에 따라 **화면(장보기 목록)도 콘텐츠 스크립트가 쿠팡 페이지 안에 그린다.**
2. **권한은 manifest에 미리 적는다.** `host_permissions`에 적은 사이트만 읽고 바꿀 수 있다. 서비스 워커는 허락받은 사이트를 CORS 검사 없이 부른다. 하지만 콘텐츠 스크립트는 권한이 있어도 **쿠팡 페이지 출처로 요청한다**(Chrome 문서). 그래서 목록이 쿠팡 페이지 안에 있어도 서버 호출은 서비스 워커가 대신 한다(E.3).
3. **이제 규격은 Manifest V3(MV3) 하나뿐이다.** Chrome 138이 MV2를 지원한 마지막 판이었고 Chrome 139에서 MV2가 없어졌다. 2026-08-31에는 웹스토어에 남아 있던 MV2 확장도 모두 내려갔다.
4. **고친 뒤에 다시 불러와야 한다.** manifest·서비스 워커·콘텐츠 스크립트를 고치면 확장을 다시 로드하고 쿠팡 페이지도 새로고침한다. 목록 화면이 콘텐츠 스크립트에 있으므로 화면을 고칠 때도 마찬가지다(그림자 DOM 화면은 HMR이 안 된다, WXT 문서 표).

### E.1 한눈에 보기

| 항목 (F2-27 1번 목록) | 선택 | 한 줄 이유 | 심바 결정 |
|---|---|---|---|
| 확장 규격 | **MV3** | 지금 Chrome에서 쓸 수 있는 규격은 이것 하나다 | 아니오 |
| 쿠팡 화면에 목록을 띄우는 법 | **쿠팡 페이지 안에 끼워 넣기.** 콘텐츠 스크립트가 쿠팡 페이지 맨 끝에 우리 요소 하나를 붙이고, 그 안의 **닫힌 그림자 DOM(shadow root)**에 React로 목록을 그린다. 화면 오른쪽에 떠 있는 패널(접기 가능)이다 | 심바 결정. 그림자 DOM으로 쿠팡 CSS와 서로 섞이지 않게 한다 | **정해짐** (Q-EXT2) |
| 빌드 도구 | **WXT 0.21.5** + React 모듈 | 그림자 DOM 화면 도구(`createShadowRootUi`), 콘텐츠 스크립트 묶기, CSS 넣기를 WXT가 맡는다. 끼워 넣기로 정해져 이유가 더 강해졌다 | **Q-EXT1** |
| 서버 API를 부르는 법 | 콘텐츠 스크립트 → 서비스 워커에 **정해진 메시지**(목록 읽기, 상품 열기, 상품 저장 등) → 서비스 워커가 `fetch` | 콘텐츠 스크립트에서 바로 부르면 쿠팡 출처라 CORS 허용이 없는 우리 API(api-v2 8.3)의 응답을 읽지 못한다 | 아니오 (E.3) |
| 수량 채우기 | 목록을 그리는 같은 콘텐츠 스크립트가, 품목을 누른 뒤 열린 상품 화면에서 한 번만 채운다("채울 일" 표를 서비스 워커가 들고 있음) | 쿠팡 페이지에 어차피 콘텐츠 스크립트가 있으므로 따로 넣을 이유가 없어졌다 | **Q-EXT3** |
| "모두 담기" (F2-41, 구현 뒤 추가) | 같은 콘텐츠 스크립트가 품목마다 한 탭에서 상품 화면을 열고, 수량을 채우고, 다시 읽어 맞을 때만 "장바구니 담기"를 누르고, 담겼는지 본다. 흐름은 서비스 워커가 `storage.session`에 쥔다 | 심바 결정(2026-11-30 "모두 담기" 행). 쿠팡 단추를 누르는 유일한 곳 | **정해짐** (E.11) |
| 상품 저장 위치 | 끼워 넣은 목록 안에서 저장한다. 상품 화면(`/vp/products/`)에 있을 때 품목 옆에 "지금 보는 상품으로 저장" + 1개에 든 양 칸. 주소는 서비스 워커가 `sender.tab.url`로 읽는다 | 심바 결정. 쿠팡 화면 내용은 읽지 않는다 | **정해짐** (Q-EXT4) |
| 채울 개수 계산 | 서버가 계산해 장보기 응답에 싣는다(B2-34, 규칙 Q60). 확장은 받은 숫자만 채운다. 상시 재고는 수량 없이 상품 화면만 연다 | 계산은 화면 쪽에서 다시 만들지 않는다(v1부터 지킨 원칙) | **정해짐** (B2-34, Q60) |
| 잠금 | 걸지 않는다(앱과 같은 공개 API) | 바뀌지 않았다 | **Q-EXT6** |
| 테스트 | Vitest + Playwright(번들 Chromium, `www.coupang.com` 요청을 가짜 페이지로 가로챔) + PC 확인 기록(진짜 쿠팡 화면에서 겹침·깨짐 확인) | 끼워 넣기라 진짜 쿠팡 화면에서만 드러나는 문제가 늘었다 | **Q-EXT7** |
| 저장소 안의 위치 | 이 저장소의 `extension/`을 pnpm workspace 패키지로 둔다 | Q-APP1 가(`mobile/`)와 같은 이유다 | 아니오 (E.3) |
| 타입 공유 | `domain/api-responses.ts`를 `import type`으로만 가져온다 | `mobile/`과 같은 방식이다(R1) | 아니오 (E.3) |
| 설치 | 압축 해제된 확장 프로그램 로드(개발자 모드). 순서는 E.5 | 이미 결정됐다 | 아니오 |

### E.2 Q-EXT 질문 (남은 것: Q-EXT1·3·6·7)

#### Q-EXT1. 빌드 도구 (Q-EXT2 결정으로 이유가 바뀜, 추천은 그대로)

끼워 넣기에서는 빌드 도구가 해 줘야 하는 일이 늘었다.
- 콘텐츠 스크립트는 ES 모듈로 실을 수 없다. 그래서 React까지 한 파일로 묶어야 한다.
- 우리 CSS를 문서가 아니라 그림자 DOM 안에 넣어야 한다.
- 쿠팡이 화면을 다시 그려 우리 요소가 빠지면 다시 붙여야 한다.

| 선택지 (조사일 판·배포일) | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. WXT 0.21.5 (2026-10-26) + `@wxt-dev/module-react` 1.2.2 (추천)** | `entrypoints/coupang.content.tsx` 하나에 `defineContentScript` + `createShadowRootUi`(그림자 DOM에 React를 붙이는 도구, `cssInjectionMode: 'ui'`로 CSS를 그림자 DOM 안에 넣음), `entrypoints/background.ts`. Vite 8 위에서 돈다 | 위의 세 가지를 WXT가 이미 한다. 그림자 DOM 상속 스타일은 `all: initial`로 초기화하고, `isolateEvents`로 키보드 이벤트를 쿠팡에 넘기지 않게 하고, `autoMount`로 붙일 자리를 지켜보다 다시 붙이고, `wxt:locationchange`로 주소만 바뀌는 이동을 잡는다(WXT 문서). Safari 빌드(`-b safari`)도 낸다. WXT 비교표에서 "Content script UI wrapper"를 갖춘 도구는 WXT와 Plasmo뿐이다 | 1.0 전(0.x)이다. 보이지 않는 동작(자동 import)은 설정에서 끈다. 그림자 DOM 화면은 HMR이 안 되어 고칠 때마다 쿠팡 페이지를 새로고침한다(WXT 표). 개발 모드의 브라우저 자동 열기는 정식 Chrome에서 안 된다(Chrome 137부터 `--load-extension` 막힘). TypeScript 7.0.2와 맞는지 **미확인** |
| 나. Vite 8.4.0 (2026-11-26) + 직접 쓴 `manifest.json` | 콘텐츠 스크립트를 IIFE(한 파일, 모듈 아님)로 따로 빌드하고, CSS는 문자열로 가져와(`?inline`) 그림자 DOM에 직접 넣는다. 다시 붙이기·이벤트 막기도 손으로 쓴다 | 층이 가장 적다. 무엇을 하는지 전부 눈에 보인다 | 위 세 가지를 직접 만든다. 사이드 패널일 때보다 손이 크게 늘었다. 고칠 때마다 확장 다시 로드 + 쿠팡 새로고침 |
| 다. CRXJS `@crxjs/vite-plugin` 3.0.0 (2026-09-24) | Vite 플러그인. 콘텐츠 스크립트를 ES 모듈처럼 쓰고 HMR을 준다 | 콘텐츠 스크립트 HMR | 그림자 DOM 화면 도구가 없어 나처럼 직접 만든다(WXT 비교표 "Content script UI wrapper ❌"). 관리 상태 "부분", 3.0 변경 내용 **미확인** |

- 추천: **가**. 사이드 패널일 때는 "가와 나의 차이가 작다"고 적었지만, 끼워 넣기로 정해지면서 WXT가 맡는 몫(그림자 DOM, CSS 넣기, 다시 붙이기, 주소 바뀜 감지)이 커졌다.
- 버린 대안: Plasmo 0.90.5(그림자 DOM 화면 도구는 있지만 마지막 판이 2025-05-17이고, WXT 문서가 "maintenance mode"라고 적는다), WXT의 `createIframeUi`(아래 E.3 "목록을 그리는 법"의 버린 대안), vite-plugin-web-extension 4.5.1.

#### Q-EXT2. 목록을 띄우는 곳 → **정해짐: 쿠팡 페이지 안에 끼워 넣기** (decisions.md 2026-11-29)

fe 추천(사이드 패널)과 달랐다. 쿠팡 화면이 바뀌면 깨질 수 있고, 쿠팡 페이지를 더 건드려 약관 위험이 커지는 것을 감수한 결정이다. 그리는 방법은 E.3 "목록을 그리는 법", 새로 생기는 위험은 E.4에 적었다.

#### Q-EXT3. 수량 채우기 방식 (Q-EXT2 결정으로 선택지와 추천이 바뀜)

공통: 쿠팡 상품 주소에 수량을 넣는 매개변수는 찾지 못했다(**미확인**). 그래서 수량 칸(DOM)을 직접 채운다. 쿠팡 화면이 React 같은 프레임워크로 그려진다면 `input.value =`만으로는 화면 내부 상태가 바뀌지 않는다. 그래서 브라우저 원래의 값 setter(`HTMLInputElement.prototype`의 `value`)로 값을 넣고 `input` 이벤트를 보낸다(쿠팡에서 되는지는 **미확인**). **어느 방식이든 "장바구니 담기"·"바로 구매" 등 쿠팡 버튼을 누르는 코드는 두지 않는다.** **(구현 뒤 바뀐 조건, decisions.md 2026-11-30 "모두 담기" 행)** 품목 하나를 눌러 채우는 이 동작은 지금도 아무 단추도 누르지 않는다. 예외는 "모두 담기"(F2-41) 하나이고, 거기서도 누르는 것은 "장바구니 담기" 단추 하나뿐이다(E.11). React 19로 그린 칸에서 이 방법이 통하는 것은 확인했다(E.8 확인 실험).

미리 적어 두는 갈림길: 쿠팡 수량이 글자를 칠 수 있는 칸이 아니라 +/− 단추로만 바뀐다면, 채우려면 "+" 단추를 누르게 된다. 이것은 "쿠팡 버튼을 누르지 않는다"(F2-29 2번, F2-39 2번)와 부딪친다. 그때 fe는 혼자 정하지 않고 멈춘다. 선택지(+ 단추만 예외로 허용 / Q-EXT3 다로 바꿔 보여 주기만)를 붙여 리더십에 올린다. F2-39 착수 때 심바 PC에서 칸 모양을 먼저 확인하는 이유다(E.8).

바뀐 이유: 처음 추천(누를 때만 `scripting.executeScript`로 함수 한 번 넣기)의 장점은 "쿠팡을 둘러볼 때는 쿠팡 페이지에 확장 코드가 없다"였다. 끼워 넣기로 정해지면서 목록을 그리는 콘텐츠 스크립트가 쿠팡 페이지마다 이미 돈다. 그래서 그 장점이 사라졌다.

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. 목록을 그리는 콘텐츠 스크립트가 채운다 (추천, 바뀜)** | 품목을 누르면 콘텐츠 스크립트가 서비스 워커에 "목살 상품 열기"를 보낸다. 서비스 워커는 마지막으로 읽은 장보기 응답에서 그 품목의 상품 주소와 채울 수량을 찾는다(페이지가 보낸 주소는 믿지 않는다). 이것을 "이 탭의 채울 일"로 `chrome.storage.session`에 적고 탭을 그 주소로 옮긴다. 새 상품 화면에서 콘텐츠 스크립트가 뜨면 "이 탭의 채울 일"을 한 번 받아 간다(서비스 워커가 탭 주소의 상품 번호가 맞는지 보고 넘긴 뒤 지운다). 그다음 수량 칸을 찾아 채우고 결과를 목록에 보여 준다 | 코드가 한 곳(콘텐츠 스크립트 하나)이다. 권한은 `scripting` 없이 `storage`만 더한다. 채울 일은 한 번 쓰면 지워진다. 그래서 심바가 직접 연 상품 화면이나 새로고침한 화면에서는 채우지 않는다 | 서비스 워커가 잠들었다 깨도 채울 일이 남아야 해서 `storage.session`을 쓴다(변수에 두면 사라진다) |
| 나. 누를 때 그 탭에 함수 한 번 넣기 (처음 추천) | `scripting.executeScript`로 채우는 함수만 따로 넣는다 | 채우는 코드와 목록 코드가 나뉜다 | 이미 콘텐츠 스크립트가 있는데 같은 페이지에 넣는 길이 둘이 된다. `scripting` 권한이 더 든다 |
| 다. 채우지 않고 보여 주기만 | 상품 화면만 열고 목록에 "N개"를 크게 보여 준다 | 쿠팡 페이지의 칸을 바꾸지 않는다 | Q20 B의 "수량을 채워 둔다"를 빼는 **결정 변경**이다. 끼워 넣기로 페이지를 이미 건드리므로 약관 거리가 줄어드는 효과도 작아졌다 |

- 추천: **가**.
- **수량 칸을 못 찾았을 때 확장이 알아채는 법 (F2-27 2번)**: 채우는 함수가 결과 하나를 돌려주고, 같은 콘텐츠 스크립트의 목록이 그것을 바로 보여 준다.
  - `filled`: 칸을 찾아 값을 넣었고, 다시 읽으니 그 값이었다.
  - `not_found`: 정해 둔 시간(몇 초, F2-39에서 정한다) 안에 칸을 찾지 못했다.
  - `mismatch`: 넣었는데 다시 읽으니 다른 값이었다(쿠팡이 값을 되돌림).
  - `filled`가 아니면 D2-14 5번 문구와 넣을 수량을 보여 준다(F2-39 3번).
  - 탭을 옮긴 뒤 정해 둔 시간 안에 콘텐츠 스크립트가 채울 일을 받아 가지 않으면(페이지가 로드되지 않음, 쿠팡이 다른 주소로 보냄), 서비스 워커가 채울 일을 지운다. 이 경우에도 다음 화면의 목록에 같은 안내가 뜬다.
  - 상시 재고 품목은 채울 일을 만들지 않는다(F2-39 4번).
  - 한계: `filled`는 "칸에 숫자가 보인다"까지만 보장한다. 쿠팡 내부 상태와 맞는지는 담기 전에 심바가 화면에서 본다.

#### Q-EXT4. 상품 저장 위치 → **정해짐: 확장 안에서 저장** (decisions.md 2026-11-29, fe 추천)

- 결정 내용: "지금 보는 상품으로 저장" + 1개에 든 양 입력. 확장은 탭 주소만 읽고 쿠팡 화면 내용은 읽지 않는다. 앱에서는 저장하지 않는다.
- 끼워 넣기에 맞춘 모양(배치는 D2-14): 저장 버튼은 **끼워 넣은 목록 안의 품목 줄**에 있다. 지금 페이지가 상품 화면(`https://www.coupang.com/vp/products/…`)일 때만 보인다. 누르면 1개에 든 양 칸(그 재료 단위)이 열린다.
- 주소는 콘텐츠 스크립트가 보내지 않는다. 서비스 워커가 메시지를 보낸 탭의 주소(`sender.tab.url`, 쿠팡 host 권한으로 읽힘)를 B2-23 API로 보낸다. 쿠팡 스크립트는 우리 서비스 워커에 메시지를 보낼 수 없다(`externally_connectable`을 두지 않으면 웹 페이지는 확장에 메시지를 못 보낸다, Chrome 메시지 문서). 그래도 콘텐츠 스크립트가 보낸 값(품목 번호, 1개의 양)은 서비스 워커가 다시 검사한다(Chrome 문서 "Content scripts are less trustworthy").

#### Q-EXT5. 채울 개수 → **정해짐: B2-23·B2-34, Q60** (decisions.md 2026-11-29)

상품을 저장할 때 "1개에 든 양"을 함께 저장하고(B2-23), 서버가 채울 수량을 계산한다(B2-34). 규칙(Q60)은 이렇다: g 품목은 필요량의 90%를 넘는 가장 작은 개수, 개수 품목은 올림. 예: 목살 510 g·500 g 상품 → 1개. 확장은 받은 숫자만 채운다.

#### Q-EXT6. 확장에 잠금을 걸까 (Q-EXT2 결정과 상관없음, 그대로)

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. 걸지 않는다 (추천)** | 앱과 같은 공개 API를 그대로 쓴다(api-v2 8.1에서 받아들인 위험) | 앱의 쓰기(체크, 교체, 확정)에도 잠금이 없어서 맞춰 갈 수 있다. 새로 생기는 쓰기는 "상품 주소 저장" 하나다. 엉뚱한 주소가 들어오는 것은 서버(B2-23 2번: 쿠팡 상품 주소만 받음)와 확장(여는 주소가 `https://www.coupang.com/`으로 시작하는지 다시 확인) 두 겹으로 막는다. 최악의 경우에도 다른 쿠팡 상품이 열릴 뿐이고, 담기 전에 심바가 화면을 본다 | 주소를 아는 누구나 저장해 둔 상품을 바꿀 수 있다(다른 데이터와 같은 수준) |
| 나. 상품 저장(쓰기)에만 비밀 코드 | AI 잠금(B2-16)처럼 코드를 받아 `chrome.storage.local`에 둔다 | 새 쓰기 하나는 막는다 | 앱의 다른 쓰기는 열려 있어서 막는 효과가 작다. 코드 입력 화면과 서버 검사가 늘어난다 |
| 다. 확장 전체 잠금 | 읽기까지 막는다 | - | 장보기 목록은 앱 API로 이미 공개다. 막아도 얻는 것이 없다 |

- 추천: **가**. 끼워 넣기 때문에 새로 생긴 점은 하나다. 목록이 쿠팡 페이지 안에 있으니 쿠팡 스크립트가 장보기 목록을 볼 수 있느냐다. 이것은 잠금이 아니라 "닫힌 그림자 DOM"으로 다룬다(E.3, E.4). 같은 목록은 공개 API로 이미 읽힌다.

#### Q-EXT7. 확장 테스트 방식 (Q-EXT2 결정으로 내용이 바뀜, 추천은 그대로)

| 선택지 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **가. Vitest 단위 + Playwright 확장 E2E + PC 확인 기록 (추천)** | (1) Vitest(`extension/` 안에서 따로 돈다): 응답에서 화면 값 만들기(Q51 주 고르기 포함), 서비스 워커의 메시지 검사와 "채울 일" 처리, 수량 채우기 함수를 손으로 만든 작은 HTML 조각에 돌려 보기. (2) Playwright 1.65.1: `launchPersistentContext` + `channel: 'chromium'` + `--load-extension`으로 확장을 띄우고, **`https://www.coupang.com/**` 요청을 `context.route`로 가로채 저장소의 가짜 검색·상품 페이지를 돌려준다**(진짜 쿠팡에는 요청이 나가지 않는다). manifest의 `matches`는 진짜 주소 그대로 둔다. 서비스 워커는 테스트 빌드에서 v1 E2E 서버(PGlite, `X-E2E-Today`, api-v2 7.2)를 부른다. 확인할 것: 목록이 뜨고 접히는지, 빈 화면·오류, 품목을 누르면 상품 화면이 열리고 칸이 채워지는지, 못 찾을 때 안내. 공용 테스트 잠금을 같이 쓴다. (3) PC 확인 기록(진짜 쿠팡): 검색 결과·상품·장바구니 화면에서 목록이 쿠팡 머리글·팝업과 겹치지 않는지, 글자·크기가 깨지지 않는지, 수량 칸 채우기(F2-39 3번 재현 방법, 5번 완료 확인) | 목록·상태·채우기를 자동으로 다시 확인한다. 진짜 쿠팡은 자동으로 열지 않는다(약관의 "자동화된 수단"에 가깝고, 이미 403도 받았다) | 가짜 페이지는 쿠팡의 진짜 CSS·스크립트를 담지 않는다. 그래서 **끼워 넣기의 새 위험(쿠팡 CSS·DOM과의 충돌, E.4)은 자동 테스트로 잡지 못하고** (3)에만 기대게 된다. 쿠팡 페이지를 통째로 저장해 가짜로 쓰면 더 비슷해지지만, 공개 저장소에 쿠팡 페이지 사본을 올리게 되어 하지 않는다. 확장이 있는 영속 컨텍스트에서 `context.route`로 `https://www.coupang.com` 첫 화면을 가짜 페이지로 바꾸면 콘텐츠 스크립트가 그 위에서 도는 것은 **확인했다**(E.8 확인 실험) |
| 나. 단위 테스트 + PC 확인 기록만 | (2)를 뺀다 | 준비가 적다 | 쿠팡 페이지 안에서 목록이 뜨고 채우기까지 이어지는 흐름을 자동으로 확인할 길이 없다 |

- 추천: **가**. 사이드 패널일 때는 확장 화면을 탭으로 열어 시험했다. 끼워 넣기에서는 그럴 수 없으므로 "쿠팡 주소를 가짜 페이지로 가로채기"로 바꿨다. 범위는 티켓의 대표 조건 위주로 좁게 잡고, 테스트 이름에 티켓 번호를 적는다.

### E.3 fe가 정한 항목 (선택, 이유, 버린 대안)

> **삭제됨 (390행, F3-45).** 이 표는 PC 확장(콘텐츠 스크립트·닫힌 그림자 DOM·서비스 워커·팝업·WXT 빌드)의 결정 기록이다. 그 코드는 모두 지웠다. 지금도 유효한 줄은 **"저장소 안의 위치"**(`extension/`은 pnpm workspace 패키지, 루트 검사에서 뺌 — 남은 순수 모듈 그대로)와 **"판 고정"**, **"타입"** 가운데 `domain/`을 가져다 쓰는 규칙뿐이다(웹뷰 순수 모듈도 `domain/` 함수를 가져다 쓴다, E.13.2).

| 항목 | 선택 | 이유 | 버린 대안 |
|---|---|---|---|
| **목록을 그리는 법** (Q-EXT2 결정에 따름) | 콘텐츠 스크립트가 `document.body` 맨 끝에 우리 요소 하나(`<jipbap-shopping>` 같은 사용자 정의 태그)를 붙인다. 그 안에 **닫힌(`mode: 'closed'`) 그림자 DOM**을 만들고 React 19.3.1로 목록을 그린다. 요소는 `position: fixed`로 화면 오른쪽에 떠 있고, 펼친 상태와 접은 상태(가장자리 손잡이) 둘이다. CSS는 그림자 DOM 안에만 넣는다. 맨 위에서 `:host { all: initial }`로 쿠팡에서 물려받는 글꼴·색·줄 간격을 지운다. 크기는 `rem`이 아니라 `px`로 쓴다(`rem`은 쿠팡 `<html>`의 글자 크기를 따른다). 토큰은 `:host`에 `--jipbap-` 접두어로 둔다(쿠팡 `:root` 변수와 이름이 겹치지 않게) | 쿠팡의 CSS가 우리 목록에 들어오지 않고, 우리 CSS도 쿠팡 화면에 새지 않는다. 닫힌 그림자 DOM은 쿠팡 스크립트가 `element.shadowRoot`로 안을 들여다보지 못하게 한다. 쿠팡 DOM 구조에 기대지 않고 `body` 끝에만 붙이므로 쿠팡이 화면 배치를 바꿔도 붙일 자리는 남는다 | 그림자 DOM 없이 바로 붙이기(쿠팡 CSS와 서로 섞인다), iframe 안에 그리기(WXT `createIframeUi`: 격리는 가장 강하고 HMR도 되지만, iframe 크기를 내용에 맞추는 일과 iframe ↔ 콘텐츠 스크립트 메시지가 하나 더 생긴다. 그림자 DOM으로 충분하지 않다고 드러나면 이리로 옮긴다), 쿠팡 화면의 특정 칸 옆에 붙이기(쿠팡 DOM에 기대어 개편 때 깨진다) |
| 어느 쿠팡 화면에 언제 뜨나 | `matches: https://www.coupang.com/*`(PC 쿠팡 전부. 검색 결과에서 상품 화면으로 옮겨 가도 목록이 따라오게). 쿠팡 페이지가 열리면 붙는다. 처음에는 접힌 손잡이로 뜬다. 툴바의 확장 아이콘(`action.onClicked`)이나 손잡이를 누르면 펼친다. 펼침·접힘과 보던 위치는 `chrome.storage.session`에 두어, 쿠팡 안에서 화면을 옮겨도(새 페이지 로드) 같은 상태로 다시 뜬다. 결제·로그인 화면(`/np/checkout` 등 정확한 주소는 F2-28에서 확인)에서는 붙이지 않는다(`excludeMatches`). 쿠팡이 주소만 바꾸는 이동(SPA)을 하면 `wxt:locationchange`로 "지금 상품 화면인가"를 다시 판단한다 | F2-29 1번 "확장 목록은 계속 보인다"를 새 페이지마다 다시 붙여서 지킨다. 결제 화면은 금액·주문을 다루는 곳이라 건드리지 않는다. 처음 모양(접힘/펼침)과 손잡이 위치는 D2-14가 정한다 | 늘 펼친 채로 뜨기(쿠팡 화면을 가린다), 아이콘을 눌렀을 때만 붙이기(새 페이지마다 다시 눌러야 한다) |
| 화면이 다시 붙을 때의 깜빡임 | 서비스 워커가 마지막 장보기 응답을 `storage.session`에 두고, 새 페이지의 목록은 그 값을 먼저 그린 뒤 다시 읽는다 | 쿠팡 안에서 페이지를 옮길 때마다 "불러오는 중"이 뜨지 않게 한다. 페이지가 바뀌는 순간 목록이 잠깐 사라지는 것은 끼워 넣기의 성질이라 막을 수 없다 | 매번 처음부터 읽기 |
| 쿠팡이 우리 요소를 지우면 | `body`의 자식 변화를 지켜보다(WXT `autoMount`·`MutationObserver`) 빠지면 다시 붙인다 | 쿠팡 화면이 다시 그려지며(하이드레이션 등) 모르는 요소를 지울 수 있다 | - |
| 키보드·마우스 이벤트 | 그림자 DOM 안의 키 입력·누르기가 쿠팡으로 퍼지지 않게 막는다(WXT `isolateEvents`). 버튼·체크 표시는 키보드로 닿고, 이름이 붙는다 | 1개에 든 양 칸에 숫자를 칠 때 쿠팡의 단축키(검색창 등)가 가로채지 않게 한다 | - |
| 글꼴 | 시스템 글꼴을 쓴다(D2-14가 다르게 정하면 다시 본다). 글꼴 파일을 쓰게 되면 `@font-face`는 그림자 DOM 안에서 먹지 않으므로 문서 쪽에 등록해야 한다(**쿠팡 문서에 하나 더 넣는 일**이 된다) | 쿠팡 페이지에 넣는 것을 하나라도 줄인다 | 글꼴 파일 넣기 |
| 서버를 부르는 곳 | **서비스 워커만** 부른다. 콘텐츠 스크립트는 `runtime.sendMessage`로 정해진 메시지만 보낸다: `getView`(오늘·장보기), `openItem(ingredientId)`, `takePendingFill()`, `reportFill(result)`, `saveProduct(ingredientId, unitAmount)`, `removeProduct(ingredientId)`. 서비스 워커가 주소를 직접 만들고(`/api/today`, `/api/weeks/{weekStart}/shopping-list`, B2-23 쓰기 API) 값을 검사한다. 주소를 통째로 받아 대신 부르는 메시지는 두지 않는다 | Chrome 문서: 콘텐츠 스크립트의 교차 출처 요청은 host 권한이 있어도 페이지 출처로 취급된다("Cross-origin requests are always treated as such in content scripts"). 서비스 워커는 host 권한으로 CORS 없이 부른다. Chrome 문서는 콘텐츠 스크립트가 넘긴 주소를 그대로 대신 부르지 말고, 넘기는 값을 좁게 하라고 권한다. 서버는 CORS 허용 머리글을 붙이지 않고 `Origin`도 보지 않으므로 지금 API 그대로 된다 | 콘텐츠 스크립트에서 바로 `fetch`(응답을 읽지 못한다), 서버에 CORS 허용 추가(아무 웹사이트나 심바 브라우저로 API를 읽게 된다, api-v2 8.3) |
| 서비스 워커가 잠들 때 | 다시 깨어나도 필요한 값(마지막 응답, 채울 일, 목록 상태)은 변수가 아니라 `chrome.storage.session`에 둔다. 콘텐츠 스크립트가 직접 읽지는 않는다(기본 접근 수준 그대로, 메시지로만 받는다) | MV3 서비스 워커는 30초쯤 쉬면 잠든다 | `storage.session`을 콘텐츠 스크립트에 열기(`setAccessLevel`. 쿠팡 페이지와 가까운 쪽에 값을 더 내주게 된다) |
| 저장소 안의 위치 | `extension/`을 pnpm workspace 패키지로 추가한다. 루트 `tsconfig.json`·`biome.json`·`vitest.config.ts` 검사 범위에서 `extension`을 뺀다(`mobile`과 같다) | Q-APP1 가와 같은 이유다 | 별도 저장소(타입 복사), `mobile/` 안에 넣기(Expo 번들러·Jest와 섞인다) |
| 서버 데이터 | 서비스 워커에 작은 함수들, 콘텐츠 스크립트에 작은 훅 하나. 목록이 붙을 때와 탭이 다시 보일 때(`visibilitychange`) 다시 읽는다. TanStack Query는 쓰지 않는다 | 요청이 읽기 2개와 쓰기 2개(상품 저장·지우기)뿐이다 | TanStack Query |
| 타입 | `domain/api-responses.ts`의 응답 타입을 `import type`으로 가져온다. 메시지 타입은 `extension/src/messages.ts` 한 파일. **(F2-28에서 바꿈, 2026-11-30)** 날짜 계산(`addDays`·`weekdayOf`·`weekStartOf`)은 앱처럼 `domain/date.ts`를 그대로 가져다 쓴다 (docs/api-v2.md 2.5 "날짜 계산은 앱이 그대로 가져다 써도 된다". 처음에는 타입만 가져오려 했지만 같은 날짜 계산을 두 벌 두게 되어 바꿨다). **(F2-38에서 더함)** 상품 주소를 서버가 저장하는 모양으로 맞추는 함수(`normalizeCoupangProductUrl`, "지금 보는 상품이 저장한 상품인가" 비교)와 1개의 양 상한(`UNIT_AMOUNT_MAX`)도 `domain/coupang-product.ts`에서 가져온다 (서버와 같은 규칙을 두 벌 두지 않으려고). 식단·합산·채울 수량 같은 계산은 여전히 가져오지 않는다 | 서버가 준 값은 확장에서 다시 계산하지 않는다. 쿠팡 화면을 연 뒤에야 알 수 있는 값으로 하는 계산만 `domain/` 함수로 가져다 쓴다 (2026-12-09 고침, decisions 378행) | 응답을 Zod로 다시 검사, 날짜 계산을 확장에 따로 두기 |
| 권한 | `storage`. `host_permissions`는 `https://www.coupang.com/*`(콘텐츠 스크립트, `sender.tab.url` 읽기), `https://jipbap.vercel.app/*`(서비스 워커의 API 호출). 개발 빌드에만 `http://localhost:3000/*`, 테스트 빌드는 E2E 서버 포트. `sidePanel`·`scripting`·`tabs`는 쓰지 않는다(탭 옮기기는 권한이 필요 없고, 쿠팡 탭의 주소는 host 권한으로 읽힌다. Chrome tabs 문서). `web_accessible_resources`는 두지 않는다(글꼴·그림 파일을 쿠팡 페이지에 내주지 않는다. 아이콘은 SVG를 코드 안에 둔다) | 필요한 것만 둔다. `web_accessible_resources`가 없으면 쿠팡 페이지가 `chrome-extension://` 주소를 시험해 확장이 있는지 알아내는 길도 하나 준다 | `<all_urls>`, `activeTab` |
| 서버 주소 | 빌드할 때 환경 변수로 넣는다. 비밀 값은 넣지 않는다 | 앱의 `EXPO_PUBLIC_API_BASE_URL`과 같은 규칙이다 | 하드코딩 |
| 요청 머리글 | `X-Jipbap-Client: chrome-extension/<manifest version>` | api-v2 2.4 | - |
| 여는 주소 검사 | 서비스 워커가 탭을 옮기기 전에 `https://www.coupang.com/`으로 시작하는지 확인한다. 아니면 옮기지 않고 목록에 오류를 보여 준다 | 서버 검사가 뚫려도 다른 사이트를 열지 않게 한다 | - |
| 그림자 DOM 열림·닫힘 (F2-28에서 정함) | 운영·개발 빌드는 닫힘, **E2E 빌드만 열림** (`extension/src/content/shadow-mode.ts`) | Playwright의 찾기(locator)는 열린 그림자 DOM만 들어간다. 나머지 코드는 같다 | E2E도 닫힘으로 두고 CDP로 안을 읽기(테스트 코드가 크게 늘어난다) |
| 작은 창(팝업)과 아이콘 (F2-28에서 정함, design-v2 20.9) | manifest 기본 팝업은 `popup.html`. 목록이 붙은 쿠팡 탭에서만 서비스 워커가 그 탭의 팝업을 비워(`action.setPopup`) 아이콘이 펴고 접기가 된다(`action.onClicked`). 못 붙이면 그 탭에 배지 `!`. 탭이 새 주소를 읽기 시작하면 기본으로 되돌린다 | 아이콘 하나로 "펴고 접기"와 "안내"를 둘 다 하려면 탭마다 팝업을 켜고 꺼야 한다 | 늘 팝업(펴고 접기를 팝업 안 단추로 해야 한다) |
| CSS 넣기 (F2-28에서 정함) | WXT `cssInjectionMode: "manual"` + `css` 옵션에 문자열(`?inline`). **`web_accessible_resources` 없음** | WXT 기본(`ui`)은 CSS 파일을 확장 주소에서 받아 오려고 `web_accessible_resources`를 만든다. 그러면 쿠팡 페이지가 그 주소를 시험해 확장이 있는지 알 수 있다 | `cssInjectionMode: "ui"` |
| 확장 ID 고정 | manifest `key`로 고정하지 않는다 | 서버가 `Origin`을 보지 않는다 | `key` 고정 |
| 판 고정 | 정확한 판을 적는다(`^` 없이) | 저장소 규칙 | - |

### E.4 쿠팡이 화면을 바꾸면 깨질 수 있는 곳, 새로 생기는 위험 (F2-27 2번)

> **PC 부분 삭제됨 (390행, F3-45).** "끼워 넣은 목록"·"수량 칸 찾기·채우기"(PC `fill-quantity.ts`)·상품 저장의 탭 주소 읽기(서비스 워커)·쿠팡 보안 정책(그림자 DOM `<style>`) 줄과 아래 "하는 일" 표의 목록 띄우기·검색 열기·수량 칸 채우기·상품 저장은 PC 확장 기록이다. **지금도 쓰이는 줄**은 앱 웹뷰 "모두 담기"가 같은 파일을 주입하는 **묶음 옵션**(`bundle-option.ts`)·**"장바구니 담기"**(`add-to-cart.ts`)·**덮개 X**(실제 파일은 `extension/src/mobile-cart/close-app-banner.ts`)·**크기 탭**과 "누르지 않는 것" 줄이다. 이 범위는 `src/no-page-clicks.test.ts`·`no-page-reading.test.ts`가 지금도 지킨다.

Q20 B와 Q-EXT2(끼워 넣기)에서 확장이 **쿠팡 페이지를 읽거나 바꾸는 부분**은 세 가지다. 우리 요소 하나 붙이기, 탭 주소 읽기, 수량 칸 하나 읽고 바꾸기. 가격·상품명·리뷰·장바구니는 읽지도 누르지도 않는다.

| 부분 | 쿠팡 페이지를 | 쿠팡이 무엇을 바꾸면 깨지나 | 깨졌을 때 보이는 것 / 고치는 곳 |
|---|---|---|---|
| **끼워 넣은 목록** (새로 생김) | `body` 끝에 우리 요소 하나를 **더한다**. 쿠팡 요소는 읽지도 바꾸지도 않는다 | (1) **CSS 충돌**: 그림자 DOM도 물려받는 속성(글꼴·색·줄 간격)과 `rem` 기준은 쿠팡을 따른다. `all: initial`과 `px`로 막지만, 쿠팡이 `body`나 우리 태그 이름에 `!important` 같은 규칙을 걸면 겉모양이 바뀔 수 있다. (2) **겹침**: 쿠팡의 고정 머리글·팝업·채팅 단추와 `z-index`가 부딪혀 목록이 가려지거나 쿠팡 단추를 가린다. 쿠팡 PC 화면은 폭이 넓어 오른쪽에 떠 있는 목록이 상품 정보를 덮을 수 있다. (3) **DOM 충돌**: 쿠팡이 화면을 다시 그리며 우리 요소를 지우거나, 하이드레이션 중에 모르는 요소 때문에 오류를 낼 수 있다. (4) **주소만 바뀌는 이동**에서 "상품 화면인가" 판단이 늦을 수 있다 | (1)(2) 목록이 깨져 보이거나 쿠팡 단추가 가려진다. 손잡이로 접으면 피한다. 고치는 곳은 우리 CSS 하나다. (3) 다시 붙이기로 대응한다. 쿠팡 화면이 깨지면 확장을 끄면 바로 원래대로 돌아온다. (4) 상품 저장 버튼이 안 보이거나 늦게 보인다 |
| 검색 주소 `/np/search?q=` (상품을 저장하지 않은 품목) | 읽지도 바꾸지도 않는다. 주소는 서버가 만든다 | 검색 주소 모양 | 검색 결과가 안 열린다. `domain/coupang-link.ts` 한 곳만 고치면 된다 |
| 상품 주소 `/vp/products/{id}?itemId=…&vendorItemId=…` 저장과 열기 | 저장할 때 **탭 주소만 읽는다**(서비스 워커가 `sender.tab.url`로) | 상품이 내려가거나 옵션 번호가 바뀐다. 주소 모양이 바뀐다 | 품절이나 없는 상품 화면이 열린다. 심바가 보고 다시 저장한다. 서버의 주소 검사(B2-23 2번)도 고친다 |
| 수량 칸 찾기·채우기 | **수량 칸을 읽고 값 하나를 바꾼다**(쿠팡 요소를 바꾸는 유일한 동작) | 칸의 구조나 이름, 화면 프레임워크, 화면이 그려지는 시점, 옵션을 고를 때 다시 그리기 | `not_found`·`mismatch`면 아무것도 바꾸지 않았다고 목록에 안내가 뜬다(Q-EXT3). 위험: 칸에 보이는 숫자와 쿠팡 내부 상태가 어긋나 1개로 담길 수 있다. 마지막 안전장치는 담기 전에 심바가 화면을 보는 것이다 |
| 묶음 옵션 (F2-41 "모두 담기"에서만, decisions.md "묶음 옵션"·"규칙 보강" 행) | 이름이 "{k}{단위}"인 `div.option-table-list__option` 하나의 라디오 칸에 사람과 같은 차례의 누르기 이벤트를 보낸다. 누른 뒤 `--selected`를 다시 읽는다. 코드는 `extension/src/content/bundle-option.ts` 한 파일 | 옵션 표의 클래스 이름(`option-table-list__…`)이나 이름 글자 | 못 찾으면 옵션 없이 지금처럼(수량 n), 골라지지 않으면 담지 않고 멈춘다. 고치는 곳은 그 한 파일 |
| "장바구니 담기" (F2-41 "모두 담기"에서만, 구현 뒤 바뀜) | 글자가 정확히 "장바구니 담기"인 `button`이 **하나**일 때만 `click()` 한 번. 누르기 직전에 수량 칸을 다시 읽어 맞을 때만. 누른 뒤 담긴 표시("장바구니에 담겼"·"담기 완료" 문구, "장바구니 가기" 단추)가 보이는지 읽는다(E.11). 코드는 `extension/src/content/add-to-cart.ts` 한 파일 | 단추 글자, 단추가 둘 이상 생김(떠 있는 막대 등), 담은 뒤 확인 문구·말풍선 | 단추를 못 찾거나 둘 이상이면 누르지 않고 "장바구니 담기 단추를 찾지 못해 담지 않았습니다", 문구가 시간 안에 안 보이면 "담겼는지 확인하지 못했습니다"로 멈춘다. 고치는 곳은 그 한 파일 |
| **"쿠팡앱으로 보기" 덮개의 X** (Safari "모두 담기"에서만, 383행 ⑦, **설계만 — 구현은 F3-39·F3-40**) | `#fullBanner`가 보일 때만, 그 안의 `button.close-banner-icon-button`이 **정확히 하나**이면 `click()` 한 번. 상품 화면 하나에 한 번까지. 조건은 E.14.8 (자). 코드는 `extension/src/content/close-app-banner.ts` 한 파일(새로 만듦) | 덮개의 id·클래스(`#fullBanner`, `close-banner-icon-button`). 단추에 글자·`aria-label`이 없어 클래스밖에 기댈 곳이 없다 | 못 찾으면 누르지 않고 그대로 채우기·담기를 이어 간다(덮개는 확장의 DOM 동작을 막지 않는다, E.14.8 (라)). 고치는 곳은 그 한 파일 |
| **크기 탭** (모바일 쿠팡 "모두 담기"에서만 — 앱 웹뷰, decisions 371행, F3-44) | 옵션 첫째 단계 탭(`.tab-selector__tab`)의 이름·골라짐을 읽고, 크기로 읽힌 탭 하나에 사람과 같은 차례의 누르기 이벤트를 보낸다. 누른 뒤 골라짐을 다시 읽고 옵션 목록을 새로 찾는다. 코드는 `extension/src/mobile-cart/size-tab.ts` 한 파일 | 탭 클래스 이름, 탭 이름 글자 모양(받은 것은 g "200g"·"1kg"뿐) | 읽을 탭이 없거나 맞는 크기가 없으면 열린 화면 그대로 + "크기를 고르지 못함", 눌러도 골라지지 않으면 그 자리에서 멈춘다(F3-44 6·7번). 고치는 곳은 그 한 파일과 `size-tab-name.ts` |
| "바로 구매"·결제·둘째 단계 옵션·쿠폰·수량 +/−·"장바구니 가기"·"장바구니 바로가기"·×(덮개 X 말고)·덮개의 "쿠팡앱으로 보기"(`a.go-app`)·"앱 열기"·"앱 설치하기", PC의 크기(중량) 탭 | 누르지 않는다(Q4). 그런 코드가 없다(`src/no-page-clicks.test.ts`가 "누르는 코드는 add-to-cart.ts·bundle-option.ts·size-tab.ts·close-app-banner.ts의 하나씩뿐, 부르는 곳은 모두 담기 한 품목"을 지킨다). 결제 화면에는 목록을 붙이지 않는다 | - | - |
| **감지** (끼워 넣기로 커짐) | 확장은 쿠팡에 직접 요청을 보내지 않는다. 하지만 우리 요소가 쿠팡 DOM에 있으므로 **쿠팡 스크립트가 "이 사용자 페이지에 모르는 요소가 붙었다"는 것을 알 수 있다**(닫힌 그림자 DOM은 안을 못 보게 할 뿐, 요소가 있다는 사실은 숨기지 못한다). 수량 칸 값이 사람이 친 것이 아니라는 것도 알아챌 수 있다(키 입력 없이 값만 바뀜) | 쿠팡이 확장을 알아채고 막거나 제재하는지는 **미확인** | 약관 위험(v2-plan 6.2)은 감수하기로 했다(Q3). 끼워 넣기로 "회사가 허락하지 않은 정보(컴퓨터 프로그램 포함)를 사이버몰에 … 게시"(서비스 이용 정책 발췌, v2-plan 6.1)와 글자로 더 가까워졌다. Q-EXT2 결정에 적힌 그대로다 |
| 쿠팡 로그인 | 관여하지 않는다 | - | - |
| 쿠팡 보안 정책(CSP) | 콘텐츠 스크립트가 그림자 DOM에 넣은 `<style>`과 `adoptedStyleSheets`는 `style-src 'self'`(인라인 스타일 금지)인 가짜 페이지에서도 먹었다. 같은 페이지의 인라인 `style` 속성은 막혔다(E.8 확인 실험, Chromium 159). **(F2-28에서 더함, 2026-11-30)** WXT가 넣는 `<style>`(`css` 옵션)도 `default-src 'self'` 가짜 페이지에서 적용됐다. 함정은 CSP가 아니라 WXT의 초기화 `:host { all: initial !important }`였다: `:host`에 다시 준 글꼴이 !important에 져서, 글꼴·글자색은 그림자 DOM 안 맨 바깥 요소에 준다 (`extension/src/content/panel.css`). 쿠팡의 실제 CSP는 **미확인** | 쿠팡이 CSP를 바꾼다 | 실험 기준으로는 엄한 CSP에서도 우리 스타일이 들어간다. 진짜 쿠팡에서 F2-28 첫 확인 때 다시 본다 |

**확장이 쿠팡에서 하는 일과 하지 않는 일 (F2-27 5번, 약관 위험 기록 v2-plan 6.2)**

| 하는 일 | 쿠팡 페이지와의 관계 |
|---|---|
| 장보기 목록 띄우기 | 쿠팡 페이지(결제 화면 빼고)에 우리 요소 하나를 붙이고 그 안의 닫힌 그림자 DOM에 그린다. 쿠팡 요소는 건드리지 않는다 |
| 쿠팡 검색 열기 (상품을 저장하지 않은 품목, F2-29) | 서버가 준 검색 주소로 탭을 옮긴다 |
| 저장한 상품 화면 열기 (F2-39) | 서버가 준 상품 주소로 탭을 옮긴다 |
| 수량 칸 채우기 (F2-39) | 품목을 누른 뒤 열린 상품 화면에서만, 한 번, 수량 칸 **하나**에 서버가 준 수를 넣는다. 상시 재고 품목은 하지 않는다 |
| "모두 담기" (F2-41, 구현 뒤 추가) | 심바가 확인을 누른 품목만, 지금 탭 하나에서 차례로: 상품 화면 열기 → (모바일 쿠팡, 덮개가 보이면) "쿠팡앱으로 보기" 덮개 X 한 번 누르기(383행 ⑦, E.14.8 (자)) → (모바일 쿠팡, 371행) 크기 탭 이름·골라짐을 읽고 큰 크기부터 그 탭 누르기(F3-44) → (있으면) 그 크기의 개수에 맞는 "{k}{단위}" 묶음 옵션 누르기 → 수량 칸 채우기 → 다시 읽기 → "장바구니 담기" 한 번 누르기 → 담긴 표시 읽기. 상시 재고·저장하지 않은 품목·집에 있음·오늘 이미 담은 품목은 하지 않는다 (E.11) |
| 지금 보는 상품 저장 (F2-38, Q-EXT4) | 탭 주소만 읽는다. 1개에 든 양은 심바가 넣는다 |

| 하지 않는 일 | 지키는 방법 |
|---|---|
| "바로 구매"·결제·둘째 단계 옵션·쿠폰·수량 +/− 누르기, 품목 하나를 눌러 열 때 "장바구니 담기"·묶음·크기 탭 누르기 | 그런 코드가 없다. 쿠팡을 누르는 코드는 "모두 담기"의 한 품목 안의 "장바구니 담기"·묶음 옵션·(모바일 쿠팡) 크기 탭·덮개 X뿐이다(E.11, `no-page-clicks.test.ts`). 결제 화면에는 붙지 않는다 |
| 상품 고르기(검색 결과에서 고르기, 다른 상품으로 바꾸기) | 검색 결과는 건드리지 않는다. 상품은 저장한 주소 그대로이고, 같은 상품 안의 크기 탭·묶음만 "모두 담기"가 고른다(371행) |
| 쿠팡 화면 내용 읽기(상품명, 가격, 재고, 리뷰) | 읽는 것은 탭 주소와 수량 칸, 그리고 "모두 담기"에서만 담기 단추의 글자, 묶음 옵션의 이름·골라짐, 담은 뒤 표시다 |
| 쿠팡에 직접 요청 보내기(스크래핑) | 서버 호출은 서비스 워커가 우리 API에만 한다 |
| 심바가 직접 연 상품 화면에서 채우기 | "채울 일"은 목록에서 누른 그 한 번만 있고, 쓰면 지워진다 |
| "집에 있음" 체크 바꾸기 | 확장은 체크를 읽기만 한다(F2-28 3번) |

### E.5 개발자 모드 설치 순서 (F2-27 1번, README에는 F2-28에서 옮긴다)

> **삭제됨 (390행, F3-45).** PC 확장 빌드(`pnpm --filter extension build`)가 없다. 이미 설치한 PC Chrome의 확장을 지우는 순서는 E.16.3(SB3-03 9번).

1. 저장소 루트에서 `pnpm install`을 한다.
2. `pnpm --filter extension build`. 가(WXT)면 `extension/.output/chrome-mv3/`, 나(Vite)면 `extension/dist/`가 생긴다.
3. Chrome에서 `chrome://extensions`을 열고 오른쪽 위 **개발자 모드**를 켠다.
4. **압축해제된 확장 프로그램 로드**를 누르고 2번 폴더를 고른다.
5. 툴바의 퍼즐 아이콘에서 집밥 확장을 고정한다. 쿠팡을 열면 목록 손잡이가 보이고, 손잡이나 아이콘을 누르면 펼쳐진다.
6. 업데이트: 자동 갱신은 없다. `git pull` → 2번 → `chrome://extensions`의 집밥 카드에서 다시 로드 → 열려 있는 쿠팡 탭 새로고침. 개발 중에는 가면 `pnpm --filter extension dev`와 Option+R을 쓴다.

### E.6 나중에 Safari 확장(F2-31)으로 옮길 때 (F2-27 3번)

> **삭제됨 (390행, 394행 ①, F3-45).** PC 확장을 지웠고 Safari 확장도 빌드에 넣지 않는다(394행 ①). 아래 표는 기록이다. 모바일 쿠팡 자동 담기는 앱 웹뷰가 순수 모듈을 주입한다(E.15).

- **(2026-12-09 갱신)** 묶음 라 조사 결과와 제안은 E.14(F3-38)에 있다. 아래 표 가운데 "새로 만드는 부분"의 Safari 패키징·유니버설 링크·나눠 쓰는 범위는 E.14.1·E.14.3·E.14.4가 대신한다.

끼워 넣기로 정해지면서 Safari로 다시 쓰는 부분이 오히려 늘었다. Safari에는 사이드 패널이 없지만 콘텐츠 스크립트와 그림자 DOM은 된다.

| 다시 쓰는 부분 | 새로 만드는 부분 |
|---|---|
| 서버의 장보기·상품 저장·개수 계산 전부(B2-06·B2-23·B2-25·B2-34) | 폰 화면 배치(D2-15). 좁은 `m.coupang.com` 화면 위에 떠 있는 목록의 모양 |
| `domain/` 응답 타입, 서비스 워커의 메시지와 API 호출, 주 고르기(Q51), "채울 일" 흐름 | `m.coupang.com` 주소에 맞춘 `matches`와 결제 화면 제외, 상품 화면 판단, 수량 칸 찾기(PC와 DOM이 다를 것이다, **미확인**) |
| 끼워 넣기 방식 그대로(콘텐츠 스크립트 + 닫힌 그림자 DOM + React 목록), 목록 부품 가운데 배치와 상관없는 것, 상태 문구 | Safari 패키징: 가면 `wxt build -b safari` → `xcrun safari-web-extension-packager`(WXT 문서. WXT는 Safari를 기본으로 MV2로 빌드하므로 MV3로 할지 F2-31에서 정한다). 그다음 iOS 앱(Expo)에 확장 타깃을 넣는다(`@bacons/apple-targets`는 experimental, v2-plan 6.4) |
| 여는 주소 검사, 담기는 사람 | 쿠팡 링크가 쿠팡 앱으로 넘어가 확장이 따라가지 못할 때의 안내(D2-15 2번) |

### E.7 다음 사람에게 맞춰 달라는 것

- **be (B2-23·B2-34)**
  - 장보기 응답 품목의 모양: 확장이 한 품목에서 읽는 것은 상품 주소, 상품 1개의 양, 채울 수량(상시 재고는 없음)이다. 예: `coupangProduct: { url, unitAmount, fillQuantity: number | null } | null`(이름과 모양은 be가 정한다). 상품이 없으면 지금처럼 `coupangUrl`(검색)만 온다. 이 타입이 `domain/api-responses.ts`에 있으면 확장은 `import type`으로 쓴다.
  - 쓰기 API(B2-23 1·4번): `Content-Type: application/json` 규칙 그대로다. 호출은 확장 서비스 워커가 하고, host 권한이 있어서 CORS 사전 확인에 막히지 않는다. 확장에서 콘텐츠 스크립트(쿠팡 출처)가 직접 부르는 일은 없다.
  - 주소 검사(B2-23 2번): fe 의견은 `https://www.coupang.com/vp/products/`로 시작하는지 보고, `itemId`·`vendorItemId`는 지우지 않는 것이다. 앱에서는 저장하지 않으므로(Q-EXT4) 짧은 주소(`link.coupang.com`)는 받지 않아도 된다.
  - 루트 검사 범위에서 `extension/`을 빼는 것(R3와 같은 일)에 동의해 주기를 요청한다.
  - be 절 "be 미확인"의 콘텐츠 스크립트 항목은 E.3에서 확인했다. be 절을 고치는 것은 be 몫이다.
- **po**: Q-EXT2로 확장 목록이 쿠팡 페이지 안에 뜬다. F2-28 2번 "coupang.com을 열고 확장을 열면"이 "쿠팡을 열면 목록(접힌 손잡이)이 보이고 펼치면"으로 바뀌는지 봐 주기를 요청한다. F2-29 1번 "확장 목록은 계속 보인다"는 "쿠팡 안에서 화면을 옮겨도 다시 뜬다"는 뜻이 된다(페이지가 바뀌는 순간 잠깐 사라진다). **품질 제안(일이 늘어남)**: 끼워 넣기의 새 위험(쿠팡 CSS·DOM과의 겹침)은 자동 테스트로 잡을 수 없다(Q-EXT7). 그래서 F2-28에 실기기 조건 하나를 더하기를 제안한다: "진짜 쿠팡의 검색 결과·상품·장바구니 화면(PC 폭 1280·1920)에서 목록이 펼침·접힘 모두 쿠팡의 머리글·검색창·담기 단추를 가리지 않고, 글자·크기가 명세대로이고, 결제 화면에는 뜨지 않는다(확인 기록)".
- **designer (D2-14)**: 정할 것.
  - 끼워 넣은 목록의 자리(오른쪽 고정 등), 펼친 폭·접은 손잡이 모양, 처음 모양(fe 기본은 접힘), 쿠팡 머리글·팝업과 겹칠 때의 규칙.
  - 상품 화면에서만 보이는 "지금 보는 상품으로 저장"과 1개에 든 양 칸의 배치.
  - 5번 실패 문구가 나오는 조건(`not_found`·`mismatch`·채울 일이 받아지지 않음).
  - 토큰(그림자 DOM 안의 CSS 변수, `px` 단위). 글꼴은 시스템 글꼴이 가장 가볍다. 글꼴 파일을 쓰면 쿠팡 문서에 하나 더 넣게 된다(E.3).

### E.8 미확인 사실

| 무엇 | 어디까지 찾았나 | 언제 확인하나 |
|---|---|---|
| 쿠팡 약관 원문 | 2026-11-29에 `coupang.com/np/policies/terms`를 다시 열었는데 403이었다(po 조사와 같다). 원문 대조는 Q3에 따라 하지 않는다 | 하지 않음 |
| 쿠팡 PC 상품 화면의 수량 칸 구조와 화면 프레임워크 | 상품 화면이 403이다. 검색에서 셀렉터 자료는 찾지 못했다(재고를 보는 남의 확장이 페이지 안 데이터 `exports.sdp`를 읽는다는 설명만 있다) | F2-39 착수 때 심바 PC의 Chrome 개발자 도구로 본다(심바 손이 필요하다) |
| 쿠팡 PC 화면의 고정 머리글·팝업·`z-index`, 결제·로그인 화면 주소 | 화면을 열 수 없다(403) | F2-28 착수 때 심바 PC에서 |
| 쿠팡의 실제 CSP | 엄한 CSP 가짜 페이지에서는 우리 스타일이 먹었다(아래 확인 실험). 쿠팡 응답 머리글은 403이라 못 봤다 | F2-28 |
| 쿠팡 PC가 주소만 바꾸는 이동(SPA)을 하는지 | 찾지 못했다 | F2-28 |
| 상품 주소에 수량을 넣는 매개변수 | 찾지 못했다(`itemId`·`vendorItemId`만 보인다, 스크레이퍼 업체 글 기준) | F2-39 |
| 쿠팡이 확장(붙은 요소, 키 입력 없는 값 바뀜)을 알아채거나 제재하는지 | 자료 없음 | 써 보며 |
| WXT 0.21.5가 TypeScript 7.0.2와 맞는지 | peer는 `typescript >=5.4`다 | Q-EXT1 가면 F2-28 첫날 |
| CRXJS 3.0.0에서 바뀐 점 | GitHub 릴리스 페이지에는 2.7.0까지만 있다 | Q-EXT1 다를 고를 때만 |
| Safari에 사이드 패널이 없는지 | 2023 GitHub 논의(w3c/webextensions #387)만 찾았다. 끼워 넣기로 정해져 영향이 거의 없어졌다 | F2-31 |
| 개발자 모드 확장이 있을 때 Mac Chrome이 시작할 때마다 경고를 띄우는지 | 찾지 못했다 | F2-28 설치 때 |

**확인한 것 (2026-11-29 fe 확인 실험)**

저장소 밖(fe 작업 공간)에 버리는 시험용 확장을 만들어 돌렸다. 코드는 저장소에 넣지 않았다. 브라우저는 Playwright 1.65.1이 받은 Chrome for Testing 159.0.8154.6(`channel: 'chromium'`, 화면 없이)이다. `https://www.coupang.com/vp/products/123?itemId=1&vendorItemId=2` 요청은 `context.route`로 가짜 페이지를 돌려주어 **진짜 쿠팡에는 요청을 보내지 않았다.** 가짜 페이지는 `Content-Security-Policy: default-src 'self'; style-src 'self'; …`를 달고, 페이지 스크립트로 `HTMLInputElement.prototype.value` setter를 바꿔 두었다.

| 확인한 것 | 결과 | 이 절의 어디에 쓰나 |
|---|---|---|
| `context.route`로 바꾼 쿠팡 주소에서 콘텐츠 스크립트가 도는가 | 돈다 | Q-EXT7 가의 (2) |
| 콘텐츠 스크립트가 CORS 허용 없는 로컬 API를 바로 `fetch` | `Failed to fetch`(막힘) | E.3 "서버를 부르는 곳" |
| 같은 요청을 서비스 워커가 대신 | 된다. 응답에 `sender.tab.url`이 쿠팡 상품 주소 그대로 온다(`tabs` 권한 없이, 쿠팡 host 권한만) | E.3, Q-EXT4 |
| 닫힌 그림자 DOM을 페이지가 볼 수 있나 | 페이지에서 `host.shadowRoot`가 `null`이다. 요소가 있다는 것은 보인다 | E.3, E.4 "감지" |
| 엄한 CSP에서 그림자 DOM의 `<style>`·`adoptedStyleSheets` | 둘 다 먹는다. 같은 페이지의 인라인 `style` 속성은 CSP에 막혔다 | E.4 "CSP" |
| 페이지가 바꿔 둔 value setter | 콘텐츠 스크립트(격리된 세계)에서 꺼낸 원래 setter는 페이지가 바꾼 것을 거치지 않는다(페이지 쪽 호출 0번). 보낸 `input` 이벤트는 페이지의 이벤트 처리기에 닿고, 칸 값이 3으로 바뀐다 | Q-EXT3 |
| WXT `createShadowRootUi`가 닫힌 그림자 DOM을 받나 | 받는다. `mode: 'closed' \| 'open'`, 기본은 `'open'`(WXT API 문서 `ShadowRootContentScriptUiOptions`). 그래서 `mode: 'closed'`를 직접 적는다 | E.3 |
| React 19 제어 입력 | React 19.3.1로 그린 수량 칸(`value` + `onChange`로 상태를 쥔 칸)에 같은 방법으로 3을 넣으면 React 상태도 3이 된다(화면의 "state:3" 확인). 페이지가 콘텐츠 스크립트보다 늦게 그려져도 칸을 기다렸다가 채운다(0.1초 간격으로 다시 찾기) | Q-EXT3 |

한계: 쿠팡이 무엇으로 그려지는지(React인지, 다른 것인지, 수량을 칸이 아니라 +/− 단추로만 받는지)는 여전히 **미확인**이다. 위 실험은 "React라면 이 방법이 통한다"까지다. Chrome for Testing 159 기준이라 심바의 Chrome 판에서는 F2-28 설치 때 다시 본다. 시험 코드는 fe 작업 공간(scratchpad)에만 있고 저장소에는 없다.

### E.9 출처 (2026-11-29 확인)

- Chrome, Cross-origin network requests (콘텐츠 스크립트 문장, 넘겨받은 주소를 그대로 부르지 말 것), 날짜 없음 https://developer.chrome.com/docs/extensions/develop/concepts/network-requests
- Chrome, Message passing (`runtime.sendMessage`, "Content scripts are less trustworthy", `externally_connectable` 없으면 웹 페이지가 메시지를 못 보냄, Chrome 148부터 Promise 응답), 날짜 없음 https://developer.chrome.com/docs/extensions/develop/concepts/messaging
- Chrome, chrome.tabs (host 권한으로 `url`·`title` 읽기, 옮기기는 권한 불필요), 날짜 없음 https://developer.chrome.com/docs/extensions/reference/api/tabs
- Chrome, chrome.storage (session 10 MB, 콘텐츠 스크립트는 기본 접근 불가, `setAccessLevel`), 날짜 없음 https://developer.chrome.com/docs/extensions/reference/api/storage
- Chrome, chrome.sidePanel (처음 추천안 근거, Chrome 114+), 날짜 없음 https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- Chrome, Manifest V2 지원 중단 일정 (Chrome 138 마지막, 139 제거, 2026-08-31 웹스토어 제거), 날짜 없음 https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline
- Chrome, Hello World (압축 해제 로드, 다시 로드가 필요한 것), 날짜 없음 https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world
- Chromium Extensions 메일링 리스트, "PSA: Removing `--load-extension` flag in Chrome branded builds" (Chrome 137, 2025-04-04 게시) https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY
- WXT API, `ShadowRootContentScriptUiOptions` (`mode`, `isolateEvents`, `inheritStyles`, `position`, `zIndex`), 날짜 없음 https://wxt.dev/api/reference/wxt/utils/content-script-ui/shadow-root/interfaces/ShadowRootContentScriptUiOptions.html
- Playwright, Chrome extensions (`channel: 'chromium'`, 정식 Chrome·Edge의 플래그 제거, MV3 서비스 워커 30초), 날짜 없음 https://playwright.dev/docs/chrome-extensions
- WXT 문서 v0.21.5: 콘텐츠 스크립트(그림자 DOM·iframe·통합 화면 비교, `cssInjectionMode: 'ui'`, `isolateEvents`, `all: initial`과 `rem`, `autoMount`, `wxt:locationchange`) https://wxt.dev/guide/essentials/content-scripts.html , 설치 https://wxt.dev/guide/installation.html , 진입점 https://wxt.dev/guide/essentials/entrypoints.html , 브라우저 대상 https://wxt.dev/guide/essentials/target-different-browsers.html , 브라우저 자동 열기 https://wxt.dev/guide/essentials/config/browser-startup.html , 배포(Safari 패키징) https://wxt.dev/guide/essentials/publishing.html , 비교(Plasmo "maintenance mode", Content script UI wrapper) https://wxt.dev/guide/resources/compare — 모두 날짜 없음
- 그림자 DOM 안의 `@font-face`가 먹지 않는 문제: Extension.js 문서 https://extension.js.org/docs/implementation-guide/shadow-dom.md , https://fbedussi.github.io/blog/til/The-font-face-rule-does-not-work-in-the-shadow-DOM
- CRXJS 릴리스 (2.6.1 Vite 8 지원, 2.7.0까지 표시) https://github.com/crxjs/chrome-extension-tools/releases
- 2026 비교 글(업체 글 포함, 참고만): https://merginit.com/blog/23082026-plasmo-vs-wxt-vs-crxjs-extension-js , https://extensionbooster.net/blog/wxt-vs-crxjs-chrome-extension-framework-comparison-2026/
- React 제어 입력에 값 넣기(원래 setter + input 이벤트): https://coryrylan.com/blog/trigger-input-updates-with-react-controlled-inputs , React 이슈 #10135 https://github.com/facebook/react/issues/10135
- 쿠팡 재고 확인 확장 설명(`exports.sdp`), 검색 요약만 https://chrome.google.com/webstore/detail/oibnkifibnpikbcijegofbfdoamjknlg
- Safari 사이드바 비교(2023) https://github.com/w3c/webextensions/issues/387
- 쿠팡 이용약관 https://www.coupang.com/np/policies/terms — 2026-11-29 직접 열기 403
- npm 레지스트리 (2026-11-29 조회, 판·배포일): wxt 0.21.5 (2026-10-26), @wxt-dev/module-react 1.2.2 (2026-03-14), vite 8.4.0 (2026-11-26), @vitejs/plugin-react 6.3.0 (2026-11-09), @crxjs/vite-plugin 3.0.0 (2026-09-24), plasmo 0.90.5 (2025-05-17), vite-plugin-web-extension 4.5.1 (2026-04-06), @types/chrome 0.3.9 (2026-11-27), @playwright/test 1.65.1 (2026-11-13), react 19.3.1 (2026-10-14)

### E.10 컨펌 기록

심바가 컨펌하면 리더십이 채운다. `docs/decisions.md`에도 같은 내용을 적는다. **이 표가 본문과 다르면 이 표가 기준이다.**

| 항목 | 심바 결정 | 날짜 |
|---|---|---|
| Q-EXT1 빌드 도구 | WXT 0.21.5 + React | 2026-11-30 (decisions.md) |
| Q-EXT2 목록을 띄우는 곳 | 쿠팡 페이지 안에 끼워 넣기 (fe 추천 사이드 패널과 다름. 깨질 위험·약관 위험 증가 감수) | 2026-11-29 (decisions.md) |
| Q-EXT3 수량 채우기 | 가. 목록을 그리는 같은 콘텐츠 스크립트가 채운다. 품목을 눌러 연 탭에서만 한 번, 심바가 직접 연 상품 화면은 채우지 않음. +/− 단추로만 바뀌는 구조면 fe가 멈추고 다시 묻는다. **(구현 뒤 바뀐 조건)** "쿠팡 버튼을 누르지 않음"은 "모두 담기"(F2-41)에서만 바뀌었다: 그 흐름 안에서 "장바구니 담기" 단추 하나와 수량에 맞는 "n개" 묶음 옵션 하나만 누른다(묶음 옵션은 2026-11-30 "묶음 옵션" 행). 품목 하나를 눌러 채울 때와 +/− 단추는 지금도 누르지 않는다 (E.11) | 2026-11-30 (decisions.md), 바뀜 2026-11-30 ("모두 담기" 행) |
| Q-EXT4 상품 저장 위치 | 확장에서 저장("지금 보는 상품으로 저장" + 1개에 든 양). 탭 주소만 읽음. 앱에서는 저장하지 않음 | 2026-11-29 (decisions.md) |
| Q-EXT5 채울 개수 | B2-23·B2-34. 규칙은 Q60(g 품목은 90%를 넘는 가장 작은 개수, 개수 품목은 올림) | 2026-11-29 (decisions.md) |
| Q-EXT6 잠금 | 가. 걸지 않는다(서버·확장 모두 쿠팡 상품 주소만 받고 쿠팡 주소만 연다. 제대로 막는 것은 v3 로그인) | 2026-11-30 (decisions.md) |
| Q-EXT7 테스트 | 가. Vitest 단위 + Playwright(번들 Chromium, 가짜 쿠팡 페이지) + 심바 PC 확인 기록 | 2026-11-30 (decisions.md) |
| E.3 fe가 정한 항목 | 컨펌(F2-27 확장 스택 컨펌 완료, Q-EXT1~7) | 2026-11-30 (decisions.md) |

### E.11 "모두 담기" (F2-41, fe 2026-11-30, 구현 뒤 추가)

> **PC 흐름 삭제됨 (390행, F3-45).** PC의 흐름 `background/cart-run.ts`·한 품목 `content/cart-step.ts`·결과 화면은 지웠다. **남은 것**: 쿠팡 단추·확인 `extension/src/content/add-to-cart.ts`, 묶음 옵션 `content/bundle-option.ts`, 대상 `extension/src/cart-targets.ts`, 기다림 값 `extension/src/cart-timing.ts` — 앱 웹뷰의 한 품목 `src/mobile-cart/mobile-cart-step.ts`가 이것들을 쓴다(E.14.12·E.15). 아래 흐름 표의 안전장치(다시 읽기, 멈추기, 두 번 담기 방지)는 웹뷰 쪽 기준이 E.15다.

심바 결정(decisions.md 2026-11-30 "모두 담기" 행)으로 Q20 B("담기는 사용자")·Q-EXT3("쿠팡 버튼을 누르지 않음")가 이 기능에서만 바뀌었다. 화면은 design-v2 20.13-3. 코드: 흐름 `extension/src/background/cart-run.ts`, 한 품목 `extension/src/content/cart-step.ts`, 쿠팡 단추·확인 `extension/src/content/add-to-cart.ts`, 대상 `extension/src/cart-targets.ts`, 기다림 값 `extension/src/cart-timing.ts`.

**흐름 (한 탭에서 차례로)**

| 단계 | 하는 곳 | 내용 |
|---|---|---|
| 시작 | 서비스 워커 | 콘텐츠 스크립트가 보낸 품목 번호(확인 상자에 보인 순서)가 기억한 장보기의 지금 대상과 같을 때만 시작한다. 주소는 기억한 장보기의 것만 쓴다. 이미 도는 중이면 두 번째는 시작하지 않는다 |
| ① 열기 | 서비스 워커 | 지금 탭을 저장한 상품 주소로 옮긴다(`tabs.update`, 새 탭 없음). 쿠팡 상품 주소가 아니면 열지 않고 "열리지 않음" |
| ② 묶음 옵션·채우기 | 새 화면의 콘텐츠 스크립트 | 뜰 때 한 번 `takeCartStep`. 탭 주소가 그 상품이 아니면 "열리지 않음". 맞으면 수량 칸이 그려지기를 기다린 뒤, **"n개" 묶음 옵션**(아래)이 있으면 고르고 0.8초 뒤 다시 읽어 골라졌을 때만 다음으로. 그다음 F2-39와 같은 함수로 수량 칸을 채우고 0.3초 뒤 다시 읽는다 |
| ③ 다시 읽기 | 콘텐츠 스크립트 | 누르기 전 간격 뒤 **수량 칸과 고른 묶음 옵션을 한 번 더 읽어** 맞을 때만 다음으로 |
| ④ 누르기 | 콘텐츠 스크립트 | 글자가 정확히 "장바구니 담기"인 `button`이 하나이고 누를 수 있을 때만. 누르기 직전에 서비스 워커에 묻는다(`beginCartClick`): 멈추기를 눌렀으면 누르지 않는다 |
| ⑤ 확인 | 콘텐츠 스크립트 | 누르기 직전부터 지켜보다(`MutationObserver`: 요소 추가·글자·`class`·`style`·`hidden`·`aria-hidden` + 0.15초마다 다시 보기), 12초 안에 담긴 표시가 **한 번이라도 보이면** 담음. 담긴 표시: 공백·줄바꿈을 지운 글에 "장바구니에담겼" 또는 "담기완료"가 든 가장 안쪽 요소(여러 요소로 나뉜 문구도 감싼 요소로 잡음), 또는 글이 "장바구니가기"·"장바구니바로가기"로 시작하는 단추·링크. 보인다 = `checkVisibility`(visibility·opacity 0 아님) + 크기 0 아님. 누르기 전부터 보이던 요소는 세지 않고, 숨어 있다가 보이게 된 요소는 센다. 열린 그림자 DOM·같은 출처 iframe 안도 본다. 아니면 "확인하지 못함". 말풍선의 "장바구니 가기"·"장바구니 바로가기"·×는 누르지 않는다 |
| 간격 → 다음 | 콘텐츠 스크립트 → 서비스 워커 | 담았으면 품목 사이 간격을 기다렸다가 `continueCartRun` → ① |

- 실패하면(어느 단계든) 그 품목에서 멈추고 다음 품목을 열지 않는다. 남은 품목은 "실패에서 멈춤".
- 멈추기: 옮기는 중·간격 중이면 바로 멈춘다. 채우는 중이면 ④에서 누르지 않고 멈춘다. 누른 뒤면 ⑤까지 마치고 멈춘다.
- 탭을 떠남: 탭을 닫으면(`tabs.onRemoved`, `tabs` 권한 없이 온다) 멈춘다. 채우는 중·누른 뒤·간격 중에 그 탭에 다른 쿠팡 화면이 뜨면 멈춘다. 누른 뒤 확인 전에 떠나면 "확인하지 못함"(담겼을 수 있어서).
- 시간 초과(서비스 워커는 30초쯤 쉬면 잠들어 타이머를 믿지 않는다. 메시지를 받을 때마다 다시 본다): 옮긴 뒤 20초 안에 새 화면이 일을 받아 가지 않으면 "열리지 않음"(로그인 화면처럼 목록이 붙지 않는 곳으로 넘어간 경우), 채우기·간격 중 30초 동안 소식이 없으면 "탭을 떠나 멈춤".
- **말풍선이 늘 같지 않다 (2026-11-30 심바 PC)**: "상품이 장바구니에 담겼습니다." + "장바구니 바로가기 >" 말고도 "1,950원 할인받고 담기 완료" + 할인 종료 카운트다운 + "장바구니 가기"가 뜨고, 금방 닫힌다. 첫 판(문구 그대로 + 새로 생긴 요소만, 8초)은 실제로 담겼는데 "확인하지 못함"으로 멈췄다. 위 ⑤로 넓혔다. 다른 문구가 또 나오면 `extension/src/content/add-to-cart.ts`의 `CART_ADDED_TEXTS`·`CART_GO_BUTTON_TEXTS`에 더한다.
- **묶음 옵션 (decisions.md 2026-11-30 "묶음 옵션"·"묶음 옵션 규칙 보강" 행, `extension/src/content/bundle-option.ts`)**:
  - 찾기: 심바 PC에서 받은 구조 `div.option-table-list__option`(고른 것에 `--selected`) 안의 `div.option-table-list__option-name` 글(공백·줄바꿈·폭 없는 글자를 지움)이 "{k}{단위}"인 것(앞에 "1kg ×" 같은 중량이 붙어도 됨). 단위는 품목의 수량 단위(상품 1개에 품목 1단위가 들었으면 품목 단위 모·봉·개 등, 아니면 "개")와 "개". 같은 k가 둘이면 그 k는 쓰지 않는다. 옵션 표가 늦게 그려질 수 있어 수량 칸이 보인 뒤 최대 2.5초 0.1초마다 다시 찾는다(묶음이 없는 상품은 그만큼 더 걸린다).
  - 고르기: 필요한 수량 n을 나누어떨어지게 하는 묶음 중 가장 큰 k(k ≤ n)를 골라 수량 칸에 n/k(두부 4모 → "2모" × 2, 등심 4개 → "4개" × 1). 1단위 옵션도 k = 1로 후보다. 나누어떨어지는 묶음이 없으면 지금처럼 수량 n(옵션을 누르지 않음). 다만 1단위가 아닌 묶음이 골라져 있으면 그대로 담으면 n배가 되므로 멈춘다(리더십 판단 2026-11-30).
  - 누르기: 그 옵션의 라디오 칸(`…__option-radio`, 없으면 옵션 요소)에 사람이 누를 때와 같은 차례의 이벤트(pointerover → mouseover → pointerdown → mousedown → pointerup → mouseup → click, bubbles·composed, button 0)를 보낸다. 2026-11-30 심바 PC에서 옵션 요소의 `click()`으로는 골라지지 않아 바꿨다. 이벤트가 위로 올라가 옵션·부모의 처리기에도 닿는다. 확장이 만든 이벤트는 `isTrusted`가 거짓이라, 쿠팡이 그것을 보면 여전히 골라지지 않는다(**미확인**).
  - 다시 읽기: 누른 뒤 최대 3초, 0.1초마다 옵션을 새로 찾아 `--selected`를 읽는다(쿠팡이 노드를 다시 그려도). 담기 직전에 한 번 더. 아니면 "{k}{단위} 묶음 옵션을 고르지 못해 담지 않았습니다. 옵션과 수량을 직접 골라 담아 주세요."로 멈춘다(design-v2 20.13-3).
  - 고르면 쿠팡이 같은 상품의 다른 옵션 주소로 화면을 새로 읽는 경우: 누르기 직전 서비스 워커에 알리고(`beginBundleSelect`, 단계 `bundling`), 같은 탭에 같은 상품 번호(`/vp/products/{번호}`)의 화면이 20초 안에 뜨면 "탭을 떠남"이 아니라 그 화면에서 고른 표시 읽기부터 이어서 한다.
  - 보이는 모양: 확인 상자는 필요한 수량만 품목 단위로 `{두부} · {4}모`, 진행 상자·결과 목록은 실제 담은 모양 `{두부} · 2모 묶음 2개` / 묶음 없이 `{두부} · 4모`.
  - 크기(중량) 탭(1kg/200g)은 이름이 "{k}{단위}"로 끝나지 않아 묶음으로 읽지 않는다. PC는 크기 탭을 건드리지 않는다(저장한 상품 주소의 크기 그대로). 모바일 쿠팡 "모두 담기"(앱 웹뷰)는 371행 범위로 크기 탭을 읽고 눌러 큰 크기부터 담고, 그 크기 안의 묶음을 탭을 고른 **뒤에** 고른다(F3-44, `mobile-cart-step.ts`). 가격은 읽지 않는다.
  - (F3-44 15번, 팀 기본값 18) 옵션 이름 앞에 크기가 붙은 줄("15구 × 1개 / 30구 × 1개 / 60구 × 1개", 10-4 실제 상품 1271064981)은 앞 크기를 탭 이름 규칙(`size-tab-name.ts`)으로 읽어, 그 덩어리의 크기(탭이 없으면 저장한 1개의 양)와 **다른 줄을 묶음 후보에서 뺀다**. 다른 크기 줄이 골라진 채 열렸으면 누르지 않고 그대로 채워 담고 "크기를 고르지 못함"을 단다. 앞 크기가 없거나 크기로 읽히지 않는 줄, 같은 크기 줄("1kg × 2개"와 1개의 양 1kg)은 지금과 같다. 옵션 표의 크기 줄을 크기 고르기에 쓰지는 않는다(Q-V3-48 A) — **424행(C-25)으로 바뀜: 줄이 모두 "{크기} × 1개"면 크기 줄로 크기를 고른다(F3-62, E.15.19).** 이 거르기는 크기 줄이 아닌 옵션 표(`30구 × 2개`가 섞임 등)에서 그대로 쓴다. PC는 이 조건을 쓰지 않는다.
- **"쿠팡앱으로 보기" 덮개 닫기 (decisions.md 383행 ⑦, Safari, 설계만 — 구현 F3-39·F3-40)**: ② 맨 앞(수량 칸이 그려지기를 기다린 직후, 크기 탭·묶음 옵션보다 먼저)과 ③ 다시 읽기 직전, 두 때에 덮개를 본다. 덮개가 보이고 X가 하나면 `pressAppBannerClose`가 `click()` 한 번. **그 상품 화면에서 한 번까지**(두 번째 때에 다시 떠 있어도 누르지 않는다). 닫히지 않거나 X를 못 찾아도 실패로 보지 않고 이어 간다. 덮개 안의 다른 것(`a.go-app` 등)은 누르지 않는다. 자세한 조건과 이유는 E.14.8 (자)
- 옵션을 골라야 담기는 상품(위 묶음 말고 색·맛 등): 그 HTML을 받지 못해(**미확인**) 미리 알아채지 않는다. 옵션은 고르지 않고 "장바구니 담기"만 누른다. 쿠팡이 담지 않으면 ⑤의 문구가 나오지 않아 "확인하지 못함"으로 멈춘다(그 품목은 "확인 필요"로 남아 그날 다시 담지 않는다).
- 쿠팡이 같은 화면에 "장바구니 담기" 단추를 둘 이상 두면(떠 있는 막대 등) 누르지 않고 멈춘다. 심바 PC에서 그렇게 나오면 고르는 규칙을 다시 정한다.

**품목 사이 간격과 기다림 값** (F2-41 8번, `extension/src/cart-timing.ts`)

| 값 | 크기 | 근거 |
|---|---|---|
| 채운 뒤 누르기 전 | 0.8~1.5초 (고르게 뽑음) | 사람이 수량 칸을 보고 단추로 손을 옮기는 정도. 쿠팡이 값을 되돌리는 경우(가짜 페이지 0.4초)를 다시 읽기로 잡을 시간도 된다 |
| 담은 뒤 다음 품목을 열기 전 | 2.5~4.5초 (고르게 뽑음) | 사람이 "담겼다" 말풍선을 보고 다음 상품으로 넘어가는 정도. 늘 같은 간격이면 기계처럼 보이기 쉬워 범위 안에서 뽑는다. 화면 읽기 시간까지 더하면 품목 하나에 대략 5~10초, 3개면 30초 안팎이다 |
| 수량 칸 기다림 / 다시 읽기 | 5초 / 0.3초 | F2-39와 같다 |
| 담긴 뒤 확인 기다림 | 12초 (처음 8초에서 늘림) | 쿠팡의 담기 요청이 느릴 때를 넉넉히 둔다. 말풍선이 금방 닫혀도 한 번 보인 것을 잡으므로 길어도 손해가 없다 (실제 걸리는 시간은 **미확인**) |
| 묶음 옵션 표를 기다림 / 누른 뒤 골라짐을 기다림 | 2.5초 / 3초 (0.1초마다 다시 찾음) | 2026-11-30 심바 PC에서 등심 "4개"를 찾지 못했고 고르기가 되지 않아 늘렸다 (실제 걸리는 시간 **미확인**) |
| 새 화면 기다림 / 한 품목 소식 끊김 | 20초 / 30초 | 위 "시간 초과" |
| (모바일 쿠팡, F3-44) 크기 탭을 누른 뒤 골라짐을 기다림 / 골라진 뒤 옵션을 새로 찾기 전 쉼 | 3초 (0.1초마다 다시 찾음) / 0.8~1.5초 (고르게 뽑음) | 골라짐 기다림은 묶음 옵션과 같다. 쿠팡은 탭을 누르면 같은 주소에서 골라짐·옵션 목록·품목 번호를 다시 그린다(E.14.8 (나)) — 골라짐이 먼저 바뀌고 목록이 뒤에 바뀔 수 있어, 사람이 바뀐 목록을 눈으로 보는 정도를 쉰다(사람보다 빠르지 않게). 실제 다시 그리는 시간은 **미확인**(SB3-03 3번 ⑤). 값은 `extension/src/mobile-cart/mobile-cart-timing.ts` |
| (모바일 쿠팡, F3-40 8번) 덮개 X를 누른 뒤 닫혔는지 봄 | 1초 (0.1초마다) | E.14.8 (자). 닫히지 않아도 실패가 아니다 |

- 한 번에 여러 탭을 열지 않는다. 쿠팡에 직접 요청을 보내지 않는다(탭을 옮기고 화면의 단추를 누를 뿐이다).
- 근거의 한계: 쿠팡이 어떤 기준으로 자동화를 알아채는지 자료가 없다(E.8 "감지" 그대로). 위 값은 "사람이 하는 속도보다 빠르지 않게"라는 기준으로 fe가 정했다. 심바 PC 확인에서 자동화 감지 화면이 보이면 간격을 늘린다.

**담은 기록 (두 번 담기 방지, F2-41 5번)**

| 무엇 | 어디에 | 언제까지 |
|---|---|---|
| 담은 품목과 "확인 필요" 품목 | 그 PC Chrome의 `chrome.storage.local`(확장 안, 키 `cartMarks`). 서버·앱에는 보내지 않는다 | 주마다 따로, **서버의 오늘(한국 날짜)이 바뀌면 모두 지운다**("열어봄"과 같은 저장소·같은 지우는 때, design-v2 20.5·20.13-3). 손으로 지우는 길은 없다. 확장을 지우면 같이 지워진다 |
| 지금 한 번(진행·결과 목록) | `chrome.storage.session`(키 `cartRun`) | 결과 목록의 "닫기"·다른 동작까지. Chrome을 끄면 지워진다 |

- 담은 품목은 그날 "모두 담기"의 대상에서 빠진다. 다시 담고 싶으면 품목을 눌러 열고 쿠팡에서 직접 담는다(20.13-3).
- 다른 PC나 앱에서 담은 것은 모른다.

**버린 대안**

| 대안 | 버린 이유 |
|---|---|
| 서비스 워커가 `scripting.executeScript`로 각 상품 화면에 함수 넣기 | 이미 쿠팡 화면마다 콘텐츠 스크립트가 돈다(Q-EXT3과 같은 이유). `scripting` 권한이 더 든다 |
| 품목마다 새 탭(또는 숨은 탭) 열기 | 동시에 여러 상품 화면은 자동 요청처럼 보이기 쉽고 심바가 무엇이 담기는지 볼 수 없다(20.13-3) |
| 쿠팡 장바구니 API를 직접 부르기 | 쿠팡에 직접 요청을 보내는 일이다(스크래핑과 같은 선). 화면의 단추를 누르는 것보다 약관·감지 위험이 크다 |
| 담은 뒤 장바구니 화면을 읽어 확인 | 쿠팡 화면 내용을 더 많이 읽게 된다(Q-EXT4). 말풍선 문구 하나로 충분하다 |
| 간격을 `chrome.alarms`로 | 최소 30초라 너무 길다. `alarms` 권한도 더 든다 |
| 담은 기록을 서버에 저장 | 앱·서버 범위가 늘어난다(be 몫). "열어봄"과 같은 규칙(그 PC에만)이 명세다 |

### E.12 확장 로그인 토큰을 두는 곳 (F3-10 5번, fe 제안 2026-12-01, 컨펌 대기)

확장은 앱에서 받은 연결 코드(8자리, 10분)를 `POST /api/extension/token`에 보내 **확장 토큰**(43자, 90일, 쓸 때마다 밀림)을 받고, 장보기 주소에 `Authorization: Bearer <토큰>`으로 싣는다 (api-v3 1장·3.2, B3-18). 이 토큰을 확장의 어디에 두는지다.

| 후보 | 남는 기간 | 누가 읽나 | 판단 |
|---|---|---|---|
| **`storage.local` + `setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })` (추천)** | Chrome을 껐다 켜도 남는다. 확장을 지우면 지워진다 | 서비스 워커·팝업 등 확장 자신의 화면만. 쿠팡 페이지에 끼워 넣은 콘텐츠 스크립트는 못 읽는다 (접근 수준을 낮춤) | 90일 토큰의 뜻대로 한 번 연결하면 계속 쓴다. 쿠팡 페이지 안에서 도는 코드(콘텐츠 스크립트)가 토큰에 닿지 않는다. 지금 `storage.local`을 콘텐츠 스크립트가 쓰는 곳은 없다(담은 기록은 서비스 워커만 읽는다) |
| `storage.session` | Chrome을 끄거나 확장을 다시 불러오거나 업데이트하면 지워진다 | 기본은 확장 자신만 | 문서가 민감한 값에 권하는 곳이다. 하지만 Chrome을 켤 때마다 앱에서 새 코드를 받아 다시 연결해야 한다 (10분 코드라 번거롭다) |
| `storage.sync` | 남는다 | 그 Google 계정으로 로그인한 **다른 PC의 Chrome에도 복사된다** | 토큰이 다른 기기로 퍼진다. 버린다 |
| 서비스 워커 변수 | 30초쯤 쉬면 사라진다 | — | 버린다 (E.3과 같은 이유) |

- **추천: `storage.local` + 접근 수준 `TRUSTED_CONTEXTS`.** 서비스 워커가 깨어날 때마다 접근 수준을 다시 건다(설정은 남지만 같은 값을 다시 거는 데 비용이 없다).
- **확장 밖에서 읽히는가 (F3-10 5번)**: 다른 확장·웹 페이지·쿠팡 페이지의 스크립트는 우리 확장의 `chrome.storage`를 읽을 수 없다. 우리 콘텐츠 스크립트도 위 설정으로 막는다. 다만 `storage.local`은 Chrome 프로필 폴더의 파일로 남는다. Chrome 문서는 그 파일의 암호화를 말하지 않는다(**미확인**). 그 PC의 사용자 계정에 들어온 사람은 파일을 읽을 수 있다고 본다. 이것은 Chrome의 쿠키·저장 비밀번호와 같은 위치의 위험이고, 토큰이 새면 앱에서 다시 연결하거나(새 코드를 받으면 앞의 연결이 끝나는지는 be 확인) 비밀번호를 재설정해 끊는다.
- 지우는 때: 서버가 401 `unauthenticated`를 주면(기간 지남, 앱 로그아웃, 비밀번호 재설정, 자동 담기 꺼짐) 토큰을 지우고 "로그인 안 됨"으로 돌아간다 (F3-10 3·4번). 확장 로그아웃(`DELETE /api/extension/token`)을 둘지는 design-v3 35장.
- 출처: Chrome for Developers "chrome.storage" (2026-12-01 읽음, 문서에 날짜 없음): local은 기본으로 콘텐츠 스크립트에 열려 있고 `setAccessLevel()`로 바꿀 수 있다. session은 브라우저를 다시 켜면 지워지고 민감한 값에 권한다. sync는 로그인한 Chrome끼리 복사된다.

### E.13 C-22 크기 탭: 탭 HTML 받는 순서와 계산 위치 (F3-35, fe-라1 제안 2026-12-09, **컨펌됨(378행)**)

묶음 라 C-21(개수 바꾸기)·C-22(크기 탭 읽고 누르기)의 구현 전 설계다(`docs/tickets-v3.md` F3-35). 실제 탭 구조는 HTML을 받은 뒤 E.11에 적는다(F3-35 2번). 이 절은 (1) 그 HTML을 받는 순서와 미리 따라가 본 기록, (2) 계산 위치 제안이다. **(2)는 심바 컨펌 전이라 F3-36·F3-37·B3-51 구현을 시작하지 않는다.**

#### E.13.1 크기 탭 HTML 받는 순서 (SB3-03 1번) — 미리 따라가 본 기록

- **받는 것**: 상품 둘(g 품목 하나, 계란 하나) × 두 때(열었을 때, 다른 탭을 한 번 누른 뒤) = HTML 4개 + 주소 4개 + "화면이 새로 읽혔나" 표시 2개. 화면의 **문서 전체**(`<html>` 줄의 outerHTML)를 받는다. 탭 줄이 어느 요소인지 아직 모르므로, 심바가 부분을 고르게 하면 탭 줄이나 묶음 옵션 표가 빠질 수 있어서다. 문서 전체면 탭 줄·묶음 옵션 표·수량 칸이 같은 묶음인지도 한 번에 본다(F3-35 2번).
- **두는 곳**: 심바 Mac의 `~/jipbap-coupang-html/` (저장소 밖). 문서 전체에는 쿠팡 머리글의 로그인 표시 등 개인 정보가 들 수 있어 **저장소에 올리지 않는다.** fe는 옵션 부분의 구조(클래스·계층·탭 이름)만 가짜 페이지(`extension/e2e/fixtures/`)로 옮기고, 커밋 전에 개인 정보가 없는지 본다(2026-12-01과 같은 원칙). 파일은 F3-37이 끝나면 지워도 된다(리더십이 정함).
- **화면이 새로 읽혔나**: HTML만으로는 탭을 눌렀을 때 문서가 새로 읽혔는지(주소만 바뀌는 이동인지) 알 수 없다. 그래서 누르기 전에 콘솔에서 페이지에 표시 하나(`window.__jipbapMark = 1`)를 두고, 누른 뒤 다시 읽는다. `1`이면 같은 문서, `undefined`면 새로 읽힘이다.
- **미리 따라가 본 기록 (fe, 2026-12-09)**: 가짜 상품 페이지(`coupang-product-page.html` + `fake-product.js`, 상품 9010·9016)를 번들 Chromium에 띄우고(진짜 쿠팡에는 요청하지 않음, 모든 요청을 가로챔), 개발자 도구가 그 메뉴에서 쓰는 것과 같은 개발자 도구 프로토콜 명령으로 순서를 따라갔다. 스크립트는 fe 임시 폴더에 두었다(커밋 안 함).

| 순서 | 심바가 누르는 것 | 따라가 본 방법 | 결과 |
|---|---|---|---|
| 요소 고르기 | Cmd+Shift+C 뒤 화면의 "200g" 탭 클릭 | `DOM.getNodeForLocation`(그 좌표) | `<div class="option-table-list__option-name">200g</div>`가 골라짐 — 이 단계는 안내에서 뺐다(문서 전체를 받으므로 필요 없음) |
| 문서 전체 복사 | Elements 맨 위 `<html …>` 줄 오른쪽 클릭 → Copy → Copy outerHTML | `DOM.getOuterHTML`(문서 요소) | 6,897자. 수량 칸·탭 이름·묶음 옵션 표가 모두 들어 있다. 골라짐: `1kg`(탭)·`1개`(묶음) |
| 확장 목록이 따라오나 | (확장 켠 채) | 닫힌 그림자 DOM 요소를 붙이고 복사 | 태그 `<jipbap-shopping>`만 들어가고 **안의 장보기 내용은 들어가지 않는다** |
| 다른 탭 누르기 | "200g" 탭 클릭 | 사람처럼 클릭 | 다시 복사한 문서의 골라짐이 `200g`으로 바뀜 |
| 새로 읽혔나 | 콘솔에 `window.__jipbapMark = 1` → 클릭 → `window.__jipbapMark` | 상품 9010(같은 화면에서 바뀜)·9016(고르면 옵션 주소로 새로 읽음) | 9010: 주소 그대로, `1` / 9016: 주소가 `?vendorItemId=2&opt=…`로 바뀌고 `undefined` — 두 경우를 가른다 |

- **따라가지 못한 것 (미확인)**: 개발자 도구 **화면 자체**(메뉴 글자, 오른쪽 클릭 메뉴의 자리)는 fe가 눈으로 누를 수 없어 프로토콜 명령으로 대신했다. 메뉴 글자는 Chrome 영어 화면 기준이고, 한국어 화면의 글자("복사" → "outerHTML 복사")는 확인하지 못했다. `pbpaste`로 파일에 쓰는 단계는 심바의 클립보드를 덮어쓰게 되어 돌려 보지 않았다 — 그래서 안내 끝에 한글이 깨지지 않았는지 심바가 바로 보는 확인 명령을 넣었다. 진짜 쿠팡의 문서 크기(수 MB 어림)에서 Copy outerHTML이 잘리지 않는지는 **미확인**(잘리면 확인 명령에서 "장바구니 담기"가 0으로 나온다).

#### E.13.2 C-21·C-22 계산 위치 (F3-35 4번)

**부딪치는 것**: E.3 "타입" 줄은 "식단·합산·채울 수량 같은 계산은 가져오지 않는다 — 확장은 계산하지 않는다"다. 그런데 C-21은 확인 상자에 "그 개수로 사는 양"(담을 개수 × 1개의 양)을 보이고, C-22는 기준 총량 T(같은 곱)와 **크기 고르기**(⑫: 읽은 탭 크기들로 합이 T와 딱 맞는 조합 중 큰 크기를 가장 많이)를 해야 한다. 이 계산의 입력 중 탭 크기는 **쿠팡 상품 화면을 연 뒤에야** 알 수 있다(확인 상자 때는 모름, ⑮).

| | (가) `domain/` 함수 하나를 확장이 가져다 씀 **(fe 추천)** | (나) 확장이 읽은 탭 크기를 서버에 보내 서버가 고름 |
|---|---|---|
| 하는 법 | be가 `domain/`에 순수 함수(예: 크기 고르기, 탭 이름 → 크기, 사는 양)와 테스트를 둔다(B3-51). 확장은 `normalizeCoupangProductUrl`처럼 import 한다(E.3 앞선 예). 콘텐츠 스크립트가 탭을 읽고 → 함수로 고르고 → 누른다 | 콘텐츠 스크립트가 탭 이름(또는 크기)을 서비스 워커로 → 서비스 워커가 새 주소(예: `POST /api/…/size-plan`)를 부름 → 서버가 고른 조합을 돌려줌 → 누른다 |
| 규칙이 한 벌인가 | 한 벌. PC·Safari 확장이 같은 파일을 쓴다(E.6 "다시 쓰는 부분") | 한 벌(서버) |
| 쿠팡 화면 내용이 서버로 가나 | 가지 않는다. 지금처럼 탭 주소만 서버로 간다(상품 저장) | **처음으로 간다.** 쿠팡 화면에서 읽은 것이 우리 서버로 나가는 첫 흐름이다. Q-EXT4(185행)·371행은 "읽는다"까지만 바꿨고, 서버로 보내는 것은 정하지 않았다. 처리방침(PO3-04)에 새 항목, 섞임 검사·로그 범위도 늘어난다 |
| "모두 담기" 진행 중 | 확장 안에서 끝난다. 품목마다 네트워크 없음 | 품목마다(크기 탭이 있는 품목) 서버 요청 하나. 서비스 워커가 잠든 뒤 깨는 길, 서버 오류·느림이 새 실패 이유가 된다(멈춤 문구·결과 목록에 한 갈래 더) |
| 권한 막기 (공통 사실 4, B3-48 3번) | 서버 값이 없으면 확장이 숨긴다. 다만 C-21로 사람이 개수를 넣을 수 있어 크기 고르기에 서버 값(`fillQuantity`)이 꼭 필요하지 않다 | 서버가 꺼진 사람의 요청을 거절할 수 있다. **그러나 확장 코드를 고친 사람은 (가)의 함수를 직접 넣어 똑같이 할 수 있어**, 실제로 막는 힘은 (가)와 같다. "꺼진 사람의 확장에 값이 오지 않음"은 (가)·(나) 모두 `fillQuantity`를 주지 않는 것으로 지킨다 |
| be 일 | 순수 함수와 테스트(B3-51 1~6번) | 위 + 주소·입력 검사·거절 코드·섞임 검사·옛 확장 대응 |
| E.3 문장 | "서버가 주는 값(채울 수량·필요량·합산)은 확장에서 다시 계산하지 않는다. 쿠팡 화면을 연 뒤에야 알 수 있는 값으로 하는 계산(C-22 크기 고르기, C-21 사는 양)은 `domain/`의 한 함수로 두고 확장이 가져다 쓴다"로 고친다 | 그대로 둔다 |

- **fe 추천: (가).** 계산의 입력이 쿠팡 화면에서만 나오므로, (나)는 E.3 문장 하나를 지키려고 쿠팡 화면 내용을 서버로 내보내는 새 흐름(처리방침·Q-EXT4 뜻)과 "모두 담기" 중간의 네트워크 실패를 들인다. 권한을 막는 힘은 (가)와 같다(위 표). 규칙이 한 벌이라는 E.3의 이유는 (가)도 지킨다 — `domain/` 한 파일, be가 만들고 테스트한다.
- (가)에서도 **바뀌지 않는 것**: 확장은 `fillQuantity`를 다시 계산하지 않는다(계산값은 서버 값 그대로, C-21로 바꾼 값은 사람이 넣은 값). 담을 개수·T·고른 조합은 서버·저장소 어디에도 남기지 않는다(공통 사실 2, F3-36 2번).
- **버린 대안**: (다) 확장 `src/` 안에 fe가 함수를 둔다 — Safari도 같은 확장 코드라 한 벌이긴 하지만, B3-51 인수 조건(무작위 1,000개, 1초)이 be 몫이고 `domain/`의 다른 단위 계산(`fillQuantityOf`의 정수 셈)과 같은 곳에 두는 편이 규칙을 맞추기 쉽다. (라) 확인 상자 전에 서버가 크기별 조합을 미리 줌 — 탭 크기를 상품 화면을 열기 전에는 모르므로 불가능하다(저장한 상품은 하나뿐, F-6).
- **be(B3-48)와 맞출 것**: (가)면 B3-48에 새 주소가 없다(B3-48 "선행" 줄). 함수 이름·자리는 B3-51에서 be가 정하고 fe가 가져다 쓴다. 입력은 (탭 크기 목록[품목 단위 정수], T[품목 단위 정수]) → 크기별 개수 또는 "없음"(⑪ 지금 동작), 탭 이름 읽기(g·kg / ml·L / "{정수}{단위}"·"{정수}구")도 같은 파일에 둘지는 be와 정한다 — 이름 읽기는 E.13.1의 실제 탭 이름을 본 뒤 확정한다(F3-35 3번).

### E.14 Safari 확장: 넣는 방법·로그인 넘겨받기·모바일 쿠팡 (F3-38, fe-라2 제안 2026-12-09, **컨펌됨(380행)**)

묶음 라 F3-38(v2 F2-31)의 조사와 제안이다. decisions 379행에 따라 이 결과로 심바가 (1) PC 확장 deprecate 여부, (2) 확장 토큰 방식(api-v3 10.2), (3) PC 연결 범위(10.9 질문 2)를 정한다. **컨펌 전에는 확장 타깃·앱 코드를 만들지 않고 EAS 빌드도 하지 않는다.** 조사일 2026-12-09. 실제 쿠팡에는 접속하지 않았다.

#### E.14.0 처음 볼 때 알아 둘 것 (아이폰 Safari 확장은 세 조각이다)

1. **집밥 앱**(이미 있음). 아이폰에서 Safari 확장은 혼자 설치되지 않고 앱 안에 들어 있다. 앱을 지우면 확장도 지워진다.
2. **확장의 웹 부분**: PC 확장과 같은 JavaScript(배경 스크립트·콘텐츠 스크립트·팝업). 우리 `extension/` 코드를 WXT로 Safari용으로 빌드한 것이다.
3. **확장의 네이티브 부분**(Swift 파일 하나, `SafariWebExtensionHandler`): 웹 부분이 `browser.runtime.sendNativeMessage`로 말을 걸면 답하는 작은 iOS 코드다. **앱과 웹 부분 사이의 다리**이고, 앱과 같은 "앱 그룹"·키체인을 읽을 수 있다.

Apple 문서가 정한 것 (Apple "Messaging between the app and JavaScript in a Safari web extension", 날짜 없음, 2026-12-09 읽음):
- 웹 부분 → 네이티브 부분 메시지는 **배경 스크립트와 확장 화면(팝업)만** 보낼 수 있다. "Content scripts that are injected into web content cannot send messages to the native app extension." (쿠팡 페이지 안 코드는 다리를 못 쓴다)
- **앱 → 웹 부분으로는 아이폰에서 메시지를 보낼 수 없다.** "You can't send messages from a containing iOS app to your web extension's JavaScript scripts." 그래서 앱은 값을 공유 저장소에 **두기만** 하고, 확장이 필요할 때 가져간다.
- 앱과 네이티브 부분이 값을 나누는 길은 **앱 그룹**이다. "You can store data in a shared space that both the macOS or iOS app and the native app extension can access and update, by enabling app groups."
- `nativeMessaging` 권한을 manifest에 적는다. 아이폰 Safari의 `sendNativeMessage`는 iOS 15부터(MDN browser-compat-data).

#### E.14.1 앱에 확장 타깃을 넣는 방법 (F3-38 1번)

| | **가. `@bacons/apple-targets` 5.0.0 (2026-07-17) 설정 플러그인 (fe 추천)** | 나. 직접 쓴 설정 플러그인 | 다. `ios/` 폴더를 저장소에 두고 Xcode로 관리 (prebuild 안 씀) |
|---|---|---|---|
| 하는 법 | `mobile/targets/safari/`에 `expo-target.config.js`(type `safari`), `SafariWebExtensionHandler.swift`, `assets/`(WXT Safari 빌드 결과물을 복사)를 둔다. `expo prebuild` 때 플러그인이 Xcode 확장 타깃(`com.apple.Safari.web-extension`)을 만들고, EAS가 서명하도록 `extra.eas.build.experimental.ios.appExtensions`에 등록한다(위젯과 같은 자리) | 가가 하는 일(Xcode 타깃 추가·Info.plist·빌드 단계·EAS 등록)을 우리 플러그인으로 | Xcode 프로젝트를 직접 고친다 |
| 상태 | 서드파티(Expo 공식 아님). README: "I haven't tested all of these and they may not work." 위젯 하나만 끝까지 시험했다고 적혀 있다. 요구: Expo SDK 53+, Xcode 16+. **SDK 58(2026-10-15 출시)과 맞는지는 출시일보다 앞선 판이라 미확인** | 우리가 유지 | 지금 저장소는 `ios/`를 두지 않는다(CNG). expo-widgets·HealthKit 등 다른 플러그인 설정을 손으로 따라가야 한다 |
| 위젯과 같이 쓰나 | 앱 그룹은 `app.json`의 `ios.entitlements["com.apple.security.application-groups"]`를 따라 쓰거나 타깃 설정에서 정한다. expo-widgets가 이미 `group.com.jhs851.jipbap`를 앱에 넣는다. **두 플러그인이 같은 Xcode 프로젝트를 고칠 때 부딪치지 않는지는 미확인**(prebuild 한 번으로 확인 가능, EAS 빌드 불필요) | 같은 문제를 우리가 다룸 | — |
| 버린 이유 | — | 가가 실패할 때의 길로 남긴다(스스로 넘어가지 않고 보고, F3-38 8번) | CNG를 버리는 큰 변화. 이후 모든 네이티브 변경이 손작업이 된다 |

- **experimental 도구를 쓴다**(v2-plan 6.4 그대로). 실패하면 그 자리에서 멈추고 보고한다.
- **웹 부분 빌드**: `wxt build -b safari --mv3`. 2026-12-09 지금 코드 그대로 돌려 봤다 — 오류 없이 `extension/.output/safari-mv3/` (manifest v3, `background.service_worker`)가 나왔다(커밋 안 함, 빌드 결과물). WXT는 Safari를 기본으로 MV2로 빌드하므로(`resolve-config.mjs`: `browser === "safari" ? 2 : 3`) `--mv3`를 적는다. 다만 아이폰 Safari에서 **배경을 서비스 워커로 두면 30~45초 뒤 죽은 채로 남는 보고**(Apple Developer Forums 758346, iOS 17.4~17.6)와 디버거에 안 보이는 보고가 있다. Apple 문서는 MV3면 "nonpersistent 배경 페이지 또는 서비스 워커"를 허용한다. 제안: **Safari 빌드만 배경을 nonpersistent 페이지(`background.scripts` + `persistent: false`)로** 두고, 실기기에서 서비스 워커와 비교한다(미확인).
- **App Store 빌드에 든다 (374행)**: 확장 타깃은 앱 빌드에 늘 들어간다. 개발용·운영 프로필 모두 같은 확장 코드다. 자동 담기를 켜고 끄는 것은 서버 권한(공통 사실 4)이라 빌드를 나누지 않는다.
- **EAS 빌드와 서명 (F3-38 6번, 336행 교훈)**: 확장 타깃은 새 번들 ID(`com.jhs851.jipbap.safari` 안)라 **새 App ID·새 프로비저닝 프로파일**이 필요하다. 비대화 래퍼(로봇 토큰)는 Apple에 로그인하지 않아 새 프로파일을 만들지 못하고 실패한다(F3-25와 같은 경우). 그래서 **개발용·운영 프로필마다 심바가 대화 모드로 한 번씩 빌드해야 한다** → SB3-03 4번에 "개발용 한 번" 더함을 제안(운영은 TestFlight에 올릴 때). 위젯 때 미확인으로 남은 "처음 한 번 Apple 계정 로그인"이 이 경우다.
- **로컬 확인 (EAS 수 안 씀)**: 이 Mac에 Xcode 26.2와 `safari-web-extension-packager`·`converter`가 있다. 컨펌 뒤 첫 단계로 별도 worktree에서 `expo prebuild` + 시뮬레이터용 `xcodebuild`(서명 없음)로 플러그인이 SDK 58·expo-widgets와 같이 되는지 먼저 본다. 실기기용은 EAS가 필요하다.

#### E.14.2 로그인: 연결 코드 없이 앱 로그인을 넘겨받을 수 있나 (심바 제안, 379행)

**결론: 된다(문서 근거). 실기기 확인은 미확인.** 넘겨받는 것은 앱의 로그인 세션 자체가 아니라, **앱이 Safari 확장 몫의 확장 토큰을 대신 받아 공유 키체인에 두는 것**이다.

| | **A. 앱이 Safari 토큰을 받아 공유 키체인에 둠, 확장은 네이티브 다리로 꺼냄 (fe 추천)** | B. 연결 코드 (PC와 같음, api-v3 10.2) | C. 앱의 세션 쿠키를 그대로 확장과 나눔 |
|---|---|---|---|
| 사용자가 하는 일 | 앱에 로그인돼 있으면 **아무것도 안 함**. Safari에서 확장을 켜면 바로 목록이 보인다 | 앱 설정 → 확장 연결 → 8자리 코드 → Safari 확장 화면에 입력(10분 안) | 아무것도 안 함 |
| 흐름 | ① 앱이 로그인돼 있고 승인됨이면, 앱이 지금 있는 주소 두 개를 이어 부른다: `POST /api/extension/pairing-code {client:"safari"}`(세션) → `POST /api/extension/token {code, client:"safari"}` → 토큰. **새 서버 주소 없음**(api-v3 10.2 (가) 그대로). ② 앱이 토큰을 키체인에 둔다: `expo-secure-store`의 `accessGroup`을 앱 그룹 `group.com.jhs851.jipbap`로, 접근 등급 `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. ③ Safari 확장의 배경 스크립트가 서버를 부르기 전에 `sendNativeMessage({type:"getToken"})` → Swift 처리기가 같은 키체인 항목을 읽어 돌려줌. ④ 서버가 401이면 확장은 "앱을 열어 주세요"(연결 끝남 모양) | 지금 PC와 같다. 토큰은 Safari 확장 저장소(`browser.storage`)에 | 앱의 Better Auth 세션 쿠키 키체인 항목을 공유 그룹으로 옮김 |
| 새로 만드는 것 | 앱: 토큰 받기·두기·지우기(`mobile/src/` 한 곳), Swift 처리기 약 40줄. 확장: 토큰을 저장소 대신 다리에서 꺼내기(배경 스크립트 한 곳). 서버: 없음(아래 "로그아웃"만 정함) | Safari용 연결 화면·코드 입력(D3-23·F3-39) | — |
| 앱 로그아웃 | 앱이 `DELETE /api/extension/token`(그 토큰)으로 서버에서 끊고 키체인 항목을 지운다(`clear-local-account-data.ts` 한 곳). **확장도 바로 끊긴다** | 끊기지 않는다(api-v3 10.9 질문 3, 지금 PC와 같음) | 끊긴다 |
| 계정 삭제 | 서버가 cascade로 토큰을 지우고(B3-18 5번), 앱이 키체인 항목을 지운다 | 서버가 지움 | 같음 |
| 임시 비밀번호 발급(심바) | 서버가 토큰을 지움 → 확장 401 → "앱을 열어 주세요". 앱이 다시 로그인하면 새 토큰을 받아 둔다 | 앱에서 새 코드 → 다시 입력 | — |
| 90일 기간 | 앱이 앞에 나올 때 토큰이 없거나 401이면 새로 받는다. 확장을 쓸 때 토큰은 늘 서버에서 "쓸 때마다 밀림"(B3-18) | 90일 안 쓰면 다시 코드 | — |
| 자동 담기 끄기 | Safari 토큰은 남음(10.2 (가) 그대로), 꺼진 모양 | 같음 | 같음 |
| 보안 | 토큰은 **키체인**(잠금 풀린 동안만, 이 기기만, 백업·iCloud에 안 감)에 있고, 꺼내는 길은 배경 스크립트 → 다리뿐. 쿠팡 페이지 안 콘텐츠 스크립트는 다리를 부를 수 없다(Apple 문서). 확장 저장소에 남기지 않는다(F3-38 5번) | 토큰이 Safari 확장 저장소(`storage.local`, 디스크)에 남는다. PC는 `setAccessLevel`로 콘텐츠 스크립트를 막았지만(E.12), **Safari의 `storage.local.setAccessLevel`은 27.2에서야 들어가고 메모가 "session 저장소만 지원"이라 모호하다**(MDN compat). 막는 힘이 PC보다 약할 수 있다(미확인) | 세션 쿠키는 계정 전체 권한(AI·설정·계정 삭제). 확장 쪽에서 새면 피해가 가장 크다. 세션 갱신 때 앱과 확장이 서로 덮어쓸 수 있다. **버린다** |
| 위험 | 같은 앱 그룹에 든 **위젯 확장도 그 키체인 항목을 읽을 수 있다**(우리 코드라 실제 위험은 작음. 따로 두려면 새 그룹 `group.com.jhs851.jipbap.safari`를 앱·Safari 확장에만, 프로파일이 하나 더 바뀜). 다리 코드는 iOS 네이티브(Swift) | 사용자 손이 한 번 더. 코드가 10분이라 폰 하나로 앱↔Safari를 오가야 함 | — |

- 근거: Apple "Sharing access to keychain items among a collection of apps"(날짜 없음, 2026-12-09 읽음) — "You can use app group names as keychain access group names, without adding them to the Keychain access groups entitlement." 그래서 **새 기능(키체인 공유 entitlement)을 켜지 않고** 위젯 때 이미 있는 앱 그룹을 쓴다. 다만 Safari 확장 App ID에 앱 그룹을 다는 일은 새 프로파일에 들어간다(E.14.1). `expo-secure-store` 58.0.3은 `accessGroup` 옵션이 있고, 키체인 항목을 `kSecAttrService`(기본 `"app"`)·`kSecAttrAccount`(키 이름)로 찾는다(`SecureStoreModule.swift` 187~202행) — Swift 처리기가 같은 값으로 찾으면 된다.
- 지금 앱 세션 값(`jipbap_cookie`, `mobile/src/auth/session-storage.ts`)은 **그대로 앱 기본 그룹**에 두고 공유하지 않는다. 공유 그룹에 새로 두는 것은 Safari 토큰 하나다.
- 앱을 지우면 확장도 지워진다. 키체인 항목은 iOS 동작상 남을 수 있으므로(F.14), 다시 설치한 앱이 첫 로그인 전에 그 항목을 지운다.
- **A에서 바뀌는 결정**: api-v3 10.9 질문 3("앱 로그아웃 때 Safari 토큰") → A면 "끊는다"가 자연스럽다(앱 로그인을 따르는 확장). 승인됨이 아닌 사람(신청자 등)은 앱이 토큰을 받지 않으므로 연결되지 않는다(F3-39 6번). 앱 설정의 "Safari 확장 연결"(D3-24 3번·F3-42 3번)은 코드 상자 대신 "앱에 로그인하면 Safari 확장도 연결됩니다" 안내로 바뀐다(designer·po 몫, 리더십 보고).
- **PC는 A를 쓸 수 없다**: PC Chrome은 아이폰 키체인에 닿지 않으므로 PC를 남기면 연결 코드(B)도 남는다.

#### E.14.3 폰에서 자동 담기가 되나 (F3-38 2·4번) — 공개 자료로 본 것, 나머지는 미확인

| 항목 | 결과 | 근거·남은 일 |
|---|---|---|
| 쿠팡 링크가 쿠팡 앱으로 넘어가나 | **심바 실기기 2026-12-09** (상품 `https://www.coupang.com/vp/products/7311127161`): (1) Safari 주소창에 직접 친 주소 → **Safari에 남음**. (2) 그 화면 안의 추천 상품을 누름 → 쿠팡 앱으로 넘어가지 않고 **Safari 새 탭이 열림**. (3) 메모 앱의 링크를 누름 → **쿠팡 앱이 열림**. 확장이 `tabs.update`로 옮기는 이동이 Safari에 남는지는 아직 **미확인**이다(사용자 누름이 아니라 (1)에 가까울 것으로 봄, 뼈대 실기기 확인 SB3-03 3번) | 아래 "새 탭이 주는 영향" |
| 넘어가지 않게 여는 법 | **Safari 주소창에 직접 치면 된다**(심바 실기기 2026-12-09 (1)). 집밥 앱·메모·메시지에서 링크를 누르면 쿠팡 앱으로 간다((3)) — 그래서 Safari 쪽 장보기는 **Safari에서 시작**해야 한다(앱의 "상품 열기"는 쿠팡 앱으로 간다). 안내 문구는 D3-23 | 확인됨 |
| 아이폰 Safari가 여는 쿠팡 주소 | **`www.coupang.com`** (심바 실기기 2026-12-09 (4), `m.coupang.com` 아님). 그래서 PC 확장의 `matches`(`www.coupang.com`·`cart.coupang.com`)를 그대로 쓸 수 있고 모바일 주소를 더하지 않는다. 다만 **같은 주소가 좁은 화면에서 다른 부품을 보인다**: 2026-12-01에 받은 PC 수량 칸 HTML(`extension/e2e/fixtures/coupang-product-page.html`)의 바깥 칸에 `max-[600px]:twc-hidden`이 붙어 있다 → 폭 600px 아래(아이폰)에서는 **PC 수량 칸이 숨는다**. 화면 찾기 선택자는 폭에 따라 갈라야 할 수 있다 | 손작업 ①(SB3-03 3번 ①)의 (다) "창" HTML |
| 목록 끼워 넣기 | **될 것** — 콘텐츠 스크립트·그림자 DOM은 Safari에서 된다(E.6). 좁은 화면 배치는 D3-23 | 미확인(실기기) |
| 수량 칸 채우기 | **화면에 바로 있다(시트 아님)** — 2026-12-09 심바 아이폰 HTML(E.14.8). 같은 문서에 칸이 **두 벌**(PC용은 600px 아래에서 숨음, 모바일용은 601px 위에서 숨음). 지금 `findQuantityInput`은 문서 순서로 **숨은 PC 칸**을 고른다 → Safari 갈래는 **보이는 칸**을 고르게 바꾼다. 숨은 칸에 넣어도 쿠팡이 받는지는 **미확인** | E.14.8 (가) |
| "장바구니 담기" 단추 | **하나다.** 글자 "장바구니 담기" `button`이 문서에 하나, 좁은 화면에서는 아래 고정 막대(`position: fixed`) 안. 지금 `findCartButton` 그대로 쓴다. **담는 순간 Safari "'쿠팡'에서 열겠습니까?" 창이 뜬다**(심바 실기기 (다), 담기는 됨). 창에서 **"취소"를 누르면 Safari 화면이 그대로 남는다**(심바 실기기 2026-12-09 밤) → E.14.8 (다) | E.14.8 (가)(다) |
| 묶음 옵션 (231행) | **PC와 같다.** `option-table-list__option(--selected)` > `__option-radio`·`__option-name`("1개"…"6개"). `bundle-option.ts` 그대로 | E.14.8 (가) |
| 크기 탭 (C-22) | **구조 받음.** `div.tab-selector__tab(--selected)` > `div.tab-selector__tab-title`("1kg"·"200g"). 누르면 **같은 주소에서** 옵션 목록·상품 번호 글이 다시 그려진다 | E.14.8 (나) |
| 담긴 표시 | 문구 묶음(i18n)은 PC와 같다("상품이 장바구니에 담겼습니다." 등). 실제 모바일 말풍선은 **못 받음**(1~2초 뒤 닫힘) | 미확인(실기기) |
| 앱으로 보내기 | 상품 화면에 "앱 열기" 띠(`.app-atf-redirect-nudge`)와 전체 화면 덮개(`#fullBanner`)가 있다. **상품 화면(계란)에서도 덮개가 떴다**(심바 실기기 2026-12-09 밤, 심바가 X를 누름). 기능상 수량·담기를 막지 않는다(판단). 확장은 덮개가 보이면 X를 한 번 누른다(383행 ⑦) | E.14.8 (라)(자) |
| 확장 API | 지금 확장이 쓰는 것 중 `storage.session`(Safari 16.4+), `storage.local.onChanged`, `tabs.update/onRemoved`, `action.*`, `runtime.sendMessage`는 Safari에 있다. **`storage.local.setAccessLevel`은 Safari 27.2부터, 메모 "session만"** → A안이면 토큰을 `storage.local`에 두지 않으니 문제 없음 | MDN browser-compat-data (2026-12-09) |

- **"새 탭이 열림"이 확장의 탭 다루기에 주는 영향** (심바 실기기 2026-12-09 (2)를 바탕으로 한 fe 판단, 실기기 확인 전):
  1. **상품 열기**: 확장은 지금도 새 탭을 만들지 않고 **보던 탭을 `tabs.update`로 옮긴다**(E.3). 쿠팡 화면 안 링크가 아니므로 (2)의 새 탭 동작을 타지 않을 것으로 본다(미확인). 바꾸지 않는다.
  2. **사용자가 쿠팡 화면 안 상품을 누르면 탭이 쌓인다.** 새 탭에도 콘텐츠 스크립트가 붙고, 펼침·보던 주는 `storage.session`(확장 전체 공유)이라 목록은 따라온다. 확장이 탭을 닫거나 합치지는 않는다(쿠팡 화면을 건드리지 않는 원칙).
  3. **"모두 담기"는 한 탭(시작한 탭 id, `cart-run.ts`)에서 품목을 차례로 연다.** 진행 중에 사용자가 쿠팡 화면 안을 누르면 새 탭이 앞으로 오고, 담던 탭은 뒤로 간다. 아이폰 Safari가 뒤 탭의 스크립트를 멈추면 담기가 그 자리에서 멈춘다(미확인). PC처럼 "탭이 닫히면 멈춤"(`cartTabRemoved`)만으로는 부족하다. 제안: Safari 갈래는 **담던 탭이 앞 탭이 아니게 되면 멈추고 결과 목록에 "중단됨"**을 보인다(`tabs.onActivated`). 진행 화면에 "담는 동안 쿠팡 화면을 누르지 마세요"류 안내를 둘지는 D3-23(designer). 실기기에서 뒤 탭이 실제로 멈추는지는 SB3-03 3번.
- **손작업 ① 미리 따라가 본 기록 (fe-라2, 2026-12-09)**: 가짜 상품 페이지(PC HTML 구조로 만든 e2e 가짜 페이지)를 이 Mac의 로컬 서버(127.0.0.1)에 두고 시뮬레이터 iPhone 17 Pro(iOS 26.3, 한국어) Safari에서 열어 뜨는 것을 봤다. 저장·확인 명령(`pbpaste` 대신 같은 HTML을 파일로 써서 `wc -c`·`grep -c "장바구니"`)은 실제 폴더 `~/jipbap-coupang-html/`에서 돌렸다(3,833바이트, UTF-8, "장바구니" 2개. 시험 파일은 지움). **화면에서 누르지 못한 것**: 이 에이전트에는 Mac 화면 클릭 권한이 없어 Mac Safari 메뉴·웹 인스펙터를 직접 열지 못했고, `pbpaste`는 이 에이전트 쪽에서 클립보드가 비어 보여 돌리지 못했다. 그래서 메뉴 글자는 **이 Mac의 Safari 27.2 한국어 문자열 파일**(`Safari.framework` `Localizable.strings`: Develop=개발자용, `WebInspectorUI` `localizedStrings.js`: Console=콘솔, Elements=요소, Copy=복사하기, HTML=HTML)과 **iOS 26.3 시뮬레이터 런타임의 설정 문자열 파일**(`MobileSafariSettings.bundle` `Developer.strings`: 고급·웹 인스펙터, `Preferences.app` Apps=앱)에서 확인했다. 메뉴가 몇 단으로 이어지는지, 아이폰 신뢰 창 글자, 심바 아이폰 iOS 버전의 글자는 **미확인**.
- 모바일 HTML은 **PC가 아니라 Mac Safari의 웹 속성(Web Inspector)으로 아이폰 화면을 연결해** 받는다(케이블). 이 받기는 Safari 확장 빌드 없이도 할 수 있어, 확장을 만들기 전에 "모바일에서 자동 담기가 되나"의 대부분을 먼저 알 수 있다. 순서 초안은 보고의 SB3-03 초안(실제 쿠팡 접속이라 심바 허락).
- 안 되는 항목은 F3-38 4번대로 **그 부분만 상품 화면 열기로** 두고 리더십에 보고한다.

#### E.14.4 PC 확장 코드와 나눠 쓰는 범위 (E.6을 이 절로 갱신)

| 같은 코드 (`extension/`) | Safari만 따로 |
|---|---|
| 목록·확인 상자·결과 목록 화면, 서버 메시지, "모두 담기" 흐름(`cart-run.ts`), C-21·C-22 `domain/` 함수(E.13.2 (가)), 담기 안전장치 | 쿠팡 화면 찾기(모바일 DOM 선택자: 수량 칸·담기 단추·옵션·담긴 표시) — `src/content/` 안에 화면별 파일로 나눔. (`matches`는 PC와 같은 `www.coupang.com` — 심바 실기기 2026-12-09. 좁은 화면 부품은 화면 찾기에서 가름). 토큰을 꺼내는 곳(A: 다리 / PC: `storage.local`). 배경 형식(nonpersistent 페이지). 빌드 `-b safari --mv3` → `mobile/targets/safari/assets/`로 복사 |

- 그래서 확장은 **한 코드에 브라우저별 갈래 두 곳**(화면 찾기, 토큰)이다. `no-page-reading`·`no-page-clicks` 검사는 Safari 갈래에도 돈다(F3-40 6번).

#### E.14.5 PC를 deprecate할 때의 판단 자료 (379행)

> **삭제됨 — 판단 끝 (390행 ②, 393·394·403·404행, F3-45).** PC는 deprecate 뒤 삭제했고, 새 자동 담기 길은 Safari가 아니라 **앱 웹뷰**다(393행). 아래 표와 추천은 결정 전 기록이다. 표의 "PC가 스토어 밖 예비 길"(1번)은 이제 없다 — 웹뷰가 막히면 돌아갈 길은 앱 장보기의 쿠팡 링크다(공통 사실 11).

| | PC Chrome 확장 | Safari 확장 |
|---|---|---|
| 지금 상태 | **실제 쿠팡에서 확인됨**(2026-11-30: 수량 채우기·"모두 담기"·묶음 옵션·말풍선). 수량 한도 판단의 뒤바뀜은 2026-12-09 고침(넣기 전 한도 검사를 뺌, E.14.8 (마)). 실제 쿠팡 PC 재확인 **확인됨**(2026-12-09 심바, SB3-03 7번) | **목록·로그인·상품 저장/열기·동의 화면까지 실기기 확인됨**(개발용 빌드, E.14.10·E.14.11). **자동 담기(F3-40)는 아직 없음** — 첫 TestFlight에서 본다. 모바일 쿠팡 DOM은 PC와 같은 문서(E.14.8), 다른 곳은 수량 칸 고르기 하나. 남은 위험은 담을 때 뜨는 "'쿠팡'에서 열겠습니까?" 창(E.14.8 (다)) |
| 쓸 수 있는 사람 | 심바만(파일 배포) | 승인된 누구나(App Store) |
| 로그인 | 연결 코드 | A안이면 앱 로그인 그대로 |
| 쿠팡 화면 HTML 받기·고치기 | PC 개발자 도구로 쉬움 | 화면 구조는 **Mac Chrome 기기 모드(iPhone)로 대부분 받을 수 있다**(E.14.8 (바)). Safari만의 동작은 Mac + 케이블 + 웹 속성. 고치면 **앱 빌드·TestFlight**가 있어야 실기기에 닿음(월 15번 중) |
| 쿠팡이 화면을 바꿨을 때 | `git pull` + 다시 로드, 몇 분 | 새 앱 빌드 → (사용자 배포면) **App Store 심사**. 심사 동안 깨진 채 |
| 넓은 화면·여러 품목 보기 | 좋음 | 좁음 |
| App Review 위험 | 없음(스토어 밖) | 자동 담기 코드가 App Store 빌드에 든다 → 2.5.19("hidden, dormant, or undocumented features … termination of your developer account") 위험(374행, 심바가 알고 고름) |

**Safari만 남기면 바뀌는 것** (2026-12-09 E.14.11 뒤 갱신)
1. 자동 담기가 **App Store 빌드 안에만** 남는다. 심사에서 문제가 되거나 개발자 계정이 멈추면 **심바 자신의 자동 담기도 같이 사라지고 돌아갈 길이 없다**(지금은 PC가 스토어 밖 예비 길).
2. 쿠팡이 화면을 바꾸면 고치는 데 빌드·심사가 든다. PC는 그날 고친다.
3. PC의 C-21·C-22(F3-36·F3-37)·PC 탭 HTML 받기(SB3-03 1번)를 만들지 않아도 된다 — 두 번 만들지 않는다.
4. 연결 코드(B)·PC 토큰 종류·PC 연결 조건(281행)·10.9 질문 2가 필요 없어진다. 서버·앱 설정이 단순해진다.
5. **모바일 쿠팡에서 담기가 안 되는 항목이 나오면** 그 기능은 아무 데서도 못 쓴다. 목록·저장·열기는 실기기로 확인됐으니(아래 표) 이 위험은 **자동 담기에만** 남는다.
6. 장보기를 **Safari 주소창에서 시작**해야 한다(앱·메모의 쿠팡 링크는 쿠팡 앱으로 간다, E.14.3). PC는 이런 제약이 없다.

**F3-38 11번 — Safari만 남겼을 때 (실기기·모바일 쿠팡 결과 E.14.3·E.14.8·E.14.10·E.14.11 기준, fe 2026-12-09)**

| | 내용 | 근거 |
|---|---|---|
| **된다** | 쿠팡 화면에 손잡이·시트·이번 주 목록, 앱 로그인 그대로 넘겨받기(연결 코드 없음), 로그아웃 → "앱을 열어 주세요" → 다시 로그인 → 목록, 상품 저장·열기(Safari 안에 남음), 위험 안내 동의 화면, 승인 화면 자동 담기 스위치·설정 "Safari 확장"·켜는 법 다섯 칸 글자 | E.14.10, E.14.11 (A)~(G) |
| **된다 (손으로)** | 모바일 쿠팡에서 손으로 "장바구니 담기" → "'쿠팡'에서 열겠습니까?" 창 → "취소"면 Safari에 남고 담김. 묶음 옵션·크기 탭·담기 단추는 PC와 같은 구조 | E.14.3, E.14.8 (가)(나)(다) |
| **안 되거나 불편** | 앱·메모·메시지의 쿠팡 링크로 열면 확장이 안 보임(쿠팡 앱). 담을 때마다 "열겠습니까?" 창. 권한 직후 첫 열기 "불러오지 못했습니다"(고침, 실기기 미확인). 쿠팡이 바뀌면 고치는 데 빌드·심사 | E.14.3, E.14.8 (다), E.14.11 (D) |
| **아직 모름** | **자동 담기 전체(F3-40)**: 보이는 수량 칸에 넣으면 쿠팡이 받는지, "열겠습니까?" 창이 뜬 채 "모두 담기"가 다음 품목으로 가는지, 뒤 탭·30초 뒤 배경이 멈추는지, 담긴 표시 읽기 — **첫 TestFlight에서 확인 예정**. App Review 2.5.19 결과. 시트 큰 글자·편 화면 안전 영역(팀 시뮬레이터 막힘) | E.14.3·E.14.6 미확인, E.14.11 (H) |

**fe 추천 (2026-12-09 E.14.11 뒤): 지금은 deprecate하지 않고, F3-40 첫 TestFlight 결과를 보고 정한다.** 목록·로그인·저장/열기는 Safari로 충분히 대신된다는 것이 실기기로 확인됐다. 남은 판단 재료는 자동 담기 하나이고 그것은 TestFlight 한 번으로 나온다. 그때 "모두 담기"가 "열겠습니까?" 창을 넘어 끝까지 가면 PC deprecate(C-21·C-22·연결 코드 정리)를 추천하고, 창에서 멈추면 PC를 유지한다. PC C-21·C-22는 그때까지 379행대로 멈춘 채 둔다. 결정은 심바.

#### E.14.7 뼈대 진행 기록 (F3-38 2번, fe-라2 2026-12-09) — **로컬 `pod install`에서 다시 멈춤 (CocoaPods 스펙 CDN 내려받기 실패)**

- 브랜치 `v3/f3-38-safari`(worktree `../jipbap-f3-38`, 커밋 3d3d2d7, main에 합치지 않음): `mobile/targets/safari/`(`expo-target.config.js` type `safari`·번들 `com.jhs851.jipbap.safari`·앱 그룹 `group.com.jhs851.jipbap`, `SafariWebExtensionHandler.swift` 키체인 다리, `Info.plist`는 플러그인이 만듦, `assets/` 뼈대 웹 부분), `app.json` 플러그인 한 줄, `@bacons/apple-targets` 5.0.0(정확한 판).
- **된 것**: `expo prebuild --platform ios --clean` 통과. Xcode 프로젝트에 앱·`ExpoWidgetsTarget`·`JipbapSafari` 세 타깃이 생기고, 두 확장 모두 "Embed Foundation Extensions"에 들고, 둘 다 앱 그룹 entitlement를 가진다. `expo config`의 `extra.eas.build.experimental.ios.appExtensions`에 위젯과 Safari 두 항목이 들어간다(EAS가 서명할 대상). 경고 하나: "Expo config is missing required ios.appleTeamId property"(시뮬레이터에는 상관없음, EAS 서명에 영향은 미확인).
- **멈춘 곳**: `pod install`이 이 Mac의 CocoaPods 1.12.1(시스템 Ruby 2.6)에서 `react-native-safe-area-context.podspec`의 `s.visionos`를 몰라 실패했다(아래 원문). apple-targets·expo-widgets 문제가 아니라 **로컬 CocoaPods가 SDK 58에 비해 오래된 것**이다. 지시대로 다른 길(CocoaPods 올리기, EAS 시뮬레이터 빌드)로 가지 않고 멈췄다. 그래서 시뮬레이터 Safari에서 확장이 뜨는지, 다리가 키체인을 읽는지는 **미확인**.
  ```
  [!] Invalid `Podfile` file:
  [!] Invalid `react-native-safe-area-context.podspec` file: undefined method `visionos' for #<Pod::Specification name="react-native-safe-area-context">.
   >    s.visionos.deployment_target = "1.0"
   #  from .../mobile/ios/Podfile:48
   >    config = use_native_modules!(config_command)
  ```
- **확인할 순서(재개하면)**: 가짜 토큰은 worktree에만 있는 임시 코드(`mobile/src/app/_layout.tsx`, 커밋 안 함)가 `expo-secure-store`로 앱 그룹 키체인에 `fake-f338-skeleton-token`을 넣는다(B3-49 전). ① 시뮬레이터에 앱 설치(앱은 아직 열지 않음) → 설정에서 확장 켬 → 가짜 페이지에서 "확장이 떴습니다 … 앱 로그인 없음" ② 앱을 한 번 열어 토큰을 둠 → 페이지 새로 고침 → "앱 로그인을 넘겨받음". 뼈대 웹 부분의 `matches`에 든 `http://127.0.0.1/*`는 확인용이라 F3-39에서 WXT 빌드로 바꿀 때 개발 모드에만 둔다.

- **CocoaPods 올리기 (2026-12-09, 심바 허락 뒤) — 다시 멈춤**: Homebrew `cocoapods` 1.17.0에 **이 Mac(Intel x86_64, macOS 15.8.3)용 바이너리(bottle)가 없다**. `ruby` 4.0.10도 마찬가지다(`brew info --json=v2`의 bottle 파일 목록이 둘 다 비어 있음). 그래서 `brew install cocoapods`가 rust(빌드 의존성)·ruby·cocoapods를 **소스에서 빌드**하기 시작했다(cmake 4.5.1 빌드 중에 멈춤). 지시대로 계속 빌드하지 않고 멈췄다. `pod`는 여전히 1.12.1이고 `pod install`·시뮬레이터 빌드·확장 확인은 **하지 않았다**. 멈추기 전에 바뀐 것은 보고에 적었다(`/usr/local/Cellar`에 새 판 몇 개, 빈 `cmake/4.5.1` 폴더).
- **brew 잔여물 치움 (2026-12-09 밤, 383행 ②)**: 지우기 전에 확인 — `/usr/local/Cellar/cmake/4.5.1`은 안에 아무것도 없었고, `/usr/local/opt/cmake`·`/usr/local/bin/cmake`·`/usr/local/var/homebrew/linked/cmake`와 `/usr/local` 아래 `Cellar/cmake`를 가리키는 링크가 없었고, brew·cmake 프로세스가 없었다. 지운 것: 빈 `4.5.1` 폴더, 그것을 지우자 비게 된 부모 `/usr/local/Cellar/cmake`(같은 시각 02:28에 brew가 만든 것), `/private/tmp/s-UJpwTZqA`(cmake 빌드 임시 폴더, 145MB). 그 밖에 brew가 깔거나 올린 것은 그대로 뒀다.
- **CocoaPods 설치 (2026-12-09 밤, 383행 ②) — 다음 사람이 그대로 따라 할 수 있게**:
  - 쓰는 Ruby: brew Ruby **4.0.4** (`/usr/local/opt/ruby/bin/ruby`, RubyGems 4.0.11). 시스템 Ruby(`/usr/bin/ruby` 2.6.10)와 기존 `pod`(`/usr/local/bin/pod` 1.12.1)는 그대로다. PATH·셸 설정 파일은 바꾸지 않았다.
  - 설치 명령: `/usr/local/opt/ruby/bin/gem install cocoapods -v 1.17.0 --user-install --no-document`
  - 설치 위치: **`~/.local/share/gem/ruby/4.0.0/`**(brew Ruby의 사용자 gem 폴더. 이번에 처음 생김). 새로 깔린 gem: `cocoapods` 1.17.0, `cocoapods-core` 1.17.0, `xcodeproj` 1.28.1, `nanaimo` 0.4.0, `ruby-macho` 4.1.0. 나머지 의존 gem은 brew Ruby의 공용 폴더(`/usr/local/lib/ruby/gems/4.0.0`)에 이미 있던 것을 읽기만 한다.
  - 부르는 명령(전체 경로, UTF-8 환경을 그 명령에만 줌): `cd mobile/ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 ~/.local/share/gem/ruby/4.0.0/bin/pod install`. 판 확인: `~/.local/share/gem/ruby/4.0.0/bin/pod --version` → `1.17.0`. `LANG`을 안 주면 "CocoaPods requires your terminal to be using UTF-8 encoding" 경고가 뜬다.
  - 지우려면: `/usr/local/opt/ruby/bin/gem uninstall --user-install cocoapods cocoapods-core xcodeproj nanaimo ruby-macho` 또는 `~/.local/share/gem` 폴더를 지운다.
  - 덧붙여 본 것: brew Ruby의 공용 폴더에는 2026-05-19에 깔린 `cocoapods` 1.15.2가 이미 있었다(`visionos`를 아는 판). 건드리지 않았다.
- **`pod install` 결과 — 다시 멈춤 (2026-12-09 밤)**: `visionos` 문제는 지나갔고 React Native·Hermes 받기까지 됐다. 그다음 스펙 해석에서 멈췄다.
  1. 첫 번째(`pod install`): 로컬 스펙 목록이 오래돼 `GoogleSignIn (= 10.1.0)`을 못 찾음.
     ```
     [!] CocoaPods could not find compatible versions for pod "GoogleSignIn":
       In Podfile:
         RNGoogleSignin (from `../../node_modules/.pnpm/@react-native-google-signin+google-signin@17.0.0_…/node_modules/@react-native-google-signin/google-signin`) was resolved to 17.0.0, which depends on
           GoogleSignIn (= 10.1.0)
     None of your spec sources contain a spec satisfying the dependency: `GoogleSignIn (= 10.1.0)`.
     ```
  2. 안내대로 `pod install --repo-update`(스펙 저장소는 `trunk` CDN `https://cdn.cocoapods.org/` 하나): 두 번 돌려 두 번 같은 실패.
     ```
     [!] CDN: trunk Repo update failed - 10 error(s):
     CDN: trunk URL couldn't be downloaded: https://cdn.jsdelivr.net/cocoa/Specs/d/4/0/GoogleSignIn/10.1.0/GoogleSignIn.podspec.json Response: Error in the HTTP2 framing layer
     (같은 오류가 GoogleSignIn 10.0.0·7.1.0·7.1.0-fac-*·8.0.0·9.0.0·9.1.0·9.2.0에도)
     ```
  3. 같은 주소를 `curl`로 하나씩 받으면 HTTP/2·HTTP/1.1 모두 200이었다. 그래서 주소나 스펙이 없는 것이 아니라 **CocoaPods(typhoeus/libcurl)가 여러 파일을 HTTP/2로 한꺼번에 받을 때 jsDelivr와 생기는 전송 오류**로 본다(**미확인**). 지시대로 다른 길로 가지 않고 멈췄다. 그래서 `xcodebuild`, 시뮬레이터 Safari 확장, 키체인 다리 확인은 **하지 않았다**. `mobile/ios/Pods`에는 이번에 받은 React Native·Hermes 묶음이 남아 있다(git 밖, 다음 `pod install`이 다시 씀).
- **EAS 시뮬레이터 빌드 시도 (2026-12-09, decisions 384행) — 래퍼의 표준 검사에서 멈춤, EAS 빌드는 시작하지 않음(이번 달 iOS 11/15 그대로)**:
  - 올릴 것: 브랜치 `v3/f3-38-safari`에 임시 커밋 689a657(가짜 토큰 코드, `_layout.tsx`, biome 서식만 맞춤)을 더했다. 이 브랜치 전용이고 main에 넣지 않는다. `mobile/ios`(254MB, Pods 포함)는 `mobile/.gitignore`의 `/ios`로 빠지고 git에 든 파일도 없다. `.easignore`는 없어 EAS가 `.gitignore`를 따른다.
  - 멈춘 곳: `printf 'y\n' | mobile/scripts/eas-build.sh simulator` → 표준 검사 `mobile jest` 실패(24개 파일). 원인은 임시 코드다 — jest의 `expo-secure-store` 대역에 `setItemAsync`가 없어 루트 레이아웃을 읽는 시험이 모두 `TypeError: store.setItemAsync is not a function`(`src/app/_layout.tsx:21`)으로 깨진다. 다른 검사는 모두 통과. 래퍼는 설계대로 빌드 전에 멈췄다. 지시대로 다시 돌리지 않았다. 그래서 래퍼의 빌드·판정·내려받기 갈래(58bc976)는 여전히 실제로 끝까지 돌려 보지 못했다.
  - 다시 하려면: 임시 코드를 시험 환경에서 건너뛰게 고친다(예: `if (process.env.NODE_ENV !== "test")`로 감쌈) → 표준 검사 → 같은 래퍼 한 번. 리더십·심바 허락 뒤.
- **EAS 시뮬레이터 빌드 성공 (2026-12-09, 리더십 재시도 지시, 384행의 1회) — 이번 달 iOS 12/15**:
  - 임시 코드를 `process.env.NODE_ENV !== "test"`로 감싸고 실패는 `console.warn`으로 남기게 고쳐 e99626f로 커밋 → 표준 검사 전체 통과(mobile jest 포함, 래퍼 밖에서 먼저 돌림) → `printf 'y\n' | mobile/scripts/eas-build.sh simulator` 한 번. 결과 `FINISHED`, 빌드 `3a92749c-6683-4b99-8917-b8d5256a123b`(커밋 e99626f), 앱은 `~/jipbap-sim-app/2026-12-09/app.app`. **래퍼의 빌드·판정(build:view)·내려받기·풀기 갈래가 처음으로 끝까지 계획대로 돌았다**(58bc976).
  - 앱 안: `PlugIns/`에 `ExpoWidgetsTarget.appex`·`JipbapSafari.appex` 둘. 시뮬레이터 빌드라 앱·확장 모두 서명 entitlement가 비어 있다(`codesign -d --entitlements -` 빈 Dict).
  - 끝난 뒤 임시 커밋 둘(689a657·e99626f)은 브랜치에서 c0c7b13으로 되돌렸다. 브랜치는 3d3d2d7과 같은 내용이다. main에는 들어가지 않았다.
- **시뮬레이터 확인 (새 시뮬레이터 "F3-38 Safari" `9976EC22-…`, iPhone 17 Pro·iOS 26.3·한국어, 가짜 페이지는 `http://127.0.0.1:8338/`, 실제 쿠팡 접속 없음)**:
  1. **설정에 확장이 보이고 켜진다 — 확인.** 길: 설정 → 앱 → Safari → 확장 프로그램 → 집밥 장보기 → "확장 프로그램 허용" 켬.
  2. **가짜 페이지에서 확장이 뜬다 — 확인.** 사이트 권한 기본값이 "묻기"라 처음에는 상자가 뜨지 않는다. 주소 막대의 페이지 메뉴 → 집밥 장보기(주황 경고 표시) → 권한 창 → "항상 허용…" → "이 웹사이트에서 항상 허용"을 누르자 상자가 떴다: "집밥 장보기 (뼈대): 확장이 떴습니다. 다리 ok, 앱 로그인 없음". 배경 스크립트 → `sendNativeMessage` → Swift 다리 → 응답까지 이어진다(다리 ok).
  3. **키체인 다리가 가짜 토큰을 넘겨받는지 — 시뮬레이터에서는 확인 불가 → 실기기 개발용 빌드로.** 앱을 연 뒤(`SecItemAdd` 기록 있음, 오류 기록 없음) 페이지를 새로 고쳐도 "앱 로그인 없음"이고, 확장의 `SecItemCopyMatching`은 오류 기록 없이 끝났다(다리 코드는 `errSecItemNotFound`가 아닐 때만 오류를 남긴다 → 항목 없음으로 판단). 원인은 시뮬레이터 빌드에 entitlement(앱 그룹)가 없어 두 프로세스가 같은 키체인 접근 그룹을 쓰지 못하는 것으로 본다(**미확인**, 위 codesign 결과가 근거). README 182행의 "시뮬레이터 빌드에는 보안 저장소가 없다"와는 다르다 — 이번 빌드에는 보안 저장소 네이티브 모듈이 들어 있고 앱의 쓰기 자체는 돌았다. 
  4. **새로 본 문제**: 상자의 한국어 글자가 모두 □?로 나오고 "ok,"·"):"·"("처럼 라틴 글자만 보인다(접근성 글은 바르게 읽힘). 페이지 본문의 한국어는 바르게 나온다. 콘텐츠 스크립트가 닫힌 그림자 DOM 상자에 `all:initial` + `font:16px -apple-system,sans-serif`를 줘서 한글 대체 글꼴을 찾지 못하는 것으로 추정한다(**미확인**). F3-39에서 확장 화면을 만들 때 글꼴 지정(예: `system-ui`, 한글 글꼴 이름)을 시뮬레이터 Safari에서 확인한다. 뼈대 확인용 상자라 지금은 고치지 않았다.
- **설정·Safari 화면의 실제 한국어 글자 (iOS 26.3 시뮬레이터, designer 52.7·52.3용)** — 줄바꿈은 화면 그대로가 아니라 글 단위:
  - 설정 → 앱 → Safari 안의 항목 이름: "확장 프로그램"
  - 확장 프로그램 목록: 제목 "확장 프로그램", 묶음 머리 "이 확장 프로그램 허용", 줄 "집밥 장보기" + 오른쪽 "끔"(켠 뒤에는 "켬"으로 바뀔 것으로 봄, **미확인**), 아래 설명 "확장 프로그램은 Safari가 작동하는 방식을 사용자화합니다. 확장 프로그램으로 웹 콘텐츠의 모양이나 동작을 변경하고 Safari에 버튼을 추가하는 등 많은 작업을 수행할 수 있습니다.", 단추 "확장 프로그램 더 보기"
  - 확장 상세(제목 "집밥 장보기"): "앱 — 집밥", "설명 — {manifest description}"(지금은 뼈대 문구 "F3-38 뼈대: 쿠팡 화면에 확장이 뜨는지, 앱 로그인을 넘겨받는지만 본다". **F3-39에서 사용자에게 보일 설명으로 바꿔야 한다**), 스위치 "확장 프로그램 허용", 켜면 아래에 스위치 "개인정보 보호 브라우징에서 허용"이 더 생김, 머리 "권한", 항목 "웹 페이지 콘텐츠 및 브라우저 방문 기록", 그 설명 "‘집밥 장보기’ 버튼을 사용하면, 확장 프로그램이 웹 페이지를 읽거나 변경하고 브라우저 방문 기록을 볼 수 있도록 접근을 요청할 수 있습니다. 확장 프로그램이 제대로 작동하려면 접근을 허용해야 할 수 있습니다." + "현재까지는 어떤 웹사이트에서도 이 확장 프로그램을 허용하지 않았습니다.", 켠 뒤 사이트 줄 "127.0.0.1 — 묻기", "coupang.com — 묻기"(manifest `matches`에서 옴). 사이트를 누르면 고르기 "묻기"(기본, 체크)·"거부"·"허용"
  - Safari 페이지 메뉴(주소 막대 왼쪽 단추): "방해 요소 가리기", "확장 프로그램 관리", "집밥 장보기"(허락 전에는 오른쪽에 주황 경고 표시)
  - 권한 창: 제목 "‘집밥 장보기’이(가) 127.0.0.1에 접근하려고 합니다.", 본문 "이 확장 프로그램이 이 웹사이트에서 웹 페이지를 읽고 변경할 수 있으며 브라우저 방문 기록을 볼 수 있습니다. 여기에는 암호, 전화번호 및 신용 카드와 같은 민감한 정보가 포함됩니다.", 단추 "1일 동안 허용"(강조)·"항상 허용…"·"취소"
  - "항상 허용…" 다음 창: 제목 "항상 ‘집밥 장보기’을(를) 허용하겠습니까?", 본문 "이 확장 프로그램이 사용자가 방문하는 모든 웹 페이지를 읽거나 변경하고 사용자의 모든 브라우저 방문 기록을 볼 수 있습니다.\n\n나중에 설정에서 이 옵션을 변경할 수 있습니다.", 단추 "이 웹사이트에서 항상 허용"·"모든 웹사이트에서 항상 허용"·"취소"
  - 캡처: `~/jipbap-captures/f3-38/`(01~14, F3-38이 끝나면 지움)
- **F3-53 로컬 네이티브 빌드 되살리기 (2026-12-10, fe, 394행 ③) — 시작 전 적음**: worktree `../jipbap-f3-53`(브랜치 `v3/f3-53-local-build`, main b8c6aa0 기준). 바꾸는 것은 **`pod install` 한 명령 안에서만** CocoaPods CDN 내려받기를 HTTP/2 → HTTP/1.1로 바꾸는 것 하나다. cocoapods-core 1.17.0 `cdn_source.rb` 457행이 `:http_version => :httpv2_0`으로 고정돼 있어, `RUBYOPT=-r<패치 파일>`로 `Typhoeus::Request`의 그 값만 `:httpv1_1`로 바꾼다. gem 파일·전역 git config·셸 설정·/etc는 건드리지 않는다. 스펙 출처는 그대로 trunk CDN이다.
  - 결과: `expo prebuild --platform ios --no-install` 통과(4초) → HTTP/1.1로 `pod install --repo-update` **통과**(2분 40초) → `xcodebuild`(Release, iphonesimulator) **실패, 멈춤**. Xcode 26.2(Swift 6.2.3)가 `expo-modules-jsi` 58.0.24 `JavaScriptObject.swift:946`을 `error: sending 'slot' risks causing data races`로 거부. 같은 빌드에 `unknown warning group` 경고 24개 — 그 패키지가 이 Mac Xcode보다 새 Swift를 기대하는 것으로 본다(**미확인**). 리더십에 보고하고 멈춤.
  - 심바 선택(생성된 ios/의 Podfile `post_install`에서 그 pod만 `SWIFT_VERSION` 5나 strict concurrency minimal로 낮춤) → **이 방법으로는 닿지 않아 손대기 전에 멈춤**. ExpoModulesJSI는 Pods 타깃에서 컴파일되지 않는다. podspec의 script phase "[CP-User] Build ExpoModulesJSI xcframework"(`expo-modules-jsi/apple/scripts/build-xcframework.sh`)가 **`env -i`로 환경을 비운 채 별도 `xcodebuild`**를 띄우고, 그 패키지의 `Package.swift`(SPM, `swiftLanguageModes: [.v6]`, upcoming feature `NonisolatedNonsendingByDefault`·`InferIsolatedConformances`)를 빌드한다. 넘어가는 환경 변수는 PATH·HOME·PODS_ROOT·RN_ROOT·DEVELOPER_DIR·TOOLCHAINS·EXPO_CUSTOM_BUILD_ROOT뿐이고, 빌드 설정을 받는 칸이 없다. 그래서 Pods 프로젝트의 빌드 설정은 이 컴파일에 영향이 없다(코드를 읽고 판단, 시험해 보지는 않음). 같은 스크립트 주석에 "Xcode 26.4"·"Xcode 27" 기준 설명이 있어 이 패키지가 Xcode 26.4 이상을 전제로 한다고 본다. 스크립트(`mobile/scripts/local-sim-build.sh`)는 만들지 않았고, 시뮬레이터 실행·웹뷰 pod 시험도 하지 않았다. worktree `../jipbap-f3-53`(prebuild·Pods 남음)는 그대로 둔다.

#### E.14.8 모바일 쿠팡 HTML (F3-38, 심바 실기기·Mac Chrome 2026-12-09, fe-라2 분석)

받은 파일은 저장소 밖 `~/jipbap-coupang-html/`에 있다(개인 정보가 있을 수 있어 저장소에 넣지 않는다. 정리 시점은 F3-37·F3-40이 끝날 때 리더십이 정한다).

| 파일 | 무엇 |
|---|---|
| `g-open.html` | 아이폰 Safari, 등심 상품 `/vp/products/7006325087`를 연 직후(200g 탭이 골라짐) |
| `g-tab.html` | 같은 화면에서 "1kg" 탭을 누른 뒤. 주소는 그대로였다(심바) |
| `egg-open.html` | 아이폰 Safari, 계란 `/vp/products/7311127161` (크기 탭 없는 상품) |
| `web-open.html` | **Mac Chrome 반응형 모드**, 쿠팡 첫 화면, 로그인 상태. 전체 화면 "쿠팡앱으로 보기" 덮개가 떠 있음. 우리 PC 확장(`<jipbap-shopping>`)이 붙어 있음 |

**한 줄 요약**: 아이폰 Safari의 쿠팡 상품 화면은 **PC와 같은 `www.coupang.com` 문서**다. 폭에 따라 CSS(`max-[600px]:…`, `min-[601px]:…`)로 부품을 숨기고 보인다. 서버는 상품 화면 상태 JSON에 `"isMobile":true`, `"osType":"ios"`를 넣는다(사용자 에이전트로 판단). 그래서 PC 선택자가 거의 그대로 맞는다. 다른 곳은 수량 칸 고르기 하나이고, 모바일에만 있는 위험은 **앱으로 보내기**다.

**(가) 부품별 구조와 PC와 다른 점**

| 부품 | 모바일 구조 (선택자 후보) | PC와 다른 점 | 지금 확장 코드에 주는 영향 |
|---|---|---|---|
| 수량 칸 | `.prod-buy-quantity-and-footer > .product-quantity` 안에 칸 묶음 **두 벌**: ① `div.max-[600px]:twc-hidden` = input → 단추 묶음("수량빼기"·"수량더하기") ② `div.min-[601px]:twc-hidden` = 단추 → input → 단추. input은 둘 다 `input[type=text][maxlength="6"]` 값 1. 화면에 바로 있다(아래 시트 아님) | PC 가짜 페이지(`coupang-product-page.html`)에는 ①만 있다. 아이폰 폭(600px 아래)에서는 ①이 숨고 ②가 보인다 | `findQuantityInput`은 문서 순서로 첫 "수량더하기"에서 찾아 **숨은 ①**을 고른다. 두 칸이 같은 상태를 보이는지(①에 넣으면 ②도 바뀌고 담기에 쓰이는지)는 **미확인**. Safari 갈래는 **보이는 칸**(`checkVisibility` + 크기 0 아님)을 고르게 바꾼다. 찾는 방법(단추 글자 + 구조, `maxlength="6"`)은 그대로 |
| 수량 단추 글자 | 글자 "수량빼기" 단추 안 아이콘이 `icon-plus`, 글자 "수량더하기" 단추 안 아이콘이 `icon-minus icon-minus--disabled`. 값 1에서 "수량더하기"만 `disabled` | PC 가짜 페이지에도 같은 뒤바뀜이 들어 있다(12-01 받은 HTML 그대로) | **쿠팡의 숨은 글자가 아이콘과 반대다.** 아래 (마) |
| "장바구니 담기" | `button.prod-cart-btn`(글자 "장바구니 담기") 하나 + `button.prod-buy-btn`("바로구매"). 감싼 `.prod-buy-footer`가 768px 아래에서 `position: fixed; bottom: 0; z-index: 9980` 아래 고정 막대 | PC는 수량 칸 옆 | 세 파일 모두 글자 "장바구니 담기" `button`이 **정확히 하나**. `findCartButton` 그대로. E.14.3의 "시트 안과 막대에 둘" 걱정은 없다 |
| 묶음 옵션 | `.option-table-v2 > .option-table-list > .option-table-list__options(--SHORT_ATTR) > .option-table-list__option(--selected)` > `__option-radio`(div)·`__option-name`("1개"…"6개")·`__option-info`. 아래에 "모든 옵션 보기"(`.option-table-list__see-all-btn`) | 같음 | `bundle-option.ts` 그대로. "모든 옵션 보기"는 누르지 않는다(지금처럼) |
| 축 이름 | `.option-table-v2 > .toggle-header` 글 "중량 × 수량"(등심), 계란은 `.option-picker-container` 글 "계란 구수 × 수량: 30구 × 1팩" | 같음으로 봄(PC 탭 HTML 없음) | 첫째 축이 탭, 둘째 축이 옵션 목록임을 알려 준다. 지금은 읽지 않는다 |
| 크기 탭 | `.option-table-v2 > .tab-selector-container > .tab-selector.tab-selector--TAB > .tab-selector__tabbar > .tab-selector__tab-list > div.tab-selector__tab(.tab-selector__tab--selected) > div.tab-selector__tab-title`("1kg"·"200g"). `div`이고 `role`·`aria-*` 없음 | PC 탭 HTML은 아직 없다. 문서가 같아 같은 구조일 것으로 봄 | (나) |
| 계란(탭 없는 상품) | 옵션 표·탭 없음. 수량 칸 두 벌·담기 단추는 등심과 같다 | — | 묶음·탭 없이 수량 칸만 |
| 담긴 표시 | 화면 문구 묶음에 "상품이 장바구니에 담겼습니다."·"장바구니 바로가기 >"·"{val} 할인받고 담기 완료"가 PC와 같이 들어 있다 | 실제 모바일 말풍선은 받지 못함 | `CART_ADDED_TEXTS` 그대로일 것(**미확인**). 1~2초 만에 닫혀도 ⑤는 "한 번이라도 보이면"이라 잡는다 |
| 앱으로 보내기 | `.app-atf-redirect-nudge`("이 상품을 앱에서 확인하세요!" + `button` "앱 열기"), `#wa-banners > #fullBanner`(라), `.redirect-app-fail-toast`("쿠팡 앱으로 더 쉽고 편하게 쇼핑하세요!" + "앱 설치하기", 앱 열기에 실패했을 때 보이는 알림으로 보임), 상태 JSON의 `apiUrlMap.addToCartUrl: "coupang://addCart?itemId=…&productId=…&vendorItemId=…"` | PC에는 없음(서버가 모바일일 때만 넣는 것으로 봄) | 확장은 이것들을 누르지 않는다. (다)(라) |

**(나) 크기 탭을 누르면 같은 화면에서 바뀐다** (g-open → g-tab, HTML로 판단)
- 문서의 머리·바닥·검색칸 등 껍데기는 같고, 바뀐 곳은 상품 영역뿐이다: 상품명("…등심 구이용 (냉장), 200g, 1개" → "…실속 등심 구이용 (냉장), 1kg, 1개"), 가격, **"쿠팡상품번호: 7006325087 - 17201687844" → "7006325087 - 28992998897"**(상품 번호는 같고 뒤의 품목 번호만 바뀜), 선택 가능한 수량("30개" → "50개"), 탭의 `--selected`(200g → 1kg), **옵션 목록**(200g: 1·2·3·4·6개 → 1kg: 1·3개).
- g-tab의 `style` 글은 `line-height: normal; display: flex;`처럼 띄어 쓰여 있고 g-open(서버가 보낸 HTML)은 `line-height:normal;display:flex`다. 브라우저가 화면에서 다시 그린 표시다. 주소가 그대로였다는 심바 관찰과 맞다 → **새로 읽지 않고 같은 화면에서 바뀐다.** g-open에 있던 "앱 열기" 띠도 g-tab에서는 사라졌다.
- C-22에 주는 영향: 탭을 누른 뒤 **옵션 목록이 다시 그려지기를 기다려 다시 찾는다**(묶음 고르기의 "노드를 다시 그려도 매번 새로 찾기"와 같다). 탭마다 묶음 종류가 다르므로 묶음 고르기는 탭을 고른 뒤에 한다. 주소로 상품을 확인하는 지금 ② 검사는 상품 번호(`/vp/products/{번호}`)만 보므로 탭을 눌러도 "탭을 떠남"이 되지 않는다. `__jipbapMark`는 몰라도 된다.
- 탭은 `div`라 `click()`이 아니라 묶음 라디오처럼 사람이 누를 때의 이벤트 차례를 보내야 할 수 있다(**미확인**, PC 탭 HTML·가짜 페이지로 확인).

**(다) 담을 때 뜨는 Safari "'쿠팡'에서 열겠습니까?" 창**
- 이 창은 쿠팡 화면(DOM)이 아니라 **Safari 자신의 확인 창**이다. 페이지가 등록된 앱 주소(`coupang://…`)로 가려 할 때 iOS Safari가 띄운다(유니버설 링크면 이 창 없이 바로 앱으로 간다). 그래서 HTML에는 없고, 확장이 읽거나 닫을 수 없다.
- 무엇이 띄웠는지: 그 코드는 바깥 JS 파일에 있어 HTML로는 못 찾았다. 담기와 함께 떴고, 화면 상태 JSON에 `addToCartUrl: "coupang://addCart?…"`가 있고, "앱 열기 실패" 알림(`.redirect-app-fail-toast`)이 준비되어 있는 것으로 보아 **쿠팡 JS가 담은 뒤 앱 주소로 보내려 한 것**으로 추정한다(**미확인**).
- "모두 담기"에 주는 영향 (판단, 실기기 확인 전):
  1. 담기 자체는 막지 않는다 — 심바 실기기에서 창이 뜨는 동시에 이미 담겼다.
  2. 사용자가 **"열기"를 누르면 쿠팡 앱으로 넘어가** Safari가 뒤로 가고, "모두 담기"는 그 자리에서 멈춘다(뒤 탭이 멈추는지는 E.14.3의 미확인과 같음). **"취소"를 누르면 Safari 화면이 그대로 남는다**(심바 실기기 2026-12-09 밤, 확장 없이 손으로 담았을 때). 그래서 아래 "취소를 눌러 주세요" 안내가 실제로 통하는 길이다. 창이 떠 있는 동안 확장이 다음 품목으로 옮겨 가는지는 3번 그대로 **미확인**.
  3. 창이 떠 있는 동안 확장의 다음 이동(`tabs.update`)이 되는지, 창이 그대로 남아 품목마다 쌓이는지는 **미확인**.
  4. 말풍선이 1~2초 만에 닫힌 것이 이 창 때문인지 **미확인**. ⑤ 확인은 한 번 보이면 되므로 짧아도 된다.
- 피할 길:
  - 확장이 막는 길은 **추천하지 않는다.** 쿠팡의 앱 주소 이동을 막으려면 쿠팡 페이지의 JS 세계에 스크립트를 넣어 쿠팡 코드를 바꿔야 한다. "쿠팡 화면을 건드리지 않는다" 원칙과 371행(누르는 것은 담기·묶음 라디오·크기 탭뿐) 밖이고, 가짜 페이지로 시험할 수도 없다. `declarativeNetRequest`는 웹 주소 요청을 다루므로 `coupang://` 이동은 막지 못할 것으로 본다(**미확인**).
  - 쿠팡 앱이 폰에 없으면 이 창이 뜨지 않을 수 있다(**미확인**). 심바는 쿠팡 앱을 쓰므로 해당 없음.
  - 현실적인 길: 진행 화면 안내(예: "'쿠팡'에서 열겠습니까?가 뜨면 '취소'를 눌러 주세요", 문구는 D3-23 designer). 실기기에서 창이 이어지는 담기를 끊는지는 SB3-03 3번에서 본다. 끊으면 Safari 쪽은 "모두 담기" 대신 "한 품목씩 담기"가 되는지 그때 리더십 결정.

**(라) 전체 화면 "쿠팡앱으로 보기" 덮개** (web-open.html, 2026-12-09 심바 Mac Chrome)
- 구조: `#wa-banners > div#fullBanner[data-id="687"][data-page-name="GW"][data-link-url="fullBanner"][data-is-login="true"]`(`style="z-index:9999"`, class `show`) > `div.heavy_dark_bg_layer.innerContent.show`(어두운 막) > `div.pannel` > `a.go-app-banner.go-app[data-app-store-url]`(안에 `img` 하나) + `button.close-banner-icon-button[type=button]`(X 닫기). **"앱스토어 후기 … 쿠팡앱으로 보기 >" 글은 그림 안 글자**라 DOM에 글이 없다. X 단추도 글자·`aria-label`이 없어, 찾는다면 클래스(`close-banner-icon-button`)밖에 없다.
- 상품 화면에서도 뜨나: **뜬다 (심바 실기기 2026-12-09 밤).** 계란 상품 화면(egg-open을 받은 그 화면)에서 덮개가 떴고 심바가 X를 눌렀다 — 아래 `display: none`은 그 X로 닫힌 뒤의 모습이다. HTML로 본 근거: egg-open(아이폰 Safari 상품 화면)에 같은 `#fullBanner`가 `data-page-name="SDP"`(상품 화면)로 들어 있었고, 받을 때는 `style="z-index: 9999; display: none;"`, class 빈 값으로 숨어 있었다. 띄어 쓴 `style`은 화면에서 JS가 바꾼 표시다 → 뜬 뒤 X로 닫혔다(위 심바 확인). g-open·g-tab에는 `#fullBanner`가 아예 없다. 언제 뜨는지(세션마다 한 번, 닫으면 한동안 안 뜸 등)는 **미확인**.
- 수량 채우기·담기를 가리나: **화면은 가리지만 확장의 동작은 막지 않는다(판단).** 확장은 좌표를 누르지 않고 DOM에서 칸에 값을 넣고 단추의 `click()`(묶음 라디오는 이벤트 차례)을 직접 부른다. 덮개가 위에 있어도 이 길은 막히지 않는다. 담긴 표시 확인(`checkVisibility`)도 위에 덮인 것을 따지지 않는다. 우리 목록(`--jipbap-z-index: 2147483000`)은 덮개(9999) 위에 그려진다 — 심바 스크린샷에서 "장보기 0"이 보인 것과 맞다. 가짜 페이지로 확인할 수 있다(아래).
- 확장이 피할 길: fe는 "X를 누를 필요가 없다"고 추천했으나, **심바가 X 닫기를 확장이 누르는 것에 더했다(decisions.md 383행 ⑦, 371행 확장)**. 조건은 (자).
- (다)의 창과 같은 유도인가: **목적은 같고(앱으로 보내기) 층이 다르다.** 덮개는 쿠팡 DOM 안의 그림이라 확장이 볼 수 있고 X가 있다. 담을 때의 창은 Safari 시스템 창이라 DOM 밖이다. 덮개의 `a.go-app`을 누르면 같은 앱 주소 이동이 일어날 것으로 추정한다(**미확인**). 확장은 둘 다 누르지 않는다.

**(마) PC 수량 한도 판단이 뒤바뀐 글자를 믿었다 → 넣기 전 한도 검사를 뺐다 (2026-12-09, decisions 383행 ③)**
- 받은 세 파일 모두 값 1에서 **글자 "수량더하기" 단추가 `disabled`이고 그 안 아이콘은 `icon-minus icon-minus--disabled`**, 글자 "수량빼기" 단추는 누를 수 있고 아이콘은 `icon-plus`다. 선택 가능한 수량은 30·50개라 한도에 걸린 상태가 아니다. 즉 **값 1에서 막힌 것은 빼기 단추이고, 쿠팡의 숨은 글자가 아이콘과 반대로 붙어 있다.** PC 가짜 페이지가 따른 2026-12-01 HTML에도 같은 뒤바뀜(`수량빼기` + `icon-plus`, `수량더하기` + `icon-minus`)이 있다.
- 그런데 `extension/src/content/fill-quantity.ts`의 `isQuantityCapped`는 "수량더하기가 disabled이고 지금 값 < 넣을 수"면 한도로 본다(2026-12-01 리더십 결정, "4개 묶음을 고르자 값 1에서 수량더하기 disabled"). 위 관찰대로면 **처음 값이 1인 상품에 2개 이상을 넣으려 할 때마다 한도로 판단**해 `cart-step.ts`가 채우기 전에 `quantity_mismatch`로 멈춘다. 재현: 받은 g-open·egg-open HTML에서 `isQuantityCapped(document, 2)` → 단추 `disabled` + 값 1 < 2 → true(코드 읽기로 판단, 실행은 안 함).
- 12-01의 "4개 묶음을 고르면 값 1에서 막힘"도 같은 착시였을 수 있다. **심바 확인 (2026-12-09 밤): PC "모두 담기"에서 묶음 상품이 "수량을 맞추지 못함"으로 멈춘 적은 없다** — 그런 품목(묶음을 고른 뒤 n/k ≥ 2)을 쓴 적이 없어서일 수 있다.
- **fe 재현 (2026-12-09, jsdom, 저장소 밖 스크립트)**: 받은 g-open·g-tab·egg-open HTML에 `isQuantityCapped(document, 2)` → 셋 다 true. `runCartStep`을 "받은 단추 그대로 + 옵션을 고르면 값이 1로" 가짜 DOM(묶음 1·2·4개)에 돌리면 n=8(4개 × 2)·n=6(2개 × 3)은 채우기 전에 `quantity_mismatch`, n=4(4개 × 1)·n=3(1개 × 3)은 통과. 묶음 없는 상품(n=2)은 처음 채우기에서 값이 2가 되어 단추가 풀리므로 통과. 처음에 4개 묶음이 골라져 있고 n=3이면(1개로 바꿔 담기) 역시 멈춤. 옵션을 골라도 값을 되돌리지 않는 가짜에서는 n=8도 통과. 즉 **멈추는 것은 "옵션을 누르면 값이 1로 돌아가고, 넣을 값이 2 이상"인 경우뿐**이다.
- **고침 (2026-12-09, 383행 ③ 고침 A, 12-01 리더십 결정을 뒤집음)**: `isQuantityCapped`와 `cart-step.ts`의 넣기 전 한도 검사를 뺐다. 남은 안전장치는 ① 넣은 직후 다시 읽기(`fillQuantity`의 mismatch) ② 담기를 누르기 직전 다시 읽기(값·묶음 옵션) 둘이다. 쿠팡이 넣은 값을 받지 않고 되돌리면 이 둘에서 멈춘다. 이유: 단추의 숨은 글자는 아이콘과 반대이고, 아이콘 클래스나 단추 순서로 더하기를 가리는 것도 쿠팡이 바꿀 수 있는 표시라 한도 판단을 단추 상태에 기대지 않는다. "칸에 2를 넣으면 쿠팡이 받는지"는 다시 읽기가 직접 본다.
- **e2e**: 가짜 상품 9027(`bundleResetsQuantity`, 실제 쿠팡 단추 그대로: 처음 값 1, 값이 1 이하면 글자 "수량더하기" 단추 disabled, 옵션을 고르면 값이 1로)에서 "8개 = 4개 × 2가 담긴다". 고치기 전 코드에서는 "수량이 8개로 들어가지 않아"로 실패한다. 잘못된 해석을 굳힌 9026(`bundleMaxOneKeepsValue`, "수량더하기만 막히면 넣기 전에 멈춘다")은 지웠고, 9025(`bundleRevertsQuantity`)는 "묶음을 고른 뒤 쿠팡이 넣은 값을 되돌리면 다시 읽기에서 멈춘다"는 뜻만 남겼다(단추 disabled 흉내는 뺌).
- **확인됨 (심바 손작업, 2026-12-09, SB3-03 7번)**: 실제 쿠팡 PC, 등심 7006325087, 547b011 빌드를 다시 불러온 뒤. ① 칸에 3을 넣고 "2개" 옵션을 고르면 칸이 **1로 돌아감** ② "2개"가 골라진 채 2를 넣고 Tab → **2 그대로** ③ "장바구니 담기" 뒤 장바구니 수량 **2**. 자동화 감지 화면 없음. → 고침의 가정("옵션을 고르면 값이 1로, 그 뒤 넣은 값은 받음")이 맞았다. 이것은 사람 손 확인이다 — **확장이 묶음 상품에 값을 직접 넣어 담는 길은 SB3-03 2번(PC "모두 담기")에서 본다.**
- **SB3-03 7번 안내 (fe 2026-12-09, 미리 따라가 봄)** — 심바에게 이대로 건넨다.
  - 손으로 하는 확인이다(티켓 7번·383행 ③). 고침은 "옵션을 고르면 쿠팡이 값을 1로 되돌리고, 그 뒤 칸에 넣은 값은 받는다"는 가정 위에 있어 그 가정을 사람 손으로 본다. 확장의 "모두 담기"는 누르지 않는다.
  - **0. 고친 확장 넣기** (터미널, 한 줄씩 복사):
    ```
    cd ~/Codes/Common/jipbap
    git merge-base --is-ancestor 547b011 HEAD && echo "547b011 들어 있음"
    nvm use
    pnpm --filter extension build
    ```
    - 둘째 줄에 `547b011 들어 있음`이 나와야 한다(안 나오면 멈추고 알려 주기). `git pull`은 하지 않는다(이 Mac의 main이 원격보다 앞서 있다).
    - `nvm use`는 `Now using node v26…`, 빌드는 끝에 `✔ Finished in …`이 나오면 된다.
    - Chrome 주소창에 `chrome://extensions` → **집밥 장보기** 카드 오른쪽 아래 **동그란 화살표(새로고침)** 단추 → 왼쪽 아래에 "새로고침 완료"가 잠깐 뜬다.
    - 맞는 판인지: 같은 카드의 **세부정보** → 맨 아래 "출처"의 **로드 위치:** 가 `~/Codes/Common/jipbap/extension/.output/chrome-mv3` 인지(끝이 `-dev`면 멈추고 알려 주기). 버전 글자는 늘 0.1.0이라 판을 가리지 못한다 — 위 `547b011 들어 있음` + 방금 빌드 + 새로고침이 확인이다.
    - 열려 있던 쿠팡 탭은 새로고침한다.
  - **확인할 상품**: 등심 `https://www.coupang.com/vp/products/7006325087` (2026-12-09 받은 g-open: "200g" 탭에 "1개·2개·3개·4개·6개", "1kg" 탭에 "1개·3개"). 쿠팡에 로그인한 채로 연다. 오른쪽 "장보기" 목록이 펼쳐져 옵션 표를 가리면 도구 막대의 집밥 장보기 아이콘을 눌러 접는다.
  - **담기 전**: 새 탭에서 `https://cart.coupang.com/cartView.pang` 를 열어 이 등심(200g, 2개)이 이미 있는지 본다. 있으면 그 수량을 적어 둔다(③에서 늘어난 만큼을 본다).
  - **①** 상품 화면에서 "200g" 탭이 골라져 있는지 본다(아니면 "200g"을 누른다). 수량 칸(옆에 +·− 단추가 있는 숫자 칸)을 눌러 숫자를 지우고 `3` 을 친다. 그다음 옵션 표에서 **"2개"** 를 누른다. → 수량 칸의 숫자를 본다. 답: "1로 돌아감" / "3 그대로" / 그 밖(보인 숫자·문구 그대로).
  - **②** "2개"가 골라진 채로 수량 칸을 눌러 숫자를 지우고 `2` 를 친 뒤 Tab 키를 누른다(칸 밖으로 나감). 3초쯤 기다려 칸을 본다. 답: "2 그대로" / "1로 바뀜" / 그 밖(숫자, 뜬 문구 그대로 — 예: 최대 수량 안내).
  - **③** 오른쪽(또는 아래)의 **"장바구니 담기"** 를 한 번 누른다("바로구매"가 아님). "상품이 장바구니에 담겼습니다." 말풍선이 뜨면 "장바구니 바로가기 >"를 누르거나 담기 전에 연 장바구니 탭을 새로고침한다. 이 등심 줄의 수량을 본다(장바구니에서 옵션이 어떻게 적히는지는 못 봤다 — "200g"·"2개"가 함께 보이는 줄일 것으로 짐작). 답: "수량 2"(전에 있었으면 "전 a → 지금 a+2") / 다른 숫자 / 담기지 않음(뜬 문구 그대로).
  - 자동화 감지 화면이나 처음 보는 창이 뜨면 그 자리에서 멈추고 글자 그대로 알려 준다.
  - 끝나고 장바구니에 담긴 등심은 심바가 지우거나 산다(팀은 장바구니를 건드리지 않는다).
  - 미리 따라가 본 것 (fe, 2026-12-09): 0번 명령을 심바와 같은 zsh(`zsh -ic`)로 그대로 돌려 `547b011 들어 있음`·`Now using node v26.13.1`·`✔ Finished`를 봤다. Playwright Chromium(한국어)에 `chrome-mv3`를 넣어 `chrome://extensions`의 "개발자 모드"·"새로고침"(동그란 화살표)·"새로고침 완료"·세부정보 "로드 위치:" 글자를 봤다. ①~③은 가짜 상품 9027(옵션을 고르면 값이 1로)에서 같은 손 순서로: 3 → "2개" 누름 → 1, 2 → Tab → 1.5초 뒤 2, "장바구니 담기" → "상품이 장바구니에 담겼습니다." → 가짜 장바구니에 수량 2·옵션 "2개". 이때 넣은 확장은 같은 코드의 E2E 빌드(`chrome-mv3-e2e`, 운영 서버를 부르지 않게)이고, 손 확인 중 칸을 건드리지 않았다. **실제 쿠팡(상품 화면의 탭·옵션 동작, 장바구니 화면 글자)은 따라가 보지 못했다** — 실제 쿠팡 접속은 심바 허락 사항이다.

**(바) Mac Chrome 반응형 모드로 모바일 쿠팡을 재현할 수 있나**
- **화면 구조(DOM)는 된다.** 같은 문서에 폭 CSS로 부품을 가르므로, 폭을 600px 아래로 두면 수량 칸 ②·아래 고정 담기 막대·옵션 표·탭·덮개가 아이폰과 같은 구조로 나온다. web-open.html에 덮개가 뜬 것도 그 예다.
- 다만 상품 화면의 서버 분기(`isMobile`·`osType`, "앱 열기" 띠)는 **사용자 에이전트**로 정해진다. 폭만 좁히는 "Responsive"는 PC 사용자 에이전트를 보내므로, **기기 목록에서 iPhone을 골라** 사용자 에이전트까지 바꿔야 아이폰과 같은 HTML이 온다. web-open.html은 첫 화면이라 그 표시가 없어 이번 파일로는 어느 모드였는지 판정하지 못했다. 심바 기억(2026-12-09 밤): Chrome 기기 모드를 모바일 환경으로 두고 **크기는 직접 바꾼 것 같다**, 기기 목록에서 iPhone을 골랐는지는 기억하지 못함 → 받을 때 사용자 에이전트가 iPhone이었는지는 **미확인**. 받을 때 콘솔에서 `navigator.userAgent`에 "iPhone"이 있는지 보면 된다.
- **안 되는 것**: Safari의 "'쿠팡'에서 열겠습니까?" 창과 쿠팡 앱으로 넘어가기(Chrome은 앱 주소를 다르게 다룬다), Safari 확장 자체(배경 형식·탭·키체인 다리), 아이폰 WebKit의 차이, 뒤 탭 멈춤. 이것들은 실기기만.
- 결론: **앞으로 쿠팡 화면 구조·선택자·가짜 페이지 비교는 Mac Chrome 기기 모드(iPhone)로 받는 길을 추천한다**(케이블·아이폰 신뢰·웹 속성이 필요 없다). 실기기 손작업은 Safari만의 동작(위 "안 되는 것") 확인에만 남긴다. 덤으로 `matches`가 같아 **PC 확장을 그 화면에서 그대로 돌려** 보이는 칸 고르기 등을 볼 수 있다. 다만 실제 쿠팡에서 "모두 담기"를 누르면 실제로 담긴다(심바 허락 사항).

**(사) 개수 탭 상품을 따로 받아야 하나**
- 선택자 때문에는 **필요 없다.** 탭은 축 이름과 상관없이 같은 `div.tab-selector__tab`이다. 필요한 것은 규칙 쪽이다: `domain/size-plan.ts`가 부르는 쪽 몫으로 남긴 ★2·★3("묶음 옵션 이름으로도 읽히는 탭 빼기", F3-35 3번)을 정할 때, 탭이 "2개·4개"처럼 개수인 상품의 HTML이 있으면 "탭 이름이 개수면 크기 탭으로 보지 않는다"를 실제 모양으로 확인할 수 있다. 받는다면 위 (바)의 Chrome 기기 모드로 충분하다. 받을지는 F3-37 담당이 정한다.

**(아) 가짜 페이지를 이렇게 바꾼다** (F3-39·F3-40 몫, 여기서는 고치지 않음)
1. 수량 칸 두 벌: `.product-quantity` 안에 ①(600px 아래에서 숨음) ②(601px 위에서 숨음, 단추 → 칸 → 단추)를 둔다. 가짜 페이지에는 Tailwind가 없으니 같은 클래스 이름을 두고 `@media`를 가짜 페이지 CSS에 직접 쓴다. 두 칸이 한 값을 함께 보이게 한다(쿠팡이 실제로 그러는지는 미확인이라 "숨은 칸에 넣으면 안 받음"도 한 갈래로 둔다).
2. 단추 글자와 아이콘의 뒤바뀜을 받은 그대로 둔다(`수량빼기` + `icon-plus`, `수량더하기` + `icon-minus`, 값 1에서 `수량더하기` disabled).
3. 담기 막대: `.prod-buy-footer`를 좁은 폭에서 아래 고정(`position: fixed; bottom: 0`), "장바구니 담기"는 하나.
4. 크기 탭: `.tab-selector…` 구조. 누르면 **주소를 바꾸지 않고** 옵션 목록과 "쿠팡상품번호" 글을 다시 그린다(200g: 1·2·3·4·6개, 1kg: 1·3개처럼 탭마다 다른 목록).
5. 덮개: `#fullBanner`(z-index 9999, 어두운 막, `a.go-app`, `button.close-banner-icon-button`, 글자·`aria` 없음)를 상품 번호에 따라 켠다. X는 누르면 `display: none`으로 닫히게 한다. 갈래: ① 덮개 없는 상품 → X를 누르지 않음, ② 뜬 상태로 시작 → X 한 번 누르고 채우기·담기를 마침, ③ 채우는 동안 늦게 뜸 → ③ 다시 읽기 직전에 한 번 누름, ④ 닫아도 다시 뜸 → 두 번째는 누르지 않고 그대로 담기를 마침, ⑤ X를 눌러도 닫히지 않는 덮개 → 실패 없이 담기를 마침, ⑥ `a.go-app`이 눌리면 가짜 페이지가 표시를 남겨 "눌리지 않았음"을 확인. (383행 ⑦, (자))
6. "'쿠팡'에서 열겠습니까?" 창은 Safari 시스템 창이라 가짜로 만들 수 없다. 가짜 페이지는 담은 뒤 앱 주소로 가려는 동작을 흉내 내지 않는다(실기기 SB3-03 3번).


**(자) "쿠팡앱으로 보기" 덮개 X 닫기 설계 (decisions.md 383행 ⑦, fe-라2 2026-12-09, 구현은 F3-39·F3-40)**

- 무엇을 누르나: `#fullBanner button.close-banner-icon-button` **하나만**. 글자·`aria-label`이 없어 클래스로만 찾는다. `#fullBanner` 아래로 범위를 묶어, 다른 곳에 같은 클래스가 생겨도 누르지 않는다. 덮개 안의 `a.go-app`("쿠팡앱으로 보기" 그림), 상품 화면의 "앱 열기"(`.app-atf-redirect-nudge`), "앱 설치하기"(`.redirect-app-fail-toast`)는 누르지 않는다(누르면 앱 주소 이동이 일어날 수 있다).
- 언제만 누르나 (모두 만족할 때):
  1. **Safari 확장의 "모두 담기" 한 품목 안에서만**(`cart-step.ts`가 부름). 품목 하나를 눌러 열 때·상품 저장·목록만 띄울 때는 누르지 않는다(지금 "누르는 것은 모두 담기 안에서만" 원칙 그대로). PC 확장은 부르지 않는다(PC 화면에는 덮개가 없다, E.14.8 (가)).
  2. **덮개가 보일 때만**: `#fullBanner`가 있고 `checkVisibility()`가 참이고 크기가 0이 아님. `class`의 `show`나 `style`은 보조로도 쓰지 않는다(쿠팡이 바꿀 수 있는 표시라 `checkVisibility` 하나로 판단).
  3. 그 안의 `button.close-banner-icon-button`이 **정확히 하나**이고, 보이고, `disabled`가 아님. 둘 이상이거나 없으면 누르지 않는다.
- 몇 번까지: **상품 화면 하나(한 품목)에 한 번까지.** 보는 때는 두 번 — ② 맨 앞(수량 칸을 기다린 직후, 크기 탭·묶음 옵션보다 먼저)과 ③ 다시 읽기 직전(채우는 동안 늦게 뜬 덮개). 앞에서 이미 눌렀으면 뒤에서는 다시 떠 있어도 누르지 않는다. 품목마다 새로 센다(품목마다 화면을 새로 연다). 한 번으로 묶는 이유: X가 덮개를 닫지 못하면(쿠팡이 막음, 다른 덮개로 바뀜) 거듭 누르는 것은 사람과 다른 모양만 남긴다.
- 어떻게 누르나: 진짜 `button`이라 **`click()` 한 번**(장바구니 담기와 같은 방식). 묶음 라디오처럼 이벤트 차례를 보내지 않는다. `click()`으로 닫히지 않는다는 실기기 결과가 나올 때만 바꾸고, 그때 no-page-clicks 테스트도 함께 고친다.
- 누른 뒤: 0.1초마다 최대 1초 동안 덮개가 안 보이게 됐는지 읽고 넘어간다. **닫히지 않아도, X를 못 찾아도 실패로 보지 않는다** — 덮개는 확장의 DOM 동작(값 넣기·`click()`)을 막지 않는다((라)). 결과 목록·진행 상자에 따로 보이지 않는다(문구가 필요하면 D3-23 designer).
- 멈추기와의 관계: X를 누르기 전에 서비스 워커에 묻지 않는다(쿠팡에 아무것도 담기지 않는 동작이라). 멈추기는 지금처럼 ④에서 걸린다.
- 코드 자리: `extension/src/content/close-app-banner.ts`(새 파일, 함수 `findAppBannerClose`·`pressAppBannerClose`, 선택자 상수 `APP_BANNER_CLOSE_SELECTOR = "#fullBanner button.close-banner-icon-button"`). Safari 갈래의 파일 나누기는 E.14.4를 따르되 이 파일은 PC와 같이 둬도 PC에서는 부르는 곳이 없다.
- **`extension/src/no-page-clicks.test.ts` 바꾸는 법** (F3-39·F3-40에서 구현과 같은 커밋):
  1. 맨 위 설명의 "두 가지뿐"을 "세 가지뿐"으로, 목록에 "앱으로 보내기 덮개 X: `src/content/close-app-banner.ts`의 `pressAppBannerClose`. `#fullBanner` 안 X 단추 하나"를 더하고, "누르는 코드는 없다" 줄의 `×`를 "그 밖의 ×"로, `a.go-app`·"앱 열기"·"앱 설치하기"를 더한다. (F3-37의 크기 탭 누르기가 먼저 들어오면 그 수에 하나 더한다.)
  2. `CLOSE_APP_BANNER = "src/content/close-app-banner.ts"`를 두고 `PRESSERS`에 `[CLOSE_APP_BANNER, "pressAppBannerClose"]`를 더한다 → 기존 "부르는 곳은 cart-step.ts 하나다" 검사가 그대로 이 함수에도 걸린다.
  3. `FORBIDDEN` 검사에서 빼 주는 파일 목록에 `CLOSE_APP_BANNER`를 더한다(지금 `ADD_TO_CART`·`BUNDLE_OPTION` 두 개를 직접 비교하는 줄을 목록 비교로 바꾼다).
  4. 새 검사 "close-app-banner.ts의 누르기는 `pressAppBannerClose` 안의 `click()` 한 번뿐이고 다른 누르기 흉내는 없다": `.click(` 한 번, 그것이 `pressAppBannerClose` 본문 안, `FORBIDDEN.slice(1)` 없음(`add-to-cart.ts` 검사와 같은 모양).
  5. 새 검사 "덮개 X 선택자는 `#fullBanner` 아래의 `button.close-banner-icon-button`이다": 상수 값이 정확히 `"#fullBanner button.close-banner-icon-button"`이고, 파일에 `go-app`·`app-atf-redirect-nudge`·`redirect-app-fail-toast`가 없다.
  6. 새 검사 "cart-step.ts는 `pressAppBannerClose`를 한 품목에 한 번까지만 부른다": 부르는 줄이 한 품목 함수 안에 있고, 눌렀는지 기억하는 값(예: `bannerClosed`)을 보고 부른다 — 글자 모양 검사로는 횟수를 다 지키지 못하므로 횟수는 `close-app-banner.test.ts`(가짜 DOM)와 e2e (아) 5번 ④ 갈래로 지킨다.
- 371행·E.4와의 관계: 371행이 정한 "누르는 것은 담기·묶음 라디오·크기 탭"에 덮개 X가 더해져 넷이 된다(383행 ⑦). E.4 표와 "하는 일" 표, E.11에 반영했다. 가짜 페이지 바꾸기는 (아) 5번.
- **미확인**: X의 `click()`으로 덮개가 닫히는지(쿠팡 JS가 `isTrusted`를 보는지), 닫은 뒤 다시 뜨는 때, 덮개를 닫는 것이 쿠팡에 기록되는지. 실기기 SB3-03 3번에서 본다.

#### E.14.10 F3-38 10번 실기기 확인 손작업 안내 (fe 2026-12-09, 미리 따라가 봄, decisions 385행 ②)

(E.14.9는 브랜치 `v3/f3-38-safari`의 F3-39 진행 기록이라 번호를 비워 둔다. 이 안내는 심바가 읽는 main에 둔다.)

- **SB3-03 실기기 개발용 빌드 안내 (fe 2026-12-09, 미리 따라가 봄)** — 심바에게 이대로 건넨다.
  - **무엇을 보나**: 운영 서버에서 앱이 받은 진짜 Safari 출입증(확장 토큰)이 공유 키체인을 거쳐 Safari 확장에 넘어가는지, 앱에서 로그아웃하면 없어지는지, 실기기 Safari에서 확장 상자의 한국어가 □?로 나오는지(E.14.7 4번·E.14.9).
  - **이번 빌드로는 못 보는 것**: 확장이 그 출입증으로 장보기 목록을 읽는지와 "앱을 열어 주세요" 화면(F3-38 10번의 나머지). 이 빌드의 확장 웹 부분은 F3-38 뼈대(상자 한 줄)라 서버를 부르지 않는다. F3-39 확장 화면(D3-23 53장)이 들어간 다음 빌드에서 본다.
  - **빌드하는 코드**: 브랜치 `v3/f3-38-safari`(폴더 `~/Codes/Common/jipbap-f3-38`), 커밋 **6881bd6** = ad9757f(F3-39 앱 토큰 받기·로그아웃 끊기, **Swift 다리 service `"app:no-auth"` 고침 포함**) + 뼈대 상자 끝에 라틴 글자 `[token=yes]`/`[token=no]`를 붙인 것(한국어가 □?로 나와도 결과를 읽게). 이 브랜치는 main에 합치지 않았고, 개발용 프로필(`developmentClient`, `distribution: internal`, 올리기 없음)이라 **TestFlight·App Store Connect·main 어디에도 나가지 않는다**.
  - **빌드 횟수**: 이번 달 iOS **12/15**(개발용 4·시뮬레이터 3·운영 5, 2026-12-09 `eas-build.sh count`) → 이 빌드로 **13/15**. 남는 2번 중 1번은 Safari 확장이 든 첫 TestFlight 빌드(운영 프로필 대화 모드, SB3-03 4번) 몫이다.
  - **0. 준비**: 아이폰과 맥이 같은 와이파이. 아이폰은 F3-25(2026-12-07) 때 등록·개발자 모드를 켠 그대로면 된다. **지금 아이폰의 집밥(TestFlight)은 이 개발용 빌드로 바뀐다**(번들 ID가 같음). 끝나고 7번에서 되돌린다. 서버 데이터는 그대로다.
  - **1. 빌드** (맥 터미널, 한 줄씩):
    ```
    cd ~/Codes/Common/jipbap-f3-38
    git log --oneline -1
    nvm use
    cd mobile
    npx eas-cli@27.11.0 build -p ios --profile development
    ```
    - 둘째 줄이 `6881bd6 chore(fe): F3-38 뼈대 상자에 라틴 표시 …`로 시작해야 한다(아니면 멈추고 알려 주기). `nvm use`는 `Now using node v26.13.1`.
    - **래퍼(`mobile/scripts/eas-build.sh development`)는 쓰지 않는다.** 래퍼는 늘 `--non-interactive`(로봇 토큰)라 Apple에 로그인하지 못해 새 번들 ID `com.jhs851.jipbap.safari`의 프로파일을 만들 수 없다(336행, E.14.1). 래퍼가 빌드 전에 하던 확인 셋은 fe가 대신 했다: ① 작업 트리 깨끗 ② 표준 검사 6881bd6 통과 ③ 남은 횟수(위). 손 명령은 `y`를 묻지 않고 바로 시작한다.
    - EAS가 물을 것 (**예상** — Apple 로그인이 필요해 fe가 미리 돌려 보지 못했다. 글자는 eas-cli 판에 따라 조금 다를 수 있다):
      - `Do you want to log in to your Apple account?` → **Y** → Apple ID·비밀번호·2단계 인증 코드(로그인이 남아 있으면 묻지 않는다).
      - 앱 `com.jhs851.jipbap`·위젯 `com.jhs851.jipbap.ExpoWidgetsTarget`의 인증서·프로파일을 다시 쓸지 → **Y**(다시 씀).
      - 새 확장 `com.jhs851.jipbap.safari`: 번들 ID 등록과 앱 그룹 기능 맞추기는 EAS가 저절로 한다. `Generate a new Apple Provisioning Profile?` → **Y**.
      - 기기 고르기(예: `Select devices for the ad hoc build`)가 나오면 심바 아이폰에 체크가 있는지 보고 Enter.
      - 푸시 알림을 설정할지 → **N**.
      - 그 밖에 처음 보는 질문(번들 ID를 직접 넣으라는 것 포함)은 답하지 말고 터미널을 그대로 둔 채 그 글자를 알려 주기.
    - 끝나면 빌드 링크와 설치용 QR 코드가 나온다. 실패하면 마지막 몇 줄과 빌드 링크를 알려 주기(다시 돌리지 않는다).
  - **2. 설치와 Metro**:
    - 터미널의 QR 코드를 아이폰 카메라로 열어 설치한다.
    - 맥 터미널 **새 창**에서(이 폴더에서 띄워야 한다):
      ```
      cd ~/Codes/Common/jipbap-f3-38
      nvm use
      pnpm --filter mobile start
      ```
      시작할 때 `env: load .env.local`과 `env: export EXPO_PUBLIC_API_BASE_URL EXPO_PUBLIC_CONTACT_EMAIL EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID EXPO_PUBLIC_PRIVACY_URL`이 나와야 한다(그 아래 `ios.appleTeamId` 경고와 `expo` 업데이트 안내는 무시, `Waiting on http://localhost:8081`이 나오면 준비 끝). 이 폴더의 `mobile/.env.local`(fe가 만들어 둠, git 밖)은 **운영 서버 `https://jipbap.vercel.app`**을 가리킨다(eas.json production과 같은 공개 값). `~/Codes/Common/jipbap`(main)에서 띄우면 개발 서버 주소와 Safari 코드가 없는 main 앱이 붙으니 안 된다.
    - 아이폰에서 집밥을 열고 개발 서버 목록에서 이 맥을 고른다. 목록이 비면 아이폰 설정 > 개인정보 보호 및 보안 > 로컬 네트워크에서 집밥을 켜거나 주소 `http://jigeol-ui-iMac.local:8081`을 넣는다(README 7번).
  - **3. 운영 서버인지·로그인**: 로그인 화면이면 평소처럼 로그인한다(이미 로그인돼 있을 수 있다). 식단 탭에 TestFlight 앱에서 보던 이번 주 식단이 그대로 보이면 운영 서버다. 그대로 10초쯤 둔 뒤 홈 화면으로 나갔다가 집밥을 다시 연다(앱이 앞에 올 때 출입증을 한 번 더 받는다). 앱에는 아무 표시도 뜨지 않는 것이 맞다.
  - **4. 확장 켜기** (글자는 iOS 26.3 시뮬레이터에서 옮겨 적은 것, E.14.7): 설정 → **앱** → **Safari** → **확장 프로그램** → "이 확장 프로그램 허용" 아래 **집밥 장보기** → 스위치 **확장 프로그램 허용** 켬. "설명"에 뼈대 문구 "F3-38 뼈대: 쿠팡 화면에 확장이 뜨는지, 앱 로그인을 넘겨받는지만 본다"가 보이는 것이 맞다. 새로 생기는 "개인정보 보호 브라우징에서 허용"과 권한의 "coupang.com — 묻기"는 그대로 둔다.
  - **5. 쿠팡에서 보기**:
    - Safari 주소창에 `www.coupang.com`을 **직접 쳐서** 연다(다른 앱의 링크로 열면 쿠팡 앱으로 넘어간다, E.14.3). 쿠팡 로그인은 필요 없다. "쿠팡앱으로 보기" 덮개가 뜨면 X로 닫는다.
    - 처음에는 상자가 뜨지 않는 것이 맞다(사이트 권한 기본값 "묻기"). 주소 막대 왼쪽 **페이지 메뉴** 단추 → **집밥 장보기**(오른쪽에 주황 경고 표시) → 창 "‘집밥 장보기’이(가) … 에 접근하려고 합니다." → **항상 허용…** → **이 웹사이트에서 항상 허용**. 상자가 안 뜨면 페이지를 한 번 새로 고친다.
    - 화면 아래쪽(아래 막대 바로 위)에 테두리 상자가 뜬다. 기대: `집밥 장보기 (뼈대): 확장이 떴습니다. 다리 ok, 앱 로그인을 넘겨받음 [token=yes]`
    - **알려 줄 것 (A)**: 상자 글자 그대로와 화면 캡처. 특히 `ok`, `[token=yes]`/`[token=no]`, 괄호 안 영어(예: `(keychain-…)`).
    - **알려 줄 것 (B)**: 상자의 한국어가 글자로 보이는지, □?로 보이는지(쿠팡 본문 한국어는 바르게 보일 것이다).
    - `[token=no]`이면: 집밥을 한 번 앞에 열어 10초 둔 뒤 Safari로 돌아와 새로 고친다. 그래도 `[token=no]`면 거기서 멈추고 (A)를 알려 주기. 로그아웃·로그인을 되풀이하지 않는다(연결 코드 요청 한도 10분에 10번, api-v3 10.2). `[no-response]`나 `다리 failed`가 보여도 멈추고 (A).
    - "'집밥 장보기'이(가) … 접근하려고" 창에 나오는 주소(`coupang.com`인지 `www.coupang.com`인지)도 적어 주면 designer 52.3에 쓴다.
  - **6. 로그아웃 뒤 끊기는지**: 집밥 → **설정** 탭 → **내 계정** → **로그아웃** → 창 "로그아웃할까요?"(본문 "이 아이폰의 위젯 내용과 예약한 알림이 지워지고, 이 아이폰의 Safari 확장 연결도 끊깁니다. …") → **로그아웃**. Safari의 쿠팡 탭을 새로 고친다. 기대: `… 다리 ok, 앱 로그인 없음 [token=no]`. **알려 줄 것 (C)**: 상자 글자 그대로.
  - **7. 정리**: Metro 터미널에서 Ctrl+C. 아이폰 **TestFlight** 앱 → 집밥 → 설치(또는 업데이트) 단추로 운영 앱을 다시 설치하고 로그인한다. TestFlight 빌드에는 확장이 없어 설정의 "집밥 장보기"는 사라지는 것이 맞다(단추 이름은 **미확인**).
  - **답장**: 빌드 링크, (A)(B)(C), 1번에서 실제로 물은 질문(예상과 달랐던 것만).
- **미리 따라가 본 것 (fe, 2026-12-09)**:
  - `~/Codes/Common/jipbap-f3-38`에서 `git log --oneline -1` = 6881bd6, `mobile/`·`domain/`·루트 lock 파일에 커밋 안 된 변경 없음.
  - 표준 검사 `node scripts/clean-check/check.ts --ref 6881bd6` 통과(래퍼 ②와 같은 명령).
  - `npx expo config`: `extra.eas.build.experimental.ios.appExtensions`에 `ExpoWidgetsTarget`·`JipbapSafari`(`com.jhs851.jipbap.safari`) 둘, 둘 다 앱 그룹 `group.com.jhs851.jipbap`. `expo prebuild --platform ios --clean --no-install` 통과: 앱·위젯·Safari 확장 entitlement 셋 모두 같은 앱 그룹, Safari 타깃이 `mobile/targets/safari`의 Swift(`service = "app:no-auth"`)와 `assets/`(라틴 표시 든 `content.js`)를 쓴다. 경고 `ios.appleTeamId` 없음은 그대로(위젯 때 개발용·운영 빌드가 이 경고로 실패하지 않았다).
  - `npx eas-cli@27.11.0 whoami` → 이 맥에 심바의 Expo 로그인(jhs851)이 남아 있다(1번 손 명령이 쓰는 로그인). `eas-build.sh count` → 12/15.
  - 운영 서버의 Safari 주소가 살아 있다: 세션 없이 `POST /api/extension/pairing-code {client:"safari"}` → 401, `POST /api/extension/token {code, client:"safari"}` → 400 `pairing_code_invalid`(`client:"safari"`가 `invalid_input`이 아니라 코드 확인까지 간다). 이 맥 IP로 토큰 요청 3번을 썼다(10분 한도, 심바 확인 때는 지나 있다).
  - `~/Codes/Common/jipbap-f3-38/mobile/.env.local`을 만들었다(운영 주소·Google iOS 클라이언트 ID·처리방침 주소·문의 이메일, eas.json production과 같은 값). 2번 `pnpm --filter mobile start`를 같은 폴더에서 띄워 위 `env:` 두 줄을 보고 껐다.
  - **못 따라간 것**: 1번의 EAS 대화 모드 질문(Apple 로그인이 필요하고 빌드 횟수를 쓴다), 설치·실기기 화면, 실기기 쿠팡 도메인의 권한 창 글자, 7번 TestFlight 단추 이름.
- **실기기 확인 결과 (심바 2026-12-09, fe 기록)** — F3-38 10번 **확인됨**(385행 ②, 진짜 출입증 포함).
  - 빌드: EAS 개발용 `b0c72ffa-9680-4084-86a9-cec9120ba857`(6881bd6). 이번 달 iOS **13/15**. 1번 대화 모드에서 예상과 다르게 물은 것은 `All your registered devices are present in the Provisioning Profile. Would you like to reuse the profile?` 하나(→ Yes). 그 밖의 특이사항은 보고 없음.
  - 기기: **iPhone Duo 편 화면.** 쿠팡이 **PC 화면**(넓은 배치, 브레드크럼·PC 머리글)으로 떴고, 아래에 "이 상품을 앱에서 확인하세요! 앱 열기 X" 띠가 있었다. 상품 등심 7006325087.
  - (A) 상자 `집밥 장보기 (뼈대): 확장이 떴습니다. 다리 ok, 앱 로그인을 넘겨받음 [token=yes]` — 3번에서 10초 둔 뒤 앱을 완전히 닫았다 다시 연 다음. 운영 서버가 준 진짜 Safari 출입증이 앱 → 공유 키체인 → Swift 다리 → 확장 배경까지 왔다. ad9757f의 다리 service `"app:no-auth"` 고침이 실기기에서 맞았다.
  - (B) 실기기에서는 상자의 한국어가 바르다(□? 없음). 이 빌드의 상자 글꼴은 `-apple-system` 그대로였다 → E.14.9의 □?는 시뮬레이터에서만 났다. design-v3 53.10 글꼴 줄(`"Apple SD Gothic Neo", sans-serif`)은 designer 결정대로 **그대로 둔다**(53.10 "실기기에서 바르게 나와도 그대로").
  - (C) 앱 로그아웃 뒤 새로 고침: `… 다리 ok, 앱 로그인 없음 [token=no]`.
  - 보고가 없어 **미확인**으로 남은 것: 권한 창 주소(`coupang.com`/`www.coupang.com`, designer 52.3), 7번 TestFlight 되돌리기 단추 이름.
- **새 사실: Duo 편 화면 Safari는 쿠팡 PC 배치를 받는다 (2026-12-09 실기기)**
  - 편 화면 앱 창은 951 × 669pt(안전 영역 오른쪽 84, learning.md 24번 실측)라 Safari의 보이는 폭이 쿠팡 폭 CSS(`min-[601px]:…`, 담기 막대 768px)의 넓은 쪽이다. 접은 화면(466 × 678pt)은 600 아래라 E.14.8의 모바일 배치일 것이다(**미확인**). 그래서 **같은 아이폰의 Safari 확장이 PC 배치와 모바일 배치를 둘 다 만나고**, 쓰는 도중 접고 펴면 같은 탭에서 배치가 바뀔 수 있다(폭 CSS라 새로 읽지 않고 바뀐다고 봄, **미확인**).
  - "앱 열기" 띠(`.app-atf-redirect-nudge`, E.14.8 (가)에서 서버가 모바일일 때만 넣는다고 본 것)가 PC 배치와 함께 떴다 → 서버는 아이폰으로 보고 문서를 주고, 배치만 폭 CSS로 넓은 쪽이 된 것으로 **추정**한다. Safari가 넓은 화면에서 데스크톱 사용자 에이전트를 보냈을 가능성은 가르지 못했다(그 화면의 상태 JSON `isMobile`이나 `navigator.userAgent`로 가른다).
  - **design-v3 53장 (F3-39)에 주는 영향 — 명세 범위 안**: 53.3 시트는 "폭 전체, 최대 600, 넓으면 가운데"라 951 폭에서는 600 폭 시트가 가운데에 뜨고 양옆으로 쿠팡이 보인다. 높이 669 ≥ 500이라 `safari.sheetTop` 56. 손잡이·말풍선 값은 폭과 상관없다. 품목을 누르면 **늘 접힌다**(53.3) — PC처럼 넓은 창에서 펴 둔 채 두는 갈래(`ext.wideWidth`)는 Safari에 없고, F3-39는 이대로 만든다. 편 화면의 쿠팡 담기 막대는 아래 고정이 아니라(768px 이상) 53.3 "아래 끝" 겹침은 접은 화면 쪽 문제다. 안전 영역 오른쪽 84가 Safari에서 오른쪽 가장자리 손잡이를 가리는지는 **미확인**(53.17 9번 실기기 목록에 더할 것).
  - **F3-40 자동 담기 선택자 (E.14.8 (가)·(아))에 주는 영향**:
    1. 수량 칸 두 벌: 편 화면에서는 ①(`max-[600px]:twc-hidden`, PC 가짜 페이지와 같은 칸)이 보이고 ②가 숨는다. 접은 화면은 반대. → E.14.8 "보이는 칸 고르기"는 좁은 화면용이 아니라 **Safari 갈래 전체에 필요**하다. "Safari = ②"처럼 칸을 정해 두면 안 된다.
    2. 넣은 직후·담기 직전 다시 읽기도 **매번 보이는 칸을 새로 고른다.** 담는 도중 접고 펴면 고른 칸이 바뀐다. 두 칸이 한 값을 함께 보이는지 미확인이라 값이 다르면 다시 읽기에서 멈춘다(안전 쪽, 결과 목록 "확인 필요"). 이 갈래를 위해 문구를 더하지 않는다.
    3. "장바구니 담기": 768px 이상에서는 아래 고정 막대가 아니다. `findCartButton`은 글자로 찾으므로 그대로.
    4. "앱 열기" 띠는 PC 배치에서도 뜬다 → "누르지 않는 것" 목록 그대로. `#fullBanner` 덮개가 PC 배치에서 뜨는지는 **미확인** — (자) 조건이 "보일 때만"이라 고칠 것 없음.
    5. 가짜 페이지 (아) 1·3번은 **폭 두 벌**로 e2e를 돈다: 466(②가 보임, 막대 아래 고정)과 951(①이 보임, 막대 고정 아님). 크기 탭·묶음 옵션은 같은 문서라 같은 구조로 본다(E.14.8 (가)).
  - **실기기 확인(SB3-03 3번)은 접은 화면·편 화면 둘 다** 본다.

#### E.14.11 다음 실기기 개발용 빌드(14/15) 확인 안내 — F3-39·F3-41·F3-42 (fe 2026-12-09, 미리 따라가 봄, decisions 387행 ③)

(E.14.9는 브랜치 `v3/f3-38-safari`의 기록이라 번호를 비워 둔다. 이 안내는 심바가 읽는 main에 둔다.)

- **심바에게 이대로 건넨다.**
  - **무엇을 보나**: 실기기 Safari에서 확장 화면 전체(F3-39) — 손잡이·시트가 열리고 목록이 오는지(다리 답), 로그아웃하면 "집밥 앱을 열어 주세요" → 다시 로그인하면 목록, 상품 저장·열기, 큰 글자·어두운 화면, 접은·편 화면. 쿠팡 위험 안내 동의 화면(F3-41). 앱의 자동 담기 스위치와 설정 "Safari 확장" 화면, 그 화면의 **켜는 법 다섯 칸을 실기기에서 그대로 따라 했을 때 글자가 맞는지**(F3-42).
  - **이번 빌드로 못 보는 것**: Safari 자동 담기(F3-40)는 이 빌드에 없다. 동의한 뒤에도 Safari 시트에는 "모두 담기"가 없는 것이 맞다(첫 TestFlight 빌드에서 본다).
  - **빌드하는 코드**: 브랜치 `v3/f3-38-safari`(폴더 `~/Codes/Common/jipbap-f3-38`), 커밋 **6dcc7e2** = F3-39(e89bbc1까지) + main 054fb71 합침 + 8da13bc(F3-41, 다리 5초 오류, 53.7, 안전 영역, Safari 운영 빌드 자산) + 6dcc7e2(F3-42). main에 합치지 않았고 개발용 프로필이라 **TestFlight·App Store Connect·main 어디에도 나가지 않는다.** 확장은 운영 서버(`https://jipbap.vercel.app`)를 부른다.
  - **빌드 횟수**: 이번 달 iOS **13/15**(개발용 5·시뮬레이터 3·운영 5, 2026-12-09 `eas-build.sh count`) → 이 빌드로 **14/15**. 남는 1번은 Safari 확장이 든 첫 TestFlight 빌드 몫이다. **실패해도 다시 돌리지 않는다.**
  - **조심할 것 (운영 서버라 되돌릴 수 없는 것)**:
    - 9번 동의에서 **위험을 알고 동의**를 누르면 운영 서버에 심바의 동의(버전 2026-12-09)가 남고 **되돌리는 길이 없다**(api-v3 10.4). 먼저 **동의하지 않음**만 보고, 동의는 그다음 심바가 정한다(F3-40 TestFlight에서 어차피 한 번 동의한다).
    - 승인 화면에서 **다른 사람 줄의 스위치는 건드리지 않는다.** 자기 줄 스위치도 **끄지 않는다**(자기 줄을 끄면 PC 확장 연결이 끝날 수 있다, F3-42 2번 보류).
  - **0. 준비**: 아이폰과 맥이 같은 와이파이. 등록·개발자 모드는 E.14.10 때 그대로. 아이폰의 집밥(TestFlight)이 이 개발용 빌드로 바뀐다(번들 ID 같음). 12번에서 되돌린다. 확장 켜기·사이트 권한은 E.14.10 때 켠 것이 남아 있을 수 있다(그래도 6번에서 다섯 칸 글자를 따라가 본다).
  - **1. 빌드** (맥 터미널, 한 줄씩):
    ```
    cd ~/Codes/Common/jipbap-f3-38
    git log --oneline -1
    nvm use
    cd mobile
    npx eas-cli@27.11.0 build -p ios --profile development
    ```
    - 둘째 줄이 `6dcc7e2 feat(fe): F3-42 승인 화면 쿠팡 자동 담기 스위치, …`로 시작해야 한다(아니면 멈추고 알려 주기). `nvm use`는 `Now using node v26.13.1`.
    - 래퍼(`eas-build.sh`)는 쓰지 않는다(E.14.10과 같은 이유). 래퍼가 빌드 전에 하던 확인 셋은 fe가 했다(아래 "미리 따라가 본 것").
    - EAS가 물을 것 (E.14.10 실제 기록 기준 **예상**): Apple 로그인(남아 있으면 안 물음) → **Y**. `All your registered devices are present in the Provisioning Profile. Would you like to reuse the profile?` → **Yes**(셋 — 앱·위젯·Safari — 각각 물을 수 있다). 인증서·프로파일을 다시 쓸지 → **Y**. 푸시 알림 → **N**. 그 밖에 처음 보는 질문은 답하지 말고 그 글자를 알려 주기.
    - 끝나면 빌드 링크와 QR 코드. 실패하면 마지막 몇 줄과 빌드 링크를 알려 주기.
  - **2. 설치와 Metro**: QR 코드로 설치. 맥 터미널 **새 창**에서 **이 폴더에서**:
    ```
    cd ~/Codes/Common/jipbap-f3-38
    nvm use
    pnpm --filter mobile start
    ```
    `env: load .env.local`과 `env: export EXPO_PUBLIC_API_BASE_URL …` 두 줄이 나와야 한다(운영 서버를 가리키는 `mobile/.env.local`, E.14.10 때 만든 것 그대로). `Waiting on http://localhost:8081`이면 준비 끝. 아이폰에서 집밥을 열고 이 맥을 고른다(안 보이면 주소 `http://jigeol-ui-iMac.local:8081`).
  - **3. 로그인**: 로그인 화면이면 평소처럼. 식단 탭에 TestFlight에서 보던 이번 주 식단이 보이면 운영 서버다. 10초 둔다.
  - **4. 승인 화면 자동 담기 스위치 (F3-42 1번)**: 설정 탭 → **사용자 관리** → 맨 위 내 줄(심바 (나))에서 "AI"는 값만, 그 아래 **쿠팡 자동 담기** 스위치가 있다.
    - 꺼져 있으면 켠다: 창 **"내 쿠팡 자동 담기를 켤까요?"** → 먼저 **취소**(스위치가 꺼진 채인지 봄) → 다시 켜서 **켜기**. 뒤로 나갔다 다시 들어와도 켜져 있는지 본다.
    - 이미 켜져 있으면 그대로 둔다(끄지 않는다). 이 스위치가 켜져 있어야 9번 동의 화면이 나온다.
    - **알려 줄 것 (A)**: 처음 상태(켜짐/꺼짐), 창 제목·본문이 위와 같은지, 다시 들어와 본 값.
  - **5. 설정 "Safari 확장" 화면 (F3-42 3번)**: 설정 탭을 아래로 → 묶음 **쿠팡 Safari 확장** → **연결과 켜는 법**. 기대: 연결 묶음에 계정 이름, **상태 준비됨**(잠깐 "준비 중…"이 보일 수 있다). 아래 **켜는 법** 다섯 칸(①~⑤)과 꼬리말. 연결 코드 단추는 없다. **알려 줄 것 (B)**: 상태 칸 글자, 화면 캡처 한 장.
  - **6. 켜는 법 다섯 칸을 그대로 따라 하기 (F3-42 3번, 52.3 실기기 글자)**: 5번 화면을 보면서 칸마다 실제 아이폰 글자와 다른 곳이 있는지 본다. 이미 켜 둔 것은 바꾸지 말고 **글자와 자리만** 본다.
    1. ① "아이폰 설정 > 앱 > Safari > 확장 프로그램을 엽니다." — 설정 앱에서 그 길로 들어가지는지.
    2. ② "집밥 장보기를 누르고 확장 프로그램 허용을 켭니다." — 목록 이름이 "집밥 장보기", 스위치 이름이 "확장 프로그램 허용"인지. 켜져 있지 않으면 켠다.
    3. ③ "Safari 주소창에 www.coupang.com을 직접 쳐서 엽니다." — 그대로 연다(쿠팡 로그인은 이 단계에 필요 없다). "쿠팡앱으로 보기" 덮개는 X로 닫는다.
    4. ④ "주소창 왼쪽 단추를 누르고 집밥 장보기 > 항상 허용… > 이 웹사이트에서 항상 허용을 고릅니다." — 이미 허용돼 있으면 메뉴의 **집밥 장보기** 자리와 이름만 본다. 처음이면 그대로 고른다. 권한 창의 주소가 `coupang.com`인지 `www.coupang.com`인지도.
    5. ⑤ "화면 오른쪽 가장자리의 장보기 손잡이를 누르면 목록이 보입니다." — 7번에서 본다.
    - **알려 줄 것 (C)**: 칸 번호마다 "같음" 또는 실제 글자(예: ④의 단추 이름이 다르면 그 이름).
  - **7. 쿠팡에서 시트와 목록 (F3-39)**: 접은 화면으로 쿠팡 첫 화면에서.
    - 오른쪽 가장자리 가운데에 **장보기** 손잡이(숫자 = 살 것 개수). 누르면 시트가 올라오고 이번 주 장보기 목록이 보인다(잠깐 회색 뼈대가 보일 수 있다). 손잡이는 시트가 열리면 사라진다.
    - 5초 넘게 뼈대만 있다가 **"목록을 불러오지 못했습니다"**가 뜨면 다리 오류다(387행 ①). 그 화면이면 **다시 불러오기**를 한 번 누르고 결과와 함께 캡처.
    - **알려 줄 것 (D)**: 손잡이·시트·목록이 보였는지, 처음 뜨기까지 대략 몇 초인지, 캡처.
  - **8. 상품 저장·열기**: 쿠팡에서 목록의 품목 하나와 같은 상품 화면을 연다(검색). 손잡이 → 그 품목 줄 오른쪽 **…** → **지금 보는 상품으로 저장** → (수량 칸이 있으면 그대로) **저장**. 둘째 줄이 "저장한 상품…"으로 바뀌는지. 시트를 닫고 쿠팡 첫 화면으로 간 뒤, 손잡이 → 그 **품목 줄을 누르면** 저장한 상품 화면이 열리는지. 끝나면 그 줄 **…** → **저장한 상품 지우기**로 되돌려도 되고 둬도 된다(앱 장보기 탭과 같은 저장이다). **알려 줄 것 (E)**: 저장·열기가 됐는지.
  - **9. 동의 화면 (F3-41)**: 4번에서 자동 담기가 켜져 있으면, 시트 목록 위에 **모두 담기** 단추와 그 아래 "처음 한 번 쿠팡 자동 담기 안내를 읽고 동의하면 담을 수 있습니다."가 있다.
    1. **모두 담기** → 시트 맨 위에 **쿠팡 자동 담기 안내** 상자(항목 셋, 둘째 항목 가운데 문장이 굵게) → **동의하지 않음**. 상자가 닫히고 그대로인지(서버에 아무것도 가지 않는다).
    2. 동의는 **심바가 정한다**. 한다면 다시 **모두 담기** → **위험을 알고 동의** → "동의하는 중…" 뒤 상자가 닫히고 목록을 다시 읽는다. 그 뒤 "모두 담기" 단추와 안내 줄이 **사라지는 것이 맞다**(이 빌드에는 Safari 자동 담기가 없다).
    - **알려 줄 것 (F)**: 상자 글자가 화면에서 잘리지 않는지, 단추 둘이 다 보이는지, 캡처. 동의를 했는지.
  - **10. 로그아웃 → "집밥 앱을 열어 주세요" → 로그인 → 목록 (F3-39)**: 집밥 → 설정 → 내 계정 → **로그아웃** → **로그아웃**. Safari로 돌아와 쿠팡 탭을 새로 고친다. 손잡이 숫자 자리가 **앱**, 누르면 **집밥 앱을 열어 주세요**. 집밥에서 다시 로그인하고 10초 둔 뒤 Safari로 돌아와 시트의 **다시 불러오기** → 목록이 다시 보이는지. **알려 줄 것 (G)**: 각 단계가 그대로였는지(다르면 그 화면 캡처). 로그아웃·로그인은 **한 번만**(토큰 요청 한도 10분에 10번).
  - **11. 큰 글자·어두운 화면·접고 펴기** (마지막에 한 번에):
    - 어두운 화면: 제어 센터에서 다크 모드를 켜고 시트·동의 상자(다시 열면 됨, 동의했으면 목록만)·앱 "Safari 확장" 화면을 본다.
    - 큰 글자: 설정 → 손쉬운 사용 → 디스플레이 및 텍스트 크기 → 더 큰 텍스트 → 켜고 막대를 맨 오른쪽. Safari 시트 글자와 앱 "Safari 확장" 화면 글자가 커지고 잘리지 않는지.
    - **편 화면**: 아이폰을 편다. 손잡이가 오른쪽 가장자리 가운데에서 **가려지지 않고** 보이는지, 시트가 가운데 600 폭으로 뜨는지(양옆에 쿠팡이 보임). 접으면 시트가 화면 폭 전체로.
    - 끝나면 다크 모드·글자 크기를 원래대로.
    - **알려 줄 것 (H)**: 넷(다크, 큰 글자, 편 화면 손잡이, 편 화면 시트) 각각 캡처 한 장과 이상한 곳.
  - **12. 정리**: Metro 터미널 Ctrl+C. 아이폰 **TestFlight** → 집밥 → 설치(또는 업데이트)로 운영 앱을 다시 깐다(설정의 "집밥 장보기"는 사라지는 것이 맞다). 지금 TestFlight 빌드에는 F3-42 화면이 없다.
  - **답장**: 빌드 링크, (A)~(H), 1번에서 예상과 다르게 물은 것.
- **미리 따라가 본 것 (fe, 2026-12-09)**:
  - `~/Codes/Common/jipbap-f3-38`: `git log --oneline -1` = 6dcc7e2, `git status` 깨끗.
  - 표준 검사 `node scripts/clean-check/check.ts --ref 6dcc7e2` **통과**(11항목). 첫 번은 Maestro 캡처와 같이 돌려 루트 vitest의 `scripts/test-lock.test.ts` "기다리다 Ctrl+C로 끝나면 번호표가 남지 않는다" 하나가 실패했고, 혼자 다시 돌리자 전부 통과했다(부하 때 타이밍으로 봄, 미확인).
  - `eas-build.sh count` → 13/15. `npx eas-cli@27.11.0 whoami` → jhs851(심바 Expo 로그인 남아 있음).
  - `npx expo config`: `appExtensions`에 `ExpoWidgetsTarget`·`JipbapSafari`(`com.jhs851.jipbap.safari`), 둘 다 앱 그룹 `group.com.jhs851.jipbap`. `expo prebuild --platform ios --clean --no-install` 통과: 앱·위젯·Safari 확장 entitlement 셋 모두 같은 앱 그룹, Safari 타깃이 `targets/safari/Info.plist`를 쓴다.
  - `mobile/targets/safari/assets`는 6dcc7e2의 `pnpm build:safari`(production) 결과와 같다(다시 빌드해 차이 없음). 이름 "집밥 장보기", 서버 주소 `https://jipbap.vercel.app`, `127.0.0.1` 없음.
  - 운영 서버에 확장이 부르는 길이 있다(인증 없이 401 `unauthenticated`): `POST /api/extension/auto-cart-consent`, `GET /api/weeks/2026-12-07/shopping-list`. B3-49·B3-50(0042·0043)은 운영에 들어가 있다(origin/main).
  - 시뮬레이터(iPhone 17 Pro Max, 기본·AX5·어두운 화면)에서 4·5번 화면을 Maestro로 지났다(`mobile/scripts/captures/f3-42.yaml`). 시트·동의 상자는 Chromium e2e(Safari 빌드)로 지났다(f3-39·f3-41, 전체 83 통과).
  - **못 따라간 것**: 1번 대화 모드 질문, 실기기 설치·Safari 화면 전부(6~11번), 실기기 설정 앱 글자(6번), 운영 서버의 심바 계정 자동 담기 처음 값(4번), 12번 TestFlight 단추 이름.
- **실기기 확인 결과 (심바 2026-12-09, 6dcc7e2, iPhone Duo, fe 기록)** — F3-39·F3-41·F3-42 실기기 **확인됨**(아래 (D)만 고침, (H)는 팀 몫).
  - (A) 승인 화면 자기 줄 **쿠팡 자동 담기** 스위치가 처음부터 **켜짐**(운영 서버 심바 계정 값). 이름 그대로.
  - (B) 설정 "Safari 확장": 상태 **준비됨**, 계정 "심바", 연결 설명·켜는 법 정상.
  - (C) ①② 글자 실기기와 **같음**, ④ 메뉴의 **집밥 장보기** 자리 그대로, 권한 창 주소는 **`www.coupang.com`**(designer 52.3 미확인 하나 풀림).
  - (D) **사이트 권한을 허용한 직후 처음 연 시트가 "목록을 불러오지 못했습니다"**, "다시 불러오기" 뒤로는 목록 정상. → 아래 "(D) 원인과 고침".
  - (E) 상품 저장·열기 됨. (F) 동의 상자 잘림 없음, 단추 둘 다 보임. (G) 로그아웃 → "집밥 앱을 열어 주세요" → 로그인 → 다시 불러오기 → 목록, 모두 정상.
  - (H) 다크·큰 글자·편 화면은 실기기로 보지 않았다 → **팀 몫**(시뮬레이터·Chromium, 아래). 실기기 확인을 다시 요구하지 않는다.
  - 심바 캡처 관찰: 앱 "Safari 확장" 화면에서 "말로 시키기" 막대가 켜는 법 ④ 칸 글자를 가림(스크롤 끝 여백 부족으로 보임). 쿠팡 모바일 시트 접은 화면 정상.
- **(D) 원인과 고침 (fe 2026-12-09, 브랜치 `v3/f3-38-safari` b2cb376)** — 원인은 **미확인**, 실기기 없이 가를 수 없다.
  - "목록을 불러오지 못했습니다"가 나오는 길은 셋이다: ① 연결 묻기에서 다리가 5초 안에 답하지 않거나 오류(다리 오류) ② 목록 읽기 메시지에 배경이 답하지 않음(`null`) ③ 배경이 서버를 부르다 실패. "다시 불러오기"로 바로 됐으니 서버·토큰·권한이 계속 막힌 것은 아니고, **권한을 준 직후 처음**에만 났다 → 콘텐츠 스크립트가 막 주입되고 배경(`persistent:false`)과 확장 프로세스(Swift 다리)가 **차갑게 처음 뜨는 순간**에 첫 답이 늦거나 사라진 것으로 **추정**한다. Apple 포럼에 iOS Safari `sendNativeMessage`의 답이 오지 않거나 비지속 배경이 메시지에 늦게 깨는 보고가 여럿 있다(developer.apple.com/forums/thread/651164·790310·784680, 날짜 여러 해, 2026-12-09 읽음).
  - 고친 것(5초 기다림은 387행 ① 그대로): (1) 다리 첫 묻기가 **던지거나 2초 동안 답이 없으면 한 번 더** 묻고 먼저 온 답을 쓴다(`BRIDGE_ASK_AGAIN_MS`). (2) 목록 한 번 읽기에 토큰을 **한 번만** 꺼낸다(전에는 요청마다, 한 읽기에 다리 3~4번) — 차가운 다리를 부르는 횟수를 줄인다. 다리 오류는 던지지 않고 "읽지 못함"으로 답해 "답 없음"과 가른다. (3) 콘텐츠 스크립트의 읽기 메시지(연결·상태·목록) 셋은 **답이 없으면 한 번 더** 보낸다(쓰기 메시지는 하지 않음). 실패 갈래는 `console.warn("jipbap safari: …")`로 남겨 다음에 Mac Safari 웹 속성으로 가를 수 있다.
  - 확인: vitest 339(새 시험: 다리 2초 재묻기·5초 그대로·두 번까지, 토큰 한 번, 다리 오류 → unexpected, 읽기 재전송), tsc, biome, Chromium Safari e2e f3-39·f3-41 18개 통과. **실기기에서 첫 열기가 이제 되는지는 미확인** — 다음 Safari 확장이 든 빌드(F3-40 TestFlight)에서 권한을 처음 주는 사람이 없으면 다시 볼 기회가 드물다. 심바에게 따로 확인을 부탁하지 않는다(다시 나면 "다시 불러오기"로 풀린다).
  - **같이 찾은 것**: (가) **Safari 팝업이 늘 엉뚱한 화면이었다** — 배경이 팝업 메시지를 `chrome-extension://<ID>/` 주소로만 받아, Safari(`safari-web-extension://<UUID>/`)에서는 모두 버렸다(연결돼 있어도 "앱을 열어 주세요"·쿠팡 아님으로 보였을 것). `runtime.getURL("/")`로 고침(b2cb376). (나) E.14.9의 "시뮬레이터에서 시트가 불러오는 중에 멈춤"은 다리 탓이 아니라 **배경이 127.0.0.1 탭의 메시지를 받지 않아서**였다(manifest만 개발 모드에 127.0.0.1을 더함). 개발 모드 Safari만 받게 고쳤으나, 시뮬레이터에 새 자산을 넣어 다시 봐도 여전히 멈춰(Safari가 옛 자산을 쥐고 있는지 등 원인 미확인) 시뮬레이터로 시트를 보는 길은 아직 없다.
- **"말로 시키기" 막대 (심바 캡처)**: 이 화면은 다른 설정 화면(설정·내 계정·사용자 관리)과 **같은 `ReadableScroll`**(막대 높이만큼 `contentInset.bottom`, `bottom-accessory-inset.ts`)을 이미 쓴다. 시뮬레이터 iPhone SE(667pt, Duo 접은 화면 678pt와 비슷)·17 Pro Max 기본·AX5에서 **스크롤 끝까지 내리면 ⑤와 꼬리말이 막대 위에 다 보인다**(`captures/f3-42`, 2026-12-09 다시 돎). 그래서 심바 캡처는 스크롤 도중(막대는 모든 화면에서 내용 위에 떠 있다)이었을 가능성이 크다고 보고 **코드는 고치지 않았다**. 캡처를 받으면 스크롤 끝인지 다시 본다(Duo 실기기만의 차이라면 그때 고친다).
- **(H) 팀 점검 (시뮬레이터·Chromium, 2026-12-09)**: 앱 "Safari 확장" 화면 — 기본·AX5·어두운 화면 캡처(iPhone 17 Pro Max, F3-42)와 iPhone SE 기본(오늘)에서 잘림·겹침 없음. Safari 시트 — Chromium Safari 빌드 e2e 캡처로 어두운 목록·어두운 동의 상자·편 화면 951 × 669(600 가운데 시트, 손잡이 오른쪽 가운데) 이상 없음. **못 본 것**: 시트의 큰 글자(AX5)는 Chromium에서 `-apple-system-body`가 없어 배율 1로만 그려지고, 시뮬레이터 Safari는 위 (나)로 막혀 **미확인**. 편 화면 안전 영역 오른쪽 84가 손잡이를 가리는지도 Chromium에는 안전 영역이 없어 **미확인**(53.2·53.13 `env(safe-area-inset-right)` 코드만 확인).

#### E.14.12 모바일 쿠팡 담기 순수 모듈 (decisions 391행 ①, fe 2026-12-09, 브랜치 `v3/f3-38-safari` 47519d3 → **F3-52로 main에 옮김**, 2026-12-10)

자동 담기 길(Safari 확장 F3-40 / 앱 웹뷰)이 정해지기 전에 **화면과 운반 층에 상관없는 부분만** 먼저 만들었다.

- 자리: `extension/src/mobile-cart/` (새 폴더). 이유: ① `src/content/`는 Safari·PC 콘텐츠 스크립트의 화면(React)·메시지(`send-to-background`)와 섞여 있어, 웹뷰 주입 스크립트로 한 파일에 묶을 때 경계가 흐려진다. 폴더 하나로 두면 "이 폴더와 이 폴더가 닿는 파일에는 운반 층이 없다"를 검사 하나(`pure-module.test.ts`)로 지킨다. ② PC 파일(`content/cart-step.ts`·`fill-quantity.ts`·`add-to-cart.ts`·`bundle-option.ts`)은 390행으로 고치지 않으므로, 모바일 몫(보이는 칸·크기 탭·덮개 X·여러 크기 담기)은 옆에 새로 둔다. `add-to-cart.ts`(담기 단추·담긴 표시)와 `bundle-option.ts`(231행 묶음)는 **고치지 않고 가져다 쓴다** — 둘 다 문서만 읽는 순수 파일이다. ③ 확장(WXT)과 같은 패키지에 두어 `tsc`·`biome`·`vitest`·`no-page-*` 검사가 그대로 돈다. 웹뷰로 정해지면 이 폴더를 한 파일로 묶어 주입한다(아래 e2e가 같은 묶기).
- 파일: `visible-quantity.ts`(두 벌 수량 칸 중 보이는 칸 하나, 넣은 뒤·담기 직전 매번 다시 찾기 — E.14.10 1·2번), `size-tab-name.ts`(탭 이름 → 품목 단위 크기, F3-44 2번·★3), `size-tab.ts`(`.option-table-v2 .tab-selector__tab` 이름·골라짐 읽기, `pressSizeTab`), `size-choice.ts`(부르는 쪽 몫 → `domain/size-plan.ts` `planSizes`, api-v3 10.10), `close-app-banner.ts`(E.14.8 (자). (자)가 적은 `src/content/close-app-banner.ts` 대신 이 폴더), `mobile-cart-step.ts`(한 품목 `runMobileCartStep`), `mobile-cart-timing.ts`(E.11 표 두 줄).
- 탭 이름 읽기 자리(F3-44 2번 "be·fe가 정함"): fe가 **확장 쪽**(`size-tab-name.ts`)에 두었다. 쿠팡 화면 글자를 읽는 규칙이라 서버·앱에서 쓸 곳이 없고, `bundle-option.ts`의 묶음 이름 규칙(★3)을 함께 써야 한다. be와는 아직 맞추지 않았다(리더십 확인 필요).
- 부르는 모양: `runMobileCartStep(item, deps, resume?)`. `item` = 담을 개수(`count`, C-21로 바꾼 값 포함)·수량 단위(`cartUnit`)·품목 단위(`itemUnit`)·1개의 양(`unitAmount`). `deps` = `doc`·`href()`·`wait`·`random`과 누르기 전 묻기 `beginSizeTab`·`beginBundle`·`beginClick`(멈추기 → `false`) — 운반 층은 이 셋을 서비스 워커 메시지(Safari)나 postMessage(웹뷰)로 구현한다. 결과는 크기별 덩어리(`parts`), "크기를 고르지 못함"(`sizeNotChosen`), 시도하지 않은 크기(`notTried`), 또는 `skipped`(개수 0)·`stopped`. 묶음을 누르자 화면을 새로 읽으면 운반 층이 `progress`를 쥐고 있다가 `resume`으로 넘긴다. 품목 하나 누르기(F3-40 1번)는 `fillVisibleQuantity`만 부른다. 결과 문구(결과 목록의 "확인 필요" 등)로 바꾸는 것은 화면 몫이라 만들지 않았다.
- 검사: `no-page-clicks.test.ts`(누르는 것 넷: 담기·묶음·크기 탭·덮개 X, 부르는 곳, 다시 읽기 순서, 덮개 한 번), `no-page-reading.test.ts`(허용 파일 셋 더함), `mobile-cart/pure-module.test.ts`(닿는 파일에 `browser.`·`chrome.`·`sendNativeMessage`·`postMessage`·React·WXT·`fetch` 없음), `size-tab-name.test.ts`·`size-choice.test.ts`(계산 예 가·나·라·마·아·자·차·타·파, 0·분량 없음).
- 가짜 페이지 e2e: `pnpm --filter extension e2e:mobile`(`playwright.mobile.config.ts`, 서버·DB 없음). 모듈을 vite로 한 IIFE 파일로 묶어(웹뷰 조사의 esbuild 대신 — 이 저장소에 esbuild 실행 파일이 없고 vite가 있다) `www.coupang.com`을 돌려준 가짜 모바일 상품 화면(`extension/e2e/mobile-cart/fixtures/`)에 넣고, 폭 466×678·951×669 두 벌로 25개씩(50개) 돈다. 가짜 화면은 E.14.8 (아) 1~5번을 따른다(두 칸은 서로 따로 값을 가짐 — 숨은 칸에 넣으면 담기에 쓰이지 않는 갈래).
- 하지 않은 것(391행 ①대로 길 결정 뒤): Safari 서비스 워커·`cart-run.ts` 연결, 웹뷰 주입·postMessage, 확인 상자·진행·결과 목록 화면, F3-43 개수 칸 UI. `bundle-option.ts` 머리 주석의 371행·F-11 고침(F3-44 12·13번)은 PC 파일이라 하지 않았다.
- **F3-52 main으로 옮김 (fe 2026-12-10, 394행 ①)**: 브랜치 `v3/f3-38-safari`의 맨 끝 커밋은 **47519d3**이고, 그 커밋 하나만 main 기준 브랜치 `v3/ra-webview`에 cherry-pick했다(브랜치는 지우지 않음). 47519d3은 순수 모듈 커밋이라 그 앞의 Safari 커밋(3d3d2d7~b2cb376)에 기대지 않는다 — 순수 모듈이 쓰는 PC 모듈(`content/add-to-cart.ts`·`bundle-option.ts`, `cart-timing.ts`·`cart-targets.ts`)과 `domain/size-plan.ts`는 브랜치와 main이 같다(`git diff main v3/f3-38-safari`에 없음).
  - **가져온 것**: `extension/src/mobile-cart/` 전부(모듈 7개·테스트 3개), `extension/e2e/mobile-cart/`(묶기·입구·가짜 모바일 상품 화면 html/js·e2e), `extension/playwright.mobile.config.ts`, `extension/package.json`의 `e2e:mobile` 한 줄, `no-page-clicks.test.ts`·`no-page-reading.test.ts` 갱신, 이 절(E.14.12)과 E.11 표 두 줄.
  - **남긴 것(브랜치에만)**: `mobile/targets/safari/`(Info.plist·`SafariWebExtensionHandler.swift`·운영 빌드 자산), `@bacons/apple-targets` 의존성·`app.json` 플러그인 줄, `mobile/src/safari-extension/`(키체인 다리·Safari 토큰 받기·로그아웃 때 끊기·"Safari 확장" 화면), 설정의 Safari 묶음과 `settings/safari-extension.tsx`, Safari 동의(`extension/src/content/use-auto-cart-consent.ts` 등)·Safari 시트·팝업(`popup-safari.css`·`safari-tokens.css`·`popup-open-app.tsx`), `wxt.config.ts`의 Safari 빌드, 확장 e2e `f3-39`·`f3-41`, Maestro `f3-39-sign-out`·`f3-42`, 그리고 **F3-42 승인 화면 자동 담기 스위치(6dcc7e2, `mobile/src/admin/admin-switch-row.tsx` 등)** — 아래 "주의".
  - F3-42 승인 화면 스위치(12-10 리더십 Q2 A로 옮김): 6dcc7e2의 `mobile/src/admin/` 일곱 파일(`admin-switch-row.tsx` 새로, `admin-messages.ts`·`admin-requests.ts`·`admin-screen.tsx`·`user-group.tsx`·`testing/admin-fake.ts`·`admin.test.tsx`)만 그대로 가져왔다 — main의 그 파일들은 6dcc7e2 바로 앞과 같아 글자 그대로 옮김. 설정의 Safari 줄·"Safari 확장" 화면·`sf-symbol`의 1~5.circle·Maestro 캡처 `captures/f3-42.yaml`(Safari 화면을 찍음)은 가져오지 않았다. 서버 `PUT /api/admin/users/{id}/features {autoCartEnabled}`는 main에 있다. 켜기 경고창 문구는 32.4 확정 문구 그대로라 "Safari 확장" 낱말이 들어 있다(02-admin.md 114·115줄) — 웹뷰에 맞는 문구는 designer 몫.
  - 확인(`v3/ra-webview`, main 83548ca 위): 확장 tsc·biome(경고 2건은 main에 원래 있던 것)·vitest 321개, `e2e:mobile` 50개(두 폭) 통과, 확장 Playwright(`pnpm e2e`, 서버·DB) 65개 통과. `mobile/`에 `targets/`·`appExtensions`·Safari 글자 0건(F3-52 4번 — 15/15 빌드에 Safari 타깃이 들지 않음).

#### E.14.6 미확인과 출처

- **미확인**: `@bacons/apple-targets` 5.0.0이 Expo SDK 58·expo-widgets 58.0.30과 함께 prebuild되는지, 아이폰 Safari의 서비스 워커 대 nonpersistent 배경, 확장의 `tabs.update` 이동이 Safari에 남는지(주소창 입력·화면 안 누름·메모 링크는 심바 실기기 2026-12-09로 확인됨), 뒤로 간 탭에서 "모두 담기"가 멈추는지, 좁은 화면 쿠팡 DOM 전부(주소는 `www.coupang.com`으로 확인됨), 아이폰 설정 메뉴의 정확한 글자(iOS 27). (A안의 키체인 공유는 실기기에서 확인됨, E.14.10 2026-12-09)
- 출처 (2026-12-09 읽음): Apple "Messaging between the app and JavaScript in a Safari web extension"(날짜 없음), Apple "Sharing access to keychain items among a collection of apps"(날짜 없음), Apple App Review Guidelines 2.3.1·2.5.19·4.4·4.4.2(페이지에 갱신일 없음), Apple "Optimizing your web extension for Safari"(MV3 배경), Apple Developer Forums 758346(서비스 워커)·782680(유니버설 링크), MDN browser-compat-data `webextensions/api/storage.json`·`runtime.json`(main), npm `@bacons/apple-targets` 5.0.0(2026-07-17)과 그 README·`build/target.js`(type `safari` = `com.apple.Safari.web-extension`, 처리기 `SafariWebExtensionHandler`), Expo SDK 58 변경 기록(2026-10-15 출시), 설치된 `expo-secure-store` 58.0.3·`wxt` 0.21.5 코드.

### E.15 앱 웹뷰: react-native-webview 판·설정·저장소 지우기·화면 꺼짐 막기 (F3-46 1번, fe-라7 제안 2026-12-10, **컨펌됨 — decisions 399행**: Q-W1 A·Q-W2 A·Q-W3 B·Q-W4 A·Q-W5 A)

자동 담기(F3-48)와 상품 저장(F3-51)을 앱 안 웹뷰로 한다(393·394행). 로컬 네이티브 빌드는 접었으므로(396행) **네이티브 코드는 15/15 EAS 빌드에서 처음 컴파일되고, 앱 안에서 한 번도 돌려 보지 않은 채 TestFlight에 간다.** 그래서 이 절의 기준은 "기능이 많은 판"이 아니라 **"남이 이미 같은 조합으로 컴파일해 본 판, 새 네이티브 코드는 가장 적게"**다. **이 절이 컨펌되기 전에는 F3-46~F3-51 구현을 시작하지 않는다.** 조사는 코드를 앱에 넣지 않고 했다(설치 없음, `expo install --check`만 돌림).

#### E.15.1 고른 판 (조사 2026-12-10)

| 항목 | 내용 |
|---|---|
| 고른 판 | **`react-native-webview` 14.0.1** (정확한 판으로 고정, 레포 관례) |
| Expo가 SDK 58에 권하는 판 | **14.0.1** — Expo API `api.expo.dev/v2/sdks/58.0.0/native-modules`의 `react-native-webview` = `14.0.1`(범위 없이 정확한 판), 설치된 `expo` 58.1.0의 `bundledNativeModules.json`도 `14.0.1`, Expo 문서 `docs.expo.dev/versions/v58.0.0/sdk/webview/` "Recommended version: 14.0.1". `npx expo install --check`는 설치된 것만 보므로 지금은 웹뷰 줄이 없다 — 넣은 뒤(F3-54 ⓑ) 같은 도구로 다시 본다 |
| 같은 조합을 누가 컴파일했나 | Expo 저장소 `sdk-58` 가지의 `apps/bare-expo`·`apps/native-component-list`가 **`react-native-webview` 14.0.1 + `react-native` 0.88.2**로 고정돼 있다(Expo가 SDK 58 시험에 쓰는 앱). 우리는 RN 0.88.1 |
| 네이티브 코드 언어 | **Objective-C만**(`apple/*.m`·`*.mm`, v14.0.1 태그 소스). Swift 파일이 없다 — 이 Mac을 막은 Swift 6 동시성 검사(`expo-modules-jsi`, E.14.7)와 같은 종류의 실패가 이 패키지에는 생길 자리가 없다. podspec은 `install_modules_dependencies`(New Architecture, Fabric 컴포넌트 `RNCWebView` + TurboModule `RNCWebViewModule`) |
| Xcode·Swift 판 관련 알려진 문제 | **찾지 못함.** 14.0.1 출시(2026-06-20) 뒤 GitHub 이슈 목록(2026-06-20~12-10 전체 제목)과 "Xcode 26"·"Xcode 27"·"Swift 6"·"react-native 0.88" 검색에서 iOS 빌드 실패 이슈가 없었다. 다만 **이 Mac에서는 컴파일해 보지 못했고, EAS(Xcode 27.1, F.2)에서 처음 컴파일된다**(396행) |
| 새 빌드가 필요한가 | **필요.** 네이티브 모듈이라 지금 앱(14/15 빌드)에 없다(웹뷰 10장: 기존 시뮬레이터 앱에 `RNCWebView` 없음). JS만 바꾸는 길로는 켤 수 없다 |
| 14.0.1에 있는 알려진 결함 (우리에게 닿는 것) | ① **타입 결함**(#3970·#3977): `index.d.ts`가 `WebView<P = undefined>`라 `<WebView …/>`의 모든 prop이 tsc에서 `never` 오류. 16.0.0에서 고쳐졌고 14에는 고친 판이 없다 → 우리 쪽에서 `<WebView<object> …/>`처럼 형 인자를 넘겨 피한다(구현 때 tsc로 확인, **미확인**). 런타임과 무관 ② **배경이 투명**(#3994, Fabric에서 `backgroundColor`가 전달되지 않음, 17.1.0까지 안 고쳐짐 — PR #4002 열림): 쿠팡 화면 중 배경을 칠하지 않은 부분이 있으면 그 뒤의 앱 색(`canvas`)이 비친다. 어두운 화면에서 글자가 안 보일 수 있다 — 쿠팡이 바탕을 칠하는지 **미확인**(E.15.6) ③ **상태 막대 스타일 되돌림**(#4088): 기본 `autoManageStatusBarEnabled=true`이면 키보드 등 창이 뜰 때마다 상태 막대 스타일이 웹뷰 만들 때 값으로 돌아간다 → `false`로 둔다 ④ `onError`의 `url`이 비거나 이전 주소(#4054) → 실패한 주소는 앱이 자기가 연 주소로 기억한다 ⑤ `injectedJavaScript` 등을 바꾸면 웹뷰의 사용자 스크립트를 모두 지웠다 다시 넣는다(#4083) — 다른 스크립트가 없어 해는 없지만, 주입 prop을 실행 중에 바꾸는 설계는 피한다 |
| 버린 대안 | **(가) 최신 17.1.0**: 타입 결함이 없고 공개 codegen API를 쓴다. 그러나 Expo가 SDK 58에 권하지 않아 `expo install --check`가 경고하고(F3-54 ⓑ 실패), SDK 58과 같이 컴파일한 기록을 찾지 못했다. 15/16에서 Paper 제거·Windows 대개편이 있었다. 이번 기준(남이 컴파일해 본 조합)에 맞지 않는다. **(나) 직접 쓴 WKWebView 네이티브 모듈**: 나뉜 실행 공간(content world)을 그대로 쓸 수 있어 시험 앱과 똑같이 만들 수 있지만, 수백 줄의 Swift를 이 Mac에서 컴파일하지 못한 채 넣어야 한다 — 15/15 빌드 전체를 깨뜨릴 위험이 가장 크다. **(다) SFSafariViewController**: 주입·이동 막기가 불가능(웹뷰 3-2). **(라) `@expo/dom-webview` 58.0.2**(이미 빌드에 들어 있어 새 네이티브가 없다는 장점): Expo DOM 컴포넌트 전용 내부 부품이고, iOS 소스에 이동 판정(`decidePolicyFor`)이 없어 applink 취소·fallbackUrl 처리(F3-46 4번)를 못 한다. 웹사이트 데이터 지우기도 없다 |

#### E.15.2 쓸 기능이 14.0.1에서 되나 (v14.0.1 태그 소스 `apple/RNCWebViewImpl.m`·`src/WebViewShared.tsx`·`docs/Reference.md`로 확인)

| 쓸 기능 | 14.0.1 | 근거와 주의 |
|---|---|---|
| `injectedJavaScript` | 됨 | 문서 끝(`AtDocumentEnd`) `WKUserScript`. `injectedJavaScriptForMainFrameOnly` 기본 `true`(메인 프레임만). **웹뷰의 모든 메인 프레임 문서에 들어간다**(주소 조건 없음) — 상품 화면만 고르려면 스크립트 안에서 주소를 보거나, 아래 `injectJavaScript`를 쓴다(Q-W3) |
| `injectedJavaScriptBeforeContentLoaded` | 됨 | 문서 시작(`AtDocumentStart`), 메인 프레임만 기본. 우리는 쓸 일이 없다 |
| `injectJavaScript(문자열)` (ref 메서드) | 됨 | `evaluateJavaScript`(메인 프레임, 페이지 공간). **돌려주는 값이 없다** — 결과는 `postMessage`로 받아야 한다(시험 앱의 `callAsyncJavaScript` 반환값과 다름) |
| `onMessage` / `window.ReactNativeWebView.postMessage` | 됨 | 문자열만(`String(data)`). 메시지 이벤트의 `url`은 **보낸 프레임의 주소**(`message.frameInfo.request.URL`) — 앱은 이 주소가 상품 화면일 때만 받는다 |
| `onShouldStartLoadWithRequest` | 됨 (iOS는 **모든 프레임**) | 네이티브 `decidePolicyForNavigationAction`이 JS에 묻고 답을 기다린다(`RNCWebViewDecisionManager`, JS 스레드를 거침). 이벤트: `url`, `mainDocumentURL`, `isTopFrame`(= `url`이 `mainDocumentURL`과 같음 — `targetFrame.isMainFrame`과 같은 값이 아니다), `navigationType`, `hasTargetFrame`. **중요**: 기본 `originWhitelist`(`http://*`, `https://*`)를 통과하지 못한 주소(`coupang://…`)는 **우리 함수에 오기 전에** 라이브러리가 `Linking.canOpenURL` → 되면 `Linking.openURL`로 앱 밖에서 연다. 지금 `app.json`에 `LSApplicationQueriesSchemes`가 없어 `canOpenURL`이 거짓이라 열리지는 않겠지만, 우리 판정·기록을 거치지 않는다 → **`originWhitelist={["*"]}`로 모든 주소를 우리 판정 표(F3-46 4번)로 보낸다** |
| `coupang://` 취소 | 됨 | 위 판정에서 `false`. 웹뷰는 남의 스킴을 스스로 열지 않는다(10-1 5번, 시험 앱) |
| `applink.coupang.com` 취소 + fallbackUrl만 열기 | 됨 | 판정에서 `false` 후 앱이 `fallbackUrl`(`https://www.coupang.com/`으로 시작할 때만)을 웹뷰에 다시 싣는다. 판정을 `true`로 돌려준 이동은 `WKNavigationActionPolicyAllow`라, 사용자가 누른 **다른 유니버설 링크 주소**가 쿠팡 앱을 여는지는 막을 수단이 없다(`…AllowWithoutTryingAppLink`를 쓰지 않음) — 쿠팡 앱이 깔린 실기기에서만 보임(E.15.6) |
| 새 창(`target=_blank`, `window.open`) | 됨 | `onOpenWindow`를 주지 않으면 같은 웹뷰에 싣는다 → 다시 판정을 지난다. `javaScriptCanOpenWindowsAutomatically` 기본 꺼짐 |
| `sharedCookiesEnabled` | 있음, **쓰지 않는다** | 켜면 앱의 `NSHTTPCookieStorage` 쿠키를 웹뷰에 넣고 웹뷰 쿠키를 앱 쪽에 되쓴다. `cacheEnabled=false`와 같이 쓰면 비영구 저장소로 바뀐다(소스 1886행). 우리는 기본(꺼짐) |
| 쿠키 저장소 | 기본 영구 저장소 | `incognito` 기본 `false` → `WKWebsiteDataStore defaultDataStore`(소스 465행) — 시험 앱의 `WKWebsiteDataStore.default()`와 **같은 저장소**(F3-46 5번) |
| 쿠키·웹사이트 데이터 지우기 | **안 됨 (쿠키)** | `clearCache(true)`는 메모리·디스크 캐시, 세션·로컬 저장소, WebSQL, IndexedDB만 지운다(소스 1683행) — **쿠키는 빠진다.** 쿠키를 지우는 JS API가 없다 → E.15.4 |
| 나뉜 실행 공간 (content world) | **없음** | 14.0.1·17.1.0 소스 모두 `WKContentWorld`를 쓰지 않는다. 우리 스크립트, `ReactNativeWebView.postMessage`, 라이브러리가 넣는 주소 변화 알림(history shim)이 모두 **페이지 공간**에서 돈다 → Q-W2 |
| `onContentProcessDidTerminate` | 됨 (iOS) | `webViewWebContentProcessDidTerminate` → 이벤트. 받으면 그 회를 멈춘다(F3-54 4번) |
| `onError` / `onHttpError` / `onLoadEnd` | 됨 | `onError`의 주소는 믿지 않는다(#4054) |
| 사용자 에이전트 | 바꾸지 않음 | `userAgent`·`applicationNameForUserAgent`를 주지 않는다(★16) |
| 경고창(`alert`/`confirm`) | 라이브러리가 iOS 경고창을 띄움 | 시험 앱은 기록만 하고 `confirm`에 "아니요"였지만, 라이브러리는 "Ok"/"Cancel"(영어) 경고창을 띄우고 사람이 누를 때까지 기다린다. 바꿀 prop이 없다. 10-5에서 실제 쿠팡은 경고창을 띄우지 않았다 |
| 그 밖에 정할 설정 | — | `autoManageStatusBarEnabled={false}`(#4088), `webviewDebuggingEnabled={__DEV__}`(운영 빌드에서 Safari 웹 속성 보기 막음), `allowsLinkPreview={false}`(길게 눌러 미리 보기에서 다른 곳으로 열리는 길을 줄임 — 미리 보기 메뉴에 무엇이 뜨는지는 **미확인**), `allowsBackForwardNavigationGestures` 기본 꺼짐 그대로(저장 화면 "뒤로"는 머리 단추, design 55.3) |

#### E.15.3 시험 앱(webview-probe) 설정을 RN 웹뷰로 옮기는 표

시험 앱: 스크래치패드 `webview-probe/app/main.swift`(225줄, 저장소 밖). 같은 원칙을 RN에서 어떻게 내는지와 **달라지는 것**을 적는다.

| 시험 앱 (Swift) | RN 웹뷰 14.0.1 | 같은가 |
|---|---|---|
| `config.websiteDataStore = .default()` | `incognito`·`sharedCookiesEnabled`를 주지 않음(기본) → `defaultDataStore` | 같음 |
| `WKUserScript(atDocumentEnd, forMainFrameOnly: true, in: world "jipbap")` | (Q-W3 추천) 상품 주소의 `onLoadEnd`에서 `injectJavaScript(묶은 파일)` — 메인 프레임, **페이지 공간**. (대안) `injectedJavaScript` + `injectedJavaScriptForMainFrameOnly` 기본 `true` — 문서 끝, **페이지 공간** | **다름: 나뉜 공간 없음** (Q-W2). 시점도 추천안은 문서 끝 → 문서 로드 끝(`didFinish`)으로 늦다 |
| `ucc.add(self, contentWorld: world, name: "probe")` + `callAsyncJavaScript` 반환값 | `onMessage` + 스크립트가 `window.ReactNativeWebView.postMessage(JSON 문자열)`. 요청 번호를 붙여 보내고, 앱이 시간 제한을 둔다(F3-54 4번 "정해진 시간 안에 답하지 않음") | 다름: 반환값 대신 메시지. 페이지 스크립트도 `ReactNativeWebView.postMessage`를 부를 수 있다 → 앱은 메시지를 zod로 검사하고, 보낸 프레임 주소가 그 회의 상품 화면일 때만 받고, 메시지로는 진행·결과 표시만 한다(누르기·이동을 메시지로 시키지 않음) |
| `decidePolicyFor`: 모든 이동 기록, http(s)/about/data/blob 밖의 스킴 취소 | `originWhitelist={["*"]}` + `onShouldStartLoadWithRequest`(F3-46 4번 판정 표, 순수 함수로 두어 jest·시험 앱이 같은 표를 씀) | 같음. 단 메인 프레임 판단이 `isTopFrame`(주소 비교)이다 — iframe이 메인 문서와 같은 주소를 열면 메인으로 보인다(우리 표는 스킴·호스트로만 판정하므로 결과는 같음) |
| `createWebViewWith`: http(s)면 같은 웹뷰에 싣기 | `onOpenWindow` 안 줌 → 같은 웹뷰에 싣고 다시 판정 | 사실상 같음 |
| `webViewWebContentProcessDidTerminate` 기록 | `onContentProcessDidTerminate` → 그 회 멈춤 | 같음 |
| `didFailProvisionalNavigation`/`didFail` 기록 | `onError`(주소는 앱이 기억한 것), `onHttpError` | 같음(주소 결함만 다름) |
| `runJavaScriptAlert/ConfirmPanel`: 기록, confirm에 아니요 | 라이브러리가 영어 경고창을 띄움(바꿀 수 없음) | **다름** — E.15.6 앱 안 목록 |
| `removeData(ofTypes: allWebsiteDataTypes(), modifiedSince: .distantPast)` | 라이브러리에 없음 → E.15.4 로컬 모듈이 **같은 호출**을 한다 | 같은 호출(다른 자리) |
| `httpCookieStore.getAllCookies`(쿠키 수 기록, 시험용) | 앱에는 넣지 않음. 지우기 전·후 쿠키 수는 시험 앱 ㉰에서만 잰다(F3-47 7번) | — |
| `isInspectable = true` | `webviewDebuggingEnabled={__DEV__}` | 운영에서는 끔 |
| 화면 모드(보임·화면 밖·1×1·숨김·투명) 다섯 가지 모두 담김 | design 54.7대로 **보이는 채**(막음 층만 위에) | 시험한 모드 중 하나 |
| 사용자 에이전트 기본 | 기본 | 같음 |
| (시험 앱에 없음) | 라이브러리가 **모든 메인 프레임 문서**(쿠팡 로그인 화면 포함) 시작에 작은 스크립트 둘을 넣는다: `ReactNativeWebView.postMessage` 통로(`onMessage`를 줄 때), `history.pushState`/`replaceState` 알림. 페이지 값을 읽지 않는다 | **새로 생김** — F3-46 3번 "로그인 화면에 주입 흔적이 없다"는 **집밥 담기·읽기 코드** 기준으로 적어야 하고, PO3-06 처리방침 문장도 이 사실과 맞춰야 한다(po에게) |

**주입 파일 만드는 법 (F3-46 2번)**: 시험 앱과 같이 순수 모듈(`extension/src/mobile-cart/`, F3-52 뒤 main)과 그것이 쓰는 PC 모듈을 **고치지 않고** 묶는다. 묶는 도구는 `extension`이 이미 쓰는 Vite의 라이브러리 묶기(IIFE 한 파일, 대상 `safari16`)로 하고, 결과를 문자열로 내보내는 생성 파일(담기용, 저장용 읽기 전용 두 개 — F3-46 3번)을 `mobile/`에 커밋한다. 생성기를 다시 돌려 커밋된 파일과 한 글자도 다르지 않은지 보는 검사를 표준 검사에 넣는다(F3-54 ⓕ). 시험 앱은 esbuild를 썼지만 저장소에서는 전이 의존성 경로(`node_modules/.pnpm/esbuild@…`)를 부르지 않는다. 묶음 파일은 전역 이름을 남기지 않고(IIFE), 첫 줄에서 주소가 상품 화면이 아니면 아무것도 하지 않고 끝난다(이중 장치).

#### E.15.4 웹뷰 저장소 지우기 (F3-47 4번)

- 14.0.1로는 **쿠키를 지울 수 없다**(E.15.2). `clearCache(true)`는 쿠키를 빼고, 마운트된 웹뷰의 ref가 있어야 한다(로그아웃 때는 웹뷰가 없다).
- 다른 기존 모듈: 설치된 네이티브 코드 전체(`node_modules/.pnpm`의 `*.swift`·`*.m`·`*.mm`)에 `WKWebsiteDataStore` 데이터 지우기를 JS로 내주는 것이 없다. `@react-native-cookies/cookies`는 마지막 판 6.2.1이 2022-05라 New Architecture 이전 코드다.
- 그래서 **로컬 Expo 모듈 하나**가 필요하다(Q-W4): `mobile/modules/web-data-store/`(Expo 자동 연결이 `expo prebuild` 때 잡는다), 함수 하나 `clearAllAsync()` = `DispatchQueue.main.async { WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) { promise.resolve(nil) } }`. 시험 앱 10-1 4번(지우기 뒤 쿠키 0개)과 **같은 호출**이고, 꼴은 **같은 빌드에 이미 들어 있는 `expo-keep-awake` 58.0.4의 Swift 모듈**(podspec `swift_version '5.9'`, `DispatchQueue.main.async`로 UIKit 부르기)을 그대로 따른다 — 같은 EAS에서 컴파일된 꼴을 베껴 컴파일 위험을 줄인다. 인터넷이 필요 없다(F3-47 5번).
- 이 모듈도 **이 Mac에서 컴파일하지 못한다**(ExpoModulesCore가 ExpoModulesJSI 위에 있다, E.14.7). 15/15 전에 할 수 있는 것: `expo prebuild` + `pod install`(HTTP/1.1 길)에서 pod로 잡히는지(F3-54 ⓒ), 함수 본문을 시험 앱에서 같은 Swift로 돌린 지우기 전·후 쿠키 수(F3-47 7번 ㉰), jest에서 로그아웃·계정 삭제 때 불리는지(㉮).

#### E.15.5 화면 꺼짐 막기 (design 54.4·54.17)

- **새 네이티브 모듈이 아니다.** `expo-keep-awake` 58.0.4는 `expo` 58.1.0의 의존성이라 이미 앱 바이너리에 들어 있다: EAS 시뮬레이터 빌드 `~/jipbap-sim-app/2026-12-01`·`2026-12-07`의 실행 파일에 `ExpoKeepAwake`·`KeepAwakeModule`이 있고, main 기준 `pod install`(worktree `../jipbap-f3-53`)의 `Podfile.lock`에 `ExpoKeepAwake (58.0.4)`가 있다. 실기기 운영 빌드(14/15)도 같은 자동 연결이라 들어 있다고 보지만 그 바이너리는 열어 보지 않았다(**미확인**, 같은 설정이라 위험 작음).
- Expo가 SDK 58에 권하는 판: `~58.0.4`(Expo API·`bundledNativeModules.json`). 설치된 판과 같다.
- 할 일: pnpm은 직접 의존성만 import할 수 있으므로 `mobile/package.json`에 `"expo-keep-awake": "58.0.4"`를 더한다(JS만, 같은 판이라 네이티브 변화 없음 — F3-54 ⓒ의 `Podfile.lock`에서 판이 그대로인지 본다). ③ 담는 동안 `activateKeepAwakeAsync(태그)`, ④·멈춤·모달 닫힘에서 `deactivateKeepAwake(태그)`. 모듈이 배경 진입 때 풀고 앞으로 돌아오면 다시 건다(소스 `OnAppEntersBackground`/`Foreground`).

#### E.15.6 15/15 전에 앱 밖에서 볼 수 있는 것 / 앱 안에서만 보이는 것 (F3-54 3번 목록에 이어 붙일 것 — 티켓 반영은 po)

**앱 밖에서 확인할 수 있다**

| 무엇 | 어떻게 |
|---|---|
| 판이 Expo 권장과 같음 | 넣은 뒤 `npx expo install --check`의 웹뷰 줄(F3-54 ⓑ). 지금 이 도구는 다른 11개 패키지를 "판 올림 권장"으로 이미 띄운다(`expo` ~58.1.2, `react-native` 0.88.2 등) — Q-W5 |
| 두 네이티브 모듈이 빌드 설정에 들어감 | `expo prebuild` + `pod install`(HTTP/1.1) 뒤 `Podfile.lock`에 `react-native-webview (14.0.1)`과 로컬 모듈, `ExpoKeepAwake (58.0.4)` 그대로 (F3-54 ⓒ) |
| JS 묶기 | `expo export --platform ios` (ⓓ) |
| 타입 결함 우회 | `mobile` tsc (14.0.1 #3970) |
| 이동 판정 표 | jest(순수 함수) + 시험 앱이 같은 표를 쓰는지 대조 (F3-46 8번) |
| `originWhitelist={["*"]}`일 때 `coupang://`이 라이브러리의 `Linking.openURL`로 가지 않고 우리 판정에 옴 | jest — 라이브러리 JS(`createOnShouldStartLoadWithRequest`)를 그대로 불러 흉내 |
| 페이지 공간 주입이 CSP 페이지에서도 됨 | **시험 앱을 라이브러리와 같게 바꿔**(content world 없이 `.page`, `evaluateJavaScript`) 가짜 쿠팡(CSP `default-src 'self'` 포함)에서 담기 `added` (㉰). 시험 앱의 지난 결과는 나뉜 공간 기준이라 그대로 옮길 수 없다 |
| 로그인 화면에 집밥 코드가 없음 | 시험 앱(같은 주입 시점)과 jest — 상품 주소가 아닐 때 `injectJavaScript`를 부르지 않음 |
| 지우기 호출이 쿠키를 0으로 | 시험 앱에서 같은 `removeData` (F3-47 7번) |
| 메시지 검사(가짜 메시지·다른 프레임 주소) | jest |

**앱 안에서만 보인다 (15/15, 심바 SB3-03 10번 또는 팀 1월 빌드)**

| 무엇 | 누가 | 안 되면 |
|---|---|---|
| 웹뷰가 열리는가(네이티브 모듈이 빌드에 들었나, 14.0.1이 Xcode 27.1에서 컴파일·링크됐나) | 심바 | 담기·저장 입구가 실패 문구로 끝나고 쿠팡 링크로 돌아간다(F3-54 4번). 빌드 자체가 실패하면 15/15 TestFlight가 없다 |
| 로컬 저장소 모듈이 컴파일됐고 로그아웃 때 실제로 쿠키가 지워지는가 | 팀 1월 빌드(심바 몫은 핵심만: "로그아웃 뒤 다시 로그인했더니 쿠팡 로그인 판부터 나옴") | X의 쿠팡 로그인이 Y에게 남는다 → Q-W4 B와 같은 상태 |
| 페이지 공간 주입이 실제 쿠팡에서 담기까지 되는가(쿠팡 스크립트가 같은 공간에 있음) | 심바 | 그 회 멈춤 → 쿠팡 링크 |
| `onShouldStartLoadWithRequest`가 메인 프레임·iframe·링크에서 실제로 불리는가, 판정이 JS 스레드를 거쳐도 담기 시간이 늘지 않는가 | 심바(담기 결과로) | `coupang://`이 열리면 Safari 같은 "열겠습니까?" 창은 없지만 담기 확인이 늦어질 수 있음 |
| 쿠팡 앱이 깔린 폰에서 applink·다른 유니버설 링크가 쿠팡 앱을 여는가(F3-46 6번) | 심바 | 담기 중 쿠팡 앱으로 넘어가면 앱 떠남 → 54.9 "앱을 떠나 멈춤" |
| 웹뷰 쿠키가 앱을 껐다 켜도 남는가(F3-47 2번) | 심바 | 매번 쿠팡 로그인 |
| 웹뷰 배경 투명(#3994)으로 어두운 화면에서 쿠팡 글자가 안 보이는 곳이 있는가 | 팀 1월 빌드 캡처 | designer에게: 웹뷰 뒤 바탕을 어떻게 둘지(지금 명세는 `canvas`) |
| 쿠팡이 `alert`/`confirm`을 띄우면 영어 경고창이 담기를 멈추는가 | 실제 쓰다 생기면 | 사람이 눌러야 진행 — 담기 멈춤 시간 제한에 걸림 |
| 담는 동안 화면이 꺼지지 않는가(keep-awake) | 심바(37초 넘게 담는 회) | 자동 잠금 → 54.9 멈춤 |
| 화면 캡처·Maestro(공통 사실 10), 상태 막대(`autoManageStatusBarEnabled={false}`) | 팀 1월 빌드 | — |

#### E.15.7 심바 컨펌 질문

| # | 질문 | 선택지 | 추천과 트레이드오프 |
|---|---|---|---|
| Q-W1 | 웹뷰 판 | A. **14.0.1** (Expo SDK 58 권장, Expo의 SDK 58 시험 앱과 같은 판) / B. 17.1.0 (최신) | **A 추천.** 한 번뿐인 빌드라 "남이 같은 조합으로 컴파일한 판"이 가장 중요하다. 대가: 타입 결함(#3970)을 우리 쪽에서 피해야 하고, 17의 고친 것(Android 위주)은 못 받는다. B는 F3-54 ⓑ와 어긋나고 SDK 58과 컴파일한 기록이 없다 |
| Q-W2 | 나뉜 실행 공간이 없음 (F3-46 3번 "미확인이면 리더십에") | A. **페이지 공간에서 돌리고 완화책을 둔다** / B. 라이브러리 네이티브 코드를 고쳐(pnpm patch) content world를 넣는다 | **A 추천.** 완화: 메시지는 보낸 프레임 주소·zod 검사, 메시지로는 표시만, 묶음 파일은 전역을 남기지 않음, 시험 앱을 페이지 공간으로 바꿔 다시 확인. 대가: 쿠팡 페이지 스크립트가 우리 코드와 같은 공간에 있어, 쿠팡이 DOM 함수를 바꿔 두면 우리 코드가 그것을 쓴다(웹뷰 10-4·10-5의 결과는 나뉜 공간 기준이었다). B는 남의 ObjC를 컴파일 못 한 채 고치는 것이라 빌드 전체 위험 |
| Q-W3 | 주입 방식 | A. **상품 주소의 로드 끝에서 `injectJavaScript`** / B. `injectedJavaScript` prop(모든 화면에 들어가고 스크립트가 주소를 보고 바로 끝남) | **A 추천.** 로그인 화면에 집밥 코드가 아예 들어가지 않아 F3-46 3번·PO3-06 문장이 그대로 사실이다. 대가: 시험 앱보다 늦은 시점(모든 자원 로드 뒤)이라 품목마다 조금 느릴 수 있고, 다시 싣기마다 다시 넣어야 한다(앱이 그 회 상품 주소로 판단). B는 시험 앱과 같은 시점이지만 로그인 화면에도 코드 글이 들어가므로 티켓 문장을 "들어가도 바로 끝남"으로 고쳐야 한다 |
| Q-W4 | 웹뷰 저장소 지우기 (F3-47 4번) | A. **로컬 Expo 모듈 하나(Swift 약 15줄, `expo-keep-awake`와 같은 꼴)** / B. 15/15에는 넣지 않음 — 로그아웃 때 `clearCache(true)`만(쿠키는 남음), 팀 기본값 14를 1월 빌드까지 미룸 / C. `incognito` + `sharedCookiesEnabled`로 쿠키를 앱 쿠키 저장소에 두고 RN의 쿠키 지우기를 씀 | **A 추천.** X의 쿠팡 로그인이 Y에게 남지 않게 하는 유일한 확실한 길이고, 시험 앱과 같은 호출이다. 대가: 웹뷰에 더해 **컴파일해 보지 못한 Swift 파일이 하나 더** 15/15에 들어가고, 컴파일이 실패하면 빌드 전체가 실패한다(꼴을 같은 빌드에서 컴파일되는 모듈에 맞춰 위험을 줄임). B는 새 네이티브 0이지만 로그아웃 경고창 문구(D3-27 7번)·처리방침(PO3-06)을 "남는다"로 바꿔야 하고 380행 원칙의 예외가 된다. C는 라이브러리가 결함으로 보는 동작(#4074)에 기대고 앱 쿠키가 웹뷰로 섞여 비추천 |
| Q-W5 | 다른 패키지 판과 화면 꺼짐 막기 | A. **웹뷰·로컬 모듈만 더하고 나머지 판은 14/15 그대로**, `expo-keep-awake` 58.0.4를 직접 의존성으로 적음(네이티브 변화 없음) / B. `expo install --fix`로 11개를 함께 올림 | **A 추천.** 14/15에서 돈 조합을 그대로 두어야 웹뷰 밖이 15/15에서 깨질 일이 없다. 대가: `expo install --check`는 15/15에서도 11줄 경고를 낸다 — F3-54 ⓑ는 웹뷰 줄만 본다고 적는다. B는 RN 0.88.2·expo 58.1.2 등 컴파일 못 해 본 네이티브 변경이 늘어난다 |

fe가 정한 것(컨펌 질문 아님, 다르게 원하면 말해 달라): `originWhitelist={["*"]}`, `autoManageStatusBarEnabled={false}`, `webviewDebuggingEnabled={__DEV__}`, `allowsLinkPreview={false}`, `sharedCookiesEnabled`·`incognito`·`userAgent` 주지 않음, 주입 파일은 Vite IIFE 생성 파일 + 같음 검사. 로그인 여부를 알아내는 법(F3-47 1번)은 F3-47 착수 때 이 절에 더한다.

#### E.15.8 미확인과 출처

- **미확인**: 14.0.1이 Xcode 27.1에서 우리 조합(RN 0.88.1)으로 컴파일되는지(Expo 시험 앱은 0.88.2), 로컬 모듈의 컴파일, 타입 결함 우회(`<WebView<object>>`)가 TypeScript 7.0.2·biome에서 통과하는지, 페이지 공간 주입이 실제 쿠팡 CSP·스크립트와 부딪치지 않는지, 쿠팡 화면이 바탕을 칠하는지(#3994), `allowsLinkPreview` 메뉴 항목, 쿠팡 `www.coupang.com` 주소가 유니버설 링크로 등록돼 있는지(쿠팡 `apple-app-site-association`을 열어 보지 않음 — 실제 쿠팡 접속이라 허락 필요), 14/15 실기기 바이너리에 `ExpoKeepAwake`가 있는지(시뮬레이터 빌드로만 확인), `onShouldStartLoadWithRequest`가 JS 스레드를 거칠 때의 지연.
- 출처 (2026-12-10 읽음): Expo API `https://api.expo.dev/v2/sdks/58.0.0/native-modules`(항목 생성 2026-09-10), Expo 문서 `docs.expo.dev/versions/v58.0.0/sdk/webview/`("Recommended version: 14.0.1"), `expo/expo` `sdk-58` 가지 `apps/bare-expo/package.json`·`apps/native-component-list/package.json`, npm `react-native-webview`(dist-tags latest 14.0.1, next 17.1.0, 14.0.1 출시 2026-06-20), GitHub `react-native-webview/react-native-webview` 태그 v14.0.1 소스(`apple/RNCWebViewImpl.m`·`RNCWebViewModule.mm`·`RNCWebViewDecisionManager.m`·`src/WebViewShared.tsx`·`index.d.ts`·`docs/Reference.md`·podspec)와 v17.1.0 소스, 릴리스 노트 v14.0.0~v17.1.0, 이슈 #3970·#3977·#3994·#4002(PR)·#4054·#4074·#4083·#4088, npm `@react-native-cookies/cookies`(6.2.1, 2022-05-11), 설치된 `expo-keep-awake` 58.0.4·`@expo/dom-webview` 58.0.2 소스, `npx expo install --check`(2026-12-10, `mobile/`).

#### E.15.9 F3-46 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

컨펌(399행)대로 만들었다. 앱 안에서는 돌려 보지 못했다(396행) — 확인은 공통 사실 10의 ㉮·㉯·㉰.

- **넣은 패키지**: `react-native-webview` **14.0.1**, `expo-keep-awake` **58.0.4**(이미 빌드에 있는 판, 직접 의존성으로 적기만). `zod` 4.6.7은 `devDependencies`에서 `dependencies`로 옮겼다(판 그대로 — 앱이 메시지 검사에 런타임으로 쓴다, Q-W2 A). `pnpm-lock.yaml`의 패키지 목록에서 더해진 것은 `react-native-webview@14.0.1`과 그 의존성 `escape-string-regexp@4.0.0`뿐이고 나머지 판은 그대로다(`expo@58.1.0`의 피어 꼬리표가 pnpm 해시 표기로 바뀌었을 뿐 판은 같음). 로컬 모듈 `web-data-store`는 F3-47에서 더한다.
- **파일**
  - 주입 쪽(`extension/src/webview/`, 순수 모듈은 고치지 않음): `product-page.ts`(주소 가드 식 `^https://www.coupang.com/vp/products/\d+([/?#]|$)`), `cart-bridge.ts`·`cart-entry.ts`(담기: 운반만), `save-entry.ts`(저장: 읽기만, 순수 모듈을 가져오지 않음 — 팀 기본값 20), `webview-messages.ts`(메시지 모양 타입), `build-inject.ts`(생성기), 명령 `pnpm --filter extension webview:inject`(`extension/scripts/webview-inject.ts`).
  - 생성 파일: `mobile/src/coupang-webview/generated/cart-inject.ts`·`save-inject.ts`(문자열 상수, biome 검사에서 뺌). **첫 실행문이 가드**: `(function () { if (!/…/.test(location.href)) return;` 다음에 Vite IIFE 묶음(전역 이름 없음, 대상 safari16, 줄이지 않음 — 읽어서 검사할 수 있게). 담기 39,785바이트, 저장 404바이트.
  - 앱 쪽(`mobile/src/coupang-webview/`): `navigation-decision.ts`(판정 표)·`navigation-cases.ts`(사례 35개, jest와 시험 앱이 같이 씀), `page-message.ts`(받기: 프레임 주소 + zod), `coupang-web-view.tsx`(웹뷰 한 곳, E.15.7 설정). 아직 어느 화면에서도 부르지 않는다(F3-48·F3-51에서 연결) — 그래서 꺼진 사람·심사용 계정 화면은 그대로이고, `expo export`(통과)에도 웹뷰 코드가 아직 들지 않는다.
- **메시지 규약**: 쿠팡 화면 → 앱은 `cart-ready`(상품 화면 준비), `cart-resume`(묶음 누르기 직전 진행), `cart-outcome`(한 품목 결과), `cart-error`, `save-page`(저장: 주소). 앱 → 화면은 라이브러리 `postMessage`(= `window.dispatchEvent(new MessageEvent('message'))`)로 `cart-run`(그 회 번호 runId·담을 품목·resume)·`cart-stop`. 주입 코드는 한 문서에서 첫 `cart-run` 하나만 따르고, 번호가 다른 멈추기는 무시한다. 앱은 보낸 프레임 주소가 상품 화면이고(담기는 그 품목의 상품 번호) zod 모양이 맞을 때만 받으며, 받은 메시지로는 표시만 한다.
- **판정 표의 주소 읽기**: React Native의 `URL`(0.88.1 `Libraries/Blob/URL.js`)은 정규식 흉내라 `https://evil.example/@www.coupang.com/`의 호스트를 `www.coupang.com`으로 읽는다(사용자 정보 정규식이 `/`를 넘음). Swift 시험 앱의 JavaScriptCore에는 `URL`이 없다. 그래서 판정 표는 `URL`을 쓰지 않고 스킴·호스트·질문을 스스로 나눈다(`parseUrl`). applink의 `fallbackUrl`은 **메인 프레임일 때만** 연다(iframe이 메인 화면을 옮기지 못하게). 쿠팡 밖 iframe의 http(s)는 막지 않는다(티켓 4번은 메인 프레임만 말함).
- **확인 (커밋 시점)**
  - ㉮ jest(`mobile/src/coupang-webview/`, 86개): 판정 표 35사례, 라이브러리 JS(`createOnShouldStartLoadWithRequest`)를 그대로 불러 `originWhitelist={["*"]}`면 `coupang://`·`ispmobile://`·applink가 `Linking.canOpenURL/openURL`에 가지 않고 우리 판정으로 취소됨(대조: 기본 whitelist면 Linking으로 감), 웹뷰 prop(9번 설정, 사용자 에이전트·쿠키 공유·incognito 없음, 담기/저장 주입 파일), 메시지 받기(로그인·장바구니·결제·다른 상품·비슷한 호스트·빈 주소 프레임 버림, 모르는 종류·모르는 칸·판 다름 버림), **주입 파일을 그대로 돌려 상품 화면이 아닌 주소 9개에서 `location.href` 말고 닿은 전역 0·메시지 0**(대역 전역), 앱의 가드 식과 생성 파일 가드가 같음. 앱 jest 전체 72묶음 1,125개, mobile tsc(14.0.1 타입 결함은 `<WebView<object>>`로 통과 — E.15.8 미확인 하나 풀림).
  - ㉯ Playwright(`extension/e2e/mobile-cart/webview-inject.mobile.ts`, 28개, `pnpm --filter extension e2e:mobile`): 앱 생성 파일 글자 그대로를 라이브러리처럼(메인 프레임 문서 시작에 통로, 문서 끝에 주입) 넣고 앱의 받기 코드를 그대로 부름. 두 폭(466·951)에서 모바일 가짜 상품 7006(3개)·7001(계산 예 가: 1kg 1개)·7010(계산 예 카: 2모 × 2), PC 가짜 상품 9010·9027(6개 묶음 × 1) 모두 `added`, 멈추기·다른 번호 무시. 상품 화면에는 CSP(스크립트는 같은 출처만, `eval` 없음 — 가짜 페이지의 인라인 style만 허락)를 붙였다. 상품 화면이 아닌 다섯 화면(아이디·비밀번호 칸이 든 로그인, 장바구니, 주소·카드 칸이 든 결제, 첫 화면, 검색) × 담기·저장 파일: DOM 찾기·쿠키·저장소·입력 칸 값·본문 글자·누르기·`dispatchEvent`·`addEventListener`·`fetch` 감시 0번, 메시지 0번(대조: 상품 화면에서는 감시가 `addEventListener`를 셈).
  - ㉰ Swift 시험 앱 2(소스 `tools/webview-probe/` — 처음엔 스크래치패드에서 만들어 12-10 저장소로 옮김, 번들 `local.webviewprobe2` — 10장 시험 앱의 쿠팡 쿠키와 섞이지 않게 따로, 시뮬레이터 `webview-probe` iOS 26.3): **라이브러리와 같게** 바꿈 — 나뉜 공간 없이 페이지 공간, 라이브러리의 통로·history 알림 스크립트 그대로, 주입 파일은 모든 메인 프레임 문서 끝. 이동 판정은 **앱의 `navigation-decision.ts`를 묶어 JavaScriptCore로 부름**(표를 옮겨 적지 않음) — jest 사례 35개를 시험 앱에서 돌려 35/35 같음. 가짜 쿠팡은 쿠팡 주소 그대로 `loadHTMLString(baseURL:)`로 싣고(그래서 `location`이 진짜 쿠팡 주소라 가드를 지남), 콘텐츠 규칙으로 문서 밖 http(s) 요청을 모두 막고 iframe http(s) 이동도 취소해 **네트워크를 쓰지 않았다**(실제 쿠팡 접속 0). CSP는 `default-src 'self'; script-src 'self' 'nonce-…'`(인라인 스크립트는 nonce만, `eval` 없음). 결과: 7006·7001·7005(계산 예 자: 30구 1개)·7010·7007(계산 예 하: 1kg 담음 → 200g `size_not_selected`로 멈춤)·9010·9027 모두 앱이 할 일대로(준비 → 명령 → 결과) 돌아 기대대로 담김, 경고창 0. 이동: 메인 프레임 `coupang://`·링크 누름 `coupang://`·iframe `coupang://`·`ispmobile://`·쿠팡 밖 https 메인 프레임 모두 취소, applink는 취소 후 `www.coupang.com` fallback만 열림(쿠팡 밖 fallback은 아무 데도 안 감), 쿠팡 밖 iframe은 허락(시험 앱이 네트워크만 막음). 감시를 켠 웹뷰에서 로그인·장바구니·결제·첫 화면·검색: 닿은 곳 0·메시지 0(상품 화면은 `addEventListener` 1·`cart-ready` 1). (F3-47 7번 몫 미리) 가짜 쿠팡 쿠키 2개 → 앱과 같은 `removeData(allWebsiteDataTypes, .distantPast)` → 0개.
  - 시험 앱 2 다시 돌리는 법: 소스는 저장소 `tools/webview-probe/`(빌드 산출물은 넣지 않음). `tools/webview-probe/tools/build.sh [출력 폴더]`(시뮬레이터용 `swiftc`·임시 서명·`simctl install`, 시뮬레이터는 `PROBE_SIM`, 기본 `webview-probe`) → `node tools/webview-probe/tools/prepare.mjs <저장소> <앱 Documents> cart|save`(생성 파일 글자 그대로·판정 함수 묶음·사례·가짜 html) → 앱 다시 실행 → `tools/cart.py`(담기)·`tools/guard.py`(가드)·`tools/window.py`(새 창 요청)·`tools/cmd.sh`(이동·쿠키·`decideAll`).
- **새 창 요청 (실제 쿠팡 기록으로 확인 → 처리, 12-10 리더십 지시)**
  - 근거: 시험 앱 1(`local.webviewprobe`) 앱 Documents `out.jsonl` 183~193줄(12-10 심바 손작업). 검색 `/np/search?…q=계란`에서 상품을 누르면 `decidePolicyFor` 없이 바로 `windowOpen`(= `window.open`), 이어 메인 프레임 `nav`(type -1) → `finish`로 `/vp/products/1271064981?itemId=…&sourceType=search…` **문서 전체를 새로 실음**. pushState가 아니다.
  - 14.0.1 iOS 소스(`apple/RNCWebViewImpl.m`): `onOpenWindow`를 주지 않으면 `createWebViewWithConfiguration`이 새 웹뷰 없이 **같은 웹뷰에 `loadRequest`**하고(`targetFrame`이 메인 프레임이 아닐 때 — 새 창 요청은 `nil`이라 해당), 그 load는 다시 `decidePolicyFor` → `onShouldStartLoadWithRequest` → 판정 표를 지난다. `target=_blank` 링크는 그 앞에 새 창 요청 자체도 한 번 판정을 거친다(`isTopFrame`은 참으로 옴, 시험 앱 확인). `onOpenWindow`를 주면 반대로 이동을 취소하고 이벤트만 준다(우리가 직접 열어야 함). `javaScriptCanOpenWindowsAutomatically`는 기본 거짓 — 사용자가 누른 것이 아닌 `window.open`은 WebKit이 막는다(시험 앱: 1.5초 뒤 `window.open`은 아무 일 없음). `setSupportMultipleWindows`는 Android 전용.
  - 처리: **기본 그대로 둔다**(`onOpenWindow`·`javaScriptCanOpenWindowsAutomatically`를 주지 않음, jest가 없음을 확인). 새 창 주소는 판정 표를 거친다 — 사례 3개 추가(실제 기록 모양의 상품 주소 허락, 쿠팡 밖·`coupang://` 취소), 사례 38개 jest = 시험 앱 38/38.
  - 확인 ㉯: 가짜 검색 → `window.open` 상품 → 같은 페이지에 상품 문서 → `save-page`(그 주소), 새 창 0개. 쿠팡 밖 `window.open`은 취소되고 검색 화면에 머묾, 메시지 0(Playwright는 팝업을 만들므로 라이브러리처럼 팝업을 싣지 않고 같은 페이지에서 판정·열기로 흉내).
  - 확인 ㉰(시험 앱 2를 라이브러리와 같게 바꿈 — 새 창 요청은 판정 후 허락만, `createWebViewWith`에서 같은 웹뷰로 `load(action.request)`): 저장 파일로 `window.open` 상품 → 같은 웹뷰에 상품 문서 → `save-page`(프레임 주소 = 상품). `target=_blank` 상품 링크 같음(판정 두 번: 새 창 요청 `isTopFrame` 참 허락 → 메인 프레임 허락). `target=_blank` 쿠팡 밖 → 새 창 요청 단계에서 취소. `window.open` 쿠팡 밖 → 메인 프레임 단계에서 취소. `window.open("coupang://cart")` → 취소(`coupang-app-scheme`). 모두 검색 화면에 머묾.
  - 두 웹뷰 모두 해당: 설정이 한 부품이라 같다. 저장 웹뷰는 이 길이 본 경로(검색 → 상품). 담기 웹뷰는 상품 주소를 직접 열지만, 화면 안 다른 상품을 누르면 같은 웹뷰가 그 상품으로 옮겨 간다(㉰: 7006에서 `window.open` 7001 → 7001 문서에 `cart-ready`). 그 메시지는 프레임의 상품 번호가 달라 앱이 버린다(page-message 검사) — 담기 흐름이 그 뒤 어떻게 보일지(기다림·실패 처리)는 F3-48에서 다룬다.
- **주소만 바꾸는 이동(pushState)**: 실제 쿠팡에서 본 적 없음(위 기록은 문서 새로 싣기). 리더십 결정으로 다시 싣거나 다시 넣는 코드는 넣지 않는다. 가짜 쿠팡의 pushState 시험(주입 코드가 다시 돌지 않아 아무것도 안 옴)은 **미확인 경로**로 기록만 남긴다 — 15/15 실기기 확인 목록(F3-54 3번) 후보.

#### E.15.10 F3-47 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`) — 지우기 먼저, 로그인 판은 decisions 400행(Q-F47-1 A) 뒤

- **로컬 모듈** `mobile/modules/web-data-store/`: `expo-module.config.json`(apple만, 모듈 `WebDataStoreModule`), `ios/WebDataStore.podspec`(expo-keep-awake 58.0.4 꼴 그대로: `swift_version '5.9'`, `ExpoModulesCore`, iOS 16.4), `ios/WebDataStoreModule.swift` — `AsyncFunction("clearAllAsync")` = `DispatchQueue.main.async { WKWebsiteDataStore.default().removeData(ofTypes: allWebsiteDataTypes(), modifiedSince: .distantPast) { promise.resolve(nil) } }`. 이 Mac에서는 컴파일하지 못한다(E.14.7). 확인한 것: `npx expo-modules-autolinking resolve --platform apple`이 `WebDataStore` pod(podspecDir `modules/web-data-store/ios`, 모듈 클래스 `WebDataStoreModule`)를 잡음, `swiftc -parse` 통과, 같은 호출을 시험 앱 2(`tools/webview-probe`, 명령 `clear`)에서 가짜 쿠키 2개(`CT_AT`·`ILOGIN` 이름) → 0개. 앱에서 react-native-webview가 그 저장소를 같이 쓰는지·실제로 지워지는지는 **앱 안에서만** — F3-54 3번 목록.
- **앱 쪽**: `mobile/src/coupang-webview/clear-web-data-store.ts`(`requireOptionalNativeModule("WebDataStore")` — 모듈이 없는 옛 빌드는 부르지 않음, 실패해도 로그아웃을 막지 않음). `clearLocalAccountData`(로그아웃·로그인 끝남·계정 삭제가 모두 지나는 곳)에서 부른다 — 자동 담기가 꺼진 사람에게도(54.10). 인터넷이 필요 없다(서버 로그아웃이 실패해도 지움).
- **로그아웃 경고창(54.10)**: 마지막으로 읽은 자동 담기 상태(`last-auto-cart-state.ts`, 파일 `auto-cart-state.json`)가 `on`·`consent_required`면 쿠팡 로그인 문장이 든 본문, 아니면 지금 본문. 상태를 적는 쪽은 장보기 읽기(B3-54가 앱에 상태를 줄 때, F3-48에서 연결) — 그 전까지는 늘 지금 본문(웹뷰도 보이지 않으므로 맞음). 상태 파일도 로그아웃 때 지운다.
- **담은 기록 지우기**(4번 끝 문장)는 담은 기록을 만드는 F3-48에서 같은 곳에 더한다.
- **3번 코드 검사**: 앱이 웹뷰에서 받는 것은 `onMessage` 하나이고 `acceptPageMessage`가 상품 화면 프레임·zod 모양(담기·저장 다섯 종류, 로그인 칸 값을 담을 칸 없음)만 넘긴다(F3-46). 로그인 화면에서는 주소 가드로 메시지 0번(㉯·㉰ F3-46). 앱 코드에 로그인 칸 값을 받거나 저장하거나 보내는 곳은 없다(이 커밋 기준).
- **로그인 확인 방법(1번)**: 리더십 질문 — 실제 근거는 아래.
  - 로그인 끝: 로그인 화면(`login.coupang.com/login/login.pang`)에서 로그인하면 메인 프레임이 `www.coupang.com`으로 옮겨 간다(시험 앱 1 `out.jsonl` 142→148줄, 288→293줄). 주소만 보면 되므로 공통 사실 1(탭 주소) 안이다.
  - 로그인 전: 로그인하지 않은 웹뷰에서 검색 주소를 열면 **같은 주소에서** "사용권한이 없습니다" 화면(10-1 1번) — 주소로는 알 수 없다. 상품 주소에서도 그런지는 미확인.
  - 로그인 쿠키 이름: 로그인 전(31·33·284줄)에는 없고 로그인 뒤(160줄, 앱 다시 켠 뒤 162줄)에는 있는 이름이 `CT_AT`·`ILOGIN`·`member_srl`·`rememberme`·`CUPT`·`CSID`·`CPUSR_RL`이다. 쿠키 이름을 읽는 것은 공통 사실 1 밖이다.
  - 화면 글자 "로그아웃"(10-5 진행기의 로그인 표시)은 화면 읽기라 공통 사실 1 밖이다.
- **로그인 확인 (1·2번, 400행 Q-F47-1 A로 구현)**:
  - 모듈: `WebDataStoreModule.swift`에 `AsyncFunction("hasCoupangSignInCookieAsync")` = `httpCookieStore.getAllCookies`에서 이름 `CT_AT` + 도메인 `coupang.com`(또는 `.coupang.com`으로 끝남)인 것이 있는지 참/거짓만 돌려준다. 값·속성은 읽지 않는다(jest 코드 검사가 Swift 본문에 `.value`·`properties`가 없음을 본다). `swiftc -parse` 통과.
  - 앱: `has-coupang-sign-in.ts` `hasCoupangSignIn()` — 모듈 없음(옛 빌드)·실패는 `false`(로그인 판을 연다). 앱 코드에 쿠키를 읽는 다른 길(`document.cookie`·`getAllCookies`·`sharedCookiesEnabled` 등)이 없음을 jest 코드 검사로 본다.
  - 로그인 판: `coupang-sign-in-step.tsx`(안내 띠 `coupang-sign-in-notice.tsx` + 누를 수 있는 웹뷰, 처음 주소 `https://login.coupang.com/login/login.pang`), 글은 `coupang-sign-in-messages.ts`(54.6·54.11). 머리(제목·`xmark`)·"쿠팡 확인 중" 아래 판·돌아갈 곳은 담는 화면 모달(F3-48)이 붙인다.
  - 로그인 끝 판정 두 겹: ① 메인 프레임 주소가 `login.coupang.com` → `www.coupang.com`(`sign-in-navigation.ts`, 실제 기록 142→148·288→293줄) ② `CT_AT` 이름. ①만 맞고 ②가 없으면 판에 머문다. **쿠키가 저장소에 닿는 때가 주소 알림보다 늦을 수 있어**(실제로 늦는지는 모름 — 160줄 기록은 로그인 뒤 따로 읽은 것), ① 뒤 `www.coupang.com`에 있는 동안 오는 주소 알림(싣기 끝 등)마다 다시 확인한다. 확인을 기다리는 사이 판이 닫히면 답을 버린다.
  - 확인: jest `coupang-sign-in.test.tsx` 27개(쿠키 0개·로그인 전 실제 이름만(`CT_LSID` 포함)·로그인 뒤 이름·쿠팡 밖 도메인 `CT_AT`·실패·모듈 없음, 주소 변화 표, 두 겹 판정·늦은 쿠키·로그인 화면에 머묾·닫힘, 코드 검사). 시험 앱 2 명령 `signedIn`(모듈과 같은 조건)으로 가짜 쿠키: 없음 → false, `CT_LSID`·`PCID`·`evil.example`의 `CT_AT` → false, `.coupang.com` `CT_AT` 더함 → true, `clear` 뒤 → false.
  - **앱 안에서만 볼 것 (F3-54 3번 목록)**: 실제 쿠팡 로그인 뒤 ①의 주소 알림이 오는 때에 `CT_AT`이 이미 react-native-webview 저장소에 있는지(늦으면 다음 알림에서 확인되는지), 앱을 다시 켠 뒤 로그인 판이 열리지 않는지(2번), 로그인 판에서 xmark·VoiceOver 첫 초점.
#### E.15.11 F3-49 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

- **장보기 데이터**: `useShoppingList`의 캐시 값이 `{ view, autoCart }`가 됐다(`autoCart`는 B3-54가 앱 세션에 줄 `ExtensionAutoCartView`, 지금 서버는 칸이 없어 `null`). 읽을 때 상태를 `last-auto-cart-state`에 적는다(54.10).
- **단추(54.2)**: `allCartEntryOf`(`coupang-webview/all-cart-entry.ts`) — 상태 없음·`off`·버전 없는 `consent_required` → 없음, 버전 있는 `consent_required` → "모두 담기" + 한 줄, `on` → "모두 담기 (n)"(대상: 재고 확인이 아니고 상품을 저장했고 집에 있음이 아니고 이 아이폰에서 오늘 담지 않은 품목), n = 0이면 누를 수 없음 + 이유 셋. 지난 주·확정 식단 없음이면 없음. 오늘 담은 기록 `carted-today-storage.ts`(서버의 오늘과 다르면 빈 것, 적는 쪽은 F3-48, 로그아웃 때 지움 — F3-47 4번 끝 문장).
- **누르면**(`shopping/use-all-cart.ts`): 장보기를 직접 한 번 다시 읽어 캐시에 넣고(목록 쿼리를 오류 상태로 만들지 않음) 가른다 — 동의 없음 → 동의 시트, 동의 뒤 다시 읽어 이어 감, 켜짐·n ≥ 1 → 담기 시작(**F3-48에서 연결, 지금은 아무것도 하지 않음**), 꺼짐 → 머리말 아래 알림, 읽기 실패 → 단추 아래 실패 알림 + `error`.
- **동의 시트(54.3)**: 장보기 탭 Stack의 `auto-cart-consent`(AI 동의 시트와 같은 `CONSENT_SHEET_OPTIONS`). 문구·버전은 `auto-cart-consent-text.ts`(Safari 브랜치 문구와 글자 같음, 업데이트 안내 본문은 397행 고친 글). 쓸어 닫기·닫기 = 동의하지 않음. 실패 표대로(403 닫고 꺼진 모양, 400·서버 버전이 더 새것 → 업데이트 안내, 401 로그인 끝남, 닿지 못함·그 밖 시트 안 알림).
- 확인: jest `coupang-webview/auto-cart-consent.test.tsx` 21개(서버 응답 흉내). 앱 jest 전체 1,163개 통과.
- 못 한 것: 개발 서버에 붙인 동의 요청 기록(6번), 캡처·Maestro(공통 사실 10), VoiceOver 첫 초점을 머리 제목에 두기(SheetHeader에 초점 옮기는 길이 없음 — AI 동의 시트도 같음).
- 명세에 없는 값: 동의 상자 항목의 점(`•`)과 글 사이 간격 — `space.xs` 8을 썼다(54.3에 없음, designer 확인 필요).
#### E.15.12 F3-48 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

- **진행기**(`mobile/src/coupang-webview/use-cart-run.ts`, 커밋 d99ea92): 쿠팡 확인(CT_AT, E.15.10) → 없으면 로그인 판 → 품목마다 저장한 상품 주소를 웹뷰에 열고 `cart-ready`를 받으면 `cart-run`, 묶음으로 화면이 새로 읽히면 `cart-resume` 값으로 이어 줌, `cart-outcome`을 받으면 `CART_BETWEEN_ITEMS_MS`(E.11) 뒤 다음 품목. 서버에 요청을 보내지 않는다(11번). 끝나면 `addCartedToday`(이 아이폰의 그날 기록, 로그아웃 때 지움).
  - 멈추는 때: 멈추기(보낸 품목은 `cart-stop` 뒤 끝까지), 앱이 배경으로 감(`AppState`, 다음 품목을 열지 않음 — 보낸 품목의 소식이 없으면 "앱을 떠난 사이 누른 품목"), 로그인 주소로 넘어감·수량 칸도 담기 단추도 없는 화면(`noCartParts`) → "쿠팡이 막음", 웹뷰 오류 코드 -1009·-1020·-1018 → 인터넷, 그 밖 싣기 실패·프로세스 끝 → 화면이 열리지 않음, 상품 화면 준비 20초·한 품목 30초 시간 제한(13-1번: 쿠팡 경고창을 대신 누르지 않고 시간이 지나면 "확인 필요").
  - 접근 거부 판정은 낱말을 보지 않고 "보이는 수량 칸 없음 + 담기 단추 없음"(주입 파일이 결과와 함께 보냄). 10-1 1번 실제 화면이 그 모양인지는 저장한 HTML로만 봤다 — 상품 주소에서 뜨는지는 미확인.
  - 결과 메시지에 더한 것(주입 파일 → 앱): `plan`(나눈 크기·개수 — 멈췄을 때 남은 크기를 적으려고), `sizeNames`(쿠팡 탭 이름 그대로, 20.15 "담은 모양"), `noCartParts`. 앱이 zod로 모양을 본다(`page-message.ts`).
- **화면**(54.4~54.9): 장보기 Stack의 `cart-run`(`fullScreenModal`, 쓸어 닫기 없음). `cart-run-modal.tsx`가 ① 확인(`cart-confirm-step.tsx`, ± 칸·직접 치기 0~99·이번에 뺌·다른 기기 안내) → ②~④(`cart-run-flow.tsx`: 쿠팡 확인 → 로그인 판 → 진행 판 `cart-running-step.tsx` 웹뷰 + 아래 판, 담는 동안 웹뷰는 누를 수 없고 VoiceOver에서 숨김) → ⑤ 결과(`cart-result-step.tsx`, 첫 실패 줄로 스크롤, "장바구니 열기"·"남은 품목 담기"·"닫기"), 담기 전 실패(`cart-before-failure.tsx`). 장보기 `onStart`가 `openCartRun`으로 연다(동의 직후에도 바로 확인이 열린다 — F3-49 1번).
- **장바구니 열기 주소**: `https://cart.coupang.com/cartView.pang`(시험 앱 1 `out.jsonl`에 12번 나온 실제 장바구니 주소). 쿠팡 앱이 깔린 아이폰에서 이 주소가 쿠팡 앱으로 열리는지·Safari로 열리는지는 미확인.
- **새 토큰**(`theme/tokens.ts`, 54.13 값 그대로): `size.cartRow` 64, `size.cartCount` 52, `size.resultMark` 20, `ratio.signInNoticeMax` 0.3, `ratio.cartProgressMax` 0.5, `borderWidth.focus` 2.
- **명세와 다르게 한 것**: 진행 둘째 줄은 `{품목} · {개수}{단위}`만(크기별 진행·"쿠팡을 여는 중…"은 없음 — 주입 파일이 품목 안 진행을 앱에 알리지 않음). "② 쿠팡 확인 중"은 웹뷰를 열지 않고 쿠키 이름만 본다. 탭 이름을 못 받은 크기는 `{크기}{단위}`로 적는다.
- 확인: jest `cart-run.test.tsx` 11개·`use-cart-run.test.tsx` 19개·`cart-run-model.test.ts` 16개, `auto-cart-consent.test.tsx`(동의 뒤 확인이 열림). ㉯ Playwright `webview-inject.mobile.ts`에 계산 예 가·자·카·하와 접근 거부 모양(`/vp/products/8403`) — 두 폭.
- **못 한 것**: ㉰ Swift 시험 앱으로 품목을 차례로 여는 진행기, 캡처·Maestro(공통 사실 10), F3-50 줄(다른 상품이 열림·이름을 못 읽음).
- **앱 안에서만 볼 것 (F3-54 3번 목록)**: 실제 쿠팡 상품 주소의 접근 거부 화면이 `noCartParts` 모양인지, 장바구니 열기 주소가 어디로 열리는지, 쿠팡 `alert`/`confirm`이 뜨는지, 배경으로 갔다 돌아올 때 웹뷰가 살아 있는지, VoiceOver 첫 초점(머리 제목), 화면 켜 두기.
#### E.15.13 F3-50 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`, B3-55 merge 21d972b 뒤)

- **이름 읽는 자리 (리더십 결정 Q-F50-1)**: 상품 화면이 그려진 직후(보이는 수량 칸이 나타난 때), 아무것도 누르기 전의 `h1.product-title` 글자. 근거: 받은 실제 HTML(E.14.8) — g-open·g-tab·egg-open 모두 h1이 하나이고 그 안이 상품 이름이다. 같은 주소에서 크기 탭을 누르면 h1이 그 크기의 이름으로 바뀐다(200g "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개" → 1kg "목우촌 국내산 소고기 **실속** 등심 구이용 (냉장), 1kg, 1개"). og:title은 받은 HTML이 body뿐이라 head의 meta를 확인하지 못해 쓰지 않는다.
- **견주기**: 순수 모듈 `extension/src/mobile-cart/product-name.ts` — `readProductName`(h1이 정확히 하나일 때 `normalizeCoupangProductName`으로 맞춘 글자, 아니면 null), `isSameProductName`(맞춘 글자가 똑같아야 같음). 서버(B3-55 12.3)와 같은 함수를 domain에서 그대로 부른다.
- **순서** (`runMobileCartStep` ①-1): ① 보이는 수량 칸을 기다림 → 이름 읽기 → 수량 칸이 없으면 지금처럼 `quantity_not_found`(접근 거부 판정이 먼저) → 이름을 못 읽음이면 `other_product`(openedName null) → 저장한 이름이 있고 다르면 `other_product`(openedName) → 덮개 X·크기 탭·묶음·수량 칸·담기. 두 `other_product`는 아무것도 누르거나 채우지 않는다(Playwright가 탭·옵션·덮개·담기·수량 칸 값을 본다). 저장한 이름이 없으면(A-1) 견주지 않고 담고 읽은 이름을 결과(`openedName`)에 싣는다. 묶음으로 화면이 새로 읽혀 이어 갈 때는 처음 읽은 이름을 `progress.openedName`으로 넘겨 다시 읽지 않는다.
- **6번**: 크기 탭을 누른 뒤에는 이름을 다시 견주지 않고 상품 번호만 본다(지금 코드 그대로).
- **3번 (Q-F50-1)**: 저장한 주소로 열었는데 다른 탭이 골라진 채 열려 이름이 다르면 다른 상품으로 보고 담지 않는다(안전한 쪽). 인수 조건 문장 수정은 po 몫.
- **앱**: `CartRunItem.savedName` = 장보기 `coupangProduct.productName ?? null`(B3-55 전 서버의 없음은 null). 결과 줄 54.8 셋(다른 상품이 열림·이름을 읽지 못함·처음 담음, 처음 담음은 크기를 고르지 못함 줄보다 먼저). 다른 상품·이름 못 읽음은 실패로 세고 회를 멈춘다(멈춘 이유 알림 줄 없음), 같은 날 기억에 넣지 않는다.
- **이름 기억 (B3-55 3번, 12.4)**: 회가 끝나 결과 목록을 보일 때 `firstNamesOf`(이름 없이 저장한 상품을 모두 담은 줄)마다 `POST /api/ingredients/{id}/coupang-product/name` `{ url: 장보기의 coupangProduct.url, productName: 열린 이름 }`을 한 번씩(`remember-coupang-product-names.ts`). 실패는 무시하고 다시 하지 않는다. 일부만 담고 멈춘 줄·확인 필요 줄은 기억하지 않는다(다음 회에 다시 "처음 담음").
- 확인: vitest `product-name.test.ts`(같음·다름·탭 이름·대소문자/전각), 순수 모듈 Playwright `mobile-cart.mobile.ts` "F3-50 열린 상품 이름 확인" 1~6번 두 폭, ㉯ `webview-inject.mobile.ts` 다른 상품(앱 zod까지), jest `cart-run-model.test.ts`(줄·읽기 이름·셈·기억 대상)·`cart-run.test.tsx`(다른 상품·이름 못 읽음 화면, 처음 담음 줄, 결과 때 이름 기억 요청 하나·담는 동안 0). 가짜 쿠팡 h1은 받은 HTML 모양 그대로(등심 7001은 크기마다 받은 이름).
- **앱 안에서만 볼 것 (F3-54 3번에 더함)**: 저장한 주소로 다시 열 때 저장할 때의 크기 탭이 골라지는지, 크기 탭을 누른 뒤 h1이 실제로 어떻게 바뀌는지(받은 것은 등심 하나), 웹뷰에서 h1이 수량 칸보다 늦게 그려지는 일이 있는지(그러면 "이름을 읽지 못함"으로 멈춘다 — 안전한 쪽).
#### E.15.14 F3-51 구현 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

- **읽는 것 (3번, Q-F50-1)**: 저장 주입 파일(`extension/src/webview/save-entry.ts`)은 주소 가드를 지난 상품 화면에서 `h1.product-title`이 나타나기를 5초까지(200ms 간격) 기다려 `save-page {href, productName|null}`을 한 번 보낸다 — 담기 확인(F3-50)과 같은 `readProductName`. 앱이 저장을 누를 때 `save-reread`를 보내면 지금 h1을 다시 읽어 `save-name`으로 답한다. **저장하는 이름은 로드 직후 이름**이고, 누른 때 이름이 다르면 `console.info` 기록만 남긴다(실기기 확인용). 누르는 코드(담기·탭·묶음·덮개·`.click(`·`dispatchEvent`)는 저장 파일에 없다(`build-inject.test.ts` 금지 목록).
- **입구 (55.2, 6번)**: `canSaveInApp(autoCart)` = `on` 또는 `consent_required` + 문구 버전 있음. 저장 안 한 품목은 "쿠팡에서 찾기" 아래 8에 "쿠팡 상품 저장", 저장한 품목은 "검색으로 찾기" 오른쪽 16에 "저장한 상품 바꾸기"(배율 1.5 이상 쌓기). 집에 있음 칸은 없음. 지난 주 장보기(읽기 전용)에도 입구가 있다 — 저장은 주와 상관없는 재료 값이라서(fe 판단, 명세에 지난 주 언급 없음).
- **저장 화면**: 경로 `/shopping/coupang-save`(전체 화면 모달, 담는 화면과 같은 옵션), 세션은 앱 메모리(`coupang-save-session.ts`). 쿠팡 확인(`hasCoupangSignIn`) → 로그인 판(`CoupangSignInStep purpose="save"`, xmark = 모달 닫기) → 웹뷰(누를 수 있음, 처음 주소는 저장한 상품 주소 또는 품목 검색) + 아래 판. 쿠팡 확인 중 판에는 취소 단추를 두지 않았다(돌아갈 ① 확인이 없고 머리 xmark가 닫는다 — 명세에 이 단계 판 모양이 따로 없음).
- **아래 판 상태 (55.4)**: 순수 함수 `panelStateOf` — 상품 화면이고 그 상품 번호의 `save-page`를 받았으면 이름으로 가른다(싣는 중이어도). 아니면 싣는 중 = 여는 중, 상품 화면이 아님, 다 실렸는데 8초(`SAVE_PAGE_WAIT_MS`, 주입 코드의 5초 기다림 + 여유) 안에 메시지가 없으면 이름을 읽지 못함, 그 전은 읽는 중. 같은 상품인지는 상품 번호만(크기 탭이 달라도 같음).
- **1개의 양 (55.5)**: 검사는 확장의 `checkUnitAmount`·`UNIT_AMOUNT_ERRORS`를 그대로 가져다 쓴다(`extension/src/content/unit-amount.ts`). 분량 없는 살 것·단위 없는 재료는 `unitAmount: null`. 웹뷰 주소가 바뀌면 입력을 버린다(쿼리만 바뀌어도 — 안전한 쪽). 고치기(같은 상품)는 **저장한 주소 그대로** 1개의 양만 바꾸고, 이름은 저장한 이름(없던 옛 상품이면 지금 읽은 로드 직후 이름)을 보낸다.
- **요청 (B3-55, api-v3 12장)**: `PUT /api/ingredients/{id}/coupang-product` `{url: save-page href, unitAmount, productName}` — 주소 맞춤(`itemId`·`vendorItemId`만)은 서버가 한다(`data/coupang-products.ts`). 거절 → 55.5 표 문구(`invalid_input`·`invalid_product_url` 주소, `invalid_product_name` 이름, `invalid_unit_amount`·`unknown_ingredient` "저장하지 못했습니다", 닿지 못함 인터넷). 서버에 저장 권한 검사가 없어 403 줄은 오지 않아 만들지 않았다. 지우기 `DELETE` 같은 주소, iOS 경고창 뒤.
- **완료 알림**: 모달을 닫을 때 세션의 `onDone`이 장보기 화면 상태에 `{품목, 글}`을 넣고 다시 읽는다. 품목 칸 맨 위 done 알림 줄(아래 8), 화면을 떠나면 지움. 스크롤은 `useRevealNoticeOn`(알림 줄을 막대 바로 아래로) — 전체 화면 모달이 닫힐 때 장보기에 `transitionEnd`가 오는지는 **미확인**(앱 안에서 봄).
- **3-1번**: 이동 판정(`decideNavigation`)은 웹뷰 종류를 받지 않는다 — 저장 웹뷰를 위한 예외 허락 목록이 코드에 없다. 장바구니·주문(`cart.coupang.com`·`checkout.coupang.com`)은 허락, `ispmobile://`·쿠팡 밖 https는 취소 — `navigation-decision.test.ts` 사례 그대로.
- **새 토큰 (designer 검토 몫)**: `size.amountField` 120(55.5 숫자 칸 폭), `ratio.savePanelMax` 0.5(55.3 판 최대 높이). 명세 값 그대로이고 토큰 이름만 새로 붙였다.
- 확인: ㉮ jest `coupang-save-model.test.ts`(입구 대상 다섯, 판 상태, 저장한 상품 줄)·`coupang-save.test.tsx`(입구 보임·안 보임 셋, 검색 → 상품 → 500 저장 요청 모양·`save-reread`·완료 알림·다시 읽기, 1개의 양 오류, 이름 다름 기록, 서버 거절 넷, 입력 중 이동·취소, 상품 화면 아님, 이름 null·기다림 끝, 분량 없음·단위 없음, 고치기·바꾸기·지우기, 뒤로, 로그인 판, 인터넷 없음·열리지 않음, 입력 중 웹뷰 끝남)·`page-message.test.ts`(save-page 이름·null, save-name, 담기 웹뷰는 버림)·`inject-guard.test.ts`(상품 화면에서 document는 h1 찾기만). ㉯ `webview-inject.mobile.ts` 저장 셋(이름, 사람이 1kg 탭을 누른 뒤 save-name은 1kg 이름·save-page는 200g 그대로, 이름 없음). ㉰ 시험 앱 2(`prepare.mjs … save`): 7001 → `save-page` 200g 이름, 사람이 1kg 탭 누름 + `save-reread` → `save-name` "…실속 등심…1kg", 7006 `noName=1` → 5초 뒤 `productName: null`, 검색·장바구니·주문·로그인 화면 메시지 0.
- **못 한 것**: 개발 서버에 저장 요청 한 번(8번 — 웹뷰 없이 같은 요청)은 이 worktree에서 개발 서버를 띄워 계정 쿠키로 부르는 일이라 하지 않았다(가짜 서버 jest로 요청 모양만 확인). 캡처·Maestro(공통 사실 10).
- **앱 안에서만 볼 것 (F3-54 3번에 더함)**: 실제 쿠팡 검색 → 상품 이동에서 `canGoBack`·싣는 중 알림이 판을 깜빡이게 하지 않는지, 실제 상품 화면에서 `save-page`가 8초 안에 오는지(늦으면 "이름을 읽지 못함"), 소수 키패드 + 완료 막대 + 판이 키보드 위로 올라오는지(KeyboardAvoidingView), 모달이 닫힌 뒤 장보기 스크롤·VoiceOver 알림, 실제 쿠팡에서 크기 탭을 누르면 주소가 바뀌는지(바뀌면 입력이 버려진다).

#### E.15.15 F3-44 15번·13번 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

- **15번 (10-4 묶음 옵션 오판, 팀 기본값 18)**: `bundle-option.ts`가 옵션 이름의 `×`(또는 x·X·*) 앞 글자를 `prefix`로 함께 돌려주고, 찾기·골라짐·누르기·기다리기가 선택 인자 `keep`(줄 거르기)을 받는다. 거르는 규칙은 `mobile-cart-step.ts` 한 곳: 앞 글자가 탭 이름 규칙(`parseSizeTabName`)으로 크기로 읽히고 그 덩어리 크기(`part.size ?? unitAmount`)와 **다르면** 후보에서 뺀다. 앞 글자가 없거나 크기로 읽히지 않으면 지금(F-3)과 같다(⑤). 뺀 줄이 골라진 채 열렸으면 아무 옵션도 누르지 않고 개수를 그대로 수량 칸에 넣고 `sizeNotChosen`(③, 6번과 같은 "크기를 고르지 못함"). PC 확장(`bundle-option.ts`를 쓰는 다른 곳)은 `keep`을 넘기지 않아 동작이 그대로다.
- Q-V3-48(옵션 표의 크기 줄을 크기 고르기에 쓸지) 답 전이라 ①~⑤까지만 했다 — 크기 줄을 `planSizes` 후보로 넘기지 않는다.
- **13번**: E.4 크기 탭 줄·"누르지 않는다" 줄·"하는 일"/"하지 않는 일"의 "모두 담기" 줄, E.11 중량 탭 줄과 15번 줄, `bundle-option.ts`·`mobile-cart-step.ts` 머리 주석(F-11, 371행)을 고쳤다. 탭을 누른 뒤 기다리는 값은 E.11 표(앞서 F3-44 구현 때)에 있다.
- 확인: ㉯ Playwright 두 폭(`e2e/mobile-cart/mobile-cart.mobile.ts`, 가짜 상품 7011 `15구 × 1개/30구 × 1개/60구 × 1개`, 7012 `15구 × 1개/15구 × 2개/30구 × 1개`, 7014 `15구 × 1개/30구 × 2개`, 7013 `1kg × 1개/1kg × 2개`, `?option=`으로 처음 골라진 줄) — ①② 수량 2·누르기 없음, ③ 30구가 골라진 채 → 누르기 없음 + `sizeNotChosen`, ④ "15구 × 2개" 수량 1, ⑤ "1kg × 2개". 모바일 e2e 전체 114 통과, extension vitest 348 통과. 웹뷰 주입 파일 다시 만듦(`build-inject.test.ts` 통과).
- **미확인 (F3-54 3번)**: 실제 1271064981 옵션 이름의 `×` 앞뒤 글자(받은 HTML 없음 — 10-4 보고 글자 그대로 옮김). 다른 구분 글자(`/`·`,`)를 쓰는 상품은 앞 크기로 읽지 않아 지금 동작이다.

#### E.15.16 F3-43 기록 (fe 2026-12-10, 브랜치 `v3/ra-webview`)

- 개수 칸·검사·0(이번에 뺌)·±·막기는 F3-48 때 만든 것(`cart-count-check.ts`·`use-cart-confirm.ts`·`cart-count-row.tsx`)을 그대로 쓴다. 이번에는 빠진 인수 조건을 앱 jest로 더했다(`cart-run.test.tsx` "F3-43 C-21" 묶음). 바꾼 개수는 확인 상자의 화면 상태에만 있고 담는 동안 진행 기록(메모리)·주입 명령에만 간다.
- 번호 ↔ 테스트: 1번 −로 1 → 주입 `cart-run` 개수 1·결과 "목살 · 1개"·서버 요청은 이름 기억 하나뿐(jest), 보이는 수량 칸에 넣고 다시 읽기는 F3-48 2번 Playwright · 2번 취소 뒤 다시 열면 2, 1로 담고 다음 날 다시 열면 2, 기기 파일 어디에도 개수 없음(jest), 웹뷰 저장소 금지는 `pure-module.test.ts` · 3번 0 → "이번에 뺌 · 원래 2모"·결과 "이번에 뺌 1."·같은 날 다시 열면 두부만 계산값 2(jest) · 4번 99·100·−1·1.5·빈칸(칸을 떠난 뒤)·글자, 0에서 −·99에서 + 막힘, 잘못된 값이면 시작 안 함(jest, 모두 0은 F3-48 묶음) · 5번 Playwright 두 폭 "두부 6 → 3모 × 2"(F3-48 때) · 6번 분량 없는 살 것 "사는 양 1개" → 3이면 "사는 양 3개 · 원래 1개"·주입 개수 3(jest) · 8번 재고 확인·저장 안 한 품목 줄 없음(jest) · 9번 확인에서 바꿔도 장보기 "2개 담으면 됩니다" 그대로(jest). 7번은 Safari 확장 몫이라 앱에 해당 없음.
- **못 한 것**: 10번(Duo 접은·편 화면에서 숫자 키보드가 줄·담기 시작을 가리지 않는지, AX5 겹침)과 11번 캡처(바꾼 줄·0인 줄·오류·키보드·밝은/어두운·AX5)는 시뮬레이터 캡처 몫으로 남김(F3-54 3번).

#### E.15.17 F3-54 15/15 빌드 전 점검 (fe 2026-12-10, 브랜치 `v3/ra-webview`에서 쓰고 main ce4e8b3에서 다시 돌림)

**1번 점검표** — 대상: **main ce4e8b3**(로컬 main, push 전. cfd48ab = v3/ra-server·v3/ra-webview 합침 → 9065144 designer → ce4e8b3 웹뷰 뒤 바탕). ⓑⓒⓓⓖ는 메인 작업 트리(`/Users/jhs851/Codes/Common/jipbap`, HEAD ce4e8b3)에서, ⓔ는 표준 검사 `--ref ce4e8b3`(깨끗한 체크아웃)로 돌렸다. 처음 쓴 표는 브랜치 dbf3e97 기준이었고 결과는 ⓐ·ⓗ 말고 같았다.

| | 항목 | 결과 | 근거 |
|---|---|---|---|
| ⓐ | main 기준, Safari 확장 타깃 없음 | 통과 | main ce4e8b3. `expo prebuild` 뒤 `app.xcodeproj`에 `JipbapSafari` 0건(타깃은 앱·`ExpoWidgetsTarget`). `app.json` 플러그인에 `@bacons/apple-targets` 없음 |
| ⓑ | react-native-webview 판 = Expo SDK 58 권장(14.0.1) | 통과 | `npx expo install --check`(main, 2026-12-11): 웹뷰·`expo-keep-awake` 줄 없음. 다른 11개 "판 올림 권장"(`expo` ~58.1.2, `react-native` 0.88.2, `typescript` ~6.0.3 등, 브랜치 때와 같은 목록)은 Q-W5 A로 실패로 보지 않음 |
| ⓒ | `expo prebuild` + `pod install`(HTTP/1.1), `Podfile.lock` | 통과 | main 트리에서 `expo prebuild --platform ios --no-install` → `pod install`(CocoaPods 1.17.0, `RUBYOPT`로 CDN만 HTTP/1.1, E.14.7) "Pod installation complete! 134 dependencies, 142 total pods". `Podfile.lock`: `react-native-webview (14.0.1)`, `WebDataStore (1.0.0)`(`../modules/web-data-store/ios`), `ExpoKeepAwake (58.0.4)`. 경고 `Unable to determine whether to build ... as a module` 8줄(DoubleConversion·RCT-Folly·React-jsinspector·SocketRocket·boost·fast_float·fmt·glog — RN 기본 pod, F3-53 때 기록과 대조는 못 함). `xcodebuild`는 하지 않음(396행). 생긴 `mobile/ios/`는 gitignore |
| ⓓ | `expo export --platform ios` | 통과 | main ce4e8b3 트리, hbc 묶음 하나(5.6MB) |
| ⓔ | 앱 jest·tsc·lint, 확장 vitest·Playwright 두 폭, `no-page-reading`·`no-page-clicks` | 통과(lint는 825c4e4부터, 루트 vitest 흔들림 아래) | 표준 검사 `--ref ce4e8b3` 11항목 통과(루트 vitest 3091, mobile jest 1305, extension vitest 348 — `no-page-*` 포함). 같은 커밋 첫 회는 루트 vitest `scripts/test-lock.test.ts` "기다리는 실행 둘은 온 순서대로" 한 개가 시각 비교로 실패했다(같은 때 pod install·export·시험 앱을 함께 돌려 부하가 컸음). 그 파일만 세 번 다시 돌려 모두 통과, 부하 없이 전체를 다시 돌려 통과. Playwright 모바일 두 폭 114개 통과(`extension`에서 `npx playwright test -c playwright.mobile.config.ts e2e/mobile-cart/`). **lint 고침(BUG-RA-1, QA3-05)**: 처음 적은 "mobile biome 통과"는 `npx biome check src`(src만)였다 — 표준 검사에는 mobile lint가 없고, `mobile`의 `pnpm lint`(= `biome check`, mobile 전체)는 12/7부터 `.maestro/f3-26-ai-off.js`·`scripts/captures/f3-approve.js`·`assets/widget-recipe-icons/*.svg` 6개로 실패하고 있었다. 825c4e4에서 JS 두 파일을 고치고(Maestro 2.13은 GraalJS라 템플릿 문자열·화살표 함수 됨, `node --check` 통과) SVG 폴더를 `mobile/biome.json` 대상에서 뺐다 → 825c4e4에서 `pnpm lint` 통과(752개). 같은 커밋 표준 검사는 10/11 통과, 루트 vitest `scripts/test-lock.test.ts` "기다리다 Ctrl+C로 끝나면 번호표가 남지 않는다" 1개 실패(번호표 1개 남음) — 그 파일만 다섯 번 다시 돌려 모두 통과. ce4e8b3 첫 회와 같은 파일의 다른 시험이라 그 파일이 흔들리는 것으로 본다(be 몫, 825c4e4는 scripts/를 건드리지 않음) |
| ⓕ | 주입 파일이 이 커밋의 순수 모듈에서 만들어짐 | 통과 | `build-inject.test.ts`(다시 만든 글자와 같음) |
| ⓖ | Swift 시험 앱 ㉰를 이 커밋 주입 파일로 다시 돌림 | 통과 | 시험 앱 2(`tools/webview-probe`)에 `prepare.mjs`로 main 트리의 `cart-inject.ts`·`save-inject.ts`를 넣음. 담기: 7001 `added`(묶음 2개), 7011 "15구 × 1개" 그대로 수량 2 `added`(옵션 누름 0). 로그인·장바구니·결제·검색 화면에서 메시지 0·`__touches` 없음. 저장: 7001 `save-page` 이름 옴, 로그인·장바구니 0 |
| ⓗ | 운영 서버에 B3-54·B3-55가 나가 있음 | **통과(간접: 배포 커밋 ba0f77c 코드)** — 응답 직접 확인은 15/15 앱 첫 실행에서(3번 목록) | be 2026-12-11: `b8c6aa0..ba0f77c` push, 파이프라인 48585603456 전 단계 성공(백업 뒤 운영 DB에 0044 새로 적용, 지금까지 45개, Vercel 배포 ba0f77c success, 배포 점검 통과). 운영 https://jipbap.vercel.app 에서 읽기만: B3-55 `POST /api/ingredients/{id}/coupang-product/name` 세션 없이 401(없는 주소는 404) → 주소 있음. `/privacy`에 시행일 2026-12-10 보임. B3-54 `autoCart`는 세션 없는 장보기가 401이라 응답으로 보지 못함 — 운영 계정 로그인은 운영 데이터(세션)를 바꾸므로 하지 않았고, 배포 커밋 ba0f77c의 `app/api/weeks/[weekStart]/shopping-list/route.ts`에 `autoCart`가 있는 것으로 통과(리더십 결정). 응답에 없어도 앱은 웹뷰 입구를 숨김(6번 jest, 안전한 쪽) |
| ⓘ | 앱 버전·빌드 번호, 운영 프로필이 14/15와 다른 점 | 적음 | `app.json` `version` 1.0.0 그대로, 빌드 번호는 `appVersionSource: remote` + 운영 프로필 `autoIncrement`(EAS가 올림). 14/15는 **개발용** 프로필(6dcc7e2), 15/15는 **운영** 프로필 — API 주소 `https://jipbap.vercel.app`, 개발 클라이언트 없음. 6dcc7e2 대비 네이티브 차이: `@bacons/apple-targets` 빠짐(Safari 타깃 없음), `react-native-webview` 14.0.1·`expo-keep-awake` 58.0.4(직접 의존성, 판 그대로)·로컬 모듈 `web-data-store` 더함 |

→ ⓗ가 끝나기 전(배포 전)이고 QA3-05가 남아 있어 **빌드 허락을 구하지 않는다.** 배포 뒤 ⓗ를 다시 본다.

**3번 앱 안에서 처음 보는 것 목록** (E.15.6 두 표 + E.15.8~E.15.16의 "앱 안에서만" 줄, 399·400행 반영)

- 앱 밖에서 확인 (15/15 전): 판이 Expo 권장과 같음(ⓑ 통과) · 두 네이티브 모듈이 `Podfile.lock`에 들어감(ⓒ 통과) · JS 묶기(ⓓ 통과) · 14.0.1 타입 결함 우회가 tsc 통과(ⓔ) · 이동 판정 표 jest + 시험 앱과 같은 표(F3-46 8번) · `originWhitelist={["*"]}`일 때 `coupang://`이 우리 판정에 옴(jest) · 페이지 공간 주입이 CSP 페이지에서도 담김(시험 앱 ㉰) · 로그인·장바구니·결제 화면에서 집밥 코드가 주소 가드에서 끝나 아무것도 읽거나 보내지 않음(399행 Q-W3 B — ⓖ 시험 앱·Playwright·jest; E.15.6의 "로그인 화면에 집밥 코드가 없음"은 이 줄로 바뀜) · 지우기 호출이 쿠키를 0으로(시험 앱) · 메시지 검사(jest).

| 무엇 | 누가 | 안 되면 |
|---|---|---|
| 웹뷰가 열리는가(14.0.1이 Xcode 27.1에서 컴파일·링크됐나) | 심바 | 빌드가 실패하면 15/15 TestFlight 없음. 빌드는 됐는데 웹뷰가 안 그려지면 4번 길(그 회 멈춤 → "쿠팡 화면을 열지 못했습니다" → 쿠팡 링크) |
| 로컬 저장소 모듈이 컴파일됐고 로그아웃 때 쿠키가 실제로 지워지는가 | 팀 1월 빌드(심바 몫은 "로그아웃 뒤 다시 로그인했더니 쿠팡 로그인 판부터"만) | X의 쿠팡 로그인이 Y에게 남음 |
| 페이지 공간 주입이 실제 쿠팡에서 담기까지 되는가 | 심바 | 그 회 멈춤 → 쿠팡 링크 |
| 모든 메인 프레임 주입이 실제 쿠팡 로그인 화면에서 로그인을 방해하지 않는가(399행 Q-W3 B), 쿠팡 로그인 수단 중 **패스키**가 웹뷰에서 되는지(F3-47 6번 — 막히면 그 사실을 적고 로그인 판 안내가 필요한지 designer에게, 이메일 로그인이 끝까지 되는지와 iOS 암호 제안도 함께) | 심바(SB3-03 10번 ①) | 로그인 못 함 → 담기·저장 못 함 → 쿠팡 링크. 패스키만 막히면 이메일·휴대폰번호로 로그인 |
| 검색 → 상품이 주소만 바꾸는 이동(pushState)일 때 저장 읽기 코드가 준비되는가(F3-46 3번) | 심바(⓪) | "이름을 읽지 못함" → 새로 고치기 |
| `onShouldStartLoadWithRequest`가 메인 프레임·iframe·링크에서 실제로 불리고 담기 시간이 늘지 않는가 | 심바(담기 결과로) | 담기 확인이 늦어질 수 있음 |
| 쿠팡 앱이 깔린 폰에서 applink·다른 유니버설 링크가 쿠팡 앱을 여는가(F3-46 6번) | 심바 | 열면 "앱을 떠나 멈춤" |
| 웹뷰 쿠키가 앱을 껐다 켜도 남는가(F3-47 2번), 로그인 뒤 `CT_AT`이 알림 때 이미 저장소에 있는가 | 심바 | 매번 쿠팡 로그인 판 |
| 로컬 모듈의 쿠키 확인이 react-native-webview와 같은 저장소(`WKWebsiteDataStore.default()`)를 보는가(400행) | 심바(SB3-03 10번 ①에서 함께) | 로그인했는데도 매번 로그인 판 → 담기·저장 막힘 → 쿠팡 링크(4·5번) |
| 어두운 화면에서 웹뷰 뒤 바탕: 담기·저장·쿠팡 로그인 판의 웹뷰 자리와 웹뷰 바탕은 화면 모드와 상관없이 `color.light.surface`(흰색, design-v3 54.4·54.12, 투명 바탕 #3994). 쿠팡 화면이 다 그려지기 전·사이에 어두운 머리·판 사이로 흰 바탕이 어떻게 보이는지, 쿠팡 글자가 안 보이는 곳이 없는지. 쿠팡 확인 중 자리·저장 확인 중 자리·오류 화면은 `canvas` 그대로 | 심바(어두운 화면에서 담기 한 번), 팀 1월 빌드 캡처 | designer에게 캡처와 함께 — 바탕 명세 다시 |
| 운영 장보기 응답에 `autoCart`가 오는가(ⓗ 간접 통과의 직접 확인, B3-54) — 자동 담기 켜짐·동의한 계정에서 장보기에 "모두 담기"가 보이면 온 것 | 심바(첫 실행) | 안 보이면 웹뷰 입구가 숨은 채(안전한 쪽) → be가 운영 응답을 확인 |
| 쿠팡 `alert`/`confirm` 영어 경고창이 담기를 멈추는가 | 실제 쓰다 생기면(F3-48 13-1번) | 한 품목 시간 제한 → "확인 필요" |
| 담는 동안 화면이 꺼지지 않는가(keep-awake) | 심바(37초 넘게 담는 회) | 자동 잠금 → 54.9 멈춤 |
| 실제 상품 주소의 접근 거부 화면이 `noCartParts` 모양인지, 장바구니 열기 주소, 배경 갔다 올 때 웹뷰가 살아 있는지 (E.15.12) — **장바구니 열기 주소: 안 됨(15/15 실기기)**, 쿠팡 앱이 깔린 폰에서도 Safari가 열림. 고치지 않음(앱 스킴 근거 없음, E.15.18 (다)) | 심바(담기 결과로) | 멈춤 → 쿠팡 링크 |
| 저장한 주소로 다시 열 때 크기 탭이 골라지는지, 크기 탭을 누른 뒤 h1이 바뀌는 모양, h1이 수량 칸보다 늦게 그려지는지 (E.15.13) | 심바(담기 결과로) | "이름을 읽지 못함"·"다른 상품"으로 멈춤(안전한 쪽) |
| 저장 화면: 검색 → 상품 이동에서 판이 깜빡이지 않는지, `save-page`가 8초 안에 오는지, 소수 키패드·완료 막대·판이 키보드 위로 오는지, 모달이 닫힌 뒤 장보기 스크롤·알림, 크기 탭을 누르면 주소가 바뀌는지 (E.15.14) | 심바(저장 한 번) | "이름을 읽지 못함" → 새로 고치기 / 입력이 버려짐 |
| 실제 1271064981 옵션 이름의 `×` 앞뒤 글자 (E.15.15) | 심바(계란 담기 결과로) | 앞 크기를 못 읽으면 지금(F-3) 동작 |
| 개수 칸 키보드가 줄·담기 시작을 가리지 않는지(Duo 접은·편), AX5 겹침, F3-43 11번 캡처 (E.15.16) | 팀 1월 빌드 캡처 | 직접 스크롤 |
| 화면 캡처·Maestro·상태 막대 | 팀 1월 빌드 | — |

**4번 돌아가는 길 ① 빌드 안** — 새로 한 것:
- `coupang-web-view.tsx`는 이제 오류 경계(`web-view-error-boundary.tsx`)로 본체(`coupang-native-web-view.tsx`)를 감싼다. 그리다 던지면 `onFailure({kind: "render-error"})` → 담기는 `webview_failed`, 저장은 55.6 "쿠팡 화면을 열지 못했습니다".
- react-native-webview는 그릴 때 처음 불러온다(`load-native-web-view.ts`, `require`). 이 라이브러리는 불러오는 순간 `TurboModuleRegistry.getEnforcing("RNCWebViewModule")`로 네이티브 모듈을 찾고 없으면 던진다(14.0.1 `src/NativeRNCWebViewModule.ts`) — 파일 맨 위 import면 경계 밖(화면 파일을 싣는 자리)에서 던진다.
- 저장 화면: 웹뷰를 연 뒤 20초(`CART_NAVIGATION_TIMEOUT_MS`, 담기의 "상품 화면이 열리지 않음"과 같은 값) 안에 이동 알림이 한 번도 없으면 `no-response` → 55.6 오류 화면. 담기는 원래 있던 품목 시간 제한이 같은 일을 한다.
- jest `webview-fallback.test.tsx`: 담기(첫 품목) 그리다 던짐·주소 못 엶(-1004)·프로세스 끝남 → 담기 전 실패 화면, 그날 담은 기록 없음, 닫으면 장보기 쿠팡 링크 그대로, 같은 날 다시 "모두 담기(2)" → 웹뷰가 다시 열림(저절로 다시 하지 않음). 저장: 그리다 던짐·20초 무응답 → 오류 화면 → 닫으면 장보기. 둘째 품목부터의 실패와 담기 주입 무응답은 `use-cart-run.test.tsx` "F3-48 7번" 묶음.
- 하지 않은 것: 담기·저장의 **쿠팡 로그인 판** 웹뷰가 아무 알림 없이 멈춰 있는 경우의 시간 제한은 없다(xmark로 닫을 수 있다). 그리다 던짐·주소 못 엶·프로세스 끝남은 로그인 판도 같은 `onFailure`로 담기 전 실패가 된다.

**5번 돌아가는 길 ② 서버**: 개발 환경에서 심바 줄을 켬 → 끔 → 켬 하는 확인은 하지 않았다(개발 서버·심바 계정이 필요 — QA3-05 2번에서 qa가 한다). 앱 쪽 근거: 꺼짐이면 "모두 담기"·저장 입구가 없다(`all-cart-entry.ts`·`canSaveInApp`, 6번 jest), 앱이 다시 앞으로 오거나(AppState active, `api/query-client.ts`) 당겨서 새로 고치면 장보기를 다시 읽는다. README "5-9"에 이 길과 대가를 적었다.

**6번**: jest `webview-fallback.test.tsx` — 장보기 응답에 `autoCart` 없음·모르는 값·장보기 읽기 실패 → "모두 담기"·"쿠팡 상품 저장"·"저장한 상품 바꾸기" 없음, 쿠팡 링크 그대로.

**7번**: jest `webview-off-users.test.tsx` — 꺼진 사람과 자동 담기 상태가 없는 계정(심사용 계정과 같은 응답)이 식단·장보기·레시피·설정·계정 화면을 지나도 react-native-webview 대역 공장이 한 번도 돌지 않고(라이브러리를 불러오지 않음) 부품도 0번. 대조로 켜진 사람은 담기를 시작할 때 처음 1번 불러온다. 심사용 계정이 서버에서 어떤 값으로 오는지는 이 브랜치에서 확인하지 않았다(**미확인** — 꺼짐이든 없음이든 같은 결과).

#### E.15.18 15/15 실기기 결과(SB3-03 10번)와 고침 — 저장 덮개(레일 여백), 장바구니 열기 (fe 2026-12-11, main)

**SB3-03 10번 결과 (심바, 15/15 = 빌드 8, iPhone Duo)** — 됨 / 안 됨 / 미확인

| 번호 | 무엇 | 결과 |
|---|---|---|
| 1 | 입구: 장보기에 "모두 담기 (n)"이 보임 → B3-54 `autoCart` 응답 직접 확인(ⓗ의 남은 것) | **됨** |
| 2 | 웹뷰 상품 저장(⓪) | **안 됨** — 저장 화면(검색 결과)에 "쿠팡앱으로 보기" 덮개가 떴고, X가 기기 오른쪽 위 레일 밑에 있어 누를 수 없었다. 상품을 고르지 못함 |
| 3 | 모두 담기 | **됨** (위험 안내 동의함) |
| 4 | 결과 대조 | **됨** (쿠팡 장바구니와 같음) |
| 5 | 쿠키 유지와 로그아웃 | **됨** |
| — | 결과 화면 "쿠팡 앱에서 장바구니 열기" | **안 됨** — 쿠팡 앱이 깔린 폰에서도 Safari가 열림 (아래 (다)) |

- 캡처 크기 1398 × 2034 픽셀 = Duo **바깥(접은) 화면**(이 문서 F.7 표). decisions 403행의 "펼친 화면 오른쪽 위"와 다르다 — 캡처로는 접은 화면이다. 레일은 접은·편 화면 모두 안전 영역 오른쪽 84다(design-v2 1.16).
- 고친 것은 모두 **다음 iOS 빌드(1월)에 실린다.** 이 앱에는 expo-updates가 없어 JS 고침도 빌드 없이 나가지 않는다.

**(가) 원인과 방향 — 저장 주입은 그대로 읽기만, 덮개는 사람이 닫는다**
- 원인 (코드): ① 저장 주입(`save-entry.ts`)에는 덮개를 닫는 코드가 없다(담기의 `mobile-cart-step.ts`만 `close-app-banner.ts`를 부름, 383행 ⑦). ② 주소 가드가 상품 화면만 지나게 해서 덮개가 뜬 검색 화면에서는 저장 주입이 돌지 않는다. ③ 웹뷰가 안전 영역 오른쪽(레일)까지 그려져 X가 레일 밑에 있었다.
- 방향 (리더십 정정 2026-12-11): **저장 주입에는 누르는 코드를 넣지 않는다**(팀 기본값 20 — 저장 화면은 위험 안내 동의 전인 사람도 쓰므로 동의 없이 누르기 코드가 돌 길을 두지 않는다). 처음에 저장 주입이 검색 화면에서도 덮개 X를 누르게 만들었다가(48f7a9d) 되돌렸다 — 가드·`save-entry.ts`·`no-page-clicks` 허용 목록·생성 파일 모두 그 앞과 같다. 덮개는 (나)의 여백으로 X가 레일 밖에 오게 해 **사람이 누른다.** 덮개를 CSS로 숨기는 것도 페이지를 바꾸는 일이라 하지 않았다(리더십 결정 없이 안 함).
- 담기 쪽 덮개 X 자동 닫기(383행 ⑦)는 그대로.
- 미확인: 검색 화면 덮개의 X가 웹뷰 안 어디에 그려지는지(캡처로는 덮개 오른쪽 위). 여백을 준 뒤 X가 레일 밖에서 눌리는지는 1월 빌드 실기기(SB3-03 12번 ①)에서 본다.

**(나) 웹뷰 자리에 좌우 안전 영역 여백**
- 레일은 iOS 안전 영역으로 잡힌다: design-v2 1.16 실측(접은·편 화면 모두 위 0 · 오른쪽 84 · 아래 34 · 왼쪽 0), 앱의 다른 화면이 이미 그 값을 쓴다(`duo-rail.test.tsx`). 이번 캡처에서도 같은 모달의 아래 판 "이 상품으로 저장" 단추가 1098px = 366pt(466 − 84 − 16)에서 끝난다 — 아래 판(`cart-run-bottom-panel.tsx`)이 `insets.right`를 쓰고 있어 그 모달 안에서도 오른쪽 84가 온다는 근거다. Duo 시뮬레이터는 이 맥에 없다(F.7).
- 고침(이것이 저장 덮개의 고침이다): 저장 웹뷰 자리(`coupang-save-web-area.tsx`), 담는 동안 웹뷰 자리(`cart-running-step.tsx`), 쿠팡 로그인 판(`coupang-sign-in-step.tsx`, 안내 띠 포함)이 `paddingLeft: insets.left`, `paddingRight: insets.right`. 비운 자리 바탕은 그 그릇의 `color.light.surface` 그대로(새 값 없음). jest `webview-rail.test.tsx`.
- 그대로 둔 것: 모달 머리(`cart-run-header.tsx`)의 xmark와 저장 오류 화면·확인 중 자리는 손대지 않았다(지시 범위 밖). 캡처에서 머리 xmark는 레일 오른쪽 끝에 붙어 보이나 눌렸는지는 미확인.
- design-v3 54·55장에 "웹뷰 자리는 좌우 안전 영역 안쪽" 한 줄이 필요하다(designer 몫).

**(다) "쿠팡 앱에서 장바구니 열기" — 안 됨, 고치지 않음 (근거 없음)**
- `https://cart.coupang.com/cartView.pang`은 쿠팡 앱의 유니버설 링크가 아니다(15/15 실기기).
- 실제 기록에서 찾은 쿠팡 앱 스킴:
  - `coupang://cart` — **실제 기록 아님.** `navigation-cases.ts` "새 창 요청 → coupang://"과 시험 앱 `tools/webview-probe/tools/prepare.mjs`의 가짜 페이지 값이다.
  - `coupang://cart_from_mweb?…&mWebIsLogin=true&mWebEntrance=sdp` — 실제(시험 앱 1, `run-real/multi-result.json` 3상품, docs/v3-research-webview.md 5번). **담기 직후 쿠팡이 여는 주소**이고 상품 번호가 붙는다. 장바구니 화면만 여는지 담기를 한 번 더 하는지 모른다.
  - `coupang://addCart?itemId=…&productId=…` — 실제(`~/jipbap-coupang-html/` g-open·g-tab·egg-open). 담기 동작.
  - `coupang://webview?url=…`, `coupang://popupWebView?…` — 실제(같은 HTML). 쿠팡 앱 안 웹뷰로 주소를 여는 것으로 보이나, 장바구니 주소를 넣으면 쿠팡 앱 장바구니가 열리는지는 미확인.
- 장바구니만 여는 스킴의 실제 근거가 없어 **버튼은 그대로 두었다**(주석만 "안 됨"으로 고침). 후보는 `coupang://webview?url=https%3A%2F%2Fcart.coupang.com%2FcartView.pang` 하나뿐이고, 쓰려면 실기기에서 한 번 열어 보는 확인이 먼저다. 쓰게 되면 `Linking.openURL`을 먼저 시도하고 실패(앱 없음)하면 https로 여는 길이라 `LSApplicationQueriesSchemes`가 필요 없다.

**(라) 저장·담기 모달 아래 판 밑 여백이 큼 (15/15 캡처 둘: 아래 판 끝에서 화면 끝까지 약 85pt, 명세 55.3·54.4는 안전 영역 34 + 12 = 46)**
- 원인(코드로 판단, 실기기 미확인): 두 모달(`cart-run`·`coupang-save`)은 장보기 탭 Stack 안의 경로다. expo-router `NativeTabs`는 탭마다 내용을 `SafeAreaProvider`로 감싸고(`expo-router/build/native-tabs/NativeTabsView.ios.js` 129행), 그 provider는 탭 화면의 안전 영역(아래 = 탭 바 높이, `bottom-accessory-inset.ts` 주석과 같은 사실)을 잰다. 모달은 그 provider의 값을 물려받아 `insets.bottom`이 탭 바만큼 커졌다. `KeyboardAvoidingView`(키보드를 열었다 닫은 뒤 남는 padding)도 의심했으나 첫 캡처는 키보드를 연 적이 없는 검색 화면이라 원인으로 보지 않았다.
- 고침: 두 경로 파일(`mobile/src/app/(app)/shopping/cart-run.tsx`·`coupang-save.tsx`)이 `SafeAreaProvider`로 다시 감싸 모달 자신의 안전 영역을 잰다. 이 앱은 로컬 네이티브 빌드가 없고(F3-53 접음) Duo 시뮬레이터도 없어 **값은 1월 빌드 실기기에서 확인**(SB3-03 12번에 더할 것: 아래 판 밑 여백, 오른쪽 여백, 머리 xmark).
- 머리(`cart-run-header.tsx`)도 좌우 안전 영역 안쪽으로 했다 — 캡처에서 xmark가 레일 오른쪽 끝에 걸려 있었다. 제목은 가운데에서 레일 폭의 반만큼 왼쪽으로 옮겨 보인다(designer 확인).
- 대가 ((나)와 함께): 안전 영역은 화면 가장자리 전체에 걸려, 레일이 위쪽에만 있어도 웹뷰·머리·아래 판의 오른쪽이 화면 높이 전체로 84pt 좁아진다(designer 확인, design-v3 54·55장에 한 줄).
- 덮개 CSS 숨김(심바 2026-12-11 밤 대안)은 넣지 않았다: 레일은 안전 영역으로 잡힌다(design-v2 1.16 실측, 캡처의 아래 판 오른쪽 여백 = 84 + 16). 숨김은 쿠팡 페이지를 바꾸고 저장 주입을 검색 화면까지 넓히며 처리방침 한 줄이 필요하다. 1월 빌드에서 X가 여전히 가리면 그때 넣는다.

**(마) 묶음 섞어 담기 (심바 2026-12-11, 15/15 두부 5모가 1개 × 5로 담김)**
- `extension/src/mobile-cart/bundle-mix.ts` `planBundleMix`: `planSizes`(372행 셈)를 묶음 크기에 그대로 써서 합이 딱 n인 큰 것부터 조합. 1·4개, 5 → 4개 × 1 + 1개 × 1. **1단위 묶음이 정확히 하나 없으면 섞지 않고 지금 `planBundle`**(나누어떨어지는 가장 큰 묶음 하나, 못 고르면 멈춤 — 안전한 쪽). 한 묶음으로 끝나면 역시 `planBundle`.
- `mobile-cart-step.ts`: 덩어리 차례를 `progress.parts`에 적고, 섞으면 그 자리를 나눈다(크기 탭 덩어리 안에서도). 덩어리마다 묶음 다시 고르기·채우기·담기 직전 다시 읽기를 따로 한다. 화면을 새로 읽어 이어 가도(resume) 같은 차례 — 앱 zod(`page-message.ts`)에 `parts`를 더했다. `notTried`는 크기별 계획 개수에서 해 본 개수를 뺀 나머지. `only` 조건(같은 크기 묶음이 둘이면 그 크기 안 씀)과 F3-44 15번 크기 거르기(`keep`) 뒤의 옵션으로 센다.
- 결과 줄: 지금 표기 그대로 " + "로 잇는다 — "두부 · 4개 묶음 1개 + 1모". 크기 탭 없이 섞다 멈추면 "확인 필요"는 담을 개수 − 담은 개수 하나로(`cart-run-text.ts` `leftoverOf`). 새 표기 없음.
- 바뀐 기대값: Playwright 7003 8개는 이제 6개 묶음 + 2개 묶음, 190 g 5개는 4개 묶음 + 1개. PC 확장(`cart-step.ts`)은 `planBundle` 그대로(라-4로 지움).
- 확인: vitest `bundle-mix.test.ts`, Playwright `mobile-cart.mobile.ts` 새 둘(7015 1·4개 5모, 7016 2·4개 6모)과 바뀐 둘(두 폭). 실제 두부 상품의 묶음 radio 구조: 받은 HTML이 없어 **미확인**(옵션 이름 "1개"·"4개"를 지금 `findBundleOptions`가 읽는다고 가정).

**(바) 품절 건너뛰기 — 진행 중 (fe 인계, 테스트 미작성)**
- 지금 판정(코드): 품절 화면은 수량 칸·"장바구니 담기"가 없어 ① `waitVisibleQuantityInput` 시간 초과 → `quantity_not_found`, 그리고 `cart-bridge.ts`의 `noCartParts`(칸·단추 둘 다 없음)가 참이면 앱이 `blocked`(접근 거부 모양)로 보고 회 전체를 멈춘다(`cart-run-model.ts` `itemResultOf`, `stopReasonOf`).
- 넣은 것: `extension/src/mobile-cart/sold-out.ts` `isSoldOutPage` — 담기·구매 단추 글자("장바구니 담기"·"구매하기"·"바로구매")가 하나도 보이지 않고 "재입고 알림신청"(또는 "재입고 알림신청 완료")이 보이면 품절. 근거: 심바 실기기 관찰(2026-12-11) + 받은 상품 HTML의 쿠팡 글자표(`coupang.web.baa51a` "바로구매", `coupang.web.95296f` "재입고 알림신청", `coupang.web.687dc8` "재입고 알림신청 완료"). 단추의 태그·클래스는 **미확인**이라 `button, a, [role=button]` 중 글자가 같고 보이는 것. 누르지 않는다.
- `mobile-cart-step.ts` ①-2: 처음 화면에서 품절이면 이름을 맞춘 뒤 `{kind: "sold_out", openedName}`(아무것도 누르거나 채우지 않음). 앱: zod에 `sold_out`, `ItemResult` `sold_out`, `stopReasonOf` → null(회를 멈추지 않음), `cartedIdsOf`에 들지 않음(오늘 담은 기록 아님), 첫 줄 "n개 품절", 결과 줄 "{품목} · 품절이라 담지 않음", 표시 "–"·읽는 말 "건너뜀"(designer 확인 전).
- 테스트 (fe 2026-12-11, 이어받은 fe):
  - 가짜 품절 화면: `fixtures/mobile-product.js` `?soldOut=` — `1`(칸·담기·구매 없이 "재입고 알림신청" button, 심바가 본 모양에 가장 가까움)·`done`("재입고 알림신청 완료" a)·`qty`(칸은 남음)·`withCart`(담기·구매도 보임)·`hidden`(알림신청 단추가 숨음)·`text`(알림신청이 단추 아닌 글과 스크립트 글자표에만). 실제 품절 화면의 태그·칸 유무는 받은 HTML이 없어 **미확인**이라 모양을 여럿 둠.
  - Playwright 두 폭(466·951) `mobile-cart.mobile.ts` "품절 건너뛰기" 10개 × 2: `1`·`done`·`qty`·`1&banner=open`·크기 탭 상품 → `sold_out`, 탭·옵션·덮개 X·수량·담기·구매·"재입고 알림신청" 누르기 0번, 장바구니 0. 경계: 이름이 다르면 `other_product`, 이름을 못 읽으면 `other_product(null)`(둘 다 회를 멈춤), `withCart`는 지금처럼 담음, `hidden`·`text`는 품절이 아니고 지금처럼 `quantity_not_found`.
  - Playwright 두 폭 `webview-inject.mobile.ts`(앱에 커밋한 주입 파일 그대로): 품절 상품 → `sold_out`(noCartParts 참이어도) → 앱 코드 `itemResultOf`·`stopReasonOf`로 품절·멈추지 않음 → 같은 웹뷰에 다음 상품을 열어 담김. 경계 셋(접근 거부 8403·`hidden`·`text`)은 `sold_out`이 아니고 앱은 `blocked`로 회를 멈춤.
  - jest `cart-run-model.test.ts`(결과 줄 글은 `cart-run-text.ts`를 이 파일에서 봄 — 따로 된 시험 파일 없음): 품절 → 멈추지 않음, 결과 줄 "{품목} · 품절이라 담지 않음"·읽는 말 "건너뜀", 첫 줄 맨 끝 "{n}개 품절", 담은 기록·이름 기억에 안 듦. 경계: 품절 신호 없이 칸·단추 없음 → `blocked`.
  - jest `use-cart-run.test.tsx`: 가운데·첫·마지막 품목 품절 → 간격 뒤 다음 품목, 결과 멈춘 까닭 없음, 담은 기록에 품절 빠짐. 경계: 칸·단추 없음은 막힘으로 남은 품목 "실패에서 멈춤", 품절 뒤 멈추기를 눌렀으면 다음 품목을 열지 않음.
  - `no-page-clicks`: sold-out.ts는 **누르는 파일 목록에 넣지 않았다**(읽기만 함). 대신 sold-out.ts에 누르기 흉내·누르는 함수 부르기가 없는지, `mobile-cart-step.ts`에서 품절 판정과 `sold_out` 반환이 덮개 X·크기 탭·묶음·채우기·담기보다 앞인지 시험을 더했다.
  - 시간: 칸이 없는 품절 화면은 칸을 5초(`CART_FILL_TIMEOUT_MS`) 기다린 뒤 판정한다(한 품목 제한 30초 안). 칸이 남는 품절 화면은 바로 판정하지만, 그때 "재입고 알림신청"이 칸보다 늦게 그려지면 품절로 못 보고 지금처럼 멈춘다(안전한 쪽, 실기기 미확인).
- designer 확정(96eb96d, design-v3 54.8·54.9)에 맞춤: 품절 결과 줄에 덧붙임 줄 "다른 상품은 장보기의 검색으로 찾기에서 골라 담아 주세요."(`inkMuted`), 품절이 있으면 첫 줄 `✓` 없음(d3dc294부터), 품절만 있어도 진동 `haptic.warning`(`cart-result-step.tsx`). 사용자가 멈추기로 멈춘 회에 품절이 섞여 있으면 품절 쪽을 따라 `warning`이다(명세 "품절이 있음 → warning"을 그대로 읽음). jest `cart-run.test.tsx` "품절 건너뛰기"(첫 품목 품절 → 다음 품목 담음, 첫 줄·덧붙임 줄·진동·담은 기록·남은 품목 담기 없음).
- 남은 것: F3-46 3번·SB3-03 12번에 품절 확인 줄(po 몫).

**(사) 취소한 이동 기록 (BUG-RA-2, QA3-05, F3-46 4번)**
- 고침: `CoupangWebView`(`coupang-web-view.tsx`, 담기·저장·쿠팡 로그인 판이 모두 지나는 껍데기)가 본체에 `onCancelledNavigation`을 넘겨, 판정 표가 취소한 이동을 `console.info("[coupang-webview] 이동 취소", …)` 한 줄로 남긴다. 부르는 화면이 따로 넘긴 것도 그대로 불린다.
- 남기는 것 (`cancelled-navigation-log.ts`): `{web: cart|save, reason, scheme, host, opened}` — 판정 표가 보는 것만. **주소 원문·경로·질문·`#` 뒤·사용자 정보·포트는 남기지 않는다**(검색어·돌아갈 주소·토큰이 실릴 수 있음). 호스트는 http(s)만, 판정 표와 같은 `parseUrl`로 읽는다(사용자 정보로 속인 호스트도 같게). `coupang://`·다른 앱 스킴은 스킴만, applink는 호스트와 fallbackUrl을 대신 열었는지만. 허락한 이동은 남기지 않는다.
- 어디에 남나: 기기 밖으로 보내지 않는다. React Native는 운영 빌드에서도 `console.info`를 시스템 기록(os_log, subsystem `com.facebook.react.log`, category `javascript`, `%{public}s`)에 남긴다(`node_modules/react-native/React/Base/RCTLog.mm` 기본 문턱 = info − 1). 실기기를 맥에 이어 Console.app에서 `[coupang-webview]`로 찾는다 — 실기기에서 실제로 보이는지는 **미확인**(1월 빌드).
- 확인: jest `cancelled-navigation-log.test.ts`(이유 다섯 가지, 원문 조각이 남지 않음, 허락은 기록 없음), `coupang-web-view.test.tsx`(부르는 쪽이 넘기지 않아도 기록, 넘긴 것도 불림).

#### E.15.19 F3-62 옵션 표의 크기 줄로 크기 고르기 (fe 2026-12-13, main, decisions 424행 C-25)

371행 범위("옵션 첫째 단계의 탭")를 옵션 표의 **크기 줄**까지 넓힌다(424행). 근거 상품 1271064981은 크기가 탭이 아니라 옵션 표 한 줄 `15구 × 1개 / 30구 × 1개 / 60구 × 1개`에 있다(웹뷰 10-4).

- **크기 줄이 되는 때 (★ 팀 기본값 6)**: 옵션 표 줄(`.option-table-list__option`)이 **모두** "{크기} × 1{단위}" 꼴일 때만이다. {크기}는 탭 이름 규칙(`size-tab-name.ts`, ★2·★3 그대로)으로 읽히고, {단위}는 묶음 옵션 단위(수량 단위와 "개")다. 줄이 하나라도 다른 꼴이면(`30구 × 2개`, 앞 크기 없는 `2개`, 크기로 읽히지 않는 앞 글자, 품목과 다른 단위) 또는 같은 크기 줄이 둘이면 크기 줄로 쓰지 않고 지금 동작(F3-44 15번, 팀 기본값 18)이다. 읽는 곳: `extension/src/mobile-cart/size-row.ts` `readSizeRows`.
- **크기 탭과 크기 줄이 함께 있을 때: 탭만 쓴다.** 탭 줄이 있으면 크기 줄은 읽지 않고 지금 탭 규칙(F3-44)대로 고른 뒤, 그 탭 안 옵션 표에서는 F3-44 15번 거르기(그 덩어리 크기와 다른 줄을 묶음 후보에서 뺌)를 그대로 쓴다. 이유: ① 탭은 옵션의 첫째 단계이고 옵션 표 줄은 탭을 고를 때마다 다시 그려지는 둘째 단계라, 처음 화면의 줄은 지금 골라진 탭 안의 선택지일 뿐이다(371행 E.14.8 (나)). ② 탭 규칙은 실제 쿠팡(등심 g-open·g-tab)과 15/15 실기기에서 확인됐고 크기 줄은 받은 HTML이 한 상품뿐이다(391행 ②). 정하는 곳: `mobile-cart-step.ts` `chooseFromPage`. 시험: `e2e/mobile-cart/mobile-cart.mobile.ts` "F3-62 4번"(가짜 상품 7018 — 탭 15구·30구 안에 `15구 × 1개 / 60구 × 1개`, 계란 15구 × 4 → 줄로는 60구 × 1이지만 탭으로 30구 × 2를 담음).
- **셈**: 크기 탭과 같다 — `chooseSizes`(size-choice.ts) → `domain/size-plan.ts` `planSizes`, 큰 것부터. 저장한 1개의 양과 같은 크기 줄이 골라져 있지 않으면 "크기를 고르지 못함"(10.10 3, 탭과 같음). 결과의 `choice`에 고른 곳 `from: "tab" | "row"`를 싣는다(앱 `page-message.ts` 받기 모양도 같이 고침 — 묶음을 누른 뒤 이어 가기에 그대로 돌아온다).
- **누르기**: 크기 줄 하나는 그 크기의 1개 묶음이라, 새 누르는 함수를 만들지 않고 지금 묶음 옵션 누르기(`pressBundleOption`)가 **그 덩어리 크기의 줄만 남긴 조건(keep)**으로 그 줄을 고른다. 크기 줄로 고르는 품목은 크기 탭을 누르지 않고(`beginSizeTab` 없음), 줄을 누르기 전 멈추기 묻기는 묶음과 같은 `beginBundle`(→ 앱에 `cart-resume`)이다. 다른 크기 줄이 골라져 있어도 "크기를 고르지 못함"으로 빠지지 않고 그 덩어리의 줄을 누른다(F3-44 15번 ③은 크기 줄로 고르지 않을 때만). 담기 직전에는 탭 대신 **그 크기 줄이 골라졌는지**(`isSizeRowSelected`)를 다시 읽는다.
- **결과 이름**: 결과의 `sizeNames`는 줄의 곱하기 앞 글자(앞뒤 공백만 뺌, `30구 × 1개` → `30구`). 앱 결과 줄은 지금 크기 표기 그대로 `계란 · 30구 1개`·`계란 · 30구 1개 + 15구 1개`(design-v3 54.8). 읽는 곳: `cart-bridge.ts` `sizeNamesOf`(탭 줄이 있으면 탭 이름).
- **읽고 누르는 범위 (공통 사실 1에 더함)**: 옵션 표 줄의 **이름 칸과 골라짐** 읽기(`size-row.ts`), 그 줄 누르기(`pressBundleOption`). 가격·리뷰·재고·상품명은 여전히 읽지 않는다. `no-page-reading.test.ts`(읽는 파일 목록에 `size-row.ts`)·`no-page-clicks.test.ts`(size-row.ts는 누르지 않음, 가격 칸을 찾지 않음, 크기 줄 갈래는 탭을 누르지 않음, 담기 직전 크기 줄 다시 읽기 차례)를 고쳤다.
- **늦게 그려지는 옵션 표**: 크기 줄은 크기 탭과 같은 때(보이는 수량 칸이 그려진 직후 한 번) 읽는다. 그때 옵션 표가 아직 없으면 크기 줄이 없는 것으로 보아 지금 동작(저장한 크기 줄 × 담을 개수, F3-44 15번)으로 담는다 — 더 많이 담지는 않는 쪽이다. 기다리지 않은 이유: 옵션이 없는 상품마다 기다림(2.5초)이 한 번 더 붙는다.
- 시험 (2026-12-13): vitest `size-row.test.ts`(꼴 판정 14가지)·`size-choice.test.ts`(계산 예 자·차, 1개, 골라짐 다름), Playwright 두 폭 `mobile-cart.mobile.ts` F3-62 1(자·차)·2·3(7014)·4번과 F3-44 15번 ③·④·⑤, `webview-inject.mobile.ts` F3-62 1·6번(앱에 커밋한 주입 파일, `sizeNames`), jest `cart-run-model.test.ts` F3-62 6번. 실제 쿠팡 확인은 SB3-04 3번 ④.
- Swift 시험 앱 2 (`tools/webview-probe/`, WKWebView, 시뮬레이터 `webview-probe` iOS 26.3, 앱에 커밋한 주입 파일 글자 그대로, 네트워크 0): 7011 계란 15구 × 2 → `30구 × 1개` 1개(누름 1)·× 3 → `30구 × 1개` 1 + `15구 × 1개` 1(누름 2)·× 1 → `15구 × 1개` 1(누름 0), 7014(`30구 × 2개` 섞임) × 2 → 누르지 않고 15구 × 2, 7018(탭과 크기 줄) × 4 → 30구 탭 × 2(탭 누름 1, 줄 누름 0), 대조 7005(탭, 계산 예 자) → 30구 탭 1. 여섯 모두 `sizeNames`가 위 이름, 막힌 이동 0, 경고창 0.

### E.16 PC 확장 삭제 (F3-45, fe 2026-12-11, main)

라-4(decisions 390행 ②, 403·404행). 서버는 B3-53(7e714ea·5caf498), 명세는 D3-26(348f3a5, design-v3 35장 머리 "삭제됨").

#### E.16.1 지운 것
- **빌드 대상**: `extension/wxt.config.ts`, `entrypoints/`(서비스 워커·쿠팡 콘텐츠 스크립트·팝업), `package.json`의 `dev`·`build`·`build:dev`·`build:e2e`·`postinstall`(`wxt prepare`)·`e2e` 스크립트, 의존성 `wxt`·`@wxt-dev/module-react`·`@types/chrome`·`react`·`react-dom`·`@types/react`·`@types/react-dom` (`pnpm-lock.yaml` 갱신).
- **PC에만 쓰던 코드**: `src/background/`(API 호출·연결 코드·토큰·모두 담기 흐름·탭 상태), `src/content/`의 목록 화면·수량 칸 채우기(`fill-quantity.ts`)·한 품목(`cart-step.ts`) 등 PC 파일 전부(`add-to-cart.ts`·`bundle-option.ts` 빼고), `src/popup/`, `src/ui/`(연결 칸·연결 코드 입력·토큰 CSS), `src/messages.ts`, `src/coupang-pages.ts`, `src/env.d.ts`, 그 단위 테스트.
- **PC 확장 e2e**: `playwright.config.ts`, `e2e/*.e2e.ts`(F2-28·29·38·39·41, F3-10·24)와 그 도우미(`extension-test.ts`·`build-extension.ts`·`connect-extension.ts`·`app-session.ts`·`shopping-api.ts`·`locators.ts`), 가짜 페이지 `coupang-removes-unknown.html`·`remove-unknown.js`.
- **앱**: 설정의 "쿠팡 PC 확장" 묶음과 확장 연결 화면(`mobile/src/extension-pairing/`, 경로 `settings/extension-pairing`), 가짜 서버의 연결 코드 응답, 진동 표의 두 줄, Maestro `captures/f3-pairing-expiry.yaml`과 `f3-admin.yaml`의 35.2 부분.
- **타입**: `domain/api-responses.ts`의 `PairingCodeSuccess`·`PairingCodeResponse`·`ExtensionTokenResponse`.

#### E.16.2 남긴 것 (웹뷰 주입이 같이 씀)
- 앱이 직접 가져다 쓰는 `src/content/unit-amount.ts`(웹뷰 저장의 "1개에 든 양" 검사, `mobile/src/coupang-webview/use-coupang-save.ts`)와 그 테스트.
- 순수 모듈 `src/mobile-cart/`, 그것이 쓰는 `src/content/add-to-cart.ts`·`bundle-option.ts`, `src/cart-timing.ts`·`cart-targets.ts`, 웹뷰 주입 입구 `src/webview/`(`build-inject.ts`·`scripts/webview-inject.ts` 포함). 이 파일들은 **한 글자도 고치지 않았다** — 주입 생성 파일(`mobile/src/coupang-webview/generated/`)이 지우기 전과 같다(`build-inject.test.ts`).
- 테스트: 위 모듈의 vitest, `no-page-reading`·`no-page-clicks`(검사 폴더를 `src/`로, PC 파일 줄을 뺌), 가짜 페이지 e2e `e2e/mobile-cart/`(`pnpm --filter extension e2e:mobile`, 두 폭). 웹뷰 e2e가 PC 가짜 상품(9010·9027 묶음 옵션)을 쓰므로 `e2e/fixtures/`의 `coupang-page.html`·`coupang-product-page.html`·`fake-product.js`·`mark-pressed.js`는 남겼다.
- `cart-targets.test.ts`가 쓰던 장보기 만들기 두 함수는 `src/testing/shopping-fixtures.ts`로 옮겼다.
- `extension/tsconfig.json`은 WXT가 만들던 설정(`.wxt/tsconfig.json`)의 값을 경로 별칭만 빼고 그대로 적었고, `vitest.config.ts`는 WXT 가짜 브라우저 없이 돈다(남은 테스트는 브라우저 API를 쓰지 않는다).
- 폴더 이름 `extension/`과 패키지 이름은 그대로다 — 표준 검사(`scripts/clean-check`)·CI·문서가 이 이름을 가리킨다.

#### E.16.3 심바 PC Chrome에서 확장 지우기 (SB3-03 9번, 선택)
하지 않아도 된다. 운영에 B3-53이 나가면 확장은 "연결이 끝났습니다" 모양으로 멈춰 있을 뿐이다(design-v3 35장 머리 5번).
1. PC Chrome 주소창에 `chrome://extensions` 를 넣고 Enter.
2. **확장 프로그램** 화면의 **전체 확장 프로그램** 아래에서 이름이 **집밥 장보기**(설명 "쿠팡 화면에 이번 주 집밥 장보기 목록을 띄운다")인 카드를 찾는다.
3. 그 카드 왼쪽 아래 **삭제** 단추를 누른다(옆 단추는 **세부정보**).
4. 확인 창이 뜨면 그 창의 **삭제**를 누른다. 카드가 목록에서 사라지면 끝이다. 도구 막대의 집밥 아이콘도 없어진다.
5. (선택) 설치할 때 고른 폴더 `extension/.output/chrome-mv3` 는 지워도 된다. 저장소에는 없는 빌드 결과다.
- 미리 따라가 본 것(fe 2026-12-11): Playwright Chromium(한국어)에 같은 빌드를 띄워 1~3번 화면 글자(확장 프로그램, 전체 확장 프로그램, 집밥 장보기, 세부정보, 삭제)를 확인했다. **3번 뒤 확인 창은 Chrome이 페이지 밖 창으로 띄워 캡처하지 못했다** — 3번을 눌러도 카드가 바로 사라지지 않아 확인 창이 있다는 것까지만 확인했고, 창의 글자는 **미확인**이다.
