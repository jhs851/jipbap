#!/bin/zsh
# 앱 Maestro 흐름을 명령 하나로 돌린다 (mobile/README.md "Maestro 흐름 돌리기").
#
#   mobile/scripts/maestro.sh all                 흐름표(mobile/scripts/flows.tsv)의 흐름 전부
#   mobile/scripts/maestro.sh f2-03-1-2 f2-45-1   고른 흐름만 (표의 순서가 아니라 적은 순서)
#   mobile/scripts/maestro.sh captures/week-and-shopping   캡처 묶음 (mobile/scripts/captures/, all에는 들지 않는다)
#
# 하는 일 (흐름마다 표의 칸대로):
#   1. 테스트 잠금을 잡는다 (scripts/test-lock.ts. 이미 잠금 안이면 그대로)
#   2. 서버를 빌드한다 (SKIP_BUILD=1이면 건너뜀), E2E DB(54329)를 띄운다
#   3. 시뮬레이터 앱을 만든다: EAS 시뮬레이터 빌드(JIPBAP_SIM_APP)에 지금 JS 번들을 끼운다. 풀림 값이 필요한 흐름은 따로 한 벌
#   4. 서버(3100)를 그 흐름의 오늘·AI 대본으로 띄우고(바뀔 때만 다시), 시작 상태 스크립트를 부르고, 앱을 설치하고, 흐름을 돈다
#   5. 끝나면(실패·Ctrl+C 포함) 서버·DB를 끄고 시뮬레이터의 화면 모드·글자 크기를 되돌린다
#
# 환경 변수
#   JIPBAP_SIM_APP   EAS `simulator` 빌드의 app.app 경로. 기본은 ~/jipbap-sim-app/<빌드 날짜>/app.app 중 가장 늦은 날짜.
#                    네이티브가 바뀌면 새 빌드를 받아 새 날짜 폴더에 둔다 (README "시뮬레이터 앱")
#   DEVICE           시뮬레이터 이름이나 UDID. 기본 "iPhone SE (3rd generation)" (기기 표는 README)
#   LOOK_SIZE        글자 크기 (simctl ui content_size 값. 예: accessibility-extra-extra-extra-large = AX5). 기본 large
#   LOOK_APPEARANCE  light | dark. 기본 light
#   OUT              캡처·결과 폴더. 기본 $TMPDIR/jipbap-maestro/<시각>
#   SKIP_BUILD=1     서버 빌드(next build)를 건너뛴다 (바로 앞에 빌드했을 때)
#   SKIP_APP=1       앱 번들을 다시 만들지 않는다 (바로 앞에 만든 것을 다시 쓸 때)
set -u
set -o pipefail

# 이 맥의 Node 26(nvm)과 Maestro(~/.maestro/bin)를 쓴다
NODE26=$(ls -d "$HOME"/.nvm/versions/node/v26.*/bin 2>/dev/null | tail -1)
export PATH=${NODE26:+$NODE26:}$PATH:$HOME/.maestro/bin

SCRIPT_DIR=${0:A:h}
MOBILE=${SCRIPT_DIR:h}
ROOT=${MOBILE:h}
LOCK_CODE=jipbap-e2e-lock-code-000001

if [[ -z "${JIPBAP_TEST_LOCK_PID:-}" ]]; then
  exec node "$ROOT/scripts/test-lock.ts" zsh "$0" "$@"
fi

if [[ $# -eq 0 ]]; then
  sed -n '2,6p' "$0"
  exit 2
fi
if [[ -z "${JIPBAP_SIM_APP:-}" ]]; then
  JIPBAP_SIM_APP=$(ls -d "$HOME"/jipbap-sim-app/*/app.app 2>/dev/null | sort | tail -1)
fi
if [[ -z "${JIPBAP_SIM_APP:-}" || ! -d "${JIPBAP_SIM_APP:-}" ]]; then
  echo "시뮬레이터 앱이 없습니다. ~/jipbap-sim-app/<빌드 날짜>/app.app에 EAS 시뮬레이터 빌드를 두거나 JIPBAP_SIM_APP을 주세요 (README '시뮬레이터 앱')." >&2
  exit 2
fi

DEVICE=${DEVICE:-"iPhone SE (3rd generation)"}
# 이름이면 UDID로 바꾼다: 가장 새 iOS 런타임에서 그 이름(또는 "그 이름 26.3"처럼 뒤에 붙은 것)의 기기.
# 옛 런타임(iOS 17 등)의 기기는 떠 있는 탭 바·대화 막대(iOS 26)가 없어 흐름이 맞지 않는다
if [[ ! "$DEVICE" =~ ^[0-9A-F-]{36}$ ]]; then
  UDID=$(xcrun simctl list devices available -j | DEVICE_NAME="$DEVICE" node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const name = process.env.DEVICE_NAME;
    const version = (key) => (key.match(/iOS-(\d+)-(\d+)/) ?? []).slice(1).map(Number);
    const runtimes = Object.keys(devices).filter((key) => key.includes("iOS"))
      .sort((a, b) => { const [x, y] = [version(a), version(b)]; return y[0] - x[0] || y[1] - x[1]; });
    for (const key of runtimes) {
      const found = devices[key].find((d) => d.name === name || d.name.startsWith(name + " "));
      if (found) { console.log(found.udid); break; }
    }')
  if [[ -z "$UDID" ]]; then
    echo "시뮬레이터를 찾지 못했습니다: $DEVICE (xcrun simctl list devices available)" >&2
    exit 2
  fi
  DEVICE=$UDID
fi
STAMP=$(date +%Y%m%d-%H%M%S)
WORK=${TMPDIR:-/tmp}/jipbap-maestro
OUT=${OUT:-$WORK/$STAMP}
mkdir -p "$WORK" "$OUT"
LOG=$OUT/run.log

# 흐름표 읽기
typeset -A PREPARE TODAY SERVER APP REINSTALL
ALL=()
while IFS=$'\t' read -r flow prepare today server app reinstall; do
  [[ -z "$flow" || "$flow" == \#* ]] && continue
  [[ "$flow" != captures/* ]] && ALL+=("$flow")
  PREPARE[$flow]=$prepare TODAY[$flow]=$today SERVER[$flow]=$server APP[$flow]=$app REINSTALL[$flow]=$reinstall
done < "$SCRIPT_DIR/flows.tsv"

FLOWS=()
if [[ "$1" == "all" ]]; then FLOWS=("${ALL[@]}"); else FLOWS=("$@"); fi
for flow in "${FLOWS[@]}"; do
  if [[ -z "${PREPARE[$flow]:-}" ]]; then
    echo "흐름표에 없는 흐름: $flow (mobile/scripts/flows.tsv에 줄을 더하세요)" >&2
    exit 2
  fi
done

if lsof -nP -iTCP:3100 -iTCP:54329 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "포트 3100 또는 54329를 누가 쓰고 있습니다. 잠금 밖에서 띄운 서버·DB를 먼저 끄세요:" >&2
  lsof -nP -iTCP:3100 -iTCP:54329 -sTCP:LISTEN >&2
  exit 1
fi

DB_PID="" SERVER_PID="" SERVER_KEY=""
cleanup() {
  [[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null
  [[ -n "$DB_PID" ]] && kill "$DB_PID" 2>/dev/null
  for pid in $(lsof -nP -tiTCP:3100 -sTCP:LISTEN 2>/dev/null) $(lsof -nP -tiTCP:54329 -sTCP:LISTEN 2>/dev/null); do
    kill "$pid" 2>/dev/null
  done
  xcrun simctl ui "$DEVICE" appearance light >/dev/null 2>&1
  xcrun simctl ui "$DEVICE" content_size large >/dev/null 2>&1
}
trap cleanup EXIT INT TERM

cd "$ROOT"

# 1) 서버 빌드와 E2E DB
if [[ -z "${SKIP_BUILD:-}" ]]; then
  echo "서버 빌드 중… ($LOG)"
  pnpm build >>"$LOG" 2>&1 || { echo "서버 빌드 실패: $LOG" >&2; exit 1; }
fi
# 기록은 매번 새로 쓴다: 같은 OUT으로 다시 돌면 앞 실행의 "듣는 중" 줄을 보고 DB가 뜨기 전에 넘어갔다 (2026-12-08 F3-31)
pnpm e2e:db >"$OUT/e2e-db.log" 2>&1 &
DB_PID=$!
for _ in {1..60}; do grep -q "듣는 중" "$OUT/e2e-db.log" && break; sleep 1; done
# 서버 환경 변수(E2E DB 주소, 로그인 서명 키·서버 주소)는 확장 E2E와 같은 곳(db/e2e/server-env.ts)에서 받는다
SERVER_ENV=("${(@f)$(node db/e2e/print-server-env.ts)}")
if [[ ${#SERVER_ENV[@]} -lt 4 ]]; then
  echo "E2E 서버 환경 변수를 읽지 못했습니다 (db/e2e/print-server-env.ts)" >&2
  exit 1
fi

# 2) 시뮬레이터 앱 (지금 JS 번들을 끼운 것). 필요한 변형만 만든다
build_app() {
  local variant=$1 dest=$WORK/app-$1
  if [[ -n "${SKIP_APP:-}" && -d "$dest/app.app" ]]; then return 0; fi
  echo "앱 번들 만드는 중: $variant"
  local unlock=""
  if [[ "$variant" == "unlocked" ]]; then
    unlock=$(node -e "console.log(require('crypto').createHmac('sha256','$LOCK_CODE').update('jipbap-ai-unlock-v1').digest('hex'))")
  fi
  # photo: 사진 네이티브 모듈 대신 가짜 사진 (F3-65, mobile/src/photo-fill/e2e-fake-photo.ts). 지금 시뮬레이터 앱에는 모듈이 없다
  local fake_photo=""
  if [[ "$variant" == "photo" ]]; then
    fake_photo=1
  fi
  local embed=$WORK/embed-$variant
  rm -rf "$embed" && mkdir -p "$embed"
  # 공개 값은 EAS 시뮬레이터 프로필과 같은 값: Google iOS 클라이언트 ID(없으면 Google 단추가 숨는다),
  # 처리방침 주소·문의 이메일(없으면 설정 계정 줄의 그 칸이 숨는다, design-v3 34장)
  local google_id privacy_url contact_email
  google_id=$(node -e "console.log(require('$MOBILE/eas.json').build.simulator.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '')")
  privacy_url=$(node -e "console.log(require('$MOBILE/eas.json').build.simulator.env.EXPO_PUBLIC_PRIVACY_URL ?? '')")
  contact_email=$(node -e "console.log(require('$MOBILE/eas.json').build.simulator.env.EXPO_PUBLIC_CONTACT_EMAIL ?? '')")
  (cd "$MOBILE" && EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3100 EXPO_PUBLIC_E2E_UNLOCK_KEY=$unlock EXPO_PUBLIC_E2E_FAKE_PHOTO=$fake_photo \
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=$google_id EXPO_PUBLIC_PRIVACY_URL=$privacy_url EXPO_PUBLIC_CONTACT_EMAIL=$contact_email \
    npx expo export:embed --platform ios --dev false --entry-file node_modules/expo-router/entry.js \
      --bundle-output "$embed/main.jsbundle" --assets-dest "$embed") >>"$LOG" 2>&1 \
    || { echo "JS 번들 실패: $LOG" >&2; return 1; }
  local hermesc
  hermesc=$(ls -d "$ROOT"/node_modules/.pnpm/hermes-compiler@*/node_modules/hermes-compiler/hermesc/osx-bin/hermesc | head -1)
  "$hermesc" -emit-binary -O -out "$embed/main.hbc" "$embed/main.jsbundle" >>"$LOG" 2>&1 \
    || { echo "hermesc 실패: $LOG" >&2; return 1; }
  rm -rf "$dest" && mkdir -p "$dest" && cp -R "$JIPBAP_SIM_APP" "$dest/app.app"
  cp "$embed/main.hbc" "$dest/app.app/main.jsbundle"
  cp -R "$embed/assets/." "$dest/app.app/assets/"
  codesign --force --deep --sign - "$dest/app.app" >>"$LOG" 2>&1
}
typeset -A BUILT
for flow in "${FLOWS[@]}"; do
  variant=${APP[$flow]}
  if [[ -z "${BUILT[$variant]:-}" ]]; then
    build_app "$variant" || exit 1
    BUILT[$variant]=1
  fi
done

xcrun simctl boot "$DEVICE" >/dev/null 2>&1
xcrun simctl ui "$DEVICE" appearance "${LOOK_APPEARANCE:-light}"
xcrun simctl ui "$DEVICE" content_size "${LOOK_SIZE:-large}"

# 3) 흐름마다
start_server() {
  local today=$1 server=$2
  if [[ -n "$SERVER_PID" ]]; then
    kill "$SERVER_PID" 2>/dev/null
    for pid in $(lsof -nP -tiTCP:3100 -sTCP:LISTEN 2>/dev/null); do kill "$pid" 2>/dev/null; done
    for _ in {1..30}; do lsof -nP -iTCP:3100 -sTCP:LISTEN >/dev/null 2>&1 || break; sleep 1; done
  fi
  local extra=()
  if [[ "$server" == "lock" ]]; then
    extra=(AI_LOCK_CODE=$LOCK_CODE)
  elif [[ "$server" != "plain" ]]; then
    extra=(AI_LOCK_CODE=$LOCK_CODE E2E_AI_SCRIPT=e2e/ai-scripts/$server.json)
  fi
  # SERVER_ENV: E2E DB 주소와 로그인 라이브러리(v3)의 E2E 전용 서명 키·서버 주소, 빈 ANTHROPIC_API_KEY (db/e2e/server-env.ts).
  # 운영 값과 무관하다. next start는 .env.local을 읽지만 여기서 넘긴 빈 키가 이겨 실제 Claude를 부르지 않는다
  env "${SERVER_ENV[@]}" E2E_TODAY=$today "${extra[@]}" \
    pnpm start --port 3100 >>"$OUT/server.log" 2>&1 &
  SERVER_PID=$!
  for _ in {1..60}; do curl -s http://127.0.0.1:3100/api/today >/dev/null && return 0; sleep 1; done
  echo "서버가 뜨지 않았습니다: $OUT/server.log" >&2
  return 1
}

INSTALLED=""
PASSED=() FAILED=()
for flow in "${FLOWS[@]}"; do
  key="${TODAY[$flow]}|${SERVER[$flow]}"
  if [[ "$key" != "$SERVER_KEY" ]]; then
    start_server "${TODAY[$flow]}" "${SERVER[$flow]}" || exit 1
    SERVER_KEY=$key
  fi
  if [[ "${PREPARE[$flow]}" != "-" ]]; then
    node "e2e/app-prepare/${PREPARE[$flow]}.ts" >>"$LOG" 2>&1 \
      || { echo "시작 상태 실패: ${PREPARE[$flow]} ($LOG)" >&2; FAILED+=("$flow"); continue; }
  fi
  variant=${APP[$flow]}
  if [[ "${REINSTALL[$flow]}" == "yes" ]]; then
    xcrun simctl uninstall "$DEVICE" com.jhs851.jipbap >/dev/null 2>&1
    INSTALLED=""
  fi
  if [[ "$INSTALLED" != "$variant" ]]; then
    xcrun simctl install "$DEVICE" "$WORK/app-$variant/app.app" || { echo "설치 실패" >&2; exit 1; }
    INSTALLED=$variant
  fi
  echo "▶ $flow"
  file=$MOBILE/.maestro/$flow.yaml
  [[ -f "$file" ]] || file=$SCRIPT_DIR/$flow.yaml
  flowlog=$OUT/${flow//\//-}.log
  if (cd "$MOBILE/.maestro" && maestro --device "$DEVICE" test "$file" --test-output-dir "$OUT" >>"$flowlog" 2>&1); then
    PASSED+=("$flow")
  else
    FAILED+=("$flow")
    grep -E "FAILED|Assertion is false" "$flowlog" | head -3 | sed 's/^/    /'
  fi
done

echo
echo "통과 ${#PASSED[@]}: ${PASSED[*]:-}"
echo "실패 ${#FAILED[@]}: ${FAILED[*]:-}"
echo "캡처·기록: $OUT"
[[ ${#FAILED[@]} -eq 0 ]]
