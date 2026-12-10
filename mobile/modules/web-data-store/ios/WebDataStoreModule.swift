import ExpoModulesCore
import WebKit

// 앱 안 쿠팡 웹뷰(react-native-webview, 기본 저장소)의 웹사이트 데이터를 모두 지운다 (F3-47 4번, docs/stack-v2.md E.15.4).
// 쿠키를 포함한 모든 종류, 처음부터 지금까지. 기기 안의 일이라 인터넷이 필요 없다(F3-47 5번).
// 본문은 Swift 시험 앱(tools/webview-probe)의 "clear" 명령과 같은 호출이다.
//
// 쿠팡 로그인 확인(F3-47 1번, Q-F47-1 A): 기본 저장소에 `.coupang.com`의 `CT_AT` 쿠키가 있는지만 본다.
// 쿠키의 이름과 도메인만 보고 값은 읽지 않는다(돌려주는 것도 참/거짓 하나). 근거는 시험 앱 1의 실제 기록
// (로그인 전에는 없고 로그인 뒤·앱 다시 켠 뒤에는 있음, docs/stack-v2.md E.15.10).
public final class WebDataStoreModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WebDataStore")

    AsyncFunction("clearAllAsync") { (promise: Promise) in
      DispatchQueue.main.async {
        WKWebsiteDataStore.default().removeData(
          ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
          modifiedSince: .distantPast
        ) {
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("hasCoupangSignInCookieAsync") { (promise: Promise) in
      DispatchQueue.main.async {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
          let found = cookies.contains { cookie in
            cookie.name == "CT_AT"
              && (cookie.domain == ".coupang.com" || cookie.domain == "coupang.com"
                || cookie.domain.hasSuffix(".coupang.com"))
          }
          promise.resolve(found)
        }
      }
    }
  }
}
