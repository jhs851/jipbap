#!/bin/zsh
# 사용: cmd.sh '<json>' [기다릴 초]  — 명령을 넣고 그 뒤 새로 생긴 출력 줄을 보여 준다
D=${PROBE_SIM:-C526A515-709F-4BAF-AB40-E94ACD7E9861}
DOCS="$(xcrun simctl get_app_container $D local.webviewprobe2 data)/Documents"
OUT="$DOCS/out.jsonl"
n=$( [ -f "$OUT" ] && wc -l < "$OUT" || echo 0 )
printf '%s' "$1" > "$DOCS/cmd.json.tmp" && mv "$DOCS/cmd.json.tmp" "$DOCS/cmd.json"
/bin/sleep ${2:-2}
tail -n +$((n+1)) "$OUT"
