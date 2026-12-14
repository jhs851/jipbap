#!/bin/zsh
# EAS 빌드 래퍼 (docs/ops-automation-design.md 8장, 2026-12-01 심바 결정으로 개발용·시뮬레이터도 받음).
#
#   mobile/scripts/eas-build.sh count                       이번 달 iOS 빌드 수만 본다 (빌드하지 않음)
#   mobile/scripts/eas-build.sh development|simulator|production
#
# 하는 일
#   1. 토큰: 키체인 `jipbap-expo-robot`(계정 `jipbap`)에서 꺼내 EXPO_TOKEN 환경 변수로만 EAS CLI에 넘긴다. 찍지도 파일에 두지도 않는다
#   2. 빌드 전 확인 세 가지. 하나라도 아니면 멈춘다
#      ① 작업 트리가 HEAD와 같은지: EAS가 올리는 앱 쪽 경로(mobile/, domain/, 루트 package.json·pnpm-lock.yaml·pnpm-workspace.yaml)에
#         커밋 안 된 변경이나 새 파일이 없어야 한다. 공용 폴더라 다른 역할의 문서 변경은 보지 않는다
#      ② HEAD가 표준 검사를 통과했는지: 이 래퍼가 통과를 본 커밋은 $TMPDIR/jipbap-eas/checked/<sha>에 적어 둔다.
#         없으면 표준 검사(scripts/clean-check/check.ts --ref <sha>)를 돌리고 통과해야 다음으로 간다
#      ③ 이번 달 iOS 빌드 수(프로필별, 무료 월 15번)를 보여 주고 표준 입력에서 `y`를 받는다
#   3. `eas build --non-interactive --wait --json`. production은 --auto-submit(TestFlight 올리기)까지
#      결과는 --json 출력의 빌드 id로 `eas build:view <id> --json`을 다시 읽어 판정한다 (--json의 status는 큐 시점 값일 수 있다)
#      출력은 빌드 링크와 결과만. EAS의 전체 로그는 $TMPDIR/jipbap-eas/<시각>-<프로필>.log (토큰은 들어가지 않는다)
#      비대화 모드에서 Apple 쪽 일(App ID 기능 맞추기, 프로파일 다시 만들기 등)이 막히면 오류 줄만 보이고 멈춘다.
#      그때는 심바가 README의 손 명령으로 한 번 돌린다
#   4. simulator는 끝나면 app.app을 ~/jipbap-sim-app/<오늘 날짜>/app.app으로 내려받아 푼다 (maestro.sh가 쓰는 자리)
set -u
set -o pipefail

EAS_CLI=eas-cli@27.11.0
MONTHLY_IOS_BUILDS=15
SIM_APP_ROOT=$HOME/jipbap-sim-app

NODE26=$(ls -d "$HOME"/.nvm/versions/node/v26.*/bin 2>/dev/null | tail -1)
export PATH=${NODE26:+$NODE26:}$PATH

SELF=${0:A}
SCRIPT_DIR=${SELF:h}
MOBILE=${SCRIPT_DIR:h}
ROOT=${MOBILE:h}
WORK=${TMPDIR:-/tmp}/jipbap-eas
mkdir -p "$WORK/checked"

usage() { sed -n '2,5p' "$SELF"; exit 2; }
fail() { echo "멈춤: $1" >&2; exit 1; }

[[ $# -eq 1 ]] || usage
PROFILE=$1
case "$PROFILE" in
  count|development|simulator|production) ;;
  *) usage ;;
esac

# 1) 토큰 (값은 변수에만)
EXPO_TOKEN=$(security find-generic-password -s jipbap-expo-robot -a jipbap -w 2>/dev/null) \
  || fail "키체인에 jipbap-expo-robot(계정 jipbap)이 없습니다. 심바가 넣어야 합니다 (mobile/README.md 'EAS 빌드 래퍼')."
[[ -n "$EXPO_TOKEN" ]] || fail "키체인의 jipbap-expo-robot 값이 비어 있습니다."

# 토큰은 EAS CLI 프로세스에만 넘긴다 (표준 검사 등 다른 명령에는 가지 않는다)
# JIPBAP_EAS_BIN: 래퍼 시험(eas-build.test.sh)만 쓰는 가짜 eas 명령. 비어 있으면 진짜 EAS CLI
eas() {
  if [[ -n "${JIPBAP_EAS_BIN:-}" ]]; then
    (cd "$MOBILE" && EXPO_TOKEN=$EXPO_TOKEN "$JIPBAP_EAS_BIN" "$@")
  else
    (cd "$MOBILE" && EXPO_TOKEN=$EXPO_TOKEN npx --yes "$EAS_CLI" "$@")
  fi
}

# 이번 달 iOS 빌드 수 (취소된 것은 빼고 센다)
show_month_count() {
  local list
  list=$(eas build:list --platform ios --limit 50 --json --non-interactive 2>>"$WORK/build-list.log") \
    || fail "빌드 목록을 읽지 못했습니다 ($WORK/build-list.log)."
  print -r -- "$list" | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const builds = JSON.parse(s);
      const now = new Date();
      const month = builds.filter((b) => {
        const t = new Date(b.createdAt);
        return t.getFullYear() === now.getFullYear() && t.getMonth() === now.getMonth() && b.status !== "CANCELED";
      });
      const by = {};
      for (const b of month) by[b.buildProfile ?? "?"] = (by[b.buildProfile ?? "?"] ?? 0) + 1;
      const limit = Number(process.argv[1]);
      console.log(`이번 달 iOS 빌드 ${month.length}번 (남은 ${Math.max(0, limit - month.length)}번 / 월 ${limit}번)`);
      for (const p of ["development", "simulator", "production"]) console.log(`  ${p}: ${by[p] ?? 0}번`);
      for (const [p, n] of Object.entries(by)) if (!["development", "simulator", "production"].includes(p)) console.log(`  ${p}: ${n}번`);
    });' "$MONTHLY_IOS_BUILDS"
}

if [[ "$PROFILE" == "count" ]]; then
  show_month_count
  exit 0
fi

cd "$ROOT"
SHA=$(git rev-parse HEAD)
SHORT=${SHA[1,7]}

# 2-①) 작업 트리
check_tree() {
  local dirty
  dirty=$(git status --porcelain --untracked-files=all -- mobile domain package.json pnpm-lock.yaml pnpm-workspace.yaml)
  if [[ -n "$dirty" ]]; then
    echo "$dirty" | head -20 >&2
    fail "앱 쪽 경로에 커밋 안 된 변경이 있습니다. EAS는 작업 트리를 올리므로 커밋($SHORT)과 다른 앱이 빌드됩니다."
  fi
}
check_tree

# 2-②) 표준 검사
if [[ ! -f "$WORK/checked/$SHA" ]]; then
  echo "표준 검사 중: $SHORT ($WORK/check-$SHORT.log)"
  if node scripts/clean-check/check.ts --ref "$SHA" >"$WORK/check-$SHORT.log" 2>&1; then
    date "+%Y-%m-%d %H:%M:%S" >"$WORK/checked/$SHA"
  else
    tail -14 "$WORK/check-$SHORT.log" >&2
    fail "표준 검사를 통과하지 못했습니다 ($SHORT)."
  fi
fi
echo "표준 검사 통과: $SHORT ($(cat "$WORK/checked/$SHA"))"

# 2-③) 남은 빌드 수와 y
show_month_count
printf "%s 빌드를 %s에서 시작할까요? (y 입력) " "$PROFILE" "$SHORT"
read -r answer || answer=""
echo
[[ "$answer" == "y" ]] || fail "y를 받지 못해 빌드하지 않았습니다."

# 2-④) 올리기 바로 전에 다시 본다 (C-14: 검사하는 몇 분 사이 main에 새 커밋이 생겨 검사하지 않은 커밋이 빌드됨, 빌드 1f1463a7)
NOW=$(git rev-parse HEAD)
[[ "$NOW" == "$SHA" ]] \
  || fail "검사한 커밋과 다릅니다: 검사 $SHORT, 지금 HEAD ${NOW[1,7]}. 빌드하지 않았습니다. 지금 HEAD로 다시 돌리면 그 커밋을 검사한 뒤 빌드합니다."
check_tree

# 3) 빌드
STAMP=$(date +%Y%m%d-%H%M%S)
LOG=$WORK/$STAMP-$PROFILE.log
OUT=$WORK/$STAMP-$PROFILE.json
extra=()
[[ "$PROFILE" == "production" ]] && extra=(--auto-submit)
echo "빌드 중 (끝날 때까지 기다림, 전체 로그 $LOG)"
eas build --platform ios --profile "$PROFILE" --non-interactive --wait --json "${extra[@]}" >"$OUT" 2>"$LOG"
code=$?

# 판정은 끝난 뒤 다시 읽은 상태로 한다. eas-cli는 --json을 큐에 넣는 시점에 써 버리는 경우가 있어
# (--auto-submit일 때 IN_QUEUE로 남는다. 빌드 7 147b430f에서 겪음) $OUT의 status는 믿지 않고 id만 쓴다.
# 프로필과 상관없이 같은 길로 판정한다
VIEW=$WORK/$STAMP-$PROFILE.view.json
judge_builds() {
  local out=$1 view=$2 id
  local -a ids
  ids=(${(f)"$(node -e '
    try { const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      for (const b of Array.isArray(j) ? j : [j]) if (b?.id) console.log(b.id); } catch {}' "$out")"})
  : >"$view"
  for id in $ids; do
    eas build:view "$id" --json >>"$view" 2>>"$LOG" || echo "{\"id\":\"$id\",\"status\":\"VIEW_FAILED\"}" >>"$view"
    echo >>"$view"
  done
  node -e '
    const fs = require("fs");
    const builds = fs.readFileSync(process.argv[1], "utf8").split(/\n(?=\{)/).map((t) => t.trim()).filter(Boolean)
      .map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter(Boolean);
    for (const b of builds) {
      const link = `https://expo.dev/accounts/${b.project?.ownerAccount?.name ?? "jhs851"}/projects/${b.project?.slug ?? "jipbap"}/builds/${b.id}`;
      console.log(`결과 ${b.status} · ${b.buildProfile ?? "?"} · ${link}`);
      console.log(`COMMIT ${b.id} ${b.gitCommitHash ?? "?"}`);
      if (b.error?.message) console.log(`EAS 오류 ${b.error.errorCode ?? ""}: ${b.error.message}`);
      if (b.artifacts?.applicationArchiveUrl) console.log(`ARCHIVE ${b.artifacts.applicationArchiveUrl}`);
    }' "$view"
}
summary=$(judge_builds "$OUT" "$VIEW")
print -r -- "$summary" | grep -vE '^(ARCHIVE|COMMIT) '

# 3-①) 빌드 기록의 커밋이 검사한 커밋과 같은지 (EAS가 올린 코드 = 검사한 코드). 같으면 docs/stack-v2.md에 적을 줄을 찍는다
while read -r _ id built; do
  if [[ "$built" == "$SHA" ]]; then
    echo "커밋 일치: 검사 $SHORT = 빌드 기록 ${built[1,7]}"
    echo "기록 줄: $(date +%Y-%m-%d) · $PROFILE · 빌드 ${id[1,8]} · 커밋 $SHORT (검사 = 빌드)"
  else
    echo "멈춤: 검사한 커밋과 다릅니다: 검사 $SHORT, 빌드 기록 ${built[1,7]} (빌드 ${id[1,8]}). 이 빌드는 쓰지 말고 리더십에 알립니다." >&2
    mismatch=1
  fi
done < <(print -r -- "$summary" | grep '^COMMIT ')
[[ -z "${mismatch:-}" ]] || exit 1
if [[ $code -ne 0 || -z "$summary" ]] || ! print -r -- "$summary" | grep -q "결과 FINISHED"; then
  echo "EAS 오류 줄:" >&2
  grep -iE "error|failed|❌|✖" "$LOG" | sed -E 's/[[:alnum:]._%+-]+@[[:alnum:].-]+/<이메일>/g' | tail -15 >&2
  fail "빌드가 끝나지 않았습니다 (종료 코드 $code). 비대화 모드에서 Apple 쪽 확인이 필요하면 심바가 README의 손 명령으로 한 번 돌립니다."
fi

# 4) 시뮬레이터 앱 풀어 두기
if [[ "$PROFILE" == "simulator" ]]; then
  url=$(print -r -- "$summary" | sed -n 's/^ARCHIVE //p' | head -1)
  [[ -n "$url" ]] || fail "시뮬레이터 빌드의 내려받을 주소가 없습니다. 빌드 페이지에서 받아 $SIM_APP_ROOT/<날짜>/app.app에 두세요."
  dest=$SIM_APP_ROOT/$(date +%Y-%m-%d)
  [[ -e "$dest/app.app" ]] && fail "$dest/app.app이 이미 있습니다. 지우지 않았습니다. 확인 뒤 옮기고 다시 받으세요: $url"
  unpack=$WORK/$STAMP-sim
  mkdir -p "$unpack" "$dest"
  curl -fsSL "$url" -o "$unpack/app.tar.gz" || fail "시뮬레이터 앱을 내려받지 못했습니다."
  tar -xzf "$unpack/app.tar.gz" -C "$unpack" || fail "시뮬레이터 앱 압축을 풀지 못했습니다."
  app=$(find "$unpack" -maxdepth 2 -name "*.app" -type d | head -1)
  [[ -n "$app" ]] || fail "압축 안에 .app이 없습니다 ($unpack)."
  mv "$app" "$dest/app.app"
  echo "시뮬레이터 앱: $dest/app.app (maestro.sh가 가장 늦은 날짜를 쓴다)"
fi
