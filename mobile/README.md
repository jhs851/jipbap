# 집밥 iOS 앱 (mobile/)

Expo SDK 58 (React Native 0.88) 앱이다. 스택과 이유는 [`docs/stack-v2.md`](../docs/stack-v2.md) fe 절, 화면 명세는 [`docs/design-v2.md`](../docs/design-v2.md), 서버 API는 [`docs/api-v2.md`](../docs/api-v2.md).

- 저장소 루트의 pnpm workspace 패키지다. 설치는 루트에서 `pnpm install` 한 번이면 루트(서버)와 앱이 함께 설치된다.
- 루트의 `pnpm check`·`pnpm build`는 이 폴더를 보지 않는다 (루트 `tsconfig.json`·`vitest.config.ts`·`biome.json`에서 제외). 루트 코드는 이 폴더를 import하지 않는다 (Biome이 막는다).

## 명령 (저장소 루트에서)

| 명령 | 하는 일 |
|---|---|
| `pnpm --filter mobile check` | 타입 검사(`tsc`, TypeScript 7) + 린트(Biome, `mobile/biome.json`) + 앱 테스트(Jest, `jest-expo`) |
| `mobile/scripts/maestro.sh all` | Maestro 흐름을 이 맥의 시뮬레이터에서 서버·DB·시작 상태까지 갖춰 돌린다 (아래 "Maestro 흐름 돌리기"). 앱은 `~/jipbap-sim-app/<빌드 날짜>/app.app`(`eas build -p ios --profile simulator`로 받은 것). Maestro는 `~/.maestro/bin`에 설치돼 있어야 한다 |
| `pnpm --filter mobile start` | Metro(앱의 JS를 보내는 개발 서버). 아이폰에 설치한 개발용 빌드가 여기에 붙는다 |

- 앱 테스트(Jest)는 작업자 수를 코어의 절반(이 iMac 3개), 테스트 하나의 한도를 30초, 화면을 기다리는 한도(findBy·waitFor)를 5초로 둔다(`jest.config.js`, `src/testing/async-timeouts.ts`). 기본값(작업자 5개, 5초·1초)으로는 이 맥이 바쁠 때 맞는 화면도 시간 초과로 실패했다 (qa BUG2-03). `--runInBand`(작업자 없이 한 줄로)도 끝나면 바로 종료된다. 테스트가 끝나고 멈추면 `NODE_OPTIONS=--require <async_hooks로 Timeout을 기록하는 스크립트>`로 남은 타이머가 어디서 만들어졌는지 본다 (이번 원인: 테스트가 직접 만든 QueryClient의 5분 캐시 정리 타이머)
- 폰 시계를 바꿔 앱 테스트 전체를 돌리려면 `zsh mobile/scripts/clock-check.sh`(해가 바뀌는 세 시각: 2026-12-31 23:59, 2027-01-01 00:00, 2027-01-04(월) 00:00, 한국 시각) 또는 `JIPBAP_TEST_CLOCK=<ISO 시각> ./node_modules/.bin/jest`(mobile 폴더). 인자 없는 `new Date()`·`Date.now()`만 그 시각에서 시작해 흐른다(`src/testing/shifted-clock.ts`). `renderRouter`(expo-router 테스트 도구)는 그 순간의 시계로 jest 가짜 타이머를 켜므로 앱 화면 테스트도 바꾼 시계를 본다. 날짜에 매인 결과를 보는 테스트는 `jest.useFakeTimers({ now })`로 폰 시계를 서버의 오늘 안에 고정한다 (F3-57)

## 빌드 종류와 서버 주소 (F2-01 5번)

모든 빌드는 EAS 클라우드에서 만든다. 이 맥(Intel iMac)은 Xcode 26.4를 받을 수 없어서다 (`docs/decisions.md` 2026-11-29).

| 빌드 (`eas.json`의 profile) | 어디에 설치 | JS는 어디서 | 부르는 서버 |
|---|---|---|---|
| `development` | 심바의 아이폰 (개발용 빌드) | 맥의 Metro | `mobile/.env.local`의 `EXPO_PUBLIC_API_BASE_URL` = 개발용 서버(루트 `pnpm dev`, 개발용 DB) |
| `simulator` | 이 맥의 iOS 시뮬레이터 (Maestro 시험용) | 앱 안에 묶임 | `http://127.0.0.1:3100` (E2E 테스트 서버, `docs/api-v2.md` 7.2) |
| `production` | TestFlight | 앱 안에 묶임 | `https://jipbap.vercel.app` (운영) |

- `EXPO_PUBLIC_`이 붙은 값은 앱 안에 그대로 들어가 누구나 볼 수 있다. 비밀 값은 넣지 않는다.
- 개발용 빌드의 서버 주소: `mobile/.env.example`을 `mobile/.env.local`로 복사하고 `EXPO_PUBLIC_API_BASE_URL=http://<맥의 이름>.local:3000`을 넣는다(맥의 이름은 시스템 설정 > 일반 > 공유 > 로컬 호스트 이름). 루트에서 `pnpm dev`를 띄운다. 아이폰과 맥이 같은 와이파이여야 한다.
- v3 로그인 뒤로 개발 서버를 아이폰에 붙일 때도 루트 `.env.local`에 `BETTER_AUTH_SECRET`·`BETTER_AUTH_URL`(= 위 `EXPO_PUBLIC_API_BASE_URL`과 같은 주소)·`APPLE_CLIENT_ID`가 있어야 한다(루트 `.env.example`). 없으면 `/api/me`가 500이고 앱은 "화면을 불러오지 못했습니다"를 낸다.
- 몸 정보 화면(설정의 **몸 정보로 추천받기**)을 볼 때는 `BODY_CONSENT_DEV_VERSION`·`BODY_CONSENT_DEV_PROJECT_REF`도 넣는다(루트 `.env.example`, `docs/api-v3.md` 8.2). B3-47 전에는 동의 버전이 비어 있어 없으면 입구가 안 보인다. 확인이 끝나면 비운다.

## 지금 쓰는 빌드

| 빌드 | 언제 | 들어 있는 네이티브 모듈 (새로 더한 것) | 받는 곳 |
|---|---|---|---|
| 개발용 (아이폰) | 2026-11-29 (F2-04·F2-05 앞) | expo-symbols(SF Symbols), @expo/ui(시스템 메뉴) | EAS 빌드 `db69c87a-d840-46ec-8fcb-9d3e1f5eaa06` |
| 시뮬레이터 (Maestro) | 같은 날 | 같다 | EAS 빌드 `4a6ea612-76b7-468d-90a5-9e90e5ea40f6` |
| 시뮬레이터 (Maestro) **새 기준** | 2026-11-30 (F2-17·F2-15) | 위에 더해 expo-notifications(로컬 알림), expo-widgets(위젯 확장 `ExpoWidgetsTarget`, 앱 그룹 `group.com.jhs851.jipbap`) | EAS 빌드 `e0db4cc4-3911-4c1a-8424-01e3f057881e` (커밋 c8af09a) |
| 개발용 (아이폰) **새 기준** | 2026-12-07 (F3-25, 심바 대화 모드) | v3 로그인 묶음 네이티브에 더해 `@kingstinct/react-native-healthkit` 16.2.0·`react-native-nitro-modules` 0.37.2(HealthKit 읽기, 사용 목적 문구는 design-v3 51.1) | EAS 빌드 `1eabcd91-e932-433f-b60a-7cc74e0d65ef` (커밋 a86bd75) |
| 시뮬레이터 (Maestro) **새 기준** | 2026-12-07 (F3-25) | 같다 | EAS 빌드 `3d8450ba-a7c8-4052-993a-41a58a2f95a3` (커밋 0b60a12), `~/jipbap-sim-app/2026-12-07/app.app` |

네이티브 모듈(새 `expo-*` 패키지, `app.json`의 plugins·infoPlist)을 바꾸면 두 빌드를 다시 만든다. JS만 바꾸면 그대로 쓴다.

## EAS 빌드 래퍼 (팀이 돌림, 2026-12-01부터)

`mobile/scripts/eas-build.sh`로 개발용·시뮬레이터·운영 빌드를 돌린다 (docs/ops-automation-design.md 8장. 개발용·시뮬레이터도 받는 것은 2026-12-01 심바 결정). 아래 "개발용 빌드를 아이폰에 설치하는 순서", "TestFlight에 올리는 순서"의 손 명령은 래퍼가 막혔을 때 심바가 한 번 돌리는 데 쓴다.

```sh
mobile/scripts/eas-build.sh count                    # 이번 달 iOS 빌드 수(프로필별)만 본다
printf 'y\n' | mobile/scripts/eas-build.sh simulator  # y는 남은 빌드 수를 본 뒤 준다
mobile/scripts/eas-build.sh development              # 터미널이면 직접 y를 친다
mobile/scripts/eas-build.sh production               # --auto-submit(TestFlight 올리기)까지
```

- 토큰: Expo 로봇 토큰을 키체인 항목 `jipbap-expo-robot`(계정 `jipbap`)에 둔다. 심바가 `security add-generic-password -s jipbap-expo-robot -a jipbap -w`로 넣는다(값은 프롬프트에). 래퍼는 EAS CLI 프로세스의 `EXPO_TOKEN`으로만 넘기고 찍지 않는다.
- 빌드 전에 멈추는 경우: 앱 쪽 경로(`mobile/`, `domain/`, 루트 `package.json`·`pnpm-lock.yaml`·`pnpm-workspace.yaml`)에 커밋 안 된 변경이 있음, HEAD가 표준 검사를 통과하지 못함(래퍼가 통과를 본 커밋은 다시 검사하지 않는다), `y`를 받지 못함.
- **검사한 커밋 = 빌드한 커밋 (F3-55, C-14)**: 표준 검사는 몇 분 걸려 그사이 main에 새 커밋이 생길 수 있다(빌드 `1f1463a7`은 d7e0bb2를 검사하고 07e4fce로 빌드됐다). 래퍼는 `y`를 받은 뒤 올리기 바로 전에 HEAD가 검사한 커밋과 같은지, 앱 쪽 경로가 깨끗한지 다시 보고, 다르면 **빌드하지 않고 멈춘다**("검사한 커밋과 다릅니다"). 다른 커밋을 대신 올리지는 않는다. 끝난 뒤에는 `eas build:view`의 `gitCommitHash`를 검사한 커밋과 견주고, 다르면 실패로 알린다(그 빌드는 쓰지 않는다).
- **커밋 안 된 변경**: 앱 쪽 경로(위 목록)에 있으면 래퍼가 멈춘다(빌드 전 두 번). 앱 쪽 경로 밖(문서 등)의 변경은 EAS가 작업 트리를 올리므로 함께 올라갈 수 있지만 앱 번들에는 들지 않는다.
- 성공하면 `기록 줄: <날짜> · <프로필> · 빌드 <id 앞 8자> · 커밋 <검사한 커밋 7자> (검사 = 빌드)`을 찍는다. 운영 빌드는 이 줄을 그대로 `docs/stack-v2.md` "EAS 빌드 기록"에 옮긴다.
- 래퍼 시험: `mobile/scripts/eas-build.test.sh` — 임시 저장소에 래퍼를 복사해 가짜 eas(`JIPBAP_EAS_BIN`)·가짜 키체인으로 네 경우를 본다(빌드 횟수를 쓰지 않는다). 실제 빌드로 이 갈래를 처음 보는 것은 F3-66이다.
- 출력은 빌드 링크와 결과만이다. 전체 로그는 `$TMPDIR/jipbap-eas/<시각>-<프로필>.log`.
- 결과 판정: `eas build --json`의 출력에서 빌드 id만 쓰고, 상태는 끝난 뒤 `eas build:view <id> --json`으로 다시 읽어 `FINISHED`인지 본다(다시 읽은 값은 `<시각>-<프로필>.view.json`). `--auto-submit`이면 eas-cli가 `--json`을 큐에 넣는 시점에 써서 `IN_QUEUE`로 남기 때문이다(빌드 7 `147b430f`, 성공했는데 "멈춤"으로 나옴). 세 프로필 모두 같은 길로 판정한다.
- `--non-interactive`라 Apple 쪽 확인(App ID 기능 맞추기, 프로비저닝 프로파일 다시 만들기)이 필요하면 오류 줄만 보이고 멈춘다. **앱 기능(entitlement)을 새로 켜면 EAS는 묻지 않고 옛 프로파일로 서명하다 실패한다**(F3-25 HealthKit, 빌드 `1f1463a7`). 개발용·운영 프로파일마다 심바가 대화 모드로 한 번 빌드해야 한다. 시뮬레이터 빌드는 서명이 없어 상관없다. 그때는 심바가 아래 손 명령(`npx eas-cli@27.11.0 build -p ios --profile <프로필>`)으로 한 번 돌린다.
- `simulator`는 끝나면 `~/jipbap-sim-app/<오늘 날짜>/app.app`으로 내려받아 푼다. 같은 날짜에 이미 있으면 지우지 않고 멈춘다.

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
   - 앱을 새로 설치한 뒤 개발 서버 목록이 비어 있으면: 아이폰 설정 > 개인정보 보호 및 보안 > 로컬 네트워크에서 집밥을 켜거나, 개발 서버 주소(`http://<맥의 이름>.local:8081`)를 직접 넣는다 (F3-25, 2026-12-07).
   - 개발용 빌드의 JS는 Metro가 `mobile/.env.local`(각자의 파일, git에 없음)을 읽는다. eas.json의 `env`는 들어가지 않는다. 처리방침 링크를 열려면 그 파일에 `EXPO_PUBLIC_PRIVACY_URL=https://jipbap.vercel.app/privacy`를 넣는다 (문의 이메일·Google iOS 클라이언트 ID도 같다).

## TestFlight에 올리는 순서와 90일 갱신 (F2-02, 심바)

TestFlight **내부 테스트**로 심바의 아이폰에 운영 앱을 설치한다 (decisions.md 114·117행). 내부 테스트에는 Apple의 베타 심사(Beta App Review)가 없고, 빌드마다 **올린 날부터 90일** 동안만 열린다.

### 빌드 설정 (확인함, 2026-11-30)

| 항목 | 값 | 어디 |
|---|---|---|
| 빌드 프로필 | `production` (배포 방식 store = TestFlight·App Store용) | `eas.json` |
| 부르는 서버 | `https://jipbap.vercel.app` (운영). 빌드할 때 앱 안에 묶인다. `mobile/.env.local`(개발 서버 주소)은 git에서 빠져 EAS로 올라가지 않는다 | `eas.json` production `env` |
| 번들 ID | `com.jhs851.jipbap` (위젯 확장은 `com.jhs851.jipbap.ExpoWidgetsTarget`, 앱 그룹 `group.com.jhs851.jipbap`) | `app.json`, expo-widgets 설정 |
| 버전 | 보이는 버전 `1.0.0`(`app.json` version). 빌드 번호는 EAS 서버가 기억하고 빌드마다 1씩 올린다 | `appVersionSource: remote`, `autoIncrement: true` |
| 수출 규정(암호화) | `ITSAppUsesNonExemptEncryption: false` → App Store Connect가 매번 묻지 않는다(빌드가 "Missing Compliance"에 멈추지 않음). 이 앱은 iOS의 HTTPS 외 암호화를 쓰지 않는다 | `app.json` ios.infoPlist |

### 처음 올리기

1. 맥 터미널에서
   ```
   cd ~/Codes/Common/jipbap/mobile
   nvm use 26.13.1
   npx eas-cli@27.11.0 build -p ios --profile production --auto-submit
   ```
   `--auto-submit`은 빌드가 끝나면 App Store Connect에 올리기(EAS Submit)까지 이어서 한다.
2. EAS가 물을 것 (예상. 개발용 빌드 때 한 Apple 로그인·인증서가 있으면 일부는 묻지 않는다):
   - Apple 계정에 로그인할까 → **Y**, Apple ID·비밀번호, 2단계 인증 코드.
   - 배포 인증서를 다시 쓸까(Reuse this distribution certificate) → **Y**.
   - 앱과 위젯 확장의 **App Store용** 프로비저닝 프로파일을 새로 만들까 → **Y** (개발용 빌드의 것과 종류가 달라 처음 한 번 만든다).
   - 푸시 알림을 설정할까를 물으면 → **N** (원격 알림을 쓰지 않는다. 알림은 전부 기기 안 로컬 알림).
   - (올리기 단계) App Store Connect API 키를 새로 만들까 → **Y**. 키는 Expo 서버에 보관되고 다음부터 묻지 않는다. 키 파일을 받게 되면 저장소 밖에 둔다 (SB-01 6번). 키를 만들 수 있는 것은 계정 소유자(Account Holder)·관리자다.
   - App Store Connect에 앱이 없으면 EAS가 앱 기록을 **저절로 만든다**(이름 "집밥", 번들 ID `com.jhs851.jipbap`). 이름이 이미 쓰이고 있다고 실패하면: App Store Connect > 앱 > **+ 새로운 앱**에서 이름을 바꿔(예: "집밥 플래너") 번들 ID `com.jhs851.jipbap`로 만든 뒤 `npx eas-cli@27.11.0 submit -p ios`를 다시 실행한다. TestFlight에서는 이름이 공개되지 않는다.
3. 빌드(무료 요금제는 대기가 길 수 있다)와 올리기가 끝나면 Apple이 빌드를 **처리**한다 (보통 5~10분, 보장 없음). 끝나면 Apple이 메일을 보낸다.
4. App Store Connect > 이 앱 > **TestFlight** > iOS 빌드 목록에 빌드가 보이는지 본다. 처음 한 번 **내부 테스트** 옆 + → 그룹 이름(예: "나") → 만들기 → 테스터 + → 본인 계정을 넣는다. 다음 빌드부터는 그 그룹에 저절로 간다(그룹의 자동 배포가 켜져 있을 때).
5. 아이폰의 **TestFlight 앱**(또는 초대 메일의 링크)에서 "집밥"을 설치한다. 열면 식단 탭이 열리고 운영 서버의 이번 주 식단(또는 "식단 없음")이 보이는지 본다 (F2-02 1번).

- **개발용 빌드와 같이 깔 수 없다.** 번들 ID가 같아서 TestFlight 빌드를 설치하면 개발용 빌드(Metro에 붙는 앱)가 바뀐다. 다시 개발하려면 개발용 빌드를 다시 설치한다(EAS 빌드 페이지의 설치 링크, 새 빌드는 필요 없다).
- 기기에 기억한 값(보던 주, "열어봄", AI 잠금 풀림, 알림 권한)이 새 빌드를 설치해도 남는지는 첫 설치 때 심바가 확인해 확인 기록에 적는다 (F2-02 5번, **미확인**).

### 90일 갱신

- **만료**: 빌드는 올린 날부터 90일 동안 열 수 있다. 만료되면 그 빌드는 **열리지 않는다**("When the testing period is over, you'll no longer be able to open the beta build", TestFlight 안내 testflight.apple.com). 앱 안의 데이터는 서버에 있으므로 새 빌드를 설치하면 이어서 쓴다.
- **남은 날을 보는 곳**: 아이폰 TestFlight 앱의 "집밥" 이름 아래 남은 날, 또는 App Store Connect > TestFlight > iOS 빌드 목록.
- **누가 언제 알아채나**: 리더십이 빌드를 올린 날 + 76일(만료 2주 전)을 확인 목록에 적어 두고 그날 심바에게 새 빌드를 올리자고 알린다. 앱 기능을 바꿀 때마다 새 빌드를 올리면 그때마다 90일이 새로 시작된다.
- **다시 올리는 순서**: "처음 올리기"의 1번 명령 하나(`build --profile production --auto-submit`). 인증서·프로파일·API 키·앱 기록은 이미 있어 Apple 로그인 외에는 묻지 않는다. 3~5번처럼 처리를 기다렸다가 TestFlight 앱에서 업데이트한다. 이미 만료됐어도 순서는 같다(만료된 동안만 앱을 못 연다).
- **JS만 바꿔도** 운영 앱에 넣으려면 새 빌드가 필요하다 (앱 안에 묶여 있어서. 무선 업데이트 EAS Update는 쓰지 않는다).
- 이번 달 EAS 무료 빌드 한도는 iOS 15번이다. 개발용·시뮬레이터 빌드와 함께 센다.

## 진동 확인 순서 (F2-13, 심바 실기기)

시뮬레이터에는 진동이 없어 실기기에서만 본다. 기준은 `docs/design-v2.md` 1.10. 코드의 진동 자리와 표의 대조는 `src/theme/haptic-audit.test.ts`(jest)가 한다.

준비: 무음 모드가 아니고, 설정 > 사운드 및 햅틱 > **시스템 햅틱 켬**, 저전력 모드 끔. 개발용 서버(개발용 DB)에 붙은 앱에서 한다. 진동 이름: **성공**(짧게 두 번 톡톡), **경고**(톡톡톡 세 번 느낌), **오류**(강하게 여러 번), **가볍게**(아주 짧게 한 번).

| # | 화면 | 동작 | 기대 진동 | 결과 |
|---|---|---|---|---|
| 1 | 식단 | 식단 없는 주에서 **새로 짜기** (기준 못 맞춘 날 없음) | 성공 | |
| 2 | 식단 | 초안에서 … → 새로 짜기 → 경고창 **새로 짜기** (결과에 "기준을 맞추지 못한 날" 알림이 나오면) | 경고 (알림 없으면 성공) | |
| 3 | 식단 | **확정** | 성공 (뒤이어 처음이면 알림 권한 경고창, 진동 없음) | |
| 4 | 식단 | 점심 … → 교체 → 후보 고르기 (간식 그대로) | 가볍게 | |
| 5 | 식단 | 교체했더니 간식도 바뀜 (간식 칸에 알림) | 경고 | |
| 6 | 식단 | 저녁 … → 외식으로 표시 | 가볍게 | |
| 7 | 식단 | 외식 해제 (메뉴가 다시 들어감) | 가볍게 (그 날 기준 벗어남·간식 바뀜 알림이 나오면 경고) | |
| 8 | 식단 | 지난 날 저녁 … → 별로 / 또 먹을래 / 평가 지우기 | 가볍게 (각각 한 번) | |
| 9 | 장보기 | 품목의 "집에 있음" 체크·해제 | 누르는 순간 가볍게 | |
| 10 | 레시피 | 레시피 추가·수정 **저장** (목록으로 돌아감) | 성공 | |
| 11 | 레시피 | 레시피 비활성화 / 다시 활성화 | 성공 | |
| 12 | 레시피 | 폼에서 칼로리 0 등 잘못된 값으로 저장 | 오류 | |
| 13 | 레시피 | **재료로 계산** 성공 / 되돌리기 | 진동 없음 | |
| 14 | 설정 | 칼로리 2,000으로 **저장** | 성공 (한 번) | |
| 15 | 설정 | 칼로리 999로 저장 (항목 오류) | 오류 | |
| 16 | 설정 | 상시 재고 품목 추가 / 해제 | 가볍게 | |
| 17 | 설정 | 평가 요청 스위치·시각 바꾸기 | 스위치·시각 고르기가 스스로 내는 것만 (앱은 더하지 않음) | |
| 18 | 아무 화면 | 비행기 모드에서 위 저장 동작 하나 (예: 교체, 체크) | 오류 (체크는 누를 때 가볍게, 되돌아갈 때 오류 한 번 더) | |
| 19 | 식단 | **진동 없음** 확인: 탭 이동, 주 이동, "이번 주로", 요일 고르기, 초안 훑어보기 줄 누르기·접기, … 메뉴 열기, 교체 시트 열기·닫기, 경고창 취소, 레시피 폼 들어가기·돌아가기, 쿠팡 열기, 다시 시도, 당겨서 새로 고침, 앱 다시 나타남, 위젯·알림을 눌러 들어옴, 알림 켜기(권한 창), 아이폰 설정 열기 | 앱이 내는 진동 없음 | |
| 20 | (설정 앱) | 시스템 햅틱을 **끄고** 1·4·9번을 다시 | 진동 없음, 동작은 같음 (F2-13 2번) | |

- AI 잠금 풀기(성공 성공 / 틀림 오류)와 말로 시키기 적용(성공 성공·경고 / 실패 오류), 기억해 둔 일정 지우기(가볍게)는 그 기능이 들어간 빌드에서 같은 표로 더해 본다.
- 결과 칸에 "맞음 / 다름(무엇이 났는지)"을 적어 리더십에게 넘긴다.

## Maestro 흐름 돌리기

명령 하나로 돈다 (저장소 루트에서):

```sh
mobile/scripts/maestro.sh all                                                       # 흐름 전부
mobile/scripts/maestro.sh f2-03-1-2 f2-45-1                                         # 고른 흐름
LOOK_SIZE=accessibility-extra-extra-extra-large LOOK_APPEARANCE=dark \
  DEVICE="iPhone 17 Pro Max" mobile/scripts/maestro.sh captures/week-and-shopping   # 캡처 묶음
```

**로그인 (v3)**: 흐름마다 `launchApp` 바로 뒤에 `.maestro/sign-in.yaml`을 부른다. 로그인 첫 화면이면 E2E 계정(`e2e@example.com`, api-v3 4.4)으로 이메일 로그인하고, 이미 로그인돼 있으면 넘어간다. AI 흐름은 대화 막대를 누른 뒤 `.maestro/ai-consent.yaml`로 동의 시트가 나오면 동의한다. E2E DB가 전환 뒤 모드(v3/after-b merge 뒤)여야 한다.

**시뮬레이터 앱**: EAS `simulator` 빌드의 `app.app`은 저장소 밖 **`~/jipbap-sim-app/<빌드 날짜>/app.app`**에 둔다 (리더십 결정 2026-12-01). 스크립트는 `JIPBAP_SIM_APP`을 주지 않으면 그 폴더의 가장 늦은 날짜를 쓴다. 지금은 `2026-12-07/app.app`(HealthKit까지 든 시뮬레이터 빌드 `3d8450ba`, `mobile/scripts/eas-build.sh simulator`로 받음). 네이티브 모듈이 바뀌어 새 EAS 빌드를 받으면 새 날짜 폴더에 둔다.

```sh
# 예: 특정 빌드로 돌리기
JIPBAP_SIM_APP=~/jipbap-sim-app/2026-11-30/app.app mobile/scripts/maestro.sh f2-03-1-2
```

`mobile/scripts/maestro.sh`가 하는 일 (머리말에 자세히):

1. 테스트 잠금을 잡는다 (`scripts/test-lock.ts`, 쿠팡 확장 E2E와 포트 3100·DB 54329·시뮬레이터를 함께 쓰므로). 잠금 밖에서 띄운 서버가 있으면 멈춘다.
2. 서버를 빌드하고(`SKIP_BUILD=1`이면 건너뜀) E2E DB를 띄운다.
3. EAS 시뮬레이터 빌드(`JIPBAP_SIM_APP`)의 JS 번들만 지금 코드로 바꿔 끼운 앱을 만든다. 대화 흐름용으로는 AI 잠금 풀림 값을 심은 앱을 한 벌 더 만든다 (시뮬레이터 빌드에는 보안 저장소가 없어서, `src/ai-lock/ai-lock-storage.ts`). 네이티브 모듈이 바뀌었으면 새 EAS 빌드를 받는다.
4. 흐름마다 흐름표 `mobile/scripts/flows.tsv`의 칸대로: 서버를 그 흐름의 오늘(`E2E_TODAY`)·AI 대본(`E2E_AI_SCRIPT`, `AI_LOCK_CODE`)으로 띄우고(바뀔 때만 다시), 시작 상태 스크립트 `e2e/app-prepare/<이름>.ts`를 부르고, 앱을 설치하고(알림 권한 흐름은 지우고 다시), 흐름을 돈다.
5. 통과·실패 목록과 캡처 폴더(`OUT`, 기본 `$TMPDIR/jipbap-maestro/<시각>`)를 보인다. 끝나면 서버·DB를 끄고 시뮬레이터의 화면 모드·글자 크기를 되돌린다.

- 새 흐름을 더하면 `flows.tsv`에 한 줄을 더한다. 흐름 파일 머리말에도 시작 상태를 적는다.
- 흐름 작성 규칙 (TEAM.md "Maestro 흐름"): 접근성 이름은 앞부분을 정규식으로 맞추고(`"이번 주, 확정됨.*"`), 화면 아래쪽 칸은 누르기 전에 `scrollUntilVisible`(`centerElement: true`)로 대화 막대·탭 바 위로 올린다.
- Maestro의 `inputText`는 iOS에서 한글을 넣지 못한다. 대화 흐름의 대본 문장은 영어로 둔다 (예: `e2e/ai-scripts/f2-26.json`의 "add dakgalbi").
- 캡처 묶음(`mobile/scripts/captures/`)은 단언 없이 화면을 찍는 흐름이다. 화면 티켓의 완료 조건(TEAM.md)대로 기기·글자 크기·화면 모드를 바꿔 돌리고 보고에 붙인다. `all`에는 들지 않는다.

### 기기

| 기기 (`DEVICE`) | 창 (pt) | 쓰임 |
|---|---|---|
| iPhone SE (3rd generation) (기본) | 375 × 667 | 작은 화면. 흐름 전부의 기준 |
| iPhone 17 Pro Max | 440 × 956 | 큰 화면. **Duo 접은 화면(466 × 678, 오른쪽 레일 84)에 가장 가까운 폭**이라 Duo 대신 쓴다 |

- **Duo 크기 시뮬레이터는 없다.** 이 맥의 시뮬레이터 목록(`xcrun simctl list devices available`, 2026-12-01)에 iPhone Duo가 없고, 이 맥(Intel iMac)은 새 Xcode 26.4를 받을 수 없다(decisions.md 2026-11-29. Duo 시뮬레이터가 어느 Xcode부터인지는 **미확인**). 앱은 iPad를 지원하지 않아(`supportsTablet: false`) iPad로 넓은 창(편 화면 951 × 669)을 흉내 낼 수도 없다. 그래서 **오른쪽 레일·편 화면 배치는 시뮬레이터로 확인할 수 없고** 넓은 배치는 jest(`ui/duo-rail.test.tsx`, 창 크기 대역)와 심바 실기기로만 본다.
- `LOOK_SIZE`: `large`(기본), `extra-extra-extra-large`(xxxLarge), `accessibility-extra-extra-extra-large`(AX5). `LOOK_APPEARANCE`: `light`, `dark`.
