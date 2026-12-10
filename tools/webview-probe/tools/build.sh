#!/bin/zsh
# 시험 앱 2 빌드·설치 (시뮬레이터 전용, 서명 없음). 사용: tools/build.sh [출력 폴더]
# 산출물은 저장소 밖(기본: $TMPDIR/webview-probe2-build)에 둔다.
set -e
HERE=${0:A:h:h}
D=${PROBE_SIM:-C526A515-709F-4BAF-AB40-E94ACD7E9861}
OUT=${1:-${TMPDIR:-/tmp}/webview-probe2-build}
ARCH=$(uname -m)
APP="$OUT/WebviewProbe2.app"
mkdir -p "$APP"
cp "$HERE/app/Info.plist" "$APP/Info.plist"
xcrun -sdk iphonesimulator swiftc -target "$ARCH-apple-ios17.0-simulator" -O "$HERE/app/main.swift" -o "$APP/WebviewProbe2"
codesign -s - --force "$APP"
xcrun simctl install "$D" "$APP"
echo "installed $APP"
