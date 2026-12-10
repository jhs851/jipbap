// 웹뷰 시험 앱 2 (집밥 F3-46 8번 ㉰, 빌드·실행법은 docs/stack-v2.md E.15.9). react-native-webview 14.0.1과 같게 만든다:
// - 나뉜 실행 공간 없이 페이지 공간. 메인 프레임 문서 시작에 ReactNativeWebView.postMessage 통로·history 알림(라이브러리 스크립트 흉내),
//   모든 메인 프레임 문서 끝에 주입 파일(Documents/inject.js, 앱 생성 파일 글자 그대로).
// - 이동 판정은 앱과 같은 함수(Documents/decide.js = mobile/src/coupang-webview/navigation-decision.ts 묶음)를 JavaScriptCore로 부른다.
// - 가짜 쿠팡: 쿠팡 주소의 메인 프레임 이동은 판정이 허락하면 취소하고, 같은 주소로 Documents/fixtures/*.html을 loadHTMLString한다
//   (location이 진짜 쿠팡 주소가 되어 주소 가드를 지난다). 네트워크는 쓰지 않는다 — 콘텐츠 규칙으로 문서 밖 모든 http(s) 요청을 막고,
//   iframe의 http(s) 이동도 취소한다. 진짜 쿠팡에는 닿지 않는다.
// - 새 창 요청(target=_blank·window.open): 라이브러리처럼(onOpenWindow를 주지 않은 경우) 이동 판정을 거치고,
//   createWebViewWith에서 같은 웹뷰로 loadRequest한다(새 웹뷰는 만들지 않음). 그 load가 다시 판정을 거친다.
// - 호스트가 Documents/cmd.json에 명령을 넣으면 0.5초마다 읽어 실행하고 Documents/out.jsonl에 남긴다.
import JavaScriptCore
import UIKit
import WebKit

func docsURL() -> URL {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
}

func log(_ obj: [String: Any]) {
    var o = obj
    o["t"] = Date().timeIntervalSince1970
    guard let data = try? JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]),
          var line = String(data: data, encoding: .utf8) else { return }
    line += "\n"
    print(line, terminator: "")
    fflush(stdout)
    let url = docsURL().appendingPathComponent("out.jsonl")
    if let h = try? FileHandle(forWritingTo: url) {
        h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); try? h.close()
    } else {
        try? line.data(using: .utf8)!.write(to: url)
    }
}

func readDoc(_ name: String) -> String? {
    try? String(contentsOf: docsURL().appendingPathComponent(name), encoding: .utf8)
}

// 라이브러리(RNCWebViewImpl.m setMessagingEnabled)와 같은 통로
let postMessageSource = """
window.ReactNativeWebView = window.ReactNativeWebView || {};
window.ReactNativeWebView.postMessage = function (data) { window.webkit.messageHandlers.ReactNativeWebView.postMessage(String(data)); };
"""
// 라이브러리(resetupScripts)의 history 알림
let historyShimSource = """
(function(history) {
  function notify(type) { setTimeout(function() { window.webkit.messageHandlers.ReactNativeHistoryShim.postMessage(type) }, 0) }
  function shim(f) { return function pushState() { notify('other'); return f.apply(history, arguments) } }
  history.pushState = shim(history.pushState)
  history.replaceState = shim(history.replaceState)
  window.addEventListener('popstate', function() { notify('backforward') })
})(window.history)
"""
// 시험용 감시 (앱에는 없음): 주입 파일이 도는 동안 닿은 DOM·저장소·쿠키·입력 칸·누르기를 센다
let spySource = """
(function () {
  if (window.top !== window) return;
  var touches = []; window.__touches = touches; window.__ours = false;
  function spy(owner, key, label) {
    var d = Object.getOwnPropertyDescriptor(owner, key); if (!d) return;
    if (typeof d.value === 'function') { var f = d.value; Object.defineProperty(owner, key, Object.assign({}, d, { value: function () { if (window.__ours) touches.push(label); return f.apply(this, arguments); } })); }
    else if (d.get) { var g = d.get; Object.defineProperty(owner, key, Object.assign({}, d, { get: function () { if (window.__ours) touches.push(label); return g.call(this); } })); }
  }
  ['querySelector','querySelectorAll','getElementById','getElementsByTagName','getElementsByClassName','getElementsByName'].forEach(function (k) { spy(Document.prototype, k, 'document.' + k); spy(Element.prototype, k, 'element.' + k); });
  spy(Document.prototype, 'cookie', 'document.cookie'); spy(Document.prototype, 'forms', 'document.forms'); spy(Document.prototype, 'body', 'document.body'); spy(Document.prototype, 'title', 'document.title');
  spy(Node.prototype, 'textContent', 'node.textContent'); spy(HTMLElement.prototype, 'innerText', 'element.innerText'); spy(HTMLInputElement.prototype, 'value', 'input.value');
  spy(HTMLElement.prototype, 'click', 'element.click'); spy(EventTarget.prototype, 'dispatchEvent', 'dispatchEvent'); spy(EventTarget.prototype, 'addEventListener', 'addEventListener');
  spy(Storage.prototype, 'getItem', 'storage.getItem'); spy(Storage.prototype, 'setItem', 'storage.setItem'); spy(window, 'fetch', 'fetch');
  // PC 가짜 상품의 가짜 장바구니 요청을 기록만 한다 (네트워크 없음)
  var realFetch = window.fetch; window.__pcCart = [];
  window.fetch = function (input, init) { var u = String(input && input.url || input); if (u.indexOf('/__jipbap-e2e/cart') !== -1) { window.__pcCart.push(u.split('?')[1] || ''); return Promise.resolve(new Response(null, { status: 204 })); } return realFetch.apply(this, arguments); };
})();
"""

final class ProbeVC: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var webView: WKWebView!
    var timer: Timer?
    let js = JSContext()!
    var ruleList: WKContentRuleList?
    var synthetic = Set<String>()
    var spyOn = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let decide = readDoc("decide.js") ?? ""
        js.exceptionHandler = { _, e in log(["ev": "jsException", "error": e?.toString() ?? ""]) }
        js.evaluateScript(decide)
        log(["ev": "launched", "docs": docsURL().path, "decideBytes": decide.utf8.count])
        let rules = """
        [{"trigger":{"url-filter":".*","resource-type":["script","image","style-sheet","font","media","svg-document","ping","fetch","websocket","other","raw"]},"action":{"type":"block"}}]
        """
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "block-network", encodedContentRuleList: rules) { list, error in
            self.ruleList = list
            log(["ev": "rules", "ok": list != nil, "error": error.map { "\($0)" } ?? ""])
            self.makeWebView()
            self.timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.poll() }
        }
    }

    func makeWebView() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let ucc = config.userContentController
        if let list = ruleList { ucc.add(list) }
        ucc.add(self, name: "ReactNativeWebView")
        ucc.add(self, name: "ReactNativeHistoryShim")
        ucc.addUserScript(WKUserScript(source: historyShimSource, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.addUserScript(WKUserScript(source: postMessageSource, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if spyOn {
            ucc.addUserScript(WKUserScript(source: spySource, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            ucc.addUserScript(WKUserScript(source: "window.__ours = true;", injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        if let src = readDoc("inject.js") {
            ucc.addUserScript(WKUserScript(source: src, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
            log(["ev": "userScript", "bytes": src.utf8.count])
        }
        if spyOn {
            ucc.addUserScript(WKUserScript(source: "window.__ours = false;", injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        webView?.removeFromSuperview()
        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isInspectable = true
        view.addSubview(webView)
    }

    func fixtureKey(_ u: URL) -> String {
        let host = u.host?.lowercased() ?? ""
        let path = u.path
        switch host {
        case "login.coupang.com": return "login"
        case "cart.coupang.com": return "cart"
        case "checkout.coupang.com": return "checkout"
        default: break
        }
        if path.hasPrefix("/vp/products/90") { return "pc-product" }
        if path.hasPrefix("/vp/products/") { return "mobile-product" }
        if path.hasPrefix("/np/search") { return "search" }
        if path.hasPrefix("/scheme-test") { return "scheme" }
        return "home"
    }

    func open(_ s: String) {
        guard let u = URL(string: s) else { return }
        let key = fixtureKey(u)
        guard let html = readDoc("fixtures/\(key).html") else { log(["ev": "noFixture", "key": key]); return }
        synthetic.insert(u.absoluteString)
        webView.loadHTMLString(html, baseURL: u)
        log(["ev": "fake", "url": u.absoluteString, "fixture": key])
    }

    func poll() {
        let url = docsURL().appendingPathComponent("cmd.json")
        guard let data = try? Data(contentsOf: url) else { return }
        try? FileManager.default.removeItem(at: url)
        guard let cmd = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let op = cmd["op"] as? String else { log(["ev": "badCmd"]); return }
        let id = cmd["id"] as? String ?? ""
        switch op {
        case "load": open(cmd["url"] as? String ?? "")
        case "remake":
            spyOn = (cmd["spy"] as? Bool) ?? false
            makeWebView()
            log(["ev": "remade", "id": id, "spy": spyOn])
        case "eval":
            // 시험 진행용(앱의 injectJavaScript·postMessage와 같은 페이지 공간 evaluateJavaScript)
            webView.evaluateJavaScript(cmd["js"] as? String ?? "") { v, e in
                log(["ev": "eval", "id": id, "ok": e == nil, "value": v.map { "\($0)" } ?? "", "error": e.map { "\($0)" } ?? ""])
            }
        case "decideAll":
            // 앱 jest와 같은 사례를 같은 함수로 (Documents/cases.json)
            let fn = js.objectForKeyedSubscript("jipbapDecide")!
            let cases = (try? JSONSerialization.jsonObject(with: Data((readDoc("cases.json") ?? "[]").utf8))) as? [[String: Any]] ?? []
            var results: [[String: Any]] = []
            for c in cases {
                let r = fn.call(withArguments: [["url": c["url"] ?? "", "isTopFrame": c["isTopFrame"] ?? false]])
                results.append(["note": c["note"] ?? "", "got": r?.toDictionary() ?? [:]])
            }
            log(["ev": "decideAll", "id": id, "results": results])
        case "cookies":
            WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cs in
                log(["ev": "cookies", "id": id, "count": cs.count, "list": cs.map { "\($0.domain) \($0.name)" }.sorted()])
            }
        case "setCookie":
            let props: [HTTPCookiePropertyKey: Any] = [.domain: cmd["domain"] as? String ?? ".coupang.com", .path: "/", .name: cmd["name"] as? String ?? "x", .value: "1", .expires: Date().addingTimeInterval(86400)]
            if let c = HTTPCookie(properties: props) {
                WKWebsiteDataStore.default().httpCookieStore.setCookie(c) { log(["ev": "cookieSet", "id": id]) }
            }
        case "clear":
            // 앱의 로컬 모듈(web-data-store clearAllAsync)과 같은 호출
            WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {
                log(["ev": "cleared", "id": id])
            }
        case "signedIn":
            // 앱의 로컬 모듈(web-data-store hasCoupangSignInCookieAsync)과 같은 조건: 이름 CT_AT + coupang.com 도메인, 값은 읽지 않음
            WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
                let found = cookies.contains { cookie in
                    cookie.name == "CT_AT"
                        && (cookie.domain == ".coupang.com" || cookie.domain == "coupang.com"
                            || cookie.domain.hasSuffix(".coupang.com"))
                }
                log(["ev": "signedIn", "id": id, "found": found])
            }
        default: log(["ev": "unknownOp", "op": op])
        }
    }

    // 라이브러리처럼 isTopFrame = 요청 주소 == 메인 문서 주소, 판정은 앱과 같은 함수
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let u = action.request.url
        let s = u?.absoluteString ?? ""
        if synthetic.remove(s) != nil { decisionHandler(.allow); return }
        let isTop = action.request.url == action.request.mainDocumentURL
        let fn = js.objectForKeyedSubscript("jipbapDecide")!
        let r = fn.call(withArguments: [["url": s, "isTopFrame": isTop]])?.toDictionary() ?? [:]
        let kind = r["kind"] as? String ?? "?"
        let newWindow = action.targetFrame == nil
        log(["ev": "nav", "url": s, "isTopFrame": isTop, "mainFrame": action.targetFrame?.isMainFrame ?? false, "newWindow": newWindow, "type": action.navigationType.rawValue, "decision": r])
        if kind != "allow" {
            decisionHandler(.cancel)
            if let open = r["open"] as? String { self.open(open) }
            return
        }
        // 새 창 요청은 라이브러리처럼 허락만 한다 — 이어서 createWebViewWith가 같은 웹뷰로 싣는다(새 웹뷰가 없어 이 단계에선 네트워크 없음)
        if newWindow { decisionHandler(.allow); return }
        let scheme = u?.scheme?.lowercased() ?? ""
        if scheme == "http" || scheme == "https" {
            // 네트워크를 쓰지 않는다: 메인 프레임은 가짜 쿠팡으로, iframe은 막는다
            decisionHandler(.cancel)
            if isTop { self.open(s) } else { log(["ev": "probeBlockedFrame", "url": s]) }
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        log(["ev": "finish", "url": webView.url?.absoluteString ?? "", "title": webView.title ?? ""])
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { log(["ev": "fail", "error": "\(error)"]) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { log(["ev": "failProvisional", "error": "\(error)"]) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { log(["ev": "processTerminated"]) }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        // 라이브러리(RNCWebViewImpl.m createWebViewWithConfiguration, onOpenWindow 없음)와 같게
        let loads = !(action.targetFrame?.isMainFrame ?? false)
        log(["ev": "windowOpen", "url": action.request.url?.absoluteString ?? "", "loadsInSameWebView": loads])
        if loads { webView.load(action.request) }
        return nil
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        log(["ev": "alert", "message": message]); completionHandler()
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        log(["ev": "confirm", "message": message]); completionHandler(false)
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "ReactNativeHistoryShim" {
            log(["ev": "history", "type": "\(message.body)", "url": webView.url?.absoluteString ?? ""])
            return
        }
        log(["ev": "msg", "body": "\(message.body)", "frameUrl": message.frameInfo.request.url?.absoluteString ?? "", "mainFrame": message.frameInfo.isMainFrame])
    }
}

final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = ProbeVC()
        window?.makeKeyAndVisible()
        return true
    }
}

UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
