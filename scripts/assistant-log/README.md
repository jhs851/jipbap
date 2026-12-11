# 말로 시키기 기록 내려받기 (B3-79)

심바 계정의 말로 시키기 기록을 기간을 정해 **저장소 밖 폴더**에 Markdown 파일로 내려받는다. 팀은 그 파일을 읽고 AI 동작을 고친다. 설계는 `docs/api-v3.md` 19.8, 결정은 Q-V3-61 A(decisions 455행), 심바 손작업은 `docs/tickets-v3.md` SB3-04 7번이다.

- **누구의 기록인가**: 운영에서는 늘 관리자 계정(`role = 'admin'`, 심바) 하나다. 계정을 고르는 칸이 없다.
- **두 겹으로 막는다**: 명령의 조회가 심바 번호로 거르고, DB도 읽기 전용 역할에 "심바 줄만" 정책을 둔다. 그래서 접속 값 파일이 새어도 다른 사람 기록은 읽히지 않는다.
- **비밀 값**: 운영 관리자 주소·비밀번호는 처음 한 번 붙여 넣을 때만 쓰고 어디에도 남지 않는다. 이 컴퓨터에 남는 것은 **읽기 전용 역할**의 접속 값 파일 `~/.jipbap/assistant-log-reader.env`(나만 읽기, 0600) 하나다. 명령은 이 파일에서만 읽는다(환경 변수·명령 줄로 받지 않음).
- **내려받은 파일**: 기본 `~/jipbap-ai-logs/assistant-log_<시작>_<끝>.md`(나만 읽기). 내 문장 원문이 들어 있으므로 **저장소 안에 두지 않는다**. 저장 위치가 저장소 안이면 명령이 거절한다.
- **팀이 그 파일을 읽으면** 내용이 Claude Code를 거쳐 Anthropic으로 간다. 처음 부탁하기 전에 Claude Code(claude.ai) 설정의 학습 허용(모델 개선에 쓰기) 항목이 꺼져 있는지 한 번 본다(리더십이 안내, 바-9 사실 6).

## 처음 한 번 (심바): 접속 값 만들기

필요한 것: 운영용 Supabase 프로젝트의 DB 비밀번호(비밀번호 관리자의 "집밥 운영용"), 이 저장소 폴더, 터미널.
`pnpm db:prod:setup`(README 5-2)과 같은 화면이다.

1. 터미널에서 저장소 폴더로 가서 친다.
   ```bash
   nvm use
   pnpm ai-logs:setup
   ```
2. 화면에 이렇게 나온다.
   ```
   말로 시키기 기록 내려받기를 준비합니다: 운영 DB에 읽기 전용 역할을 만들고, 그 접속 값을 이 컴퓨터의 저장소 밖 파일에 씁니다.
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
6. 끝나면 이렇게 나온다. 계정이 심바 이메일인지 본다.
   ```
   기록을 내려받을 계정: <심바 이메일>
   [성공] 읽기 전용 역할 assistant_log_reader을(를) 준비했습니다 (비밀번호를 새로 만듦, 이 계정의 기록만 읽음).
   [성공] 접속 값 파일을 썼습니다: /Users/<이름>/.jipbap/assistant-log-reader.env (나만 읽기)
   [성공] 확인: 그 역할로 기록 N줄이 보이고, 다른 표 읽기·쓰기·RLS 건너뛰기는 막혀 있습니다.
   이제 pnpm ai-logs:download --from <시작 날짜> --to <끝 날짜> 로 내려받습니다.
   ```
   기록 동의(SB3-04 3번 ⑥) 전이면 N은 0이다.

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

- 접속 값 파일이 새었다고 생각될 때: 같은 명령을 다시 돌리면 비밀번호가 바뀌어 옛 파일은 쓸 수 없다.
- 관리자 계정이 바뀌었을 때(계정을 지우고 다시 가입해 번호가 바뀐 경우 포함): 정책이 새 번호로 바뀐다.
- 백업 복원(`db:prod:restore`)은 표를 비우고 줄을 다시 넣을 뿐이라 역할·정책은 그대로다.

## 그만 쓸 때 (역할 지우기)

Supabase 대시보드 → 운영용 프로젝트 → SQL Editor에서 아래를 돌리고, `~/.jipbap/assistant-log-reader.env`를 지운다.

```sql
drop policy if exists assistant_log_reader_own on public.assistant_logs;
drop policy if exists assistant_log_reader_own on public.ai_usage;
revoke all on all tables in schema public from assistant_log_reader;
revoke usage on schema public from assistant_log_reader;
drop role if exists assistant_log_reader;
```

## 무엇이 만들어지나

| 어디 | 무엇 | 누가 만드나 |
|---|---|---|
| 운영 DB | 역할 `assistant_log_reader`(로그인, 무작위 비밀번호, RLS 건너뛰기 없음, 접속하면 읽기 전용), `assistant_logs`·`ai_usage` SELECT, 두 표의 정책 `assistant_log_reader_own`(`user_id = '<관리자 번호>'`) | `pnpm ai-logs:setup` (마이그레이션 아님) |
| 심바 컴퓨터 | `~/.jipbap/`(0700), `assistant-log-reader.env`(0600): 역할 주소, 관리자 번호·이메일, 프로젝트 ref, 만든 때 | 같음 |
| 심바 컴퓨터 | `~/jipbap-ai-logs/`(0700), 내려받은 `.md`(0600) | `pnpm ai-logs:download` |

## 파일 모양

머리(기간, 계정, 줄 수, 내려받은 때) 다음에 기록 줄마다 한 절이다: 남긴 시각(한국), 길(한 문장 일·대화·레시피 초안)과 들어온 곳(첫 문장·이어 말하기), 기록 줄 번호, 대화·턴, 걸린 시간(60초를 넘으면 "앱은 시간 초과로 보았을 것"), 실패, 적용 결과, 내 문장, 문맥에 넣은 것, 도구 순서(AI 호출마다 도구 이름·입력·서버 결과), 마지막 응답, 레시피 초안, 답 검사가 거른 것, 적용 결과, AI 사용량(종류·모델·토큰·어림 USD), 지시문(커밋·해시). 가린 몸 정보는 `[가림]` 그대로다.

## 개발 DB 시험 (팀)

운영 파일을 건드리지 않는다. `.env.local`의 개발 DB(DATABASE_URL_SESSION)에 같은 역할을 만들고, 계정은 이메일로 고른다.

```bash
pnpm ai-logs:setup --dev --email <개발 계정 이메일>
pnpm ai-logs:download --dev --from 2026-12-10 --to 2026-12-11
```

- 접속 값 파일은 `~/.jipbap/assistant-log-reader.dev.env`, 내려받은 파일 이름은 `assistant-log-dev_<시작>_<끝>.md`다.
- 개발 DB에서 계정을 바꾸려면 `--email`을 바꿔 setup을 다시 돌린다(역할은 하나, 정책이 바뀐다).
- 자동 시험: `scripts/assistant-log/*.test.ts` (두 계정 PGlite DB에서 역할·정책·조회, 저장소 안 거절, 파일 권한, 파일 모양).
