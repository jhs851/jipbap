import ExpoModulesCore
import WebKit

// 앱 안 쿠팡 웹뷰(react-native-webview, 기본 저장소)의 웹사이트 데이터를 모두 지운다 (F3-47 4번, docs/stack-v2.md E.15.4).
// 쿠키를 포함한 모든 종류, 처음부터 지금까지. 기기 안의 일이라 인터넷이 필요 없다(F3-47 5번).
// 본문은 Swift 시험 앱(tools/webview-probe)의 "clear" 명령과 같은 호출이다.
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
  }
}
