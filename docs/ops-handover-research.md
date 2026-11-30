# 심바 명령 넘기기 조사: EAS 빌드·TestFlight, 운영 DB 백업·setup

- 작성: be, 2026-12-01. v2 회고 4장 4번(`docs/retro-v2.md`). **조사와 제안만이다.** 심바가 고르기 전까지는 지금 방식 그대로다.
- **심바 결정 (2026-12-01)**: EAS는 3장 가. 운영 DB 백업과 setup은 이 문서의 추천과 달리 **GitHub Actions에서 전부 자동**. 설계는 [`ops-automation-design.md`](ops-automation-design.md)에 있다.
- 지켜야 할 제약
  - 비밀 값은 채팅, 저장소, 커밋에 두지 않는다.
  - 에이전트는 운영 DB에 쓰지 않는다 (지금 규칙).
  - 권한 설정(Claude Code의 허용 규칙, GitHub·Expo·Supabase의 계정 권한)은 심바만 바꾼다.

## 1. 지금 방식과 v2에서 든 수고

| 일 | 지금 누가, 어떻게 | v2에서 몇 번 |
|---|---|---|
| EAS 빌드 + TestFlight 올리기 | 심바가 맥 터미널에서 `npx eas-cli@27.11.0 build -p ios --profile production --auto-submit` (`mobile/README.md` "TestFlight에 올리는 순서") | 이번 달 무료 15번 중 9번째 (회고 1장) |
| 운영 DB 백업 | 심바가 `pnpm db:prod:backup`. 사람이 치는 터미널(TTY)에서만 돌고, 운영 주소를 화면에 안 보이게 붙여 넣고 `prod`를 친다 (`db/production/connect.ts`, `terminal-input.ts`) | 운영 setup 전마다 |
| 운영 DB setup (마이그레이션 + 시드) | 심바가 `pnpm db:prod:setup`. 백업과 같은 접속 장치 | 3번 (회고 1장) |

TTY 전용으로 만든 이유는 "다른 프로그램(에이전트 포함)이 값을 흘려 넣어 운영 DB에 쓰는 길을 막기 위해서"다 (`terminal-input.ts` 머리말). 넘기기는 이 장치를 풀자는 것이 아니다. **쓰기 권한이 있는 비밀 값을 에이전트가 쥐지 않는 다른 길**을 찾는 것이다.

## 2. 공통: 비밀 값을 어디에 두나

| 보관 위치 | 에이전트가 값을 보나 | 맞는 용도 |
|---|---|---|
| 맥의 키체인(Keychain) | 명령 안에서 `security find-generic-password -s <이름> -w`로 꺼내 환경 변수로만 넘긴다. 화면·로그에 찍지 않는다. **다만 에이전트 프로세스 안에서는 값을 읽을 수 있다** | 권한이 좁은 토큰 (읽기 전용 DB 주소, 빌드만 하는 토큰) |
| 서비스 쪽 비밀 칸 (Expo 서버의 자격 증명, GitHub Actions 환경 비밀, Vercel 환경 변수) | 아니오. 서비스가 실행할 때만 쓴다 | 쓰기 권한이 있는 값 (운영 DB 쓰기 주소, App Store Connect API 키) |
| 저장소, `.env.local`, 채팅 | 금지 | 없음 |

원칙: **권한이 클수록 에이전트에게서 멀리** 둔다. 에이전트가 직접 들고 있어도 되는 것은 "잘못 써도 되돌릴 수 있고, 유출되면 바로 지울 수 있는" 값뿐이다.

## 3. EAS 빌드·TestFlight

### 팀이 맡으려면 필요한 것

- **Expo 접근 토큰 (`EXPO_TOKEN`)**. 환경 변수로 주면 `eas login` 없이 EAS CLI가 돈다 (Expo 문서 "Programmatic access", 2026-11-17 갱신).
  - 두 종류가 있다.
    - 개인 토큰: 심바 대신 움직인다. 쓸 수 있는 계정과 역할을 좁힐 수 있다.
    - **로봇 사용자 토큰**: 사람이 아닌 계정이다. 로그인할 수 없고 프로젝트를 가질 수 없다. 역할(Developer, Release Manager 등)로 권한을 정한다.
  - 유출되면 Expo 대시보드의 Access Token 화면에서 지우면 그 토큰만 막힌다. 심바의 비밀번호는 바꿀 필요가 없다.
- **Apple 쪽 자격 증명은 이미 Expo 서버에 있다.** 배포 인증서, 프로비저닝 프로파일, App Store Connect API 키는 첫 빌드 때 EAS가 만들어 보관했다 (`mobile/README.md` "처음 올리기" 2번). 그래서 토큰만 있으면 `--non-interactive`로 Apple 로그인 없이 빌드와 제출이 된다. 단, 로봇 역할이 이 보호된 자격 증명을 쓸 수 있는지는 **미확인**이다. Release Manager가 필요할 수 있다.

### 위험

1. **무료 빌드 횟수(월 iOS 15번)를 써 버림.** 개발용·시뮬레이터 빌드와 함께 센다. 다 쓰면 그 달에는 TestFlight 90일 갱신도 못 한다.
2. **깨진 빌드가 심바의 아이폰에 감.** 내부 테스트 그룹은 자동 배포라 올리면 바로 업데이트 알림이 간다. 되돌리려면 이전 빌드를 다시 고르거나 새 빌드를 올려야 한다 (빌드 1번을 더 쓴다).
3. **토큰 유출.** 그 토큰의 역할만큼 Expo 프로젝트를 조작할 수 있다 (빌드 횟수 소진, 자격 증명 조회 등). 지우면 끝난다.
4. 운영 서버 주소가 빌드 안에 묶여 있어(`eas.json` production) 잘못된 서버를 부르는 빌드가 나갈 위험은 낮다.

### 선택지

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| **가 (추천)** | **로봇 토큰을 맥 키체인에 두고, fe가 래퍼 스크립트로 빌드한다.** 스크립트가 할 일: ① 표준 검사(`scripts/clean-check/check.ts`)를 통과한 커밋인지 확인 ② 이번 달 남은 빌드 수를 보여 주고 확인받기 ③ 키체인에서 토큰을 꺼내 `eas build … --auto-submit --non-interactive` 실행, 값은 출력하지 않음 | 심바는 리더십 보고에 "올려" 한 마디만. 토큰을 지우면 바로 원래대로 | 에이전트 프로세스 안에서는 토큰을 읽을 수 있다. 그래서 역할을 가장 좁게(빌드·제출만) 둔다 |
| 나 | **EAS Workflows** (`.eas/workflows/*.yml`, Expo 문서 2026-11-30 갱신). `eas workflow:run`이나 GitHub push로 Expo 서버에서 빌드·제출을 돈다 | 토큰이 맥에 없어도 된다(GitHub 연결 로봇이 실행) | push마다 돌면 무료 횟수를 금방 쓴다. 수동으로만 돌게 해도 `eas workflow:run`에 결국 토큰이 필요하다. 무료 요금제의 Workflows 한도는 **미확인** (stack-v2 109행에서 같은 이유로 버림) |
| 다 | 지금 그대로 (심바가 한 줄 실행) | 위험 0 | 심바의 시간. 90일 갱신을 잊을 수 있다 |

추천은 **가**다. 빌드 하나는 되돌릴 수 있는 일이라 2장 원칙("잘못 써도 되돌릴 수 있는 값")에 맞는다. 심바가 할 일:

1. Expo 대시보드에서 로봇 사용자를 만들고 역할을 정한다.
2. 토큰을 만들어 키체인에 넣는다 (`security add-generic-password -s jipbap-expo-robot -a jipbap -w`. 값은 프롬프트에 친다).
3. Claude Code 허용 규칙에 래퍼 스크립트 실행을 더할지 정한다.

fe가 래퍼 스크립트를 만든다.

## 4. 운영 DB 백업·setup

백업(읽기)과 setup(쓰기)은 위험이 전혀 달라서 따로 정한다.

### 4.1 백업 (읽기만)

**필요한 것: 읽기 전용 DB 역할.** Supabase는 로그인할 수 있는 Postgres 역할을 따로 만들 수 있다 (`create role … with login password …`, Supabase 문서 "Postgres Roles"). 백업 전용 역할(예: `jipbap_backup`)에는 우리 앱 표의 `SELECT`만 준다. 이렇게 하면 **DB가 쓰기를 거절한다.** "에이전트는 운영 DB에 쓰지 않는다"를 사람의 약속이 아니라 DB 권한으로 지키게 된다.

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| **가 (추천)** | **읽기 전용 역할의 주소를 맥 키체인에 두고, 에이전트가 `db:prod:backup`을 돌린다.** 백업 스크립트에 키체인 경로를 더하고, 접속 직후 "이 역할은 쓰기 권한이 없다"를 확인한 뒤에만 진행한다 (`has_table_privilege(…, 'INSERT')`가 모두 거짓). setup·restore는 지금처럼 TTY 전용으로 둔다 | setup 전 백업을 팀이 한다. 유출돼도 읽기만 된다 | 읽기만 되어도 유출되면 개인 데이터(식단·설정)가 보인다. 역할 비밀번호는 바꿀 수 있다 |
| 나 | 지금 그대로 (심바가 TTY에서) | 위험 0 | setup할 때마다 심바가 두 번 실행한다 |

확인할 것 (**미확인**, 고르면 be가 개발용 DB에서 먼저 시험한다):

- **RLS.** 우리 표는 RLS가 켜져 있다. 정책이 없는 새 역할로 읽으면 줄이 0개로 보일 수 있다. 백업 역할에 `BYPASSRLS`를 줄 수 있는지, 아니면 읽기 정책을 더해야 하는지 확인해야 한다.
- **연결 풀러.** 새 역할이 세션 모드 풀러 주소(`역할.프로젝트ref`)로 붙는지 확인해야 한다. 문서 예시는 `postgres` 역할뿐이다.
- **역할 만드는 사람.** 역할은 심바가 Supabase SQL 편집기에서 만든다. 권한 변경은 심바 몫이기 때문이다. be는 SQL을 준비해 넘긴다.

### 4.2 setup (마이그레이션 + 시드, 쓰기)

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| **가 (추천, 지금은)** | **지금 그대로.** 심바가 TTY에서 `db:prod:setup`. 팀은 그 전후 일(백업 4.1, 개발 DB 적용, 배포 점검)을 맡는다 | 쓰기 비밀이 에이전트 근처에 없다. 규칙 그대로 | 심바가 setup마다 한 번 실행한다 (v2에서 3번) |
| 나 | **GitHub Actions 환경(`production`) + 심바 승인.** 운영 쓰기 주소를 GitHub의 환경 비밀에 둔다. 에이전트는 수동 실행(`workflow_dispatch`)만 누르고, 심바가 GitHub에서 "승인"해야 그 작업이 비밀을 받아 돈다. 이 저장소는 public이라 무료 요금제에서도 필수 승인자를 쓸 수 있다 (GitHub 문서: Free·Pro·Team은 public 저장소에서만 필수 승인자 가능) | 에이전트가 쓰기 비밀을 보지 않는다. 쓰는 것은 CI이고 승인은 심바라 규칙과 맞다. 심바는 클릭 한 번 | **public 저장소라 실행 기록이 공개된다.** 비밀은 가려지지만 스크립트가 무엇을 출력하는지 조심해야 한다. 워크플로 파일을 고쳐 비밀을 빼내는 길이 있어서, 그 환경을 main 브랜치만 쓰게 묶어야 한다. 처음 설정이 가장 많다 |
| 다 | 배포(Vercel 빌드) 때 자동 마이그레이션 | 손이 안 간다 | 승인 없이 운영 DB를 바꾸고 되돌리기 어렵다. **버림** |

추천은 **지금은 가, setup이 잦아지면 나**다. v2의 setup 3번은 클릭 한 번 아끼자고 새 경로(CI 비밀, 공개 실행 기록)를 늘릴 만큼 많지 않다. v3에서 마이그레이션이 많아지면 나를 다시 꺼낸다.

## 5. 고르면 생기는 일 (요약)

| 고른 것 | 심바가 할 일 (권한·비밀) | 팀이 할 일 |
|---|---|---|
| 3 가 (빌드) | Expo 로봇 만들기·역할 정하기, 토큰을 키체인에 넣기, 허용 규칙 정하기 | fe: 래퍼 스크립트 (표준 검사 통과 확인, 남은 빌드 수, `--non-interactive`) |
| 4.1 가 (백업) | Supabase에서 읽기 전용 역할 만들기(be가 SQL 준비), 주소를 키체인에 넣기 | be: 개발 DB에서 RLS·풀러 시험, 백업 스크립트에 키체인 경로와 "쓰기 권한 없음" 확인 추가 |
| 4.2 나 (setup, 나중) | GitHub 환경과 승인자 설정, 환경 비밀 넣기 | be: 워크플로 파일, 출력 점검 |

## 6. 미확인 목록

- Expo 로봇 역할(Developer / Release Manager)마다 Expo 서버에 보관한 iOS 자격 증명으로 제출까지 되는지.
- EAS Workflows의 무료 요금제 한도.
- Supabase 새 역할에 `BYPASSRLS`를 줄 수 있는지, 세션 모드 풀러로 붙는지.

## 출처

- Expo, Programmatic access (2026-11-17 갱신). https://docs.expo.dev/accounts/programmatic-access/
- Expo, Get started with EAS Workflows (2026-11-30 갱신). https://docs.expo.dev/eas/workflows/get-started/
- GitHub Docs, Deployments and environments (필수 승인자의 요금제 조건, 승인 전에는 환경 비밀을 받지 못함). https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
- Supabase Docs, Postgres Roles. https://supabase.com/docs/guides/database/postgres/roles
- 저장소 안: `mobile/README.md` "TestFlight에 올리는 순서", `db/production/connect.ts`·`terminal-input.ts`·`backup.ts`, `docs/stack-v2.md` 101~109행.
