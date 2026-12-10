# 새 창 요청 경로: 가짜 검색 화면에서 각 요소를 누르고(evaluateJavaScript = 사용자 동작으로 침) 이동·새 창·메시지를 모은다
# 사용: python3 -I window.py [go blank blankOut open openOut openApp push late]
import json, os, subprocess, sys, time
D = os.environ.get("PROBE_SIM", "C526A515-709F-4BAF-AB40-E94ACD7E9861")
DOCS = subprocess.check_output(["xcrun", "simctl", "get_app_container", D, "local.webviewprobe2", "data"], text=True).strip() + "/Documents"
OUT = DOCS + "/out.jsonl"
def size(): return os.path.getsize(OUT) if os.path.exists(OUT) else 0
def send(cmd):
    with open(DOCS + "/cmd.json.tmp", "w") as f: json.dump(cmd, f)
    os.rename(DOCS + "/cmd.json.tmp", DOCS + "/cmd.json")
def events(pos):
    with open(OUT) as f:
        f.seek(pos); return [json.loads(l) for l in f.read().splitlines() if l.strip()]
keys = sys.argv[1:] or ["go", "blank", "blankOut", "open", "openOut", "openApp", "push", "late"]
for key in keys:
    send({"op": "load", "url": "https://www.coupang.com/np/search?q=a"}); time.sleep(2)
    pos = size()
    js = "window.openLater(); 1" if key == "late" else f"document.getElementById('{key}').click(); 1"
    send({"op": "eval", "id": "click", "js": js}); time.sleep(4 if key == "late" else 2.5)
    p2 = size(); send({"op": "eval", "id": "href", "js": "location.href"}); time.sleep(1)
    href = [e["value"] for e in events(p2) if e.get("id") == "href"]
    keep = ("nav", "windowOpen", "fake", "finish", "msg", "history", "probeBlockedFrame")
    seen = [{k: v for k, v in e.items() if k not in ("t",)} for e in events(pos) if e.get("ev") in keep]
    print(json.dumps({"click": key, "href": href[0] if href else None, "events": seen}, ensure_ascii=False))
