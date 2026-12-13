# 말로 시키기 기록 내려받기 (B3-79) · 운영 읽기 (`pnpm prod-read`)

같은 읽기 전용 접속 값 하나로 두 가지를 한다. 설계는 `docs/api-v3.md` 19.8(내려받기)·19.12(운영 읽기), 결정은 Q-V3-61 A(decisions 455행)와 심바 결정 2026-12-13, 심바 손작업은 `docs/tickets-v3.md` SB3-04 7번이다.

1. **기록 내려받기** (`pnpm ai-logs:download`): 심바 계정의 말로 시키기 기록을 기간을 정해 **저장소 밖 폴더**에 Markdown 파일로 내려받는다. 팀은 그 파일을 읽고 AI 동작을 고친다.
2. **운영 읽기** (`pnpm prod-read`): 팀(에이전트)이 심바 계정의 레시피·재료·설정·식단·평가 등을 SELECT로 읽는다(식단 조사용). 아래 "팀: 운영 읽기".

- **누구의 데이터인가**: 운영에서는 늘 관리자 계정(`role = 'admin'`, 심바) 하나다. 계정을 고르는 칸이 없다.
- **두 겹으로 막는다**: DB에 읽기 전용 역할을 두고, 그 역할은 정한 표에 SELECT만 되며 표마다 "심바 줄만" 정책이 걸린다. 명령도 읽기 말고는 보내지 않는다(내려받기는 심바 번호로 거르고, 운영 읽기는 SELECT 문 하나만 받는다). 그래서 접속 값 파일이 새어도 다른 사람 데이터는 읽히지 않고, 아무것도 바꿀 수 없다.
- **읽는 표**: `settings`, `ingredients`, `recipes`, `recipe_ingredients`, `weekly_plans`, `plan_items`, `meal_ratings`, `remembered_meals`, `ai_usage`, `assistant_logs`. 계정·세션·로그인·동의 기록·몸 정보·몸무게·대화·장보기 체크·쿠팡 상품 등 그 밖의 표는 읽지 못한다(이유는 api-v3 19.12).
- **비밀 값**: 운영 관리자 주소·비밀번호는 처음 한 번 붙여 넣을 때만 쓰고 어디에도 남지 않는다. 이 컴퓨터에 남는 것은 **읽기 전용 역할**의 접속 값 파일 `~/.jipbap/assistant-log-reader.env`(나만 읽기, 0600) 하나다. 명령은 이 파일에서만 읽는다(환경 변수·명령 줄로 받지 않음).
- **내려받은 파일**: 기본 `~/jipbap-ai-logs/assistant-log_<시작>_<끝>.md`(나만 읽기). 내 문장 원문이 들어 있으므로 **저장소 안에 두지 않는다**. 저장 위치가 저장소 안이면 명령이 거절한다.
- **팀이 읽으면** 내용(기록 파일, 운영 읽기 결과)이 Claude Code를 거쳐 Anthropic으로 간다. 처음 부탁하기 전에 Claude Code(claude.ai) 설정의 학습 허용(모델 개선에 쓰기) 항목이 꺼져 있는지 한 번 본다(리더십이 안내, 바-9 사실 6).

## 처음 한 번 (심바): 접속 값 만들기

필요한 것: 운영용 Supabase 프로젝트의 DB 비밀번호(비밀번호 관리자의 "집밥 운영용"), 이 저장소 폴더, 터미널.
2~5번 화면(주소 붙여 넣기, 비밀번호, `prod` 입력)은 `pnpm db:prod:setup`(README 5-2)과 **같은 코드**(`db/production/connect.ts`)다. 첫 줄 안내 글만 다르다.

**언제 돌리나**: 운영에 마이그레이션 0049(말로 시키기 기록 표)가 들어가기 전에 돌려도 된다. 그때는 기록 표만 건너뛰고 나머지 표로 준비하며, 6번 화면에 "건너뛴 표: assistant_logs" 줄이 나온다. 0049가 운영에 들어간 뒤 **이 순서를 한 번 더** 돌리면 기록 표도 읽는다(비밀번호가 바뀌고 파일을 새로 쓴다. 팀 쪽에서 할 일은 없다). 0049가 들어간 뒤 처음 돌리면 한 번으로 끝난다.

1. 터미널에서 저장소 폴더로 가서 친다.
   ```bash
   nvm use
   pnpm ai-logs:setup
   ```
2. 화면에 이렇게 나온다.
   ```
   기록 내려받기·운영 읽기를 준비합니다: 운영 DB에 심바 계정 줄만 읽는 읽기 전용 역할을 만들고, 그 접속 값을 이 컴퓨터의 저장소 밖 파일에 씁니다.
   개발용 프로젝트(.env.local): <개발 ref>  ← 이것과 같은 프로젝트면 멈춥니다.

   운영용 프로젝트 Connect 창의 Session pooler 주소를 붙여 넣고 Enter (화면에 보이지 않습니다):
   ```
3. 브라우저에서 Supabase 대시보드 → **운영용** 프로젝트 → 위쪽 **Connect** → **Session pooler** 주소를 복사해 터미널에 붙여 넣고 Enter. 글자는 보이지 않는다.
4. 주소에 `[YOUR-PASSWORD]`가 있었으면 다음 줄이 나온다. 운영용 DB 비밀번호를 붙여 넣고 Enter(보이지 않음).
   ```
   주소에 비밀번호 자리 표시가 있습니다. 운영용 DB 비밀번호를 붙여 넣고 Enter (화면에 보이지 않습니다):
   ```
5. 이렇게 나온다. 브라우저 주소 `supabase.com/dashboard/project/` 뒤의 글자가 "대상 프로젝트"와 같은지 보고, 같으면 `prod`를 치고 Enter.
   ```
   대상 프로젝트: <운영 ref>
   대상 호스트:   aws-….pooler.supabase.com:5432 (Session pooler)
   Supabase 대시보드에서 운영용 프로젝트를 열었을 때 브라우저 주소의 /project/ 뒤 글자와 위의 '대상 프로젝트'가 같은지 확인하세요.
   같으면 prod 를 치고 Enter (그 밖의 입력은 멈춤):
   ```
6. 끝나면 이렇게 나온다. "읽을 계정"이 심바 이메일인지 본다.
   ```
   읽을 계정: <심바 이메일>
   [성공] 읽기 전용 역할 assistant_log_reader을(를) 준비했습니다 (비밀번호를 새로 만듦, 이 계정의 줄만 읽음).
   읽는 표: settings, ingredients, recipes, recipe_ingredients, weekly_plans, plan_items, meal_ratings, remembered_meals, ai_usage
   아직 이 DB에 없어 건너뛴 표: assistant_logs — 그 표가 들어온 뒤(마이그레이션 0049 등) 이 명령을 한 번 더 돌리면 그 표도 읽습니다.
   [성공] 접속 값 파일을 썼습니다: /Users/<이름>/.jipbap/assistant-log-reader.env (나만 읽기)
   [성공] 확인: 그 역할로 이 계정 줄만 보입니다(레시피 N개, 다른 계정 줄 M개는 안 보임). 다른 표 읽기·쓰기·표 만들기·RLS 건너뛰기는 막혀 있습니다.
   이제 pnpm ai-logs:download --from <시작 날짜> --to <끝 날짜> 로 기록을 내려받고, 팀은 pnpm prod-read 로 이 계정의 식단 데이터를 읽습니다.
   ```
   - 0049가 들어간 뒤에 돌리면 "읽는 표" 끝에 `, assistant_logs`가 붙고, "건너뛴 표" 줄은 없으며, 확인 줄이 `(레시피 N개, 기록 K줄, 다른 계정 줄 M개는 안 보임)`이 된다. 기록 동의(SB3-04 3번 ⑥) 전이면 K는 0이다.
   - 끝나면 리더십에 "됐다"고만 알려 준다(숫자는 알려 주지 않아도 된다).

화면이 이 글과 다르면 거기서 멈추고 보이는 화면을 리더십에 알려 준다. `[실패] …` 줄이 나오면 그 줄을 그대로 알려 준다(주소·비밀번호는 그 줄에 나오지 않는다).

## 매번 (심바): 기간을 넣어 내려받기

리더십이 "2027-01-05부터 2027-01-11까지"처럼 기간을 부탁하면, 저장소 폴더에서 친다(날짜는 한국 날짜, 양끝 포함).

```bash
nvm use
pnpm ai-logs:download --from 2027-01-05 --to 2027-01-11
```

이렇게 나오면 끝이다. 리더십에 "됐다"고만 알려 주면 팀이 그 경로의 파일을 읽는다.

```
[성공] 기록 N줄을 저장했습니다: /Users/<이름>/jipbap-ai-logs/assistant-log_2027-01-05_2027-01-11.md
```

- 같은 기간을 다시 받으면 파일을 새로 덮어쓴다.
- 저장 위치를 바꾸려면 `--out <폴더>`를 붙인다. 저장소 안 폴더면 `[실패] 기록 내려받기: 저장 위치가 이 저장소 안입니다. …`로 거절한다.
- 접속 값 파일이 없으면 `… 먼저 pnpm ai-logs:setup 를 한 번 돌려 주세요.`, 권한이 넓으면 `… chmod 600 <경로> 로 고친 뒤 다시 돌려 주세요.`가 나온다.

## 다시 setup을 돌릴 때

- 운영에 0049(기록 표)가 들어오기 전에 돌렸을 때: 들어온 뒤 한 번 더(위 "언제 돌리나"). 그 전에 `pnpm ai-logs:download`를 치면 `이 접속 값으로는 기록 표를 읽을 수 없습니다. … pnpm ai-logs:setup 을 한 번 더 돌려 주세요.`가 나온다.
- 읽을 표를 늘리거나 줄이는 코드가 바뀌었을 때(팀이 알려 준다).
- 접속 값 파일이 새었다고 생각될 때: 같은 명령을 다시 돌리면 비밀번호가 바뀌어 옛 파일은 쓸 수 없다.
- 관리자 계정이 바뀌었을 때(계정을 지우고 다시 가입해 번호가 바뀐 경우 포함): 정책이 새 번호로 바뀐다.
- 백업 복원(`db:prod:restore`)은 표를 비우고 줄을 다시 넣을 뿐이라 역할·정책은 그대로다.

## 그만 쓸 때 (역할 지우기)

Supabase 대시보드 → 운영용 프로젝트 → SQL Editor에서 아래를 돌리고, `~/.jipbap/assistant-log-reader.env`를 지운다.

```sql
do $$ declare r record; begin
  for r in select tablename from pg_policies where schemaname = 'public' and policyname = 'assistant_log_reader_own' loop
    execute format('drop policy %I on public.%I', 'assistant_log_reader_own', r.tablename);
  end loop;
end $$;
revoke all on all tables in schema public from assistant_log_reader;
revoke all on all sequences in schema public from assistant_log_reader;
revoke usage on schema public from assistant_log_reader;
drop role if exists assistant_log_reader;
```

## 무엇이 만들어지나

| 어디 | 무엇 | 누가 만드나 |
|---|---|---|
| 운영 DB | 역할 `assistant_log_reader`(로그인, 무작위 비밀번호, RLS 건너뛰기 없음, 접속하면 읽기 전용), 위 "읽는 표" 가운데 DB에 있는 표에 SELECT, 그 표마다 정책 `assistant_log_reader_own`(주인 칸이 있으면 `user_id = '<관리자 번호>'`, 자식 표 `recipe_ingredients`·`plan_items`·`meal_ratings`는 부모 레시피·식단의 주인) | `pnpm ai-logs:setup` (마이그레이션 아님) |
| 심바 컴퓨터 | `~/.jipbap/`(0700), `assistant-log-reader.env`(0600): 역할 주소, 관리자 번호·이메일, 프로젝트 ref, 만든 때 | 같음 |
| 심바 컴퓨터 | `~/jipbap-ai-logs/`(0700), 내려받은 `.md`(0600) | `pnpm ai-logs:download` |

## 파일 모양

머리(기간, 계정, 줄 수, 내려받은 때) 다음에 기록 줄마다 한 절이다: 남긴 시각(한국), 길(한 문장 일·대화·레시피 초안)과 들어온 곳(첫 문장·이어 말하기), 기록 줄 번호, 대화·턴, 걸린 시간(60초를 넘으면 "앱은 시간 초과로 보았을 것"), 실패, 적용 결과, 내 문장, 문맥에 넣은 것, 도구 순서(AI 호출마다 도구 이름·입력·서버 결과), 마지막 응답, 레시피 초안, 답 검사가 거른 것, 적용 결과, AI 사용량(종류·모델·토큰·어림 USD), 지시문(커밋·해시). 가린 몸 정보는 `[가림]` 그대로다.

## 팀: 운영 읽기 (`pnpm prod-read`)

심바가 위 "처음 한 번"을 마친 뒤 팀(에이전트)이 쓴다. 심바가 할 일은 없다.

```bash
pnpm prod-read -- "select name, kcal, protein_g, meal from recipes where hidden_at is null order by name"
pnpm prod-read -- --json "select w.week_start, p.date, p.slot, p.kind, r.name from weekly_plans w join plan_items p on p.plan_id = w.id left join recipes r on r.id = p.recipe_id where w.week_start = '2027-01-04' order by p.date, p.slot"
```

- **SELECT(또는 WITH … SELECT) 문 하나만** 받는다. 그 밖(INSERT·UPDATE·DELETE·DDL·SET, 세미콜론으로 붙인 둘째 문, WITH 안의 데이터 바꾸기, SELECT INTO, FOR UPDATE, `set_config`·`query_to_xml`·`pg_sleep` 같은 함수)은 **DB에 보내기 전에** `[실패] 운영 읽기: … DB에 보내지 않았습니다.`로 거절한다.
- 읽기 전용 트랜잭션에서 돌리고 끝나면 되돌린다. 한 문이 20초를 넘으면 끊는다. 결과는 Markdown 표(기본) 또는 `--json`. 1000줄을 넘으면 앞 1000줄만 찍고 알린다.
- 값은 DB가 준 글자 그대로다(날짜 `2027-01-04`, 시각 `…+00`, 숫자 `350.50`). JSON 칸(`context` 등)은 풀어서 찍는다.
- 다른 사람 줄은 **조건 없이 읽어도 안 보인다**(DB 정책). 읽지 않는 표를 고르면 `permission denied for table … (42501)`.
- 접속 값 파일 `~/.jipbap/assistant-log-reader.env`를 직접 열거나 찍지 않는다. 명령의 오류 글에 주소·역할 이름·비밀번호가 섞이면 `[가림]`으로 바꿔 찍는다.
- 파일이 없으면 `… 먼저 pnpm ai-logs:setup 를 한 번 돌려 주세요.` — 리더십을 거쳐 심바에게 "처음 한 번"을 부탁한다.
- 운영 TTY 장치(`db/production/connect.ts`)를 거치지 않는다: 관리자 접속이 아니라 읽기 전용 역할의 파일만 쓰기 때문이다. 운영 쓰기 길(`db:prod:*`)은 그대로 사람 터미널 전용이다.

## 개발 DB 시험 (팀)

운영 파일을 건드리지 않는다. `.env.local`의 개발 DB(DATABASE_URL_SESSION)에 같은 역할을 만들고, 계정은 이메일로 고른다.

```bash
pnpm ai-logs:setup --dev --email <개발 계정 이메일>
pnpm ai-logs:download --dev --from 2026-12-10 --to 2026-12-11
pnpm prod-read -- --dev "select count(*) from recipes"
```

- 접속 값 파일은 `~/.jipbap/assistant-log-reader.dev.env`, 내려받은 파일 이름은 `assistant-log-dev_<시작>_<끝>.md`다.
- 개발 DB에서 계정을 바꾸려면 `--email`을 바꿔 setup을 다시 돌린다(역할은 하나, 정책이 바뀐다).
- 자동 시험: `scripts/assistant-log/*.test.ts` (두 계정 PGlite DB에서 표마다 한 사람 줄만, 그 밖의 표·쓰기·표 만들기 거절, 다른 정책이 있으면 멈춤, 0049 전 DB에서 건너뛰고 다시 돌리면 읽음, 저장소 안 거절, 파일 권한, 파일 모양), `scripts/prod-read/*.test.ts` (SQL 거르기, 읽기 전용 트랜잭션, 민감한 표 거절, 찍기, 접속 값 가림).
