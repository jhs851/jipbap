# 운영 자동화 설계: CI, 자동 백업·마이그레이션·배포, EAS 래퍼

- 작성: be, 2026-12-01. **설계만이다.** 구현과 설정은 심바가 이 문서를 승인한 뒤에 한다.
- 앞선 조사: `docs/ops-handover-research.md`

## 0. 심바 결정 (2026-12-01)

1. **EAS 빌드·TestFlight**: 로봇 토큰을 맥 키체인에 두고, fe가 래퍼 스크립트로 빌드한다 (조사 문서 3장 가). 필요한 것은 8장에 있고, fe 몫이다.
2. **운영 DB 백업과 setup은 GitHub Actions에서 전부 자동으로 한다.** main에 push하고 검사가 통과하면, 승인 없이 백업 → 마이그레이션 → 배포가 이어서 돈다.

조사 문서에서 추천했던 "setup은 지금처럼 심바가"와 "GitHub 환경 승인"은 이 결정으로 대체한다.

**승인과 구현 (2026-12-01, 심바)**
- 이 설계를 승인했다. 다만 **파괴적 SQL도 멈추지 않는다.** 백업이 성공하면 자동으로 적용하고, plan은 경고만 남긴다 (4.1).
- 백업은 age로 암호화한 artifact를 90일 보관한다 (3.1 가).
- 배포는 배포 훅 + 커밋 확인으로 한다 (5.1 가).
- 사람이 남는 곳은 워크플로·운영 접속 코드의 변경(5.4)뿐이다.
- 구현 파일: `.github/workflows/pipeline.yml`, `db/ci/`, `scripts/clean-check/check.ts --here`, `scripts/deploy-check/check.ts --strict`.
- 심바가 할 일 순서: [`ops-setup-simba.md`](ops-setup-simba.md).

## 1. 전체 흐름

main에 push가 들어오면 워크플로 `.github/workflows/pipeline.yml` 하나가 아래 작업을 차례로 돌린다. 앞 작업이 실패하면 뒤 작업은 돌지 않는다 (`needs`).

```
push(main)
  ├─ check-root ─┐
  ├─ check-mobile ┼─(셋 다 통과)→ plan ─→ backup ─→ migrate ─→ deploy ─→ verify
  └─ check-ext ──┘                 │                  │            │
                     파괴적 SQL은 경고만      실패하면 배포 안 함   main 끝이 이 커밋이 아니면 건너뜀
```

| 작업 | 하는 일 | 비밀 | 실패하면 |
|---|---|---|---|
| check-root / check-mobile / check-ext | 표준 검사의 단계들 (2장) | 없음 | 여기서 끝. 운영은 그대로 |
| plan | 운영 DB에서 적용된 마지막 마이그레이션을 **읽고**, 이번에 적용할 마이그레이션 목록을 만들고, 파괴적 SQL을 찾는다 (4.1) | 운영 DB 주소 | 운영은 그대로. 알림 (6장) |
| backup | 운영 DB 백업 → age로 암호화 → artifact 업로드 (3장) | 운영 DB 주소 | 마이그레이션·배포를 하지 않는다 |
| migrate | 적용할 마이그레이션이 있으면 적용하고, 시드를 넣는다 (지금 `db:prod:setup`과 같은 일). 없으면 건너뛴다 | 운영 DB 주소 | 한 트랜잭션이라 아무것도 바뀌지 않는다 (4.2). 배포를 하지 않는다 |
| deploy | main의 끝이 이 커밋인지 확인한 뒤 Vercel 배포 훅을 부르고, 배포가 끝날 때까지 기다린다 (5.1) | 배포 훅 주소 | 운영 코드는 이전 그대로. 알림 |
| verify | 운영 주소에 배포 점검(`scripts/deploy-check`)을 돌려 상태 코드와 noindex를 본다 | 없음 | 알림. 되돌리기는 사람이 한다 (7장) |

- **구현에서 묶은 것**: plan, backup, migrate는 작업 `database` 하나의 단계로 묶었다. 설치가 한 번이고, 운영 DB 비밀을 받는 작업이 하나로 줄어든다. 앞 단계가 실패하면 뒤 단계는 돌지 않는다. 수동 실행(`workflow_dispatch`)은 환경 `staging`(개발용 DB)에서 `database`까지만 돈다. main push의 운영 단계는 저장소 변수 `JIPBAP_PIPELINE_PRODUCTION`이 `on`일 때만 돈다.
- **한 번에 하나**: `concurrency: { group: production, cancel-in-progress: false }`. 운영에 닿는 실행은 순서대로 하나씩 돈다. 앞의 실행을 중간에 끊지 않는다.
- **마이그레이션은 배포보다 먼저다.** 그래서 잠깐 동안 **이전 코드가 새 스키마로** 돈다. 이게 안전하려면 마이그레이션이 "더하기만" 해야 한다 (새 표, 새 열, 기본값이 있는 열). 파괴적 SQL은 자동으로 막지 않으므로(4.1) be가 마이그레이션을 "더하기 → 코드 배포 → 나중에 빼기"로 나눠 이것을 지킨다. 지금까지의 마이그레이션 15개 중 4.1 목록에 걸리는 것은 없다 (2026-12-01 grep. `UPDATE`는 모두 `WHERE`가 있고, `DELETE`는 외래 키의 `ON DELETE`뿐이다). 그래서 이 검사를 처음부터 켜도 지금까지와 같은 배포가 막히지 않는다.

## 2. CI: GitHub에서 표준 검사 돌리기

- **러너**: GitHub의 `ubuntu-latest` 표준 러너. 이 저장소는 public이라 **표준 러너는 무료이고 시간 한도가 없다** (GitHub 문서 "GitHub Actions billing": "The use of standard GitHub-hosted runners is free … In public repositories"). macOS 러너는 쓰지 않는다. jest-expo의 iOS 설정(`jest-expo/ios`)은 Node 안에서 도는 JS 테스트라 리눅스에서도 돈다. 리눅스에서도 512개가 모두 통과했다 (2026-12-01 실행 46538874644, jest 64초).
- **같은 검사 목록을 쓴다.** `scripts/clean-check/check.ts`의 `CHECK_STEPS`가 검사 목록의 원본이다.
  - CI에는 `--here --only <root|mobile|extension>` 같은 모드를 더한다. 이 모드는 worktree, 잠금, 설치를 하지 않는다. CI는 이미 깨끗한 체크아웃이기 때문이다.
  - 그래서 맥과 CI가 같은 단계를 돈다. 단계를 바꿀 때 고칠 곳이 하나다.
- **설치**: `pnpm/action-setup`(`packageManager`를 읽어 pnpm 12.23.0), `actions/setup-node`(Node 26.13.1, pnpm 저장소 캐시) 다음 `pnpm install --frozen-lockfile`. CI에서는 설치가 이 한 번뿐이라 12/1 같은 공용 링크 문제가 없다.
- **작업을 셋으로 나눠 동시에 돌린다** (root, mobile, extension).

| 작업 | 단계 | 걸리는 시간 (추정) |
|---|---|---|
| check-root | typegen, tsc, biome, next build, vitest | 4~6분. 이 맥에서 vitest 167초, build 10초 (2026-12-01 표준 검사) |
| check-mobile | tsc, jest | 3~4분. 이 맥에서 jest 126초 |
| check-ext | tsc, biome, vitest | 1~2분 |

  - 설치는 작업마다 캐시가 있으면 30초~1분이다.
  - 셋이 동시에 도니 검사 전체는 **약 6~8분**으로 본다. 운영 단계(백업·마이그레이션·배포 대기·점검)를 더하면 push부터 배포 끝까지 **약 10~15분**이다. 추정이라 첫 실행 뒤 이 표를 고친다.
- **PR과 다른 브랜치**: 같은 검사를 `pull_request`에서도 돌린다 (비밀 없는 작업만). 운영 작업은 `push` + `refs/heads/main`일 때만 돈다.

## 3. 암호화 백업

### 3.1 보관 위치 비교

이 저장소는 public이다. public 저장소는 누구나 읽기 권한이 있고, artifact는 읽기 권한이 있으면 받을 수 있다 (GitHub 문서 "Downloading workflow artifacts": "Read access to the repository is required"). 그래서 **평문 백업을 artifact로 올리면 공개와 같다.**

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| **가 (추천)** | **심바의 age 공개 키로 암호화해 이 저장소의 artifact로 올린다.** 공개 키는 저장소 변수(비밀 아님)에 둔다. CI는 암호화만 할 수 있고 풀 수 없다 | 새 저장소·새 토큰이 없다. 누가 받아도 심바의 비밀 키 없이는 못 연다. 보관 기간은 1~90일로 정할 수 있다 | 90일보다 오래 두려면 심바가 내려받아 둬야 한다. 비밀 키를 잃으면 백업도 못 쓴다 |
| 나 | 비공개 저장소(예: `jipbap-backups`)에 커밋으로 보낸다. 그 저장소에 쓸 수 있는 토큰(배포 키)이 비밀로 하나 더 필요하다 | 기간 제한이 없다 | **평문이 git 기록에 영원히 남는다** (지우기 어렵다). 토큰이 새면 전부 읽힌다. GitHub 계정 하나가 뚫리면 같이 뚫린다 |
| 다 | 가 + 나 (암호화해서 비공개 저장소에) | 기간 제한 없음, 암호화 | 설정이 가장 많다. 지금 규모에는 과하다 |

- **추천은 가.** gpg 대신 age를 쓴다.
  - age는 키가 한 줄이고 명령이 단순하다 (`age -r <공개 키>`로 암호화, `age -d -i <비밀 키 파일>`로 풀기. age README).
  - Ubuntu 22.04 이후는 `apt install age`, 맥은 `brew install age`로 설치한다.
- **암호화하는 것**: 백업 폴더(`manifest.json` + 표마다 `<표>.json`, `db/backup/backup-data.ts`)를 tar로 묶어 age로 암호화한다. 이름은 `<대상>-<한국 시각>-<커밋 7자리>.tar.gz.age`이다. 대상은 운영이면 `production`, 수동 시험이면 `staging`이다 (예: `production-2026-12-01_112843-b6b9c79.tar.gz.age`). 평문 파일은 러너 디스크에서 바로 지운다. 러너는 작업이 끝나면 버려진다.
- **보관 기간**: artifact는 **90일**(public 저장소의 최대)로 둔다 (GitHub 문서 "artifact and log retention": public은 1~90일, 기본 90일).
  - 오래 둘 백업은 심바가 맥에 받아 둔다. 지금 `~/jipbap-backups/`와 같은 자리다.
  - 실행 기록(run)을 지우면 그 artifact도 지워진다. 실행 기록은 지우지 않는다.
- **비밀 키 보관**: 심바가 `age-keygen -o ~/jipbap-backups/age-key.txt`로 만들고(권한 600), 비밀번호 관리자에도 한 벌 둔다. 저장소, 채팅, CI에는 두지 않는다. 비밀 키를 잃으면 그 뒤로 새 키를 만들 때까지 자동 백업은 쓸 수 없는 파일이 된다.

### 3.2 복원

복원 도구는 지금 그대로 쓴다. 바뀌는 것은 "백업 폴더를 어디서 얻나"뿐이다.

1. 받기: `gh run download <실행 번호> -n production-….tar.gz.age`. 또는 GitHub 실행 화면에서 내려받는다.
2. 풀기: `age -d -i ~/jipbap-backups/age-key.txt production-….tar.gz.age | tar -xz -C ~/jipbap-backups/`. 그러면 `~/jipbap-backups/production-<시각>-<커밋>/`이 생긴다.
3. 넣어 보기 (개발용 DB): `pnpm db:restore:dev ~/jipbap-backups/production-<시각>-<커밋> --yes`. 운영 백업이 제대로인지 확인한다.
4. 운영에 넣기: `pnpm db:prod:restore ~/jipbap-backups/production-<시각>-<커밋>`. **지금처럼 심바가 TTY에서만** 한다. 운영의 지금 상태를 먼저 백업하고, `restore`를 직접 쳐야 진행한다.

- 운영 복원은 자동화하지 않는다. 데이터를 통째로 바꾸는 일이라 사람이 한다.
- 받기·풀기는 비밀 키가 심바의 맥에만 있으므로 심바가 한다. 팀은 3번(개발용 DB에 넣어 보기)을 맡을 수 있다. 심바가 풀어 둔 폴더 경로를 받으면 된다.

## 4. 자동 마이그레이션의 안전장치

### 4.1 파괴적 SQL은 경고만 한다 (plan 단계)

- **"이번에 적용할 마이그레이션"을 정하는 법**: DB의 `drizzle.__drizzle_migrations`에서 마지막 `created_at`을 읽는다. 그보다 뒤인 `db/migrations/meta/_journal.json` 항목의 SQL 파일이 이번 대상이다. drizzle 마이그레이터가 판단하는 방식과 같다 (`drizzle-orm/pg-core/dialect.js`의 `migrate`, 구현 `db/ci/pending-migrations.ts`).
- **경고하는 SQL** (대소문자 무시, 주석 제외. 구현 `db/ci/destructive-sql.ts`):
  - `DROP TABLE`, `DROP COLUMN`, `DROP SCHEMA`, `DROP TYPE`
  - `TRUNCATE`
  - `DELETE FROM`
  - `ALTER COLUMN … TYPE`, `ALTER COLUMN … SET NOT NULL`
  - `RENAME`
  - `UPDATE`로 시작하는 문장 중 `WHERE`가 없는 것
- **멈추지 않는다 (2026-12-01 심바 결정).** GitHub 실행 화면에 `::warning`으로 남기고, 백업이 성공하면 그대로 적용한다. 데이터를 잃었으면 그 실행의 백업(3.2)으로 복원한다.
- be가 할 일: 파괴적 변경이 필요한 일(열 이름 바꾸기 등)은 "더하기 → 코드 배포 → 나중에 빼기" 두 단계로 나눈다. 1장의 "이전 코드가 새 스키마로 잠깐 돈다"가 깨지지 않게 하기 위해서다.

### 4.2 백업이 성공해야 마이그레이션한다

- migrate 작업은 `needs: backup`이다. 백업이 성공하고 artifact 업로드까지 끝나야 돈다.
- **적용할 마이그레이션이 없어도 백업은 한다.** 시드도 운영 DB에 쓰기 때문이다 (새 시드 재료·레시피를 넣는다).
- 마이그레이션은 drizzle이 **대기 중인 것 전부를 한 트랜잭션으로** 적용한다 (`dialect.js` 60행 `session.transaction`). 중간에 실패하면 하나도 적용되지 않는다. 시드는 지금 `db:prod:setup`과 같이 따로 돈다. 시드가 실패해도 마이그레이션은 이미 적용된 상태로 남는다. 그 경우도 배포하지 않고 알린다. 시드는 "없는 것만 넣기"라 다시 돌려도 안전하다.
- 접속 확인은 지금 `db/production/target.ts`의 검사를 그대로 쓴다: 세션 모드 풀러 주소만 받고, 개발용 프로젝트 ref면 거절한다.

## 5. 배포와 공개 저장소 보안

### 5.1 Vercel 자동 배포와 맞추기

지금은 Vercel이 main push마다 바로 배포한다. 그대로 두면 마이그레이션보다 배포가 먼저 끝날 수 있다. 그래서 자동 배포를 끄고 CI가 배포를 부른다.

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| **가 (추천)** | `vercel.json`에 `"git": { "deploymentEnabled": { "main": false } }`를 넣는다 (Vercel 문서 "Git Configuration", 2026-08-25). CI의 deploy 작업이 **배포 훅**(Settings > Git > Deploy Hooks, main 브랜치)을 POST로 부른다 (Vercel 문서 "Deploy Hooks", 2026-09-16) | 비밀이 훅 주소 하나다. 훅 주소로는 "main을 배포"만 할 수 있다 | 훅은 "main의 최신"을 배포하지 "이 커밋"을 배포하지 않는다 → 아래 확인으로 막는다 |
| 나 | `VERCEL_TOKEN`으로 Vercel CLI `vercel deploy --prod`를 부른다 | 정확히 이 커밋을 배포한다 | Vercel 토큰은 계정 전체 권한에 가깝다. 새면 피해가 크다 |

- **가의 커밋 확인**: deploy 작업은 훅을 부르기 직전에 `git ls-remote origin refs/heads/main`이 자기 커밋과 같은지 본다.
  - 다르면 배포하지 않고 끝낸다 (성공 처리). 더 새 push의 실행이 이어서 같은 순서로 배포한다 (`concurrency`가 줄 세운다).
  - 그래서 검사를 통과하지 않았거나 마이그레이션 전인 커밋이 배포되지 않는다.
- **배포를 기다리는 법**: Vercel이 그 커밋에 남기는 상태(`gh api repos/…/commits/<sha>/status`의 Vercel 항목)가 success가 될 때까지 최대 15분 기다린다. 지금 사람이 확인하던 방법과 같다.
- **확인됨**: `deploymentEnabled: false`인 main에서도 배포 훅이 돈다. 첫 운영 실행(46560922157)에서 훅 전에는 커밋의 Vercel 상태가 없었고, 훅을 부르고 9초 뒤 pending, 35초 뒤 success가 됐다.

### 5.2 비밀 두는 곳

| 비밀 | 어디 | 누가 쓰나 |
|---|---|---|
| `PROD_DATABASE_URL` (운영 DB, 세션 모드 풀러) | GitHub 환경 `production`의 환경 비밀 | plan, backup, migrate |
| `VERCEL_DEPLOY_HOOK_URL` | 같은 환경 비밀 | deploy |
| `AGE_RECIPIENT` (age **공개** 키) | 저장소 변수 (비밀 아님) | backup |

- **환경 `production`은 main 브랜치만 쓰게 묶는다** (Deployment branches: Selected → `main`). 다른 브랜치나 PR에서 이 환경을 부르면 GitHub이 막는다. 필수 승인자는 두지 않는다 (전부 자동 결정).
- 운영 작업 셋(plan, backup, migrate)과 deploy만 `environment: production`을 단다. 검사 작업은 비밀이 없다.

### 5.3 fork PR, 토큰, 로그

- **fork PR에는 비밀이 가지 않는다.** `pull_request` 이벤트는 fork에서 오면 비밀을 넘기지 않고, `GITHUB_TOKEN`도 읽기 전용이다 (GitHub 문서 "Events that trigger workflows"). 처음 기여하는 사람의 PR은 관리자가 승인해야 워크플로가 돈다.
- **`pull_request_target`, `workflow_run`은 쓰지 않는다.** 비밀에 닿는 특권 이벤트다 (GitHub 문서 "Secure use reference").
- `permissions:`는 워크플로 맨 위에 `contents: read`만 둔다. 알림 이슈를 만드는 작업에만 `issues: write`를 준다.
- **외부 액션은 전체 커밋 SHA로 고정한다.** 예: `actions/checkout@<40자리 sha>`. 태그는 옮겨질 수 있다 (같은 문서).
- **로그에 주소·데이터를 찍지 않는다**
  - DB 주소는 환경 변수로만 넘긴다. 스크립트는 주소를 출력하지 않는다. 지금 `db/production`도 프로젝트 ref만 보인다.
  - 주소에서 뽑은 값(호스트, 비밀번호)을 변수로 쓰면 `::add-mask::`로 가린다. GitHub의 가리기는 정확히 같은 글자만 가리기 때문이다 (Secure use reference).
  - 백업 단계는 표 이름과 행 수만 출력한다. 행 내용은 출력하지 않는다.
  - 배포 점검(verify)은 상태 코드와 noindex만 출력한다. 응답 본문은 artifact로도 올리지 않는다. 운영 식단 데이터가 들어 있어서다.
  - 실패 알림 이슈에는 단계 이름, 커밋, 실행 링크만 적는다. 오류 원문을 붙이지 않는다. 오류 원문에 주소가 섞일 수 있어서다.

### 5.4 워크플로를 고쳐 비밀을 빼내는 길

비밀은 "main에서 도는 워크플로"가 받는다. 그래서 **main에 push할 수 있는 누구든** 워크플로 파일을 고쳐 비밀을 출력하게 만들 수 있다. 이 저장소에서 main에 push하는 것은 심바의 계정, 그리고 그 계정으로 push하는 에이전트다.

GitHub 쪽 장치로 이 길을 완전히 막기는 어렵다.
- 파일 경로로 push를 막는 규칙(push ruleset의 "Restrict file paths")은 문서상 private·internal 저장소용이다.
- CODEOWNERS 검토는 PR을 거칠 때만 효과가 있다.
- 그래서 경계를 세 겹으로 둔다.

1. **에이전트가 그 파일을 못 고치게 한다 (심바가 설정).** Claude Code 권한에서 `.github/**`, `db/production/**`, `vercel.json`, `scripts/clean-check/**`의 수정을 막는다 (deny 규칙). 이 파일들을 바꿀 일이 생기면 팀이 제안하고, 심바가 직접 고치거나 그때만 허용한다.
2. **push 전 확인 (리더십).** push 순서에 `git diff origin/main..<SHA> -- .github db/production vercel.json`이 비어 있는지 보는 줄을 더한다. 비어 있지 않으면 push하지 않고 심바에게 보인다. "push 해라" 규칙은 그대로다.
3. **피해 줄이기.**
   - 비밀은 셋뿐이다: DB 주소, 훅 주소, 공개 키.
   - 새어 나갔다고 의심되면 바꾸는 순서를 README에 적는다: Supabase DB 비밀번호 재설정 → 환경 비밀 갱신 → 훅 지우고 다시 만들기.
   - 로그에 비밀이 찍혔으면 그 실행 기록을 지우고 비밀을 바꾼다 (GitHub 문서의 권고).

## 6. 실패 알림

- GitHub은 실패한 워크플로를 실행한 사람에게 메일을 보낸다. push한 계정이 심바의 계정이라 심바가 받는다. 계정의 알림 설정에서 Actions 알림이 켜져 있어야 한다.
- 더해서, 운영 작업이 실패하면 그 작업이 이슈를 하나 연다. 제목은 `파이프라인 멈춤 (<환경>): <단계> (<커밋 7자리>)`, 본문은 실행 링크와 "운영 상태: 마이그레이션 적용 안 됨 / 배포 안 됨" 같은 한 줄이다. 리더십은 세션을 시작할 때 열린 이슈를 본다.
- 단계별로 운영이 어떤 상태로 남는지 (팀이 알릴 내용)

| 멈춘 곳 | 운영 DB | 운영 코드 |
|---|---|---|
| 검사 | 그대로 | 그대로 |
| plan | 그대로 | 그대로 |
| backup | 그대로 | 그대로 |
| migrate (마이그레이션) | 그대로 (트랜잭션 되돌림) | 그대로 |
| migrate (시드) | 새 스키마 + 시드 일부일 수 있음 | 그대로 (새 스키마는 더하기만이라 이전 코드가 돈다) |
| deploy | 새 스키마 | 그대로 → 다시 돌리면 배포 |
| verify | 새 스키마 | 새 코드. 문제가 있으면 7장의 되돌리기 |

## 7. 기존 규칙과의 관계

- **"에이전트는 운영 DB에 쓰지 않는다"는 이렇게 바꾼다.** "에이전트는 운영 DB 비밀을 보지 않고 운영 DB에 직접 접속하지 않는다. 운영 DB에 쓰는 것은 main push 뒤의 CI뿐이다."
  - 에이전트의 push가 곧 운영 쓰기의 방아쇠가 된다. 그래서 **push는 지금처럼 리더십·심바의 "push 해라"가 있을 때만** 하고, push 전에 5.4의 확인을 한다.
- **README 5-6 "배포 전후 점검과 되돌리기"는 이렇게 바뀐다.**
  - 전·후 점검: verify 작업이 배포 뒤마다 돈다. 사람이 `--out before.json`을 미리 남기던 일은 없어진다. 직전 배포와의 본문 비교(`--compare`)는 운영 데이터가 들어 있어 CI에 남기지 않는다. 큰 배포(화면 걷어내기 같은 것) 때만 지금처럼 사람이 맥에서 돌린다.
  - 되돌리기
    - 코드: 지금처럼 Vercel에서 이전 배포를 Promote to Production 한다. Instant Rollback도 된다. 그다음 저장소에 `git revert` 커밋을 push하면 CI가 다시 정상 순서로 돈다.
    - DB: 3.2의 복원을 심바가 한다.
  - 운영 setup·백업을 심바가 직접 돌리는 일은 평소에는 없어진다. 복원 때만 남는다.
- **`db:prod:*` 명령은 남긴다.** 사람 경로(TTY)는 그대로 두고, CI 경로를 따로 만든다.
  - CI 경로는 GitHub Actions 안(`GITHUB_ACTIONS=true`, `GITHUB_REF=refs/heads/main`)에서만, 환경 변수 `PROD_DATABASE_URL`로 접속한다.
  - TTY 장치(`terminal-input.ts`)는 풀지 않는다. 맥에서 에이전트가 CI 경로를 흉내 내지 못하도록 CI 경로는 `CI`·`GITHUB_ACTIONS` 등의 표시를 확인한다. 다만 이 표시는 흉내 낼 수 있으므로 **진짜 경계는 "에이전트가 운영 주소를 모른다"는 것**이다 (5.2).

## 8. EAS 래퍼 스크립트에 필요한 것 (fe 몫)

| 항목 | 내용 |
|---|---|
| 토큰 | Expo **로봇 사용자** 토큰. 키체인 항목 이름 `jipbap-expo-robot`(서비스), 계정 `jipbap`. 스크립트는 `security find-generic-password -s jipbap-expo-robot -a jipbap -w`로 꺼내 `EXPO_TOKEN` 환경 변수로만 EAS CLI에 넘긴다. 출력·파일 저장 금지 |
| 로봇 역할 | Developer로 시작한다. Expo 서버에 보관된 iOS 배포 자격 증명과 App Store Connect API 키로 제출까지 되는지 첫 실행에서 확인하고, 안 되면 심바가 Release Manager로 올린다 (**미확인**) |
| 명령 | `npx eas-cli@27.11.0 build -p ios --profile production --auto-submit --non-interactive` (`mobile/` 안, Node 26.13.1). 버전은 `mobile/README.md`와 같게 고정 |
| 빌드 전 확인 | ① 빌드할 커밋이 표준 검사를 통과했는지 (`node scripts/clean-check/check.ts --ref <sha>`의 결과, 또는 CI에서 그 커밋의 check 작업이 success인지) ② 작업 트리가 그 커밋과 같은지 (EAS는 작업 트리를 올린다. 커밋 안 된 변경이 있으면 멈춤) ③ 이번 달 남은 iOS 빌드 수를 보여 주고 `y`를 받기 (`eas build:list`로 이번 달 빌드를 센다. 무료 월 15번) |
| 출력 | 빌드 링크와 결과만. 토큰, Apple 계정 정보는 찍지 않는다. 결과는 `--json` 출력의 빌드 id로 `eas build:view <id> --json`을 다시 읽어 판정한다 (`--auto-submit`이면 `--json`이 큐 시점 값 `IN_QUEUE`로 남는다. 빌드 7 `147b430f`에서 겪음, 2026-12-09 고침) |
| 하지 않는 것 | 개발용·시뮬레이터 빌드는 이 래퍼에 넣지 않는다 (횟수를 따로 센다). TestFlight 그룹 설정·테스터 변경은 하지 않는다 |
| 심바가 할 일 | Expo 대시보드에서 로봇 만들기, 역할 정하기, 토큰 만들어 키체인에 넣기 (`security add-generic-password -s jipbap-expo-robot -a jipbap -w`, 값은 프롬프트에), Claude Code 허용 규칙에 래퍼 실행 더하기 |
| 유출 때 | Expo 대시보드에서 그 토큰을 지운다. 심바의 비밀번호는 바꿀 필요가 없다 |

## 9. 역할 나누기

| 일 | 심바 | 팀 |
|---|---|---|
| age 키 | `age-keygen`으로 키 만들기, 비밀 키 보관(맥 + 비밀번호 관리자), 공개 키를 저장소 변수 `AGE_RECIPIENT`에 넣기 | 없음 (공개 키 값도 팀이 받지 않아도 된다) |
| GitHub | 환경 `production` 만들기(main만), 환경 비밀 `PROD_DATABASE_URL`·`VERCEL_DEPLOY_HOOK_URL` 넣기, Actions 실패 메일 켜기, 첫 기여자 PR 승인 설정 확인 | be: 워크플로 파일 초안 (5.4 때문에 심바가 검토해 넣거나 그때만 허용) |
| Vercel | 배포 훅 만들기(main), `vercel.json`의 `deploymentEnabled` 변경 허용, 첫 실행에서 훅이 도는지 확인 | be: `vercel.json` 변경 초안 |
| Claude Code 권한 | 5.4의 deny 규칙 넣기, EAS 래퍼 실행 허용 | 없음 |
| 코드 | 검토 | be: 표준 검사 `--here` 모드, CI용 백업·마이그레이션 진입점, 파괴적 SQL 검사와 테스트, 알림 이슈. fe: EAS 래퍼 |
| 문서 | 승인 | be: README 5-6과 TEAM.md 규칙 문장 초안, 비밀 교체 순서. 리더십: push 전 확인 줄 |
| 첫 실행 | 지켜보기, 실패 메일 확인 | be: 개발용으로 먼저 시험 (아래) |

**첫 실행 순서 (제안)**
1. 운영이 아닌 곳에서 먼저 돌린다: 환경 `staging`(개발용 Supabase DB, 훅 없음)으로 같은 워크플로를 수동 실행(`workflow_dispatch`)해 plan → backup → migrate가 도는지, 로그에 주소가 없는지 본다.
2. 그다음 `production`을 켠다.

## 10. 미확인 목록

- Expo 로봇의 Developer 역할로 iOS 제출까지 되는지 (fe의 EAS 래퍼 첫 실행).

**확인된 것 (2026-12-01)**
- 리눅스 러너에서 mobile jest 512개 통과, 64초 (실행 46538874644).
- 수동 시험 staging 성공 (실행 46555442363, 심바).
- 첫 운영 실행 성공 (실행 46560922157): GitHub 러너가 Supabase 세션 모드 풀러로 붙음, 적용 0개, 백업 5,367바이트, `deploymentEnabled: false`인 main에서 배포 훅이 돎, 배포 점검 통과, 로그에 주소·훅 주소 0건.

## 출처 (2026-12-01에 직접 읽음)

- GitHub Docs
  - "GitHub Actions billing" (public 저장소의 표준 러너는 무료). https://docs.github.com/en/billing/concepts/product-billing/github-actions
  - "Downloading workflow artifacts" (읽기 권한이면 받을 수 있음). https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts
  - "Configuring the retention period for GitHub Actions artifacts and logs" (public 1~90일, 기본 90일). https://docs.github.com/en/organizations/managing-organization-settings/configuring-the-retention-period-for-github-actions-artifacts-and-logs-in-your-organization
  - "Events that trigger workflows" (fork PR에는 비밀이 가지 않고 토큰은 읽기 전용). https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
  - "Secure use reference" (특권 이벤트, add-mask, 최소 권한, SHA 고정, CODEOWNERS). https://docs.github.com/en/actions/reference/security/secure-use
  - "Deployments and environments" (환경 비밀은 그 환경을 쓰는 작업에만, 브랜치 제한). https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
  - "Available rules for rulesets" (Restrict file paths는 private·internal). https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
- Vercel Docs
  - "Git Configuration" (2026-08-25, `git.deploymentEnabled`). https://vercel.com/docs/project-configuration/git-configuration
  - "Deploy Hooks" (2026-09-16). https://vercel.com/docs/deploy-hooks
- age, README (`age -r`, `age -d -i`, apt·brew 설치). https://github.com/FiloSottile/age
- Expo
  - "Programmatic access" (2026-11-17). https://docs.expo.dev/accounts/programmatic-access/
  - "Get started with EAS Workflows" (2026-11-30). https://docs.expo.dev/eas/workflows/get-started/
- 저장소 안: `node_modules/drizzle-orm/pg-core/dialect.js` 44~69행(마이그레이션을 한 트랜잭션으로), `db/production/*.ts`, `db/backup/*.ts`, `scripts/clean-check/check.ts`, `scripts/deploy-check/check.ts`, `mobile/README.md`.
