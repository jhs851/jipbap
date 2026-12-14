#!/bin/zsh
# eas-build.sh 래퍼 시험 (F3-55, C-14). 빌드 횟수를 쓰지 않는다: 진짜 EAS·키체인·표준 검사 대신 가짜를 쓴다.
#   mobile/scripts/eas-build.test.sh
# 임시 폴더에 작은 git 저장소를 만들고 래퍼를 복사해 돌린다 (이 저장소의 HEAD·작업 트리는 건드리지 않는다).
# - 키체인: PATH 앞의 가짜 `security`
# - EAS CLI: JIPBAP_EAS_BIN 가짜 명령. FAKE_MODE로 "검사 뒤 새 커밋"·"검사 뒤 앱 경로 변경"·"빌드 기록의 커밋이 다름"을 흉내 낸다
# - 표준 검사: 래퍼가 통과를 적어 두는 $TMPDIR/jipbap-eas/checked/<sha>를 미리 만든다
set -u

SELF=${0:A}
WRAPPER=${SELF:h}/eas-build.sh
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
REPO=$T/repo
BIN=$T/bin
mkdir -p "$REPO/mobile/scripts" "$REPO/domain" "$BIN" "$T/tmp"
cp "$WRAPPER" "$REPO/mobile/scripts/eas-build.sh"

cat >"$BIN/security" <<'EOF'
#!/bin/sh
echo fake-token
EOF
cat >"$BIN/fake-eas" <<'EOF'
#!/bin/zsh
case "$1" in
  build:list)
    [[ "$FAKE_MODE" == move-head ]] && git -C "$FAKE_REPO" commit -q --allow-empty -m "다른 사람 커밋"
    [[ "$FAKE_MODE" == dirty ]] && echo x >"$FAKE_REPO/mobile/new.txt"
    echo '[]' ;;
  build)
    touch "$FAKE_BUILT"
    echo '[{"id":"fake-build-0001"}]' ;;
  build:view)
    commit=${FAKE_VIEW_COMMIT:-$(git -C "$FAKE_REPO" rev-parse HEAD)}
    echo "{\"id\":\"$2\",\"status\":\"FINISHED\",\"buildProfile\":\"development\",\"gitCommitHash\":\"$commit\"}" ;;
esac
EOF
chmod +x "$BIN/security" "$BIN/fake-eas"

git -C "$REPO" init -q
git -C "$REPO" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
git -C "$REPO" add -A
git -C "$REPO" -c user.name=t -c user.email=t@example.com commit -q -m wrapper

failures=0
# 사례 하나: 이름, FAKE_MODE, 기대 종료 코드, 출력에 있어야 할 글자, 빌드 명령이 불렸어야 하나(yes/no)
case_run() {
  local name=$1 mode=$2 want_code=$3 want_text=$4 want_built=$5
  git -C "$REPO" reset -q --hard
  git -C "$REPO" clean -qfd
  local sha
  sha=$(git -C "$REPO" rev-parse HEAD)
  mkdir -p "$T/tmp/jipbap-eas/checked"
  echo "시험" >"$T/tmp/jipbap-eas/checked/$sha"
  rm -f "$T/built"
  local view_commit=""
  [[ "$mode" == view-mismatch ]] && view_commit=0123456789abcdef0123456789abcdef01234567
  local out code
  out=$(printf 'y\n' | env PATH="$BIN:$PATH" TMPDIR="$T/tmp" JIPBAP_EAS_BIN="$BIN/fake-eas" \
    FAKE_MODE="$mode" FAKE_REPO="$REPO" FAKE_BUILT="$T/built" FAKE_VIEW_COMMIT="$view_commit" \
    GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com \
    "$REPO/mobile/scripts/eas-build.sh" development 2>&1)
  code=$?
  local built=no
  [[ -f "$T/built" ]] && built=yes
  if [[ $code -eq $want_code && "$out" == *"$want_text"* && $built == "$want_built" ]]; then
    echo "통과 $name"
  else
    echo "실패 $name (종료 $code, 빌드 $built)"
    print -r -- "$out" | sed 's/^/    /'
    failures=$((failures + 1))
  fi
}

case_run "검사한 커밋 그대로면 빌드하고 기록 줄을 찍는다" ok 0 "기록 줄: " yes
case_run "검사 뒤 새 커밋이 생기면 빌드하지 않고 멈춘다" move-head 1 "검사한 커밋과 다릅니다: 검사" no
case_run "검사 뒤 앱 경로에 커밋 안 된 변경이 생기면 멈춘다" dirty 1 "앱 쪽 경로에 커밋 안 된 변경이 있습니다" no
case_run "빌드 기록의 커밋이 검사한 커밋과 다르면 실패로 알린다" view-mismatch 1 "빌드 기록 0123456" yes

[[ $failures -eq 0 ]] && echo "모두 통과" || { echo "실패 $failures"; exit 1; }
