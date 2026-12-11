#!/bin/zsh
# 폰 시계를 해가 바뀌는 세 시각으로 바꿔 mobile jest 전체를 돈다 (tickets-v3 F3-57 2번).
#
#   mobile/scripts/clock-check.sh              세 시각 전부
#   mobile/scripts/clock-check.sh 2027-03-01T09:00:00+09:00   고른 시각만 (여러 개 가능)
#
# 시계는 src/testing/shifted-clock.ts가 JIPBAP_TEST_CLOCK을 읽어 바꾼다(한국 시각, 실제 시간만큼 흐름).
# 시간대는 이 맥의 시간대 그대로다. 그 mobile 폴더의 ./node_modules/.bin/jest를 부르므로 표준 검사의 worktree(--keep) 안에서도 돈다.
# 시각마다 결과를 한 줄로 보이고, 하나라도 실패하면 종료 코드 1.
set -u

cd "${0:A:h}/.." || exit 1

clocks=("$@")
if (( ${#clocks} == 0 )); then
  clocks=(
    2026-12-31T23:59:00+09:00
    2027-01-01T00:00:00+09:00
    2027-01-04T00:00:00+09:00
  )
fi

failed=0
results=()
for clock in $clocks; do
  echo "== JIPBAP_TEST_CLOCK=$clock"
  if JIPBAP_TEST_CLOCK=$clock ./node_modules/.bin/jest --ci; then
    results+=("통과  $clock")
  else
    results+=("실패  $clock")
    failed=1
  fi
done

echo
print -l $results
exit $failed
