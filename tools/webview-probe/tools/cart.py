# 담기 흐름 흉내 (앱이 할 일): 상품 주소 열기 → cart-ready(그 상품 프레임) → cart-run → (묶음 resume) → cart-outcome → 가짜 장바구니 읽기
# 사용: python3 -I cart.py <상품번호> '<item json>'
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
        f.seek(pos); data = f.read()
    return [json.loads(l) for l in data.splitlines() if l.strip()]
pid, item = sys.argv[1], json.loads(sys.argv[2])
run = "run-" + pid
pos = size()
send({"op": "load", "url": f"https://www.coupang.com/vp/products/{pid}"})
served = 0; resume = None; t0 = time.time(); outcome = None
while time.time() - t0 < 40:
    time.sleep(0.3)
    for e in events(pos):
        if e.get("ev") != "msg": continue
        if f"/vp/products/{pid}" not in e.get("frameUrl", ""): print("버림(다른 프레임)", e); continue
        m = json.loads(e["body"])
        if m["kind"] == "cart-resume": resume = m["resume"]
        if m["kind"] in ("cart-outcome", "cart-error") and m.get("runId") == run: outcome = m
    if outcome: break
    readies = [e for e in events(pos) if e.get("ev") == "msg" and json.loads(e["body"])["kind"] == "cart-ready"]
    if len(readies) > served:
        served = len(readies)
        cmd = {"v": 1, "cmd": "cart-run", "runId": run, "item": item, "resume": resume if served > 1 else None}
        js = "window.dispatchEvent(new MessageEvent('message', " + json.dumps({"data": json.dumps(cmd)}) + ")); 1"
        send({"op": "eval", "id": "cmd", "js": js})
        time.sleep(0.6)
print("outcome", json.dumps(outcome, ensure_ascii=False))
p2 = size(); send({"op": "eval", "id": "cart", "js": "JSON.stringify({cart: window.__cart || null, pc: window.__pcCart || null, marks: window.__marks || null})"})
time.sleep(1.2)
for e in events(p2):
    if e.get("id") == "cart": print("cart", e["value"])
navs = [e for e in events(pos) if e.get("ev") == "nav" and e["decision"]["kind"] != "allow"]
print("cancelled navs", [n["url"] for n in navs])
print("dialogs", [e for e in events(pos) if e.get("ev") in ("alert", "confirm")])
