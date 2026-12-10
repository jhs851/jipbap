# 상품 화면이 아닌 가짜 쿠팡 화면에서 주입 파일이 닿은 곳·보낸 메시지 (감시 켠 웹뷰)
import json, os, subprocess, sys, time
D = os.environ.get("PROBE_SIM", "C526A515-709F-4BAF-AB40-E94ACD7E9861")
DOCS = subprocess.check_output(["xcrun", "simctl", "get_app_container", D, "local.webviewprobe2", "data"], text=True).strip() + "/Documents"
OUT = DOCS + "/out.jsonl"
def size(): return os.path.getsize(OUT)
def send(cmd):
    with open(DOCS + "/cmd.json.tmp", "w") as f: json.dump(cmd, f)
    os.rename(DOCS + "/cmd.json.tmp", DOCS + "/cmd.json")
def events(pos):
    with open(OUT) as f:
        f.seek(pos); return [json.loads(l) for l in f.read().splitlines() if l.strip()]
for url in sys.argv[1:]:
    pos = size(); send({"op": "load", "url": url}); time.sleep(2)
    p2 = size(); send({"op": "eval", "id": "t", "js": "JSON.stringify({touches: window.__touches, title: document.title, href: location.href})"}); time.sleep(1.2)
    val = [e["value"] for e in events(p2) if e.get("id") == "t"]
    msgs = [e for e in events(pos) if e.get("ev") == "msg"]
    print(json.dumps({"url": url, "page": json.loads(val[0]) if val and val[0] else None, "messages": msgs}, ensure_ascii=False))
