# qa 개발 환경 스크립트 (B3-61)

qa가 개발 환경에서 시나리오를 돌릴 때 쓰는 표준 스크립트다. QA3-01 6절의 `run-api.ts setup|delete`와 `drive.zsh`가 하던 일을 옮겼다.

- **원본**: 저장소 밖 임시 폴더에 있던 qa 스크립트는 2026-12-11에 이 PC의 임시 폴더(`$TMPDIR`, `/private/tmp`)에서 찾지 못했다. 그래서 qa 보고서(`docs/qa-report-v3.md` QA3-01 2·6절)의 설명과 섞임 검사(`scripts/mixing-e2e/check.ts`)의 준비 부분을 보고 다시 만들었다. 원본이 다른 곳에 남아 있는지는 **미확인**이다.
- **닿는 곳**: 이 PC의 E2E 서버(`127.0.0.1:3100`)와 E2E용 로컬 DB(`127.0.0.1:54329`, 뜰 때마다 빈 메모리 DB)뿐이다. 다른 주소는 거절한다(`target.ts`). 서버는 빈 `ANTHROPIC_API_KEY`로 떠서 실제 Claude를 부르지 않는다. 개발·운영 Supabase에는 닿을 칸이 없다.
- **잠금**: `drive.ts`는 테스트 잠금(`scripts/test-lock.ts`) 안에서 돈다. 잠금 밖에서 부르면 스스로 잡는다. Maestro·섞임 검사와 같은 포트·시뮬레이터를 쓰기 때문이다.
- **Node 26**: `source ~/.nvm/nvm.sh; nvm use 26`

## 계정

| | 계정 | 상태 |
|---|---|---|
| X | E2E 고정 계정 `e2e@example.com` (`db/e2e/account.ts`) | 승인됨·관리자·AI 켜짐. `setup`이 AI 동의(받는 버전 중 가장 새 것, 사진 포함)와 몸 정보 동의 ①·②를 한다 |
| Y | `qa-y@example.com` | 이메일 신청 → X가 승인. AI 꺼짐 |
| Z | `qa-z@example.com` | 신청만 (승인 대기) |

비밀번호는 `accounts.ts`의 `QA_ACCOUNTS`에 있다. E2E용 로컬 DB에만 생기는 개발 전용 값이다.

`setup`은 세 사람의 세션 쿠키를 `$TMPDIR/jipbap-qa-env/accounts.json`에 남긴다. qa의 확인 스크립트는 이 파일의 쿠키를 다시 쓰면 된다. 그러면 로그인 횟수 제한(10분에 10번)에 걸리지 않는다.

## 쓰는 법

먼저 서버를 빌드한다: `pnpm build`. `drive.ts`는 빌드하지 않는다.

```sh
# 단계를 적은 순서대로 돈다
node scripts/qa-env/drive.ts db server=2026-12-06 setup server=2026-12-08 wait
```

| 단계 | 하는 일 |
|---|---|
| `db` | E2E용 로컬 DB를 띄운다 (빈 DB + X와 시드) |
| `server=<날짜>` | E2E 서버를 그 "오늘"(`E2E_TODAY`)로 띄운다. 이미 떠 있으면 끄고 다시 띄운다. **오늘 날짜 바꾸기**가 이것이다 |
| `server=<날짜>,ai=<파일>` | 위 + 가짜 AI 대본(`E2E_AI_SCRIPT`, 예: `e2e/ai-scripts/qa3-01.json`) |
| `setup` · `delete` · `status` | X·Y·Z 준비 · Y·Z 지우기(앱의 계정 삭제 주소) · `/api/me` 상태 |
| `app=<app.app>` | 시뮬레이터(`DEVICE`, 기본 iPhone SE (3rd generation))에 앱을 설치한다 |
| `maestro=<흐름.yaml>` | 그 흐름을 돈다. 실패하면 거기서 멈춘다. `DEVICE`가 이름이면 `app=`·`maestro=` 모두 UDID로 바꿔 쓴다(가장 새 iOS 런타임의 그 이름 또는 "그 이름 26.3", `mobile/scripts/maestro.sh`와 같음) |
| `run=<명령>` | zsh로 명령을 돈다 (위젯 저장소 복사, 확인 스크립트 등). 실패하면 멈춘다 |
| `wait` | Ctrl+C까지 서버·DB를 띄워 둔다 (손으로 볼 때) |

끝나면(실패·Ctrl+C 포함) 띄운 서버·DB를 끈다. DB는 메모리라 남는 것이 없다.

### 시뮬레이터 앱

지금 JS를 끼운 시뮬레이터 앱은 `mobile/scripts/maestro.sh`가 만든다. 흐름 하나를 한 번 돌리면 `$TMPDIR/jipbap-maestro/app-plain/app.app`에 남는다. 그 경로를 `app=`에 준다. 앱 번들은 서버 주소 `http://127.0.0.1:3100`으로 묶여 있다.

### 예: QA3-01 `drive.zsh`와 같은 순서

```sh
node scripts/qa-env/drive.ts \
  db server=2026-12-06 setup \
  server=2026-12-08 \
  app=$TMPDIR/jipbap-maestro/app-plain/app.app \
  maestro=qa/x-then-out.yaml \
  run='xcrun simctl get_app_container booted com.jhs851.jipbap groups' \
  maestro=qa/y-in.yaml \
  delete
```

`x-then-out.yaml`·`y-in.yaml`은 qa가 그 시나리오에 맞게 쓰는 흐름이다(원본은 남아 있지 않다).

### 계정만 따로

서버·DB가 이미 떠 있으면(`drive.ts … wait`를 다른 창에 띄워 둔 경우) 계정 단계만 부를 수 있다.

```sh
node scripts/qa-env/accounts.ts setup
node scripts/qa-env/accounts.ts status
node scripts/qa-env/accounts.ts delete
```

## 하지 않는 것

- 실제 Claude 확인. 그것은 개발 시험 계정 `~/jipbap-dev`와 심바 허락으로 따로 한다.
- 개발·운영 Supabase의 계정 준비. 이 스크립트는 E2E용 로컬 DB만 안다.
- 섞임 검사 본문. 그것은 `node scripts/mixing-e2e/run.ts`다.
