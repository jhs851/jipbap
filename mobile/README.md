# 집밥 iOS 앱 (mobile/)

Expo SDK 58 (React Native 0.88) 앱이다. 스택과 이유는 [`docs/stack-v2.md`](../docs/stack-v2.md) fe 절, 화면 명세는 [`docs/design-v2.md`](../docs/design-v2.md), 서버 API는 [`docs/api-v2.md`](../docs/api-v2.md).

- 저장소 루트의 pnpm workspace 패키지다. 설치는 루트에서 `pnpm install` 한 번이면 루트(서버)와 앱이 함께 설치된다.
- 루트의 `pnpm check`·`pnpm build`·`pnpm e2e`는 이 폴더를 보지 않는다 (루트 `tsconfig.json`·`vitest.config.ts`·`biome.json`에서 제외). 루트 코드는 이 폴더를 import하지 않는다 (Biome이 막는다).

## 명령 (저장소 루트에서)

| 명령 | 하는 일 |
|---|---|
| `pnpm --filter mobile check` | 타입 검사(`tsc`, TypeScript 7) + 린트(Biome, `mobile/biome.json`) + 앱 테스트(Jest, `jest-expo`) |
| `pnpm --filter mobile e2e` | Maestro 흐름(`mobile/.maestro/`)을 이 맥의 시뮬레이터에서 돌린다. 먼저 `eas build -p ios --profile simulator`로 받은 앱을 시뮬레이터에 설치해 둔다(`xcrun simctl install <기기> <app.app>`). Maestro는 `~/.maestro/bin`에 설치돼 있어야 한다 |
| `pnpm --filter mobile start` | Metro(앱의 JS를 보내는 개발 서버). 아이폰에 설치한 개발용 빌드가 여기에 붙는다 |

## 빌드 종류와 서버 주소 (F2-01 5번)

모든 빌드는 EAS 클라우드에서 만든다. 이 맥(Intel iMac)은 Xcode 26.4를 받을 수 없어서다 (`docs/decisions.md` 2026-11-29).

| 빌드 (`eas.json`의 profile) | 어디에 설치 | JS는 어디서 | 부르는 서버 |
|---|---|---|---|
| `development` | 심바의 아이폰 (개발용 빌드) | 맥의 Metro | `mobile/.env.local`의 `EXPO_PUBLIC_API_BASE_URL` = 개발용 서버(루트 `pnpm dev`, 개발용 DB) |
| `simulator` | 이 맥의 iOS 시뮬레이터 (Maestro 시험용) | 앱 안에 묶임 | `http://127.0.0.1:3100` (E2E 테스트 서버, `docs/api-v2.md` 7.2) |
| `production` | TestFlight | 앱 안에 묶임 | `https://jipbap.vercel.app` (운영) |

- `EXPO_PUBLIC_`이 붙은 값은 앱 안에 그대로 들어가 누구나 볼 수 있다. 비밀 값은 넣지 않는다.
- 개발용 빌드의 서버 주소: `mobile/.env.example`을 `mobile/.env.local`로 복사하고 `EXPO_PUBLIC_API_BASE_URL=http://<맥의 이름>.local:3000`을 넣는다(맥의 이름은 시스템 설정 > 일반 > 공유 > 로컬 호스트 이름). 루트에서 `pnpm dev`를 띄운다. 아이폰과 맥이 같은 와이파이여야 한다.

## 지금 쓰는 빌드

| 빌드 | 언제 | 들어 있는 네이티브 모듈 (새로 더한 것) | 받는 곳 |
|---|---|---|---|
| 개발용 (아이폰) | 2026-11-29 (F2-04·F2-05 앞) | expo-symbols(SF Symbols), @expo/ui(시스템 메뉴) | EAS 빌드 `db69c87a-d840-46ec-8fcb-9d3e1f5eaa06` |
| 시뮬레이터 (Maestro) | 같은 날 | 같다 | EAS 빌드 `4a6ea612-76b7-468d-90a5-9e90e5ea40f6` |
| 시뮬레이터 (Maestro) **새 기준** | 2026-11-30 (F2-17·F2-15) | 위에 더해 expo-notifications(로컬 알림), expo-widgets(위젯 확장 `ExpoWidgetsTarget`, 앱 그룹 `group.com.jhs851.jipbap`) | EAS 빌드 `e0db4cc4-3911-4c1a-8424-01e3f057881e` (커밋 c8af09a) |
| 개발용 (아이폰) | **아직 다시 만들지 않음** | 알림·위젯이 들어간 개발용 빌드는 다음 EAS 빌드 때 만든다. 그 전의 개발용 빌드에서는 알림 묶음이 보이지 않고 위젯이 없다(앱은 그대로 동작) | - |

네이티브 모듈(새 `expo-*` 패키지, `app.json`의 plugins·infoPlist)을 바꾸면 두 빌드를 다시 만든다. JS만 바꾸면 그대로 쓴다.

## 개발용 빌드를 아이폰에 설치하는 순서 (심바)

처음 한 번만 하는 것:

1. 이 맥 터미널에서 Expo 로그인: `npx eas-cli@27.11.0 login` (Expo 계정 이메일·비밀번호를 직접 입력)
2. 저장소의 `mobile/`에서 프로젝트 연결: `cd mobile && npx eas-cli@27.11.0 init` (Expo 서버에 프로젝트를 만들고 `app.json`에 `extra.eas.projectId`와 `owner`를 적는다. 바뀐 `app.json`은 fe가 커밋한다)
3. 아이폰 등록: `npx eas-cli@27.11.0 device:create` → 나오는 주소를 아이폰 Safari로 열어 프로필을 설치한다 (설정 > 일반 > VPN 및 기기 관리에서 설치 완료)
4. 아이폰 개발자 모드 켜기: 설정 > 개인정보 보호 및 보안 > 개발자 모드 켬 → 재시동 → 켜기 확인. (메뉴가 안 보이면 3번의 앱을 한 번 설치하려고 할 때 나타난다)

빌드와 설치:

5. `npx eas-cli@27.11.0 build -p ios --profile development` — 처음에는 Apple 계정 로그인과 인증서·프로비저닝 프로파일 생성을 묻는다. 묻는 대로 Apple 계정으로 로그인하고 "EAS가 만들기"를 고른다. 번들 ID를 물으면 리더십이 정한 값을 넣는다.
6. 빌드가 끝나면(무료 요금제는 대기가 길 수 있다) 터미널의 QR 코드 또는 주소를 아이폰 카메라로 열어 설치한다.
7. 맥에서 `pnpm --filter mobile start`를 띄우고 아이폰에서 앱을 열면 Metro에 붙는다 (같은 와이파이).

## Maestro 흐름 돌리기 (F2-03부터: 서버와 DB가 필요한 흐름)

F2-03부터의 흐름은 앱이 E2E용 서버(포트 3100)를 부른다. 웹 E2E(`pnpm e2e`)와 같은 DB(포트 54329)를 쓰므로 **동시에 돌리지 않는다** (`docs/api-v2.md` 7.2). 시작 전에 `lsof -nP -iTCP:3100 -iTCP:54329 -sTCP:LISTEN`으로 비어 있는지 본다.

**테스트 잠금**: 아래 1~4번은 루트에서 `pnpm test:lock zsh`로 연 셸 안에서 하고 끝나면 `exit`한다. 그동안 다른 역할의 `pnpm e2e`·`pnpm --filter mobile e2e`는 기다린다. `pnpm --filter mobile e2e`는 혼자서도 잠금을 잡는다 (루트 README "화면 테스트 (E2E)").

1. E2E용 DB: `pnpm e2e:db` (따로 띄워 둔다)
2. 서버: `pnpm build` 뒤 `DATABASE_URL=… DATABASE_URL_SESSION=… E2E_TODAY=2026-12-06 pnpm start --port 3100` (주소 값은 `db/e2e/server-env.ts`, 흐름마다 오늘이 다르면 그 흐름 파일 머리말을 본다)
3. 시작 상태: 흐름마다 `e2e/app-prepare/`의 같은 번호 스크립트 (예: `node e2e/app-prepare/f2-03.ts`)
4. `maestro test mobile/.maestro/f2-03-1-2.yaml` (흐름마다 3번부터 다시)

| 흐름 | 시작 상태 스크립트 | 서버의 오늘 |
|---|---|---|
| `f2-01-tabs.yaml` | 필요 없음 | - |
| `f2-03-1-2.yaml`, `f2-03-3-5.yaml` | `e2e/app-prepare/f2-03.ts` | 2026-12-06 |
| `f2-04-1-3.yaml` | `e2e/app-prepare/f2-04.ts` | 2026-12-06 |
| `f2-05-1-2.yaml` | `e2e/app-prepare/f2-05.ts` | 2026-12-06 |
| `f2-06-1-2.yaml` | `e2e/app-prepare/f2-06.ts` | 2026-12-06 |
| `f2-08-1-3.yaml`, `f2-09-1.yaml` | `e2e/app-prepare/f2-08.ts` | 2026-12-06 |
| `f2-10-1.yaml`, `f2-11-1.yaml` | `e2e/app-prepare/f2-10.ts` | 2026-12-06 |
| `f2-12-1.yaml` | `e2e/app-prepare/f2-12.ts` | 2026-12-06 |
| `f2-18-1-3.yaml` | `e2e/app-prepare/f2-18.ts` | 2026-12-02 |
| `f2-17-1.yaml` | `e2e/app-prepare/f2-04.ts` (그리고 흐름 전에 앱을 지우고 다시 설치: 알림 권한을 "아직 묻지 않음"으로) | 2026-12-06 |

### 네이티브가 그대로일 때 새 빌드 없이 JS만 바꾼 시뮬레이터 앱 만들기

EAS 시뮬레이터 빌드(`.app`)의 JS 번들만 바꿔 끼운다. 네이티브 모듈을 더한 변경에는 쓸 수 없다 (그때는 새 EAS 빌드).

```sh
cd mobile
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3100 npx expo export:embed --platform ios --dev false \
  --entry-file node_modules/expo-router/entry.js --bundle-output <작업 폴더>/main.jsbundle --assets-dest <작업 폴더>
<저장소>/node_modules/.pnpm/hermes-compiler@*/node_modules/hermes-compiler/hermesc/osx-bin/hermesc \
  -emit-binary -O -out <작업 폴더>/main.hbc <작업 폴더>/main.jsbundle
cp <작업 폴더>/main.hbc <복사한 app.app>/main.jsbundle && cp -R <작업 폴더>/assets/. <복사한 app.app>/assets/
codesign --force --deep --sign - <복사한 app.app>
xcrun simctl install <기기> <복사한 app.app>
```
