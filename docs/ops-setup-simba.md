# 운영 자동화 켜기: 심바가 할 일 순서

- 작성: be, 2026-12-01. 설계는 [`ops-automation-design.md`](ops-automation-design.md), 워크플로는 `.github/workflows/pipeline.yml`.
- 이 문서의 명령은 **심바가 맥 터미널에서** 친다. 비밀 값은 화면이나 채팅에 나오지 않게 한다.
  - 값을 넣는 곳은 웹 화면의 입력 칸이거나, 파일에서 바로 읽어 넘기는 명령이다.
  - 값을 복사해 채팅에 붙이지 않는다.
- 비밀 아님 표시가 있는 값(공개 키, 프로젝트 ref)은 보여도 된다.

**값 넣는 곳은 GitHub 웹 화면이 기본이다.** `gh` 명령은 보조다. 이 맥의 `gh` 로그인 토큰에는 저장소 변수·환경 비밀 권한이 없어서 `gh variable set`·`gh secret set --env`가 **HTTP 403으로 실패할 수 있다** (2026-12-01 `gh variable list`가 403). 403이 나면 웹 화면으로 한다.

웹 화면 위치 (저장소 jhs851/jipbap)
- 저장소 변수: **Settings** > **Secrets and variables** > **Actions** > **Variables** 탭 > **New repository variable**
- 환경 비밀·변수: **Settings** > **Environments** > 환경 이름 클릭 > **Environment secrets** > **Add environment secret** / **Environment variables** > **Add environment variable**

전체 순서:
- **A**: 스테이징 시험. 개발용 DB만 쓰고 운영은 그대로다.
- **B**: 운영 켜기.
- **C**: 에이전트 권한 막기.

A를 끝내고 결과를 확인한 뒤 B로 간다.

## A. 스테이징 시험 (개발용 DB)

### A-1. age 키 만들기 (한 번)

```bash
brew install age
mkdir -p ~/jipbap-backups && chmod 700 ~/jipbap-backups
age-keygen -o ~/jipbap-backups/age-key.txt
chmod 600 ~/jipbap-backups/age-key.txt
```

- `age-keygen`은 `Public key: age1…` 한 줄을 화면에 찍는다. 이것은 **공개 키라 보여도 된다**. 백업을 잠그는 데만 쓰고 풀지는 못한다.
- `~/jipbap-backups/age-key.txt`가 **비밀 키**다. 이 파일로만 백업을 풀 수 있다.
  - 이 파일의 내용을 비밀번호 관리자에 "집밥 age 비밀 키"로 한 벌 더 둔다. 맥을 잃어도 백업을 풀 수 있게 하기 위해서다.
  - 저장소, 채팅, GitHub에는 넣지 않는다.

### A-2. 공개 키를 GitHub 저장소 변수로 (한 번)

1. 공개 키를 본다 (공개 키라 화면에 보여도 된다):

   ```bash
   age-keygen -y ~/jipbap-backups/age-key.txt
   ```

   `age-keygen -y`는 비밀 키 파일에서 공개 키(`age1…` 한 줄)를 다시 뽑는다.
2. **웹 화면**: Settings > Secrets and variables > Actions > Variables > **New repository variable** > Name `AGE_RECIPIENT`, Value에 1번의 `age1…` 한 줄 > **Add variable**.

보조 (`gh`, 403이 날 수 있다):

```bash
cd ~/Codes/Common/jipbap
gh variable set AGE_RECIPIENT --body "$(age-keygen -y ~/jipbap-backups/age-key.txt)"
```

### A-3. GitHub 환경 `staging` 만들기

1. GitHub 저장소 > **Settings** > **Environments** > **New environment**에서 이름을 `staging`으로 만든다.
2. **Deployment branches and tags** > **Selected branches and tags** > **Add deployment branch or tag rule** > `main`.
   - 다른 브랜치의 실행은 이 환경의 비밀을 받지 못한다.
3. **Required reviewers**는 켜지 않는다 (전부 자동 결정).
4. 환경 비밀 `JIPBAP_CI_DATABASE_URL`에 **개발용** DB의 세션 모드 풀러 주소를 넣는다.
   - **웹 화면**: staging 환경 > Environment secrets > **Add environment secret** > Name `JIPBAP_CI_DATABASE_URL`.
   - Value에는 `.env.local`의 `DATABASE_URL_SESSION=` 뒤 값을 넣는다. 따옴표는 빼고 붙여 넣는다. 편집기에서 `.env.local`을 열어 그 값만 복사한다. 터미널에 출력하거나 채팅에 붙이지 않는다.
   - 보조 (`gh`, 403이 날 수 있다). 화면에 찍지 않고 `.env.local`에서 바로 넘긴다:

     ```bash
     cd ~/Codes/Common/jipbap
     grep '^DATABASE_URL_SESSION=' .env.local | cut -d= -f2- | tr -d '"'"'" \
       | gh secret set JIPBAP_CI_DATABASE_URL --env staging
     ```

     `gh secret set`은 `--body`가 없으면 값을 표준 입력에서 읽는다 (GitHub CLI 문서). 줄이 출력되지 않으면 정상이다.
5. 환경 변수 `JIPBAP_DB_PROJECT_REF`에 **개발용** 프로젝트 ref를 넣는다 (비밀 아님). Supabase 대시보드 주소의 `/project/` 뒤 글자다.
   - **웹 화면**: staging 환경 > Environment variables > **Add environment variable** > Name `JIPBAP_DB_PROJECT_REF`, Value에 ref.
   - 보조: `gh variable set JIPBAP_DB_PROJECT_REF --env staging --body "<개발용 프로젝트 ref>"`

   CI는 주소의 프로젝트가 이 값과 다르면 접속하지 않는다. 그래서 스테이징 칸에 운영 주소를 잘못 넣는 실수를 막는다.

### A-4. 시험 실행

1. 워크플로 파일이 GitHub에 올라가야 수동 실행 단추가 생긴다. **리더십이 be의 커밋을 push한다.** 이 push에서는 표준 검사만 돈다. 운영 단계는 B-4의 변수를 켜기 전까지 돌지 않는다.
2. GitHub 저장소 > **Actions** > **pipeline** > **Run workflow** > `staging` > **Run workflow**를 누른다.
   - 터미널에서는 `gh workflow run pipeline.yml -f target=staging`이다.
3. 확인할 것
   - 작업 `표준 검사 (.)`, `(mobile)`, `(extension)`과 `DB (staging)`이 모두 초록인지.
   - `DB (staging)`의 로그에 주소, 비밀번호, `pooler.supabase.com`이 없는지. 비밀번호가 찍혀야 할 자리에는 `***`이 보인다.
   - 실행 화면 아래 **Artifacts**에 `staging-<시각>-<커밋>.tar.gz.age`가 있는지.
4. 백업이 풀리는지 확인한다 (선택. 개발용 DB를 그 백업으로 바꾸는 것까지 해 보려면 마지막 줄도 친다):

   ```bash
   cd ~/jipbap-backups
   gh run download <실행 번호> --repo jhs851/jipbap -n <artifact 이름>
   age -d -i ~/jipbap-backups/age-key.txt <artifact 이름> | tar -xz -C ~/jipbap-backups
   ls ~/jipbap-backups/staging-*            # manifest.json과 표마다 .json
   # pnpm db:restore:dev ~/jipbap-backups/staging-<시각>-<커밋> --yes   ← 개발용 DB의 데이터를 바꾼다
   ```

   - 실행 번호는 실행 화면 주소의 `/runs/` 뒤 숫자다.
   - `gh run download`는 `archive: false`로 올린 파일을 그대로 내려받는다. 혹시 zip으로 받아지면 먼저 푼다 (**미확인**, 첫 시험에서 확인).

A가 끝나면 리더십에게 "스테이징 초록, 로그에 주소 없음, 백업 풀림"을 알린다. 문제가 있으면 실행 링크만 알린다 (로그 내용을 붙이지 않는다).

## B. 운영 켜기

### B-1. GitHub 환경 `production`

1. A-3과 같이 `production` 환경을 만들고 **Deployment branches**를 `main`만으로 둔다. 승인자는 켜지 않는다.
2. 환경 비밀 `JIPBAP_CI_DATABASE_URL`에 **운영** DB의 세션 모드 풀러 주소를 넣는다.
   - 운영 주소는 파일에 없으므로 **웹 화면**에서 넣는다: production 환경 > **Environment secrets** > **Add environment secret** > 이름 `JIPBAP_CI_DATABASE_URL`, 값 칸에 비밀번호 관리자에서 붙여 넣기.
   - 지금 `pnpm db:prod:setup` 때 붙여 넣는 바로 그 주소다 (Supabase 운영 프로젝트 > Connect > Session pooler, 비밀번호 포함).
3. 환경 변수 `JIPBAP_DB_PROJECT_REF`에 **운영** 프로젝트 ref를 넣는다 (비밀 아님).
   - **웹 화면**: production 환경 > Environment variables > **Add environment variable** > Name `JIPBAP_DB_PROJECT_REF`, Value에 운영 ref.
   - 보조 (403이 날 수 있다): `gh variable set JIPBAP_DB_PROJECT_REF --env production --body "<운영 프로젝트 ref>"`

### B-2. Vercel 배포 훅

1. Vercel 프로젝트 > **Settings** > **Git** > **Deploy Hooks**에서 이름 `github-actions`, 브랜치 `main`으로 만든다.
2. 만들어진 주소는 **비밀이다.** 이 주소를 아는 사람은 누구나 배포를 시작할 수 있다 (Vercel 문서).
3. 복사해서 GitHub production 환경 > **Add environment secret** > 이름 `VERCEL_DEPLOY_HOOK_URL`에 바로 붙여 넣는다. 다른 곳에 두지 않는다.

### B-3. 실패 메일 켜기

GitHub 오른쪽 위 프로필 > **Settings** > **Notifications** > **Actions**에서 "Only notify for failed workflows"와 Email을 켠다. 파이프라인이 멈추면 저장소에 이슈 `파이프라인 멈춤 …`도 열린다.

### B-4. 켜는 순서 (한 번에)

1. **be**가 `vercel.json`에 `"git": { "deploymentEnabled": { "main": false } }`를 넣은 커밋을 만든다. Vercel의 main 자동 배포를 끄고 CI의 배포 훅만 배포하게 하는 설정이다 (Vercel 문서 "Git Configuration").
2. **심바**가 저장소 변수를 켠다.
   - **웹 화면**: Settings > Secrets and variables > Actions > Variables > **New repository variable** > Name `JIPBAP_PIPELINE_PRODUCTION`, Value `on`. 이미 있으면 연필 단추로 값을 `on`으로 바꾼다.
   - 보조 (403이 날 수 있다): `gh variable set JIPBAP_PIPELINE_PRODUCTION --body on`

3. **리더십**이 1번 커밋을 push한다. 이 push가 첫 운영 실행이다: 검사 → DB(production) → 배포 → 배포 점검.
4. 확인할 것
   - 다섯 작업이 모두 초록인지.
   - Artifacts에 `prod-…tar.gz.age`가 있는지.
   - `DB` 로그에 "새로 적용 0개"와 시드 줄이 있는지.
   - `Vercel 배포` 작업이 "배포 훅을 불렀다" 뒤 `success`로 끝났는지.
   - Vercel Deployments에 "Deploy Hook" 표시가 붙은 배포가 새로 생겼는지.
5. **배포 훅이 돌지 않으면** (`deploymentEnabled: false`인 브랜치에서 훅이 도는지는 미확인이다)
   - Vercel에서 가장 최근 배포를 **Redeploy**해 운영을 맞춘다.
   - 그다음 `JIPBAP_PIPELINE_PRODUCTION`을 `off`로 바꾸고(웹 화면) be에게 알린다.

**끄고 싶을 때**: 같은 웹 화면에서 `JIPBAP_PIPELINE_PRODUCTION` 값을 `off`로 바꾼다 (보조: `gh variable set JIPBAP_PIPELINE_PRODUCTION --body off`). 다음 push부터 운영 단계가 돌지 않는다. 이때 `vercel.json`이 그대로면 Vercel 자동 배포도 꺼져 있다. be에게 `deploymentEnabled`를 되돌리는 커밋을 부탁한다.

## C. 에이전트가 운영 파일을 못 고치게 (Claude Code deny 규칙)

`.claude/settings.local.json`의 `permissions.deny`에 아래를 더한다. 이 파일은 git에 들어가지 않는다 (`.gitignore`의 `.claude/*.local.*`).
- `/`로 시작하는 경로는 프로젝트 폴더 기준이다 (Claude Code 문서 "Configure permissions"의 경로 규칙).
- `Edit` 규칙은 파일을 고치는 모든 내장 도구(Edit, Write, NotebookEdit)에 걸린다.

```json
{
  "permissions": {
    "deny": [
      "Edit(/.github/**)",
      "Edit(/db/ci/**)",
      "Edit(/db/production/**)",
      "Edit(/scripts/clean-check/**)",
      "Edit(/scripts/deploy-check/**)",
      "Edit(/vercel.json)",
      "Edit(/.claude/**)"
    ]
  }
}
```

- 이미 있는 `deny` 목록이 있으면 그 안에 줄만 더한다.
- `Edit(/.claude/**)`는 에이전트가 이 규칙 자체를 지우지 못하게 한다.
- **한계**: deny 규칙은 내장 편집 도구와, Claude Code가 알아보는 셸 명령(`sed`, `tee`, 리다이렉션 등)에 걸린다. 셸에서 다른 프로그램(예: python 스크립트)으로 파일을 쓰는 것까지 다 막는다고 볼 수는 없다. 그래서 **push 전 확인**을 함께 둔다 (설계 5.4의 둘째 겹, 리더십 몫):

  ```bash
  git diff --stat origin/main..<push할 SHA> -- .github db/ci db/production scripts/clean-check scripts/deploy-check vercel.json
  ```

  출력이 비어 있지 않으면 push하지 않고 심바에게 보인다.
- 이 파일들을 바꿀 일이 생기면 be가 제안하고, 심바가 그때만 deny 줄을 잠시 빼거나 직접 고친다.

## D. 비밀이 새어 나갔다고 의심될 때

1. **운영 DB**: Supabase 운영 프로젝트 > Database settings에서 DB 비밀번호를 재설정한다. 그다음 GitHub production 환경의 `JIPBAP_CI_DATABASE_URL`을 새 주소로 바꾼다. Vercel의 `DATABASE_URL` 등도 새 비밀번호로 바꾸고 다시 배포한다.
2. **배포 훅**: Vercel에서 그 훅을 지우고 새로 만든 뒤 `VERCEL_DEPLOY_HOOK_URL`을 바꾼다.
3. **로그에 찍혔다면**: 그 실행 기록을 지운다 (Actions > 실행 > … > Delete workflow run). 그다음 1~2번처럼 바꾼다 (GitHub 문서 "Secure use reference"의 권고).
4. **age 비밀 키**: 새로 만들고(A-1) `AGE_RECIPIENT`를 바꾼다(A-2). 그 전의 백업은 옛 키로만 풀린다. 옛 키는 그 백업이 만료될 때(90일)까지 비밀번호 관리자에 둔다.

## 출처 (2026-12-01)

- GitHub CLI, `gh secret set` (`--body`가 없으면 표준 입력에서 읽음, `--env`). https://cli.github.com/manual/gh_secret_set
- Claude Code, Configure permissions (deny 규칙, `/path`는 설정 파일 기준, Edit 규칙은 모든 편집 도구, 셸에서 알아보는 명령). https://code.claude.com/docs/en/permissions
- 그 밖의 출처는 설계 문서의 출처 절.
