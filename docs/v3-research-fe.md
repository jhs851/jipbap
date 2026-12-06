# v3 조사 (fe): 아이폰 건강 앱(HealthKit) 연동

- 쓴 사람: fe, 2026-12-01. **조사만 했다. 구현·설치·빌드는 하지 않았다.**
- 대상: `docs/v3-plan.md` 2장 N1(몸 정보로 칼로리·단백질 정하기), 6장 Q-V3-2·3·4.
- 표기: 확인한 사실에는 출처와 확인 날짜를 붙인다. 확인하지 못한 것은 **미확인**으로 적는다.

## 0. 한 줄 요약

- **Expo SDK 58에 공식 HealthKit 모듈은 없다.** 커뮤니티 라이브러리 `@kingstinct/react-native-healthkit`(16.2.0, Expo 설정 플러그인 포함)로 된다. 다만 SDK 58·RN 0.88에서 실제로 빌드되는지는 **미확인**이라, 시험 빌드 1번이 먼저 필요하다.
- 몸무게·체지방률·제지방량·키는 읽고 쓸 수 있다. 먹은 칼로리·단백질(`dietaryEnergyConsumed`·`dietaryProtein`)도 쓸 수 있다.
- **골격근량은 HealthKit에 종류가 없다.** 건강 앱으로는 받을 수 없어 직접 기록만 된다.
- **읽기 권한을 거절했는지 앱은 알 수 없다**(Apple 문서). 거절과 "값 없음"이 똑같이 보인다. 화면은 둘을 한 문구로 다뤄야 한다.
- 네이티브 모듈이 늘어 EAS 빌드가 **최소 3번**(개발용·시뮬레이터·TestFlight) 필요하다. 시험 빌드를 따로 하면 4번이다.

## 1. Expo SDK 58에서 HealthKit 연동이 되는가

### 1.1 라이브러리 후보 (npm·GitHub 직접 확인, 2026-12-01)

| 후보 | 최신 버전 (날짜) | 유지 상태 | Expo | 판단 |
|---|---|---|---|---|
| **`@kingstinct/react-native-healthkit`** | 16.2.0 (2026-10-12). 2026년에만 14.0.0 → 16.2.0까지 8번 이상 발행 | GitHub 별 722, 열린 이슈 20, 마지막 push 2026-11-18, 보관(archived) 아님 | 설정 플러그인 `app.plugin.js` 있음. Expo Go 안 됨, 개발용 빌드(Dev Client) 필요 (README) | **추천.** 활발히 관리되고 몸 측정·영양 쓰기·읽기를 모두 지원한다(README 표: Quantity Types Query·Save·Subscribe ✅). 필요한 것: `react-native-nitro-modules` ≥ 0.35 (최신 0.37.2, 2026-11-03), React ≥ 19, RN ≥ 0.79 |
| `react-native-health` (agencyenterprise) | 1.19.0 (2024-10-15) | 별 1,163, 열린 이슈 156, 마지막 push 2026-04-27. npm 발행은 2024-10 뒤로 없음 | 설정 플러그인 있음 | 버림. 2년 넘게 새 판이 없고 이슈가 쌓였다 |
| Expo 공식 모듈 | 없음 | — | — | `docs.expo.dev/versions/v58.0.0` (2026-09-17 수정) 목록에 HealthKit·health 모듈이 없다. npm에 `@expo/healthkit`·`expo-healthkit` 패키지도 없다 |
| 그 밖의 1인 패키지 (`expo-healthkit-module`, `@kayzmann/expo-healthkit` 등) | 2025년 판 | 소수 사용 | — | 버림. 유지가 불확실하다 |

- **SDK 58 호환은 미확인이다.** kingstinct 저장소의 예제 앱은 Expo ~54.0.30 / RN 0.81.5 / nitro ^0.35 (2026-12-01 `apps/example/package.json`)라서 우리 버전(Expo 58.1.0 / RN 0.88.1)보다 낮다. 저장소 이슈에서 "SDK 58"이나 "0.88"로 찾아도 호환 문제 보고는 나오지 않았다. 확인 방법은 v3 첫 티켓에서 시험 빌드 1번을 하는 것이다(5장).
- Nitro Modules는 RN 새 구조(New Architecture)에서 동작하고, 우리 앱은 이미 RN 0.88(새 구조 기본)이다. 동작 확인은 시험 빌드에서 한다(**미확인**).

### 1.2 빌드에 필요한 설정

kingstinct 설정 플러그인이 자동으로 넣는 것 (`@react-native-healthkit/core@16.2.0`의 `src/plugin/index.ts`를 직접 읽음):

| 무엇 | 값 | 비고 |
|---|---|---|
| entitlement | `com.apple.developer.healthkit = true` | 늘 |
| entitlement | `com.apple.developer.healthkit.background-delivery` | **기본으로 켜진다.** 플러그인 옵션 `background: false`로 끌 수 있다. 우리는 앱이 앞에 있을 때만 읽으면 되므로 끄기를 권한다 |
| entitlement | `com.apple.developer.healthkit.access` | 임상 기록 같은 추가 값을 줄 때만. 우리는 쓰지 않는다 |
| Info.plist | `NSHealthShareUsageDescription` (읽기), `NSHealthUpdateUsageDescription` (쓰기) | 플러그인 옵션으로 문구를 준다. 안 주면 영어 기본 문구가 들어간다. 쓰기를 하지 않으면 `NSHealthUpdateUsageDescription: false`로 뺄 수 있다 |

- `app.json` 예: `["@kingstinct/react-native-healthkit", { "NSHealthShareUsageDescription": "…", "NSHealthUpdateUsageDescription": "…", "background": false }]`. 문구는 designer가 정한다.
- 이 두 사용 목적 문구가 없으면 권한을 요청할 때 앱이 죽는다(Apple "Protecting user privacy").
- **Apple 쪽 App ID 설정**: EAS Build는 빌드할 때 entitlement를 보고 Apple Developer의 앱 기능(capabilities)을 저절로 맞춘다. 표에 "HealthKit `com.apple.developer.healthkit` ✓"가 있다(Expo "iOS capabilities", 2026-11-02 수정). 따라서 심바가 Apple 개발자 사이트에서 손으로 켤 일은 없을 것으로 본다. 다만 위젯 확장(`ExpoWidgetsTarget`)과 같은 프로비저닝을 다시 만드는 과정에서 Apple 로그인을 물을 수 있다(**미확인**).
- Xcode에서 HealthKit 기능을 켜면 `healthkit`이 "필수 기기 기능"에 들어간다. HealthKit이 없는 기기(iPad 일부)에는 설치가 막힌다(Apple "Setting up HealthKit"). 심바의 아이폰만 쓰므로 영향은 없다. kingstinct 플러그인이 이 항목을 넣는지는 **미확인**이다.

### 1.3 TestFlight 내부 테스트의 제약

- 내부 테스트는 베타 심사가 없다(mobile/README.md "TestFlight", decisions 114·117행). HealthKit이 있다고 따로 막히는 단계는 문서에서 찾지 못했다.
- App Store에 올릴 때의 규칙은 지금은 해당하지 않지만, 앞으로를 위해 적는다.
  - 앱 심사 지침 5.1.3 (2026-10-16 갱신): 건강 데이터를 광고·마케팅·데이터 마이닝에 쓰지 않는다. 수집하는 건강 데이터를 밝힌다. **HealthKit에 거짓이거나 부정확한 데이터를 쓰지 않는다.** **개인 건강 정보를 iCloud에 저장하지 않는다.**
  - HealthKit을 쓰는 앱은 **개인정보 처리방침이 있어야 한다**(Apple "Protecting user privacy").
  - TestFlight 내부 테스트에서도 처리방침 주소를 요구하는지는 **미확인**이다.
- 시뮬레이터: Maestro용 시뮬레이터 빌드에서 HealthKit이 동작하는지, 권한 시트를 Maestro로 누를 수 있는지는 **미확인**이다(시험 빌드 때 확인).

## 2. 읽을 수 있는 값과 쓰기 권한

Apple `HKQuantityTypeIdentifier` 문서(JSON, 2026-12-01 확인)의 "Body measurements"·"Nutrition" 절:

| 쓰임 | HealthKit 종류 | 읽기 | 쓰기 | 비고 |
|---|---|---|---|---|
| 몸무게 | `bodyMass` | ✅ | ✅ | 체중계 앱(인바디 등)이 여기에 쓴다 |
| 체지방률 | `bodyFatPercentage` | ✅ | ✅ | |
| 제지방량 | `leanBodyMass` | ✅ | ✅ | |
| 키 | `height` | ✅ | ✅ | |
| (참고) BMI | `bodyMassIndex` | ✅ | ✅ | 우리는 쓰지 않는다 |
| **골격근량** | **없음** | — | — | 문서 전체에 muscle이 들어간 종류가 없다. **N1의 "골격근량"은 건강 앱으로 받을 수 없다** → 직접 기록(대화·화면)만 된다. 제지방량으로 대신할지는 po·심바 결정 |
| 먹은 칼로리 | `dietaryEnergyConsumed` | ✅ | ✅ | |
| 먹은 단백질 | `dietaryProtein` | ✅ | ✅ | |
| (참고) 탄수·지방 | `dietaryCarbohydrates`, `dietaryFatTotal` | ✅ | ✅ | 우리 탄수·지방은 "추정"이 섞여 있다. 아래 5.1.3(ii) 참고 |

- 읽기와 쓰기는 종류마다 따로 허락받는다. 권한 시트에서 사람이 종류별로 켜고 끈다(Apple "Authorizing access to health data").
- 처음 권한을 물을 때, 이력 전체를 줄지 최근 기간만 줄지를 사람이 고른다. 최근 기간만 받은 상태는 앱이 알 수 있다(`earliestPermittedSampleDate` 계열). 같은 문서.
- 기본 단위는 사용자가 건강 앱에서 고른 단위다(라이브러리 README "units … defaults to the users preferred unit"). 몸무게가 lb로 올 수 있어 kg으로 바꿔 읽어야 한다.
- **먹은 칼로리·단백질 쓰기의 주의점 (Q-V3-4)**
  - 우리 식단은 "계획"이고, 실제로 먹었는지는 평가(먹은 뒤 평가)로만 일부 안다.
  - 계획을 그대로 쓰면 지침 5.1.3(ii)의 "부정확한 데이터"가 될 수 있다. 쓴다면 "먹음"으로 확인한 끼니만, 레시피 값으로 쓴다.
  - "추정" 탄수·지방은 쓰지 않는 쪽을 권한다. 판단은 po·심바다.

## 3. 권한을 거절하거나 값이 없을 때

Apple 문서 원문 (2026-12-01):

- "your app doesn't know whether someone granted or denied permission to read data from HealthKit. If they denied permission, attempts to read data from HealthKit return only samples that your app successfully saved to the HealthKit store."
- 쓰기 권한은 알 수 있다: "check whether your app is authorized to share that data type … If they've denied permission, attempts to save fail."

앱이 할 수 있는 것:

| 상황 | 앱이 아는 것 | 화면이 할 것 (designer 확정 필요) |
|---|---|---|
| 건강 앱이 없는 기기 | `isHealthDataAvailable()` false | 건강 앱 연동 항목을 숨기고 직접 기록만 둔다 |
| 아직 묻지 않음 | 라이브러리의 권한 요청 상태(요청 필요 여부) | "건강 앱에서 몸무게 가져오기" 단추 → iOS 권한 시트 |
| 읽기 거절 **또는** 값 없음 | 둘을 **구분할 수 없다** (빈 결과) | 한 문구로: "건강 앱에서 가져올 값이 없습니다. 기록이 없거나 읽기 허용이 꺼져 있을 수 있습니다." + 아이폰 설정 열기 안내 + 직접 기록으로 이어 가기 |
| 일부 기간만 허용 | 허용된 첫 날짜 | "최근 기록만 가져왔습니다" 정도의 알림 (Apple은 전체 허용이 경험을 낫게 한다고 알리라고 권함) |
| 쓰기 거절 | 상태로 안다 | 몸무게를 앱에만 저장하고 "건강 앱에는 쓰지 못했습니다"를 한 번 알린다 |

- 권한 시트는 처음 한 번만 뜬다. 그 뒤로는 사람이 아이폰 설정이나 건강 앱에서 바꾼다(Apple 같은 문서).
- 앱이 건강 앱의 우리 앱 권한 화면을 바로 여는 주소는 찾지 못했다(**미확인**). 지금 알림 권한처럼 "아이폰 설정 열기"(`Linking.openSettings`)로 안내하는 것이 안전하다.
- 라이브러리 README 경고: 아직 요청하지 않은 권한으로 읽으면 앱이 죽는다. 읽기 전에 늘 요청 단계를 거쳐야 한다.
- 아이폰이 잠겨 있으면 건강 데이터는 암호화돼 읽을 수 없다(Apple "Protecting user privacy"). 앱이 앞에 있을 때만 읽으면 문제가 없다. 위젯·알림처럼 뒤에서 도는 곳에서는 읽지 않는다.

## 4. 몸 정보를 어디에 두는가 (Q-V3-2 선택지별 차이)

| | 가) 로그인 뒤 서버 | 나) 아이폰 안에만 | 다) 건강 앱에만 두고 그때그때 읽기 |
|---|---|---|---|
| 앞선 일 | V3-1 로그인·사용자별 데이터 필수 | 없음 | 없음 |
| 저장소 | DB 새 표(몸 기록, 목표). be 일이 크다 | 기기 파일(지금 보던 주처럼 `expo-file-system`) 또는 보안 저장소 | 우리는 저장하지 않는다. 직접 기록한 몸무게도 건강 앱에 **써야** 남는다 → 쓰기 권한 필수 |
| AI 제안 계산 (서버 함수) | 서버가 DB에서 읽어 계산 | 앱이 요청마다 몸 정보를 보낸다. 서버는 저장하지 않는다(로그에 남기지 않게 be 확인) | 나)와 같다. 앱이 건강 앱에서 읽어 보낸다 |
| 주기 조정 (Q-V3-3) | 서버 예약 작업(일요일 15시 초안 흐름)에 붙일 수 있다 | 앱이 열릴 때만 판단한다. 일요일 알림은 미리 짜 둔 문구라 몸무게를 반영하지 못한다 | 나)와 같다. 게다가 잠긴 아이폰에서는 읽을 수 없다 |
| 화면 | 설정에 "몸 정보" 묶음 + 기록 목록(서버 읽기 → 기존 로딩·오류 규칙) | 같은 화면, 데이터는 기기에서 바로(로딩 거의 없음). 기기를 바꾸면 사라진다 | 기록 목록 대신 "건강 앱 최근 값" 몇 줄. 거절과 값 없음을 구분할 수 없어 빈 상태가 늘 애매하다 |
| 골격근량 | 저장 가능 | 저장 가능 | **둘 곳이 없다** (HealthKit에 종류가 없다) → 다)만으로는 N1을 다 못 한다 |
| 개인정보 | 로그인 전에는 안 된다(지금 API는 누구나 부름). 로그인 뒤에는 서버 보관 책임이 생긴다 | 서버로 보내는 순간만 있다. 다만 지침 5.1.3(ii) "iCloud에 저장하지 않는다" 때문에, 기기 백업(iCloud 백업)에 들어가는 문서 폴더가 이에 해당하는지는 **미확인** → 백업에서 빠지는 곳(캐시·보안 저장소)을 쓸지 be·리더십 판단 | 가장 적게 가진다 |
| 백업·복원 (B-20) | 지금 백업에 같이 들어간다 | 백업에 들어가지 않는다 | 해당 없음 (건강 앱이 가진다) |

- fe 의견(결정은 심바): 로그인 전에 시작한다면 **나) + 건강 앱 읽기**를 권한다. 골격근량·목표는 기기에, 몸무게는 건강 앱에서 읽고 직접 기록도 받는 방식이다. 다)만으로는 골격근량과 목표를 둘 곳이 없다. 로그인(V3-1)이 v3에 들어가면 가)로 옮기는 길이 열린다. 기기 데이터를 서버로 옮기는 일은 한 번이다.

## 5. 대략의 크기

### 5.1 EAS 빌드 횟수

- HealthKit 라이브러리와 Nitro는 네이티브 모듈이라 **JS만 바꾼 앱으로는 안 된다**(mobile/README.md "네이티브 모듈을 바꾸면 두 빌드를 다시 만든다").
- 최소 3번: 개발용(심바 아이폰) 1, 시뮬레이터(Maestro) 1, TestFlight(production) 1.
- 권장 4번: 시험 빌드를 먼저 1번 한다. SDK 58 호환 확인과 권한 시트·읽기를 실기기에서 보기 위해서다. 시험 빌드를 개발용 빌드로 하면 3번에 포함된다.
- 사용 목적 문구를 바꿀 때마다 다시 빌드해야 한다(Info.plist). 그래서 문구를 처음에 확정해 두면 빌드를 아낀다.
- 무료 요금제의 iOS 월 15번(mobile/README.md) 안에서 된다.

### 5.2 티켓 어림 (fe 몫, Q-V3-2 나) 기준)

| # | 티켓 | 크기 |
|---|---|---|
| 1 | 라이브러리 설치·설정 플러그인·시험 빌드(SDK 58 호환, 권한 시트, 몸무게 읽기 실기기 확인) | 중 (빌드 대기 포함) |
| 2 | 권한 상태와 연동 묶음(설정 화면: 건강 앱 연결, 상태 문구, 아이폰 설정 열기) | 소~중 |
| 3 | 몸 기록 화면·기기 저장(몸무게·골격근량·키·목표, 직접 입력·목록) | 중 |
| 4 | 건강 앱 읽기(몸무게·체지방·제지방·키 최근 값, 단위 변환, 거절·값 없음·일부 기간) | 중 |
| 5 | (Q-V3-4가 "쓰기"면) 직접 기록한 몸무게를 건강 앱에 쓰기, 쓰기 거절 처리 | 소 |
| 6 | (Q-V3-4가 "쓰기"면) 먹음으로 확인한 끼니의 칼로리·단백질 쓰기, 다시 쓰기·지우기(평가를 바꿀 때) | 중 |
| 7 | 대화로 몸 정보 받기·제안 확인 화면 연결(N3 대화형과 함께) | 중~대 (N3 크기에 따름) |
| 8 | 주기 조정 제안 표시(Q-V3-3) | 소~중 |
| 9 | 테스트: jest(라이브러리 대역), Maestro(권한 시트는 **미확인**), 실기기 확인 목록 | 소 |

- fe 합계 **7~9장**. 여기에 be(기준 계산 함수, 요청에 몸 정보 받기, 가)면 DB 표·API), designer(화면·문구·사용 목적 문구), po(계산식 출처·경고 기준)가 따로 붙는다.

## 6. 미확인 사실 (v3 첫 티켓에서 확인할 것)

F3-25 진행 기록 (fe, 2026-12-07 00시). **EAS 빌드는 아직 한 번도 돌지 않았다** — 래퍼의 표준 검사에서 날짜에 매인 앱 테스트 2개가 실패해 빌드 전에 멈췄다(아래 "막힌 것"). 빌드 수는 쓰지 않았다(이번 달 6번 그대로).

1. **아직 미확인 (컴파일 단계 전에 서명에서 실패).** 라이브러리 `@kingstinct/react-native-healthkit` 16.2.0(+ `@react-native-healthkit/core` 16.2.0)과 `react-native-nitro-modules` 0.37.2(커밋 8ad49a6). 이 맥에서 pnpm 설치·`mobile` tsc·`expo config`·`expo prebuild --platform ios --no-install`까지는 된다. EAS 개발용 빌드 `1f1463a7-b20b-455a-b858-a4266df3493f`(d7e0bb2, 2026-12-07)는 `XCODE_BUILD_ERROR`로 실패했다: 개발용 프로비저닝 프로파일 "*[expo] com.jhs851.jipbap AdHoc 1795950849728"에 HealthKit 기능·entitlement가 없다(아래 4번). 라이브러리 컴파일 자체가 되는지는 프로파일을 고친 뒤에야 알 수 있다.
2. **아직 미확인** (시뮬레이터 빌드 전). 미리 알아 둔 것: `mobile/scripts/maestro.sh`는 JS 번들을 바꿔 끼운 뒤 `codesign --force --deep --sign -`로 다시 서명한다. 이 명령은 entitlement를 보존하지 않으므로, 건강 앱 흐름(F3-32·33)에서는 HealthKit entitlement가 빠져 권한 요청이 실패할 수 있다(**미확인**, 시뮬레이터 빌드에서 `--preserve-metadata=entitlements`와 비교해 확인할 것). 권한 시트용 Maestro 흐름 초안은 브랜치 `fe/f3-25-probe`의 `mobile/.maestro/f3-25-probe.yaml`.
3. **확인됨 (prebuild 결과물로, 빌드 결과물은 아직).** 플러그인 옵션 `{ NSHealthUpdateUsageDescription: false, background: false }`로 prebuild한 결과: 앱 `app.entitlements`에 `com.apple.developer.healthkit = true`만 있고 `background-delivery`·`access`는 없다. 위젯 확장 `ExpoWidgetsTarget.entitlements`에는 앱 그룹만 있고 HealthKit이 없다. `Info.plist`의 `UIRequiredDeviceCapabilities`는 `[arm64]`뿐이고 `healthkit`이 없다(플러그인 소스 `@react-native-healthkit/core@16.2.0` `src/plugin/index.ts`도 이 항목을 건드리지 않는다). `NSHealthShareUsageDescription`만 있고 `NSHealthUpdateUsageDescription`은 없다. EAS 빌드의 `.ipa`로 다시 확인해야 "됨"이다.
4. **확인됨 (EAS 빌드 1f1463a7 로그로).** 래퍼의 비대화 모드(`--non-interactive`, 로봇 토큰)에서는 EAS가 Apple에 로그인하지 않아 기능 맞추기를 하지 않는다. 로그: "Using remote iOS credentials (Expo server)", "Skipping Provisioning Profile validation on Apple Servers because we aren't authenticated." → 예전 프로파일(HealthKit 없음)로 서명하다 실패했다. 묻지도 않고 실패한 것이다. 따라서 **Apple 로그인이 필요한 심바 손작업이 한 번 있다**: 대화 모드로 한 번 빌드해 App ID에 HealthKit을 켜고 프로파일을 다시 만든다(README "개발용 빌드를 아이폰에 설치하는 순서" 5번의 손 명령). 운영(App Store) 프로파일도 같은 일이 생길 것이다(**미확인**).
5. **아직 미확인.** TestFlight에 올리지 않는 티켓이라 직접 확인할 수 없다. 웹 조사(2026-12-06)로도 내부 테스트에서 처리방침 주소를 요구하는지 답하는 Apple 문서를 찾지 못했다. 다만 HealthKit 권한 시트는 App Store Connect에 적은 처리방침 주소를 시트 안 링크로 보여 준다(Apple 개발자 포럼 118292). 다음 TestFlight 빌드 때 확인한다.
6. **아직 미확인.** Apple의 공식 해석을 찾지 못했다. 포럼에서 Apple DTS 엔지니어가 민감한 로컬 데이터는 폴더를 iCloud 백업에서 빼라고(`isExcludedFromBackup`) 안내한 답이 있을 뿐이다(포럼 853306, 정책 아님). 5.1.3(ii)와 CloudKit 범위 질문에도 공식 답이 없다(포럼 844150). 안전한 길은 건강 앱 값을 기기 문서 폴더에 두지 않거나 백업에서 빼는 것이다(be·리더십 판단).
7. **확인됨 (문서·포럼으로, 실기기는 아직).** 우리 앱의 건강 앱 권한 화면을 바로 여는 공식 주소는 없다. `x-apple-health://`는 건강 앱만 연다. 앱별 경로(`x-apple-health://sources/<앱>`)는 문서에 없고 앱 화면으로 가지 않는다는 보고뿐이다(포럼 61442·103147, 750135). 실기기에서 `x-apple-health://`가 열리는지는 시험 화면의 "건강 앱 열기" 단추로 본다. 화면 문구는 "아이폰 설정 > 건강 > 데이터 접근 및 기기"처럼 길을 적어야 한다(D3-20).

**사용 목적 문구는 D3-20 확정 문구다 (2026-12-07 심바 승인).** `mobile/app.json` 플러그인 옵션의 `NSHealthShareUsageDescription`은 `docs/design-v3/21-health-app.md` 51.1 그대로다. 처음 커밋(8ad49a6)에 넣었던 fe 임시 문구는 빌드 전에 바꿨으므로 어느 빌드에도 들어가지 않았다. 문구를 다시 바꾸면 Info.plist라 빌드를 다시 해야 한다.

**시험 코드 자리.** 시험 화면은 브랜치 `fe/f3-25-probe`에만 있다(main에 합치지 않음, 인수 조건 8). main에는 의존성·플러그인 설정만 들어갔다.

**막혔던 것 (2026-12-07, 48d88dd에서 고침).** 래퍼 `mobile/scripts/eas-build.sh development`가 표준 검사의 mobile jest에서 멈췄다. 실패한 테스트는 HealthKit 변경과 상관없이 실제 시계에 매인 것이다: `src/notifications/permission-prompt.test.tsx`(일요일 16시~자정에만 실패, 테스트 주석에 적혀 있음), `src/widget/today-widget-sync.test.tsx` 140행(서버 주를 2026-11-30 주로 고정하고 `new Date()`로 지금 칸을 본다 → 2026-12-07부터 늘 실패). 두 테스트가 고쳐질 때까지 모든 EAS 빌드가 래퍼에서 막힌다.

## 7. 출처 (모두 2026-12-01 확인. 6장의 포럼은 2026-12-06 확인)

- npm 레지스트리: `@kingstinct/react-native-healthkit`(16.2.0, 2026-10-12), `react-native-nitro-modules`(0.37.2, 2026-11-03), `react-native-health`(1.19.0, 2024-10-15), `@expo/healthkit`·`expo-healthkit` 없음
- GitHub `kingstinct/react-native-healthkit`: README(16.2.0), `packages/core/src/plugin/index.ts`(entitlement), `apps/example/package.json`(Expo ~54.0.30), 저장소 정보(별 722, push 2026-11-18)
- GitHub `agencyenterprise/react-native-health`: 저장소 정보(별 1,163, 이슈 156, push 2026-04-27)
- Expo: `docs.expo.dev/versions/v58.0.0`(SDK 목록, 2026-09-17 수정), `docs.expo.dev/build-reference/ios-capabilities`(2026-11-02 수정)
- Apple: HealthKit "Authorizing access to health data", "Protecting user privacy", "Setting up HealthKit", `HKQuantityTypeIdentifier`(developer.apple.com 문서 JSON)
- Apple: App Store Review Guidelines 5.1.3 (2026-10-16 갱신)
