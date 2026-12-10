# v3 조사: 앱 안 웹뷰로 쿠팡 담기 vs Safari 확장 (po)

- 작성: po, 2026-12-09. 계기: 심바 질문 "Safari 확장으로 따로 열어서 누르는 게 최선인가? 앱에서 웹뷰(WKWebView, react-native-webview)로 쿠팡을 띄우고 거기서 목록 열기·자동 담기를 하면 안 되나?" → 심바가 "조사 먼저"를 고름. 결정은 이 조사 뒤 심바가 한다. 그동안 Safari 작업(F3-38~42)은 계속한다.
- 범위: **정책·사실**만 본다. 웹뷰가 기술적으로 되는지는 fe가 시뮬레이터로 따로 본다(7장 질문 목록).
- 조사 날짜: 아래 원문은 모두 **2026-12-09**에 열거나 검색해 확인했다. 열지 못한 것은 **미확인**으로 적었다.
- po는 법률 판단을 하지 않는다. "우리에게 생기는 일"은 문구와 기능을 맞대 본 po 해석이다.
- 비교 기준(지금 방식): decisions 374행(Safari 확장을 App Store 빌드에 넣고 자동 담기는 서버 권한으로 켬, 심사 메모에 적지 않음), 376행(심사 메모에 사실 아닌 문장 금지), 380행(확장은 앱 로그인을 키체인으로 넘겨받음), `docs/v3-research-policy.md` 3·3-1장, `docs/app-store-connect.md` 2.3 "Safari 확장이 든 빌드".

이 문서에서 "웹뷰 방식"은 이것을 말한다: 집밥 앱 화면 안에 `WKWebView`(react-native-webview)로 `www.coupang.com`을 띄우고, 사용자가 그 안에서 쿠팡에 로그인하고, 앱이 그 페이지에 스크립트를 넣어 목록을 보이고 수량 채우기·"장바구니 담기" 누르기를 한다.

---

## 1. App Store 심사 지침

출처: [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (2026-12-09 확인, 개정일 표시 없음).

| 조항 | 원문 (발췌) | 웹뷰 방식 | 지금 Safari 확장 방식 |
|---|---|---|---|
| 5.2.2 Third-Party Sites/Services | "If your app uses, accesses, monetizes access to, or displays content from a third-party service, ensure that you are specifically permitted to do so under the service's terms of use. Authorization must be provided upon request." | **바로 해당한다.** 우리 앱 화면이 쿠팡 콘텐츠를 "displays"한다. 심사자가 쿠팡의 허락을 보여 달라고 하면 우리는 낼 것이 없다(쿠팡과 협의한 적 없음, 3장). | 확장도 쿠팡 서비스를 "uses, accesses"하므로 문장상 벗어나지는 않는다. 다만 쿠팡 화면은 Safari가 보여 주고 우리 앱 화면에는 쿠팡 콘텐츠가 없다. 심사자 눈에 띄는 정도가 낮다(po 해석) |
| 5.2.1 Generally | 상표·저작물을 허락 없이 쓰지 말 것, "Apps should be submitted by the person or legal entity that owns or has licensed the intellectual property" | 쿠팡 로고·상품 사진이 우리 앱 화면에 그대로 뜬다. 제3자 사이트를 감싼 웹뷰 앱이 5.2.1로 "권리를 증명하라"는 거절을 받는다는 해설이 있다([appsubmitter.io, 2026년 글, 날짜 표시 없음](https://www.appsubmitter.io/blog/webview-app-rejected-guideline-5-2-1/) — 2차 자료, 거절 문구는 의역이라고 밝힘) | 앱 화면에 쿠팡 콘텐츠가 없다. 확장 이름·설명에 "쿠팡" 글자를 쓰는 정도(지금 심사 메모 SAFARI EXTENSION 단락) |
| 5.2.3 Audio/Video Downloading | 제3자 음악·영상 저장·변환·내려받기 금지 | 해당 없음 | 해당 없음 |
| 4.2 Minimum Functionality / 4.2.2 | "elevate it beyond a repackaged website", "shouldn't primarily be … web clippings, content aggregators, or a collection of links" | 앱 전체가 웹 래퍼는 아니다(식단·레시피·장보기가 본체). 쿠팡 웹뷰 한 화면만으로 4.2 거절될 가능성은 낮다고 본다(po 해석) | 해당 낮음 |
| 2.5.6 | "Apps that browse the web must use the appropriate WebKit framework and WebKit JavaScript." | WKWebView를 쓰면 맞다 | 해당 없음(Safari 자체) |
| 2.5.19 숨긴 기능 | "Don't include any hidden, dormant, or undocumented features … grounds for removal of your app from the App Store and termination of your developer account." | **지금과 같다.** 자동 담기를 서버 권한으로 켜고 심사 메모에 적지 않으면(374행) 넣는 스크립트가 앱 본체 안의 "dormant" 기능이 된다. 웹뷰로 바꿔도 이 위험은 줄지 않는다 | 374행에서 심바가 위험을 알고 유지 |
| 2.3.1(a) | "All new features … must be described with specificity in the Notes for Review … and accessible for review." | 지금과 같다 | 지금과 같다 |
| 5.1.1(vi) | "Developers that use their apps to surreptitiously discover passwords or other private data will be removed from the Apple Developer Program." | **새로 걸린다.** 사용자가 쿠팡 비밀번호를 **우리 앱 안**에 친다. 우리가 읽지 않더라도 앱이 그 페이지에 스크립트를 넣을 수 있는 구조라, 심사자가 물으면 "읽지 않는다"를 설명해야 한다(2장 RFC 8252) | 쿠팡 로그인은 Safari에서 한다. 우리 콘텐츠 스크립트는 `https://www.coupang.com/*`, `https://cart.coupang.com/*`에만 붙는다(`extension/entrypoints/coupang.content/index.tsx` 27행 — PC 확장 기준. Safari 확장의 `matches`는 fe 확인) |
| 5.1.1(vii) | "SafariViewController must be used to visibly present information to users …" | 해당 없음(SFSafariViewController를 쓰지 않는 한) | 해당 없음 |

**실제 거절 사례**: "WKWebView로 제3자 쇼핑몰을 띄우고 스크립트로 담기"를 한 앱이 5.2.2로 거절됐다는 공개 사례는 **찾지 못했다(미확인)**. 가까운 것은 다음뿐이다.
- 제3자 SDK·서비스를 쓴 앱이 5.2.2로 거절되고 "그 서비스와 합의가 필요하다"는 답을 받은 개발자 포럼 글([Guideline 5.2.2 - Legal](https://developer.apple.com/forums/thread/134224), Zoom SDK 사례, 검색 요약으로 봄).
- 제3자 서비스를 쓰는 앱의 5.2.2 거절 글([App Rejection by 5.2.2 3rd party](https://developer.apple.com/forums/thread/105345)) — 열려고 했으나 HTTP 429로 본문을 읽지 못함(**미확인**).
- WKWebView에 스크립트를 넣는 것 자체는 WKWebView API가 허용하는 흔한 방법이라는 포럼 답([Is it legit to inject javascript into WKWebview?](https://developer.apple.com/forums/thread/718101), 검색 요약). 즉 **스크립트 주입 자체가 문제가 아니라, 남의 서비스를 허락 없이 띄우고 조작하는 것이 5.2.2 문제**다.

**우리에게 생기는 일 (po 해석)**: 웹뷰로 가면 지금 지고 있는 2.5.19·2.3.1(a) 위험은 그대로 남고, **5.2.2·5.2.1(남의 서비스 콘텐츠를 우리 앱이 보여 줌)과 5.1.1(vi)(남의 비밀번호를 우리 앱에서 받음) 위험이 더해진다.** 심사 메모에 쿠팡 웹뷰를 적으면(376행 원칙상 적어야 한다 — 꺼진 사람도 웹뷰로 목록 보기를 쓴다면 숨길 수 없는 화면이다) 심사자가 "쿠팡 허락 문서"를 요구할 가능성이 크다.

---

## 2. 쿠팡 쪽: 약관·자동화 금지가 웹뷰에서 달라지나

### 2-1. 새 사실: 쿠팡 "AI 이용정책" 개정 (2026-12-04 시행)

`docs/v3-research-policy.md` 3장(2026-12-01) 뒤에 나온 일이다.

- 보도 내용: 쿠팡이 2026-11-26 공지하고 **2026-12-04부터** 개정 AI 이용정책을 시행. "AI 에이전트와 봇, 크롤러, 스크레이퍼 등 자동화 프로그램을 이용해 자사 서비스에 접근하려면 사전 서면 승인을 받거나 회사가 허용한 방식을 이용해야 한다". 상품 정보 수집·주문·결제를 "서비스에 접속하는 단계부터" 제한하고, **접근 통제 우회와 이용자 신원 은닉도 금지**. 회원·비회원 모두, 쿠팡과 계열사 서비스에 적용. "서비스 운영을 방해하는 행위 등에 대해서는 접근을 제한할 수 있다".
  - 출처: [서플(2026-12-04)](https://supple.kr/news/cmx81t9rwmrkdqv7i36apis7b), [바이라인네트워크(2026-12-03)](https://byline.network/2026/12/03_3918374/), [한국센터 뉴스(2026-11-30)](https://www.koreancenter.or.kr/news/articleView.html?idxno=1446908). 모두 보도이고 **정책 원문은 열지 못했다(미확인)**: `https://www.coupang.com/nm/policies/terms`도 2026-12-09에 HTTP 403. 검색 요약상 쿠팡 약관은 AI 서비스 세부를 "AI 이용 정책"에 따른다고만 한다.
  - "장바구니 담기"를 명시했는지는 보도에 없다(**미확인**). 다만 "자동화 프로그램으로 접근" 자체를 승인 대상으로 둔 것이라, 우리 자동 담기(수량 채우기·"장바구니 담기" 누르기)는 웹뷰든 Safari 확장이든 여기에 드는 것으로 본다(po 해석).

### 2-2. 웹뷰로 바꾸면 달라지는 것

| 항목 | 웹뷰 방식 | Safari 확장 방식 |
|---|---|---|
| 자동화 금지(약관 12조 2항 예시, AI 이용정책) | **같다.** 누르는 것이 사람 손가락이 아니라 우리 코드라는 점은 똑같다 | 같다 |
| 누가 "자동화 프로그램"인가 | 우리 앱 자체가 쿠팡을 여는 브라우저이자 누르는 프로그램이다. 쿠팡에 들어가는 모든 요청이 집밥 앱에서 나온다 | 사용자의 Safari가 쿠팡을 열고, 확장은 그 위에서 단추를 누른다 |
| "이용자 신원 은닉" 금지 | 웹뷰의 사용자 에이전트는 기본값이 Safari와 거의 같다(끝에 `Safari/…`가 빠지는 등 차이는 fe 확인). 쿠팡이 웹뷰를 막아 우리가 사용자 에이전트를 Safari로 바꿔 넣으면 **"신원 은닉"으로 읽힐 수 있다**(po 해석). 바꾸지 않으면 해당 낮음 | 해당 낮음(진짜 Safari) |
| 쿠팡이 알아채기 | 웹뷰 요청을 서버가 구별할 수 있는지(사용자 에이전트, `X-Requested-With` 같은 머리글은 iOS WKWebView에는 기본으로 없다고 알려짐)는 **미확인** | 확장은 페이지에 요소를 붙이므로 쿠팡 페이지 스크립트가 볼 수는 있다(기술상, 미확인) |
| 위험 안내 문구(`docs/design-v3/22-ra-shopping.md` 52.2) | 문장 대부분 그대로. "Safari 확장" 대신 "앱 안 쿠팡 화면"으로 바꿔야 함 | 지금 그대로 |

**정리 (po 해석)**: 웹뷰로 바꿔도 쿠팡 약관·AI 이용정책 위반 위험은 **줄지 않는다.** 우리 앱이 쿠팡을 여는 주체가 되므로 "회사가 허용하지 않은 방식으로 접근하는 프로그램"이라는 그림은 오히려 더 또렷하다.

**덧붙임 (웹뷰와 별개로 지금 방식에도 해당)**: 2026-12-04 개정은 3-1장 위험 안내(확정 문구 design-v3 52.2, 문구 버전 `2026-12-09`)를 쓸 때 몰랐던 사실이다. 지금 문구("금지하는 것으로 알려져 있습니다", 383행 ⑤)는 여전히 사실과 어긋나지 않는다. 문구에 개정 정책을 적을지는 po 보고의 "리더십 결정 필요"에 올렸다(Q-W2, 이 문서에서는 정하지 않음).

---

## 3. 웹뷰 안 쿠팡 로그인과 장바구니

### 3-1. 쿠팡이 웹뷰 로그인을 막나

- 쿠팡이 웹뷰·임베디드 브라우저 로그인을 막는다는 **공개 자료는 찾지 못했다(미확인)**. 찾은 것은 상품 정보 수집이 감지되면 IP 기준으로 접속을 막는다는 고객센터 안내(검색 요약, [인프런 질문](https://www.inflearn.com/community/questions/850985/%EC%BF%A0%ED%8C%A1-%EC%82%AC%EC%9D%B4%ED%8A%B8-%EC%A0%91%EC%86%8D-%EC%A0%9C%ED%95%9C%EC%9D%80))와 해외 로그인 제한 설정 정도다.
- 비교: Google은 웹뷰 안 로그인을 정책으로 막는다("disallowed_useragent")는 것이 널리 알려져 있다([스윙투앱](https://www.swing2app.co.kr/blog/808998/), [모바일파트너스](https://www.mobpa.co.kr/blog/blog_webview_oauth_trouble), 2차 자료). 쿠팡 로그인 화면에 Google·카카오 같은 외부 로그인 단추가 있다면 그 단추는 웹뷰에서 막히거나 따로 처리해야 한다. **쿠팡이 어떤 로그인 방법을 주는지(아이디·비밀번호만인지, 외부 로그인이 있는지)는 미확인** — fe가 시뮬레이터에서 본다.
- 일반 원칙: OAuth 모범 사례 RFC 8252 8.12절은 앱이 임베디드 브라우저로 남의 로그인을 받지 말라고 하며, 이유로 "the host application can record every keystroke entered in the login form to capture usernames and passwords", 그리고 임베디드 브라우저는 다른 앱·브라우저와 로그인 세션을 나누지 않아 매번 다시 로그인해야 한다는 점을 든다([RFC 8252 §8.12](https://www.rfc-editor.org/rfc/rfc8252#section-8.12)). 쿠팡 로그인은 OAuth가 아니지만, "우리 앱이 남의 비밀번호 입력 칸을 품는다"는 점은 같다.

### 3-2. iOS 사실: 웹뷰·SFSafariViewController·ASWebAuthenticationSession의 쿠키

| | Safari와 쿠키(로그인) 공유 | 우리 앱이 스크립트를 넣거나 페이지를 읽을 수 있나 | 근거 |
|---|---|---|---|
| **WKWebView** (react-native-webview) | **아니요.** 기본 저장소 `WKWebsiteDataStore.default()`는 "saves website data persistently to disk"이고, 그 저장소는 **우리 앱 것**이다. Safari·쿠팡 앱과 나누지 않는다 → 쿠팡에 **앱 안에서 따로 한 번 로그인**해야 하고, 앱을 지웠다 깔면 다시 로그인 | **예.** 스크립트 주입·페이지 읽기 모두 된다(이것이 자동 담기를 가능하게 함 = 비밀번호 칸도 읽을 수 있는 구조) | [WKWebsiteDataStore 문서](https://developer.apple.com/documentation/webkit/wkwebsitedatastore) (Safari와 나누지 않는다는 문장은 이 문서에 없음, 앱 샌드박스 원칙과 아래 SFSafariViewController 문서로 판단). react-native-webview의 `sharedCookiesEnabled`는 앱의 네이티브 쿠키 저장소와 웹뷰 사이 이야기이고 Safari와 공유가 아니다(커뮤니티 보고: [Auth0 커뮤니티](https://community.auth0.com/t/sso-between-react-native-application-and-browser-works-but-it-doesnt-work-if-the-browser-is-in-webview/119973)) |
| **SFSafariViewController** | **아니요 (iOS 11부터).** 리더십 질문의 "SFSafariViewController는 쿠키를 공유한다"는 **iOS 9·10 때 사실이고 지금은 아니다.** Apple 문서: "To share data between your app and Safari, use ASWebAuthenticationSession instead." iOS 11에서 앱마다 따로 보관하도록 바뀌었다(WWDC17 225 세션, 2차 자료 [Branch](https://www.branch.io/resources/blog/ios-11-safari-view-controller-cookie-passthrough-and-the-future-of-mobile-web/)) | **아니요.** "Interactions with the web interface aren't visible to your app, and you can't access AutoFill data, browsing history, or website data." 화면과 상호작용하려면 "display the content using a WKWebView object instead" | [SFSafariViewController 문서](https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller) |
| **ASWebAuthenticationSession** | 예(SFSafariViewController 문서가 Safari와 나누는 수단으로 가리킴). 다만 로그인 후 정해진 콜백 주소로 돌아오면 끝나는 **로그인 전용 창**이라 쇼핑 화면으로 쓸 수 없다 | 아니요 | [ASWebAuthenticationSession 문서](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession) ("the browser is a secure, embedded web view") |

→ **스크립트를 넣을 수 있는 것은 WKWebView뿐이고, WKWebView는 Safari·쿠팡 앱의 로그인을 쓰지 못한다.** "Safari 로그인을 쓰면서 앱 안에서 자동 담기"는 iOS에서 길이 없다(Safari 확장이 바로 그 길이다).

### 3-3. 웹뷰에서 담은 장바구니가 쿠팡 앱에 보이나

- 쿠팡 장바구니가 계정에 붙어 PC·모바일 웹·앱에서 같이 보인다는 **공식 자료는 찾지 못했다(미확인)**. 일반적으로 그렇다고 알려져 있을 뿐이다(검색 요약).
- 팀 경험으로는 확인할 수 있다: v2부터 심바가 PC Chrome 확장으로 담은 뒤 어디서 결제했는지(쿠팡 앱이면 공유되는 것)는 문서에서 찾지 못했다 — **심바에게 한 줄 확인**하면 된다(조사형 사실이지만 심바 경험이 유일한 출처).
- 같은 계정으로 로그인했다면 서버 장바구니라 웹뷰에서 담은 것도 쿠팡 앱에 보일 가능성이 높다(po 추정). 로그인하지 않은 상태의 장바구니(비회원)는 그 웹뷰 저장소에만 남을 것이다(미확인).
- 결제: 웹뷰 방식이면 사용자는 (가) 담은 뒤 쿠팡 앱이나 Safari로 가서 결제하거나 (나) 우리 앱 웹뷰 안에서 결제까지 한다. (나)는 남의 결제 화면(카드·쿠페이 비밀번호)을 우리 앱이 품는 것이라 5.1.1(vi)·RFC 8252와 같은 걱정이 더 커진다. 웹뷰에서 쿠팡 결제가 되는지(쿠페이·카드사 앱 전환)는 **미확인**(fe).

---

## 4. 처리방침·심사 메모에 바뀌어야 할 것 (웹뷰로 갈 때)

### 4-1. 처리방침 (`docs/privacy-policy.md`)

- 새 항목: "앱 안 쿠팡 화면에서 쿠팡에 로그인할 때" — **쿠팡 아이디·비밀번호는 쿠팡에 바로 보내지고 집밥은 읽거나 저장하지 않는다**는 문장. 이 문장은 코드로 확인한 뒤에만 쓴다(376행 원칙을 처리방침에도 같은 기준으로).
- 쿠팡 로그인 상태(쿠키)가 **이 아이폰의 집밥 앱 안에 남는다**는 것과 지우는 법(로그아웃·계정 삭제·앱 삭제 때 지우는지 — 지금 7장 "로그아웃하거나 계정을 지우면 지웁니다"와 맞추려면 집밥 로그아웃 때 쿠팡 웹뷰 쿠키도 지워야 하나, 리더십 결정).
- 2장 "쿠팡 확장 연결"·1장 Safari 확장 줄(PO3-04가 넣은 것): 웹뷰로 바꾸면 Safari 확장 연결(키체인 토큰) 줄을 빼거나 바꾼다.
- 3자 제공·위탁: 쿠팡으로 가는 것은 사용자가 직접 쿠팡에 넣는 정보라 우리가 제공하는 것은 아니다(po 해석, 미확인).

### 4-2. App Privacy (`docs/app-store-connect.md` 1장)

- 쿠팡 쿠키는 기기 안에만 있고 우리 서버로 오지 않으면 "수집"이 아니다(Apple 정의상 기기 밖으로 보내는 것만 수집). 코드가 그대로면 1장 표는 그대로. **미확인 — 웹뷰 코드가 생긴 뒤 대조**.

### 4-3. 심사 메모 (`docs/app-store-connect.md` 2.3)

- SAFARI EXTENSION 단락을 빼고 "앱 안 쿠팡 화면" 단락으로 바꾼다. 376행 원칙상 이 화면은 꺼진 사람도 쓰는 화면(목록 보기·상품 열기)이므로 적어야 하고, 적으면 심사자가 5.2.2 허락 문서를 요구할 수 있다(1장).
- 심사자가 그 화면을 쓰려면 **쿠팡 계정**이 필요하다. 2.1(a) "full access"를 지키려면 심사용 쿠팡 계정을 줘야 하는데, 쿠팡 계정을 남(Apple)에게 주는 것은 쿠팡 약관상 문제가 될 수 있다(**미확인**). 로그인 없이도 목록 보기·상품 열기가 되면 이 문제는 작아진다.
- "MAIN FLOW 2: The Coupang button only opens the Coupang app …" 문장은 사실이 아니게 되므로 고친다.

---

## 5. 사용자 입장 장단

| | 웹뷰 방식 | Safari 확장 방식 (지금) |
|---|---|---|
| 처음 켜기 | **다섯 단계 없음.** 앱에서 쿠팡 화면을 열고 쿠팡에 한 번 로그인하면 끝 | 설정 앱 → 앱 → Safari → 확장 프로그램 → 켜기, Safari에서 쿠팡 열고 페이지 메뉴에서 "항상 허용"(design-v3 52.3 "켜는 법" 다섯 단계) |
| 매주 쓰기 | 집밥 앱 안에서 끝(앱 전환 없음) | 집밥 앱 → Safari로 가서 쿠팡을 엶(목록은 확장이 앱 로그인으로 가져옴) |
| "'쿠팡'에서 열겠습니까?" 창 | 웹뷰는 쿠팡 앱 열기 요청을 우리가 막을 수 있다(기술은 fe 확인) → 창이 뜨지 않게 할 수 있을 가능성 | 모바일 "장바구니 담기"에서 뜸(382행 ③, 심바 실기기). 확장이 덮개 X는 누르지만(383행 ⑦) 이 시스템 창은 못 누름 |
| 쿠팡 로그인 | **쿠팡 비밀번호를 집밥 앱에 친다.** Safari·쿠팡 앱 로그인을 못 씀. Safari 자동 완성·iCloud 키체인 암호 제안이 웹뷰에서 되는지 **미확인**(fe) | Safari의 쿠팡 로그인 그대로. 비밀번호는 Safari에만 |
| 결제 | 담은 뒤 쿠팡 앱·Safari로 가서 결제(장바구니 공유 미확인) 또는 앱 안 결제(4장 걱정) | Safari 쿠팡에서 바로 결제, 또는 쿠팡 앱 |
| 신뢰 | 남의 앱에 쿠팡 비밀번호를 넣는 것을 꺼리는 사용자가 있을 수 있다(RFC 8252가 말하는 "검증 없이 비밀번호 넣는 습관") | Apple이 만든 확장 권한 창("이 웹사이트에서 항상 허용")을 거친다 |
| 꺼진 사람(자동 담기 없음) | 앱 안에서 목록 보며 쿠팡 보기 — 지금 앱 쿠팡 단추(쿠팡 앱으로 열기)와 겹친다 | 목록 보기·상품 열기·상품 저장(374행) |

---

## 6. 결론

### 6-1. 비교표

| 기준 | 웹뷰로 갈아탈 때 | Safari 유지할 때 |
|---|---|---|
| App Store 2.5.19·2.3.1(a) (자동 담기 숨김) | 그대로 남음 | 그대로 남음 (374행, 심바가 위험 알고 유지) |
| App Store 5.2.2·5.2.1 (남의 서비스를 우리 앱이 보여 줌, 허락 요구 시 낼 것 없음) | **새로 생김 — 높음** | 낮음 (쿠팡 화면은 Safari가 보여 줌) |
| App Store 5.1.1(vi) (남의 비밀번호를 앱에서 받음) | **새로 생김** — 설명 책임 | 해당 없음 |
| 쿠팡 약관·AI 이용정책(2026-12-04) | 같음, 우리 앱이 접근 주체로 더 또렷. 사용자 에이전트를 바꾸면 "신원 은닉" 걱정 | 같음 |
| 심사용 쿠팡 계정 | 필요해질 수 있음(미확인 문제) | 필요 없음(심사자는 목록 보기·상품 열기만) |
| 처음 켜기 | **쉬움** (쿠팡 로그인 한 번) | 다섯 단계 |
| 매주 쓰기 | **앱 하나에서 끝**, "쿠팡에서 열겠습니까?" 창을 피할 가능성 | 앱 → Safari, 그 창이 뜸 |
| 쿠팡 로그인·비밀번호 | 앱 안에서 따로, 비밀번호를 우리 앱에 침 | Safari 로그인 그대로 |
| 장바구니가 쿠팡 앱에 보이나 | 같은 계정이면 보일 가능성 높음 (미확인) | 같음 |
| 이미 한 일 | F3-38~42 Safari 작업 상당 부분을 버리거나 바꿈. 처리방침(PO3-04)·심사 메모 Safari 단락 다시 씀. 앱 로그인 넘겨받기(380행)·B3-49 Safari 부분이 필요 없어짐 | 그대로 이어감 |
| 기술 불확실 | 웹뷰 안 쿠팡 로그인·결제·자동 완성·앱 전환 막기 모두 미확인(7장) | 키체인 넘겨받기 실기기 확인 끝(387행 ④), 나머지는 진행 중 |

### 6-2. po 추천: **Safari 확장 유지** (웹뷰로 갈아타지 않음)

1. 웹뷰는 심바가 지금 지고 있는 위험(2.5.19, 쿠팡 약관)을 하나도 줄이지 않고, **5.2.2(쿠팡 허락 없이 쿠팡을 우리 앱에 띄움)와 남의 비밀번호를 앱에서 받는 문제**를 더한다. 5.2.2는 "Authorization must be provided upon request"라 심사자가 물으면 답할 것이 없다. 개발자 계정 종료까지 걸린 374행 위험에 거절 사유를 하나 더 얹는 셈이다.
2. 쿠팡 쪽은 2026-12-04 AI 이용정책으로 자동화 접근을 "사전 서면 승인 또는 허용 방식"으로 묶었다. 웹뷰는 우리 앱 자체가 쿠팡에 접근하는 프로그램이 되어 이 그림에 더 정확히 들어간다.
3. 사용자 이득(다섯 단계 없음, 앱 전환·확인 창 없음)은 실재한다. 하지만 다섯 단계는 **처음 한 번**이고, 확인 창은 담을 때마다 뜨는 문제라 따로 다룰 값어치가 있다 — 웹뷰로 바꾸지 않고 줄이는 길(켜는 법 안내 다듬기, 확인 창 동작 조사)을 backlog에 올린다(아래).
4. 대신 **웹뷰를 버리는 근거가 정책 쪽이라는 것**을 분명히 한다: 쿠팡과 협의해 허락(서면 승인·허용 방식)을 받게 되면 1·2번 근거가 사라지므로 그때 다시 본다.

---

## 7. fe가 시뮬레이터로 확인할 기술 질문 (po가 답하지 못한 것)

실제 쿠팡 접속은 decisions 380행대로 따로 허락받는다.

1. react-native-webview(WKWebView)로 `https://www.coupang.com`을 열 때 쿠팡이 막는지(빈 화면, "지원하지 않는 브라우저", 로그인 거부, 봇 확인). 기본 사용자 에이전트 문자열이 Safari와 어떻게 다른지.
2. 쿠팡 로그인 화면(`login.coupang.com` 등)이 웹뷰에서 끝까지 되는지: 아이디·비밀번호, 휴대폰 인증·보안 문자, 외부 로그인 단추가 있으면 그 동작.
3. 웹뷰에서 iOS 암호 자동 완성(iCloud 키체인 "암호" 제안)이 쿠팡 로그인 칸에 뜨는지. 뜨려면 무엇이 필요한지(연결 도메인 없이는 안 되는지).
4. 웹뷰 쿠팡 로그인이 앱을 껐다 켜도 남는지(`WKWebsiteDataStore.default()`), 집밥 로그아웃 때 지울 수 있는지.
5. 모바일 쿠팡 "장바구니 담기"가 웹뷰에서 쿠팡 앱 열기(유니버설 링크·`coupang://` 스킴)를 시도할 때, 웹뷰가 그 이동을 막으면 담기 자체가 되는지, 확인 창이 뜨지 않는지(382행 ③과 비교).
6. 웹뷰에서 담은 장바구니가 같은 계정의 쿠팡 앱·Safari 장바구니에 보이는지.
7. 웹뷰 안에서 쿠팡 결제(쿠페이, 카드사 앱 전환)가 되는지 — 되든 안 되든 결과만.
8. 지금 Safari 확장의 담기 코드(콘텐츠 스크립트)를 웹뷰 `injectedJavaScript`로 옮길 때 그대로 되는지, 안 되는 부분(예: 확장 전용 API, `sendNativeMessage` 다리).
9. Safari 확장의 `matches`가 쿠팡 로그인 화면을 포함하는지(포함하지 않는다면 1장 5.1.1(vi) 비교 문장이 그대로 맞음).

---

## 8. backlog에 올릴 것 (po가 `docs/backlog.md`에 적지 않고 리더십에 넘김 — 이번 작업 범위가 이 문서 하나라서)

> **옮김 (2026-12-10, po)**: 아래 셋은 `docs/v3-plan.md` 6장 **C-23·C-24·C-26**으로 옮겼다(`docs/backlog.md`는 2026-11-30부터 새 후보를 v3-plan 6장에 적으라고 안내한다, decisions 232행). 아래 글은 기록이다.

- Safari 확장 켜는 다섯 단계를 줄이는 방법 조사(앱 설정의 "켜는 법"에서 설정 앱 해당 화면으로 바로 보내는 주소가 있는지 등, fe).
- 모바일 "장바구니 담기" 때 뜨는 "'쿠팡'에서 열겠습니까?" 창을 Safari에서 피할 수 있는지(fe).
- 쿠팡에 자동 담기 허락(AI 이용정책의 "사전 서면 승인 또는 허용 방식") 문의 — 허락을 받으면 웹뷰 방식과 심사 메모 공개를 다시 본다.

## 9. 출처 (모두 2026-12-09 확인)

- [App Review Guidelines (Apple)](https://developer.apple.com/app-store/review/guidelines/) — 2.3.1, 2.5.6, 2.5.19, 4.2, 4.2.2, 4.2.3, 5.1.1, 5.2.1, 5.2.2, 5.2.3. 개정일 표시 없음
- [SFSafariViewController (Apple 문서)](https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller)
- [WKWebsiteDataStore (Apple 문서)](https://developer.apple.com/documentation/webkit/wkwebsitedatastore)
- [ASWebAuthenticationSession (Apple 문서)](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession)
- [RFC 8252 §8.12 Embedded User Agents](https://www.rfc-editor.org/rfc/rfc8252#section-8.12)
- [Branch: iOS 11 Safari View Controller cookie passthrough](https://www.branch.io/resources/blog/ios-11-safari-view-controller-cookie-passthrough-and-the-future-of-mobile-web/) — 2차 자료
- [Apple 개발자 포럼: Guideline 5.2.2 - Legal](https://developer.apple.com/forums/thread/134224) — 검색 요약
- [Apple 개발자 포럼: App Rejection by 5.2.2 3rd party](https://developer.apple.com/forums/thread/105345) — HTTP 429, 열지 못함
- [Apple 개발자 포럼: Is it legit to inject javascript into WKWebview?](https://developer.apple.com/forums/thread/718101) — 검색 요약
- [appsubmitter.io: WebView App Rejected Under Guideline 5.2.1](https://www.appsubmitter.io/blog/webview-app-rejected-guideline-5-2-1/) — 2차 자료
- [Auth0 커뮤니티: SSO … doesn't work if the browser is in WebView](https://community.auth0.com/t/sso-between-react-native-application-and-browser-works-but-it-doesnt-work-if-the-browser-is-in-webview/119973) — 커뮤니티 보고
- [서플: 쿠팡, 오늘부터 외부 AI 접속 제한 (2026-12-04)](https://supple.kr/news/cmx81t9rwmrkdqv7i36apis7b)
- [바이라인네트워크: 네이버·쿠팡, AI 에이전트에 빗장 건다 (2026-12-03)](https://byline.network/2026/12/03_3918374/)
- [한국센터 뉴스 (2026-11-30)](https://www.koreancenter.or.kr/news/articleView.html?idxno=1446908)
- [쿠팡 이용약관](https://www.coupang.com/nm/policies/terms) — HTTP 403, 열지 못함
- [스윙투앱: 구글·페이스북 로그인 왜 웹뷰에서는 안될까](https://www.swing2app.co.kr/blog/808998/), [모바일파트너스: 웹뷰에서 카카오/구글 OAuth가 안 되는 이유](https://www.mobpa.co.kr/blog/blog_webview_oauth_trouble) — 2차 자료
- [인프런: 쿠팡 사이트 접속 제한은?](https://www.inflearn.com/community/questions/850985/%EC%BF%A0%ED%8C%A1-%EC%82%AC%EC%9D%B4%ED%8A%B8-%EC%A0%91%EC%86%8D-%EC%A0%9C%ED%95%9C%EC%9D%80) — 검색 요약

---

## 10. fe 기술 확인 (2026-12-09, 시뮬레이터) — **실제 쿠팡에서 접근 거부 화면이 나와 중간에 멈춤**

> **정정 (2026-12-09, po, decisions 390행 ①)**: 아래 1번·10-2 1번의 "요청하신 페이지의 사용권한이 없습니다" 화면은 **심바에 따르면 쿠팡에 로그인하지 않은 채 들어가면 늘 뜨는 평소 화면**이다(심바 관찰. fe가 본 곳은 검색 주소 `/np/search`였고, fe 시험 앱은 로그인하지 않은 새 쿠키 상태였다). 그래서 "Akamai 봇 판별에 걸림·심바 집 IP가 막힐 위험"은 **근거가 약해졌다** — Akamai 쿠키가 있다는 사실은 그대로지만, 그 화면이 봇 판별 때문이라는 근거는 아니다. 로그인한 웹뷰에서도 같은 화면이 나오는지는 **미확인**이고, 아래 10-3 손작업(심바가 웹뷰에서 쿠팡 로그인 뒤 담기)으로 가린다. 웹뷰 방식은 **접지 않고 검토를 계속**한다(390행 ①) — 6-2의 po 추천(Safari 유지)은 정책 근거(5.2.2·5.1.1(vi)·쿠팡 AI 이용정책)라 이 정정으로 바뀌지 않지만, 결정은 10-3 결과를 보고 심바가 한다. 10-3은 "리더십이 계속하라고 할 때만"에서 **다음 할 일**로 바뀌었다.

- 기준(심바 범위 좁힘, 389행 뒤 리더십 전달): **"모두 담기"만 앱 안 웹뷰**로 한다. 목록 보기·상품 열기·상품 저장은 지금대로(Safari 확장/쿠팡 앱). 결제(7번)는 범위 밖.
- 방법: 기존 시뮬레이터 앱(`~/jipbap-sim-app/2026-12-01`·`2026-12-07`)에는 react-native-webview가 없다(Frameworks·바이너리에 `RNCWebView` 없음). 그래서 EAS 없이 **순수 Swift WKWebView 시험 앱**을 `swiftc`(Xcode 26.2 툴체인, x86_64 시뮬레이터)로 로컬 빌드했다. 코드는 스크래치패드(`webview-probe/`)에만 있고 저장소에는 넣지 않았다. 따로 만든 시뮬레이터 `webview-probe`(iPhone 17 Pro, iOS 26.3)만 썼다.
  - 시험 앱: `WKWebsiteDataStore.default()`, 주입 스크립트는 `WKUserScript`(문서 끝, 메인 프레임만, 이름 붙인 content world `jipbap` — 확장 콘텐츠 스크립트처럼 페이지 스크립트와 분리), `decidePolicyFor`로 모든 이동 기록·http(s)/about/data/blob 밖의 스킴은 취소.
  - 가짜 쿠팡: e2e 픽스처(`extension/e2e/fixtures/`)를 `extension-test.ts`와 같은 경로 규칙으로 `127.0.0.1:9137`에서 띄움(CSP `default-src 'self'` 포함).
  - 주입 코드: **main의 PC 확장 담기 코드(`extension/src/content/cart-step.ts`·`add-to-cart.ts`·`fill-quantity.ts`·`bundle-option.ts`)를 고치지 않고** esbuild로 한 파일(13.7kB)로 묶어 넣음. 실제 쿠팡 주소에서는 누르기 직전 허락(`beginClick`·`beginBundle`)을 주지 않게 막아 두었고, 실제 쿠팡에서는 읽기 함수 외에는 부르지 않았다.
- 실제 쿠팡 접속 기록: 첫 화면 2회, 로그인 화면 1회, 검색 화면 1회(여기서 거부). 로그인·담기·결제는 하지 않았다. 쿠키는 이름·도메인만 기록했다.

### 10-1. 질문별 결과

| # | 질문 | 결과 | 본 것 |
|---|---|---|---|
| 1 | 웹뷰에서 쿠팡이 막나, 사용자 에이전트 | **첫 화면·로그인 화면은 열림, 검색 화면은 거부됨** | 기본 UA `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148` — Safari와 달리 끝에 `Version/… Safari/…`가 없다. 첫 화면은 모바일 배치로 열리고 "쿠팡앱으로 보기" 덮개가 뜸(Safari와 같음). 그러나 `https://www.coupang.com/np/search?q=두부`를 주소로 바로 열자 **"요청하신 페이지의 사용권한이 없습니다"**(Ref 번호가 붙은 접근 거부 화면, PC 배치)가 나와 **즉시 멈춤**. 쿠키에 Akamai Bot Manager 쿠키(`_abck`·`bm_sz`·`ak_bmsc` 등)가 있다 — 쿠팡이 봇 판별 서비스를 쓴다. 거부 원인(웹뷰 UA, 직전에 쿠키를 모두 지운 새 상태, 주소 직접 열기, 짧은 시간 여러 번 접속)은 **미확인** |
| 2 | 로그인 화면이 끝까지 되나, 인증 수단 | **화면은 끝까지 열림, 실제 로그인은 미확인(심바 손작업)** | `login.coupang.com/login/login.pang` 정상 표시. 수단: 이메일 로그인(아이디·비밀번호, "자동 로그인" 기본 체크), 휴대폰번호 로그인, **패스키 로그인**. 외부(구글·카카오 등) 로그인 단추는 없음. 패스키: 웹뷰에 `PublicKeyCredential`은 있으나 플랫폼 인증기 `false`. 일반 앱의 WKWebView는 남의 도메인(coupang.com) 패스키를 쓸 수 없는 것으로 알려져 있음(**미확인**, 심바가 패스키로만 로그인한다면 막힘) |
| 3 | iOS 암호 자동 완성 | **미확인** | 칸을 손가락으로 눌러야 키보드·"암호" 제안이 뜨는데 시뮬레이터를 누를 도구가 없다. 심바 손작업 1회에 넣음. 로그인 칸 `autocomplete`는 아이디 `off`, 비밀번호 없음 |
| 4 | 로그인이 앱을 껐다 켜도 남나, 집밥 로그아웃 때 지울 수 있나 | **된다(저장소 기준), 로그인 상태 자체는 손작업** | 앱 종료·다시 실행 뒤 쿠팡 영구 쿠키 19개가 그대로 남음(세션 쿠키만 사라짐). `removeData(ofTypes: allWebsiteDataTypes, modifiedSince: .distantPast)` 한 번에 쿠키 0개 — 집밥 로그아웃 때 지우기 가능. 쿠팡 로그인 쿠키가 남는지는 "자동 로그인" 체크에 달렸을 것(손작업에서 확인) |
| 5 | 쿠팡 앱 열기(`coupang://`·유니버설 링크) 가로채기 | **`coupang://`은 된다, 유니버설 링크는 시뮬레이터에서 미확인** | 가짜 페이지에서 `location.href='coupang://home'`, iframe `coupang://cart`, 링크 클릭 모두 `decidePolicyFor`에 들어와 취소됨. 시스템 "'쿠팡'에서 열겠습니까?" 창은 뜨지 않음(웹뷰는 원래 남의 스킴을 스스로 열지 않는다). **실제 쿠팡 첫 화면이 스스로 메인 프레임을 `https://applink.coupang.com/open?page=coupang://home…&fallbackUrl=…?failRedirectApp=true`로 보냈다** — 쿠팡 앱이 깔린 폰에서는 이 유니버설 링크가 쿠팡 앱을 열 수 있다. 이것도 `decidePolicyFor`에 보이므로 `applink.coupang.com`을 취소하고 `fallbackUrl`을 직접 여는 처리가 필요(시뮬레이터엔 쿠팡 앱이 없어 실제로 앱이 열리는지는 미확인). 실제 "장바구니 담기" 때 무엇을 여는지는 담기를 눌러야 알 수 있어 손작업 |
| 6 | 웹뷰에서 담은 장바구니가 쿠팡 앱·Safari에 보이나 | **미확인(심바 손작업)** | 로그인 필요 |
| 7 | 웹뷰 안 결제 | **범위 밖**(심바 범위 좁힘) | 결제는 쿠팡 앱/Safari에서 |
| 8 | 확장 담기 코드를 주입 스크립트로 옮기면 되나 | **가짜 페이지에서 된다, 실제 쿠팡 상품 화면은 미확인(거부로 멈춤)** | 위 PC 담기 코드를 그대로 넣어 9010(4개 → "4개" 묶음 × 1)·9027(실제 쿠팡 수량 단추 흉내, 8개 → "4개" 묶음 × 2) 모두 `added`, 가짜 장바구니에 맞는 수량·옵션이 쌓임. CSP `default-src 'self'` 페이지에서도 됨(content world 주입). **웹뷰를 화면에 보일 때·화면 밖(프레임을 오른쪽 밖으로)·1×1·`isHidden`·투명(alpha 0) 다섯 가지 모두 담기 성공**(품목당 약 2~2.6초, `document.hidden=false`). 앱을 백그라운드로 보내면 JS가 1초 간격 → 2초 간격으로 느려졌다(시뮬레이터. 실기기는 몇 초 뒤 앱이 멈출 수 있어 **담는 동안 집밥 앱이 앞에 있어야 함**). 옮기지 못하는 것: 확장 전용 API(`browser.runtime` 메시지·`storage.session`·`sendNativeMessage` 다리) — 웹뷰에서는 `WKScriptMessageHandler`(react-native-webview `postMessage`/`onMessage`)로 바꿔야 함. 주의: **이 코드는 PC 화면 구조 기준**인데 웹뷰는 아이폰 UA라 **모바일 쿠팡 화면**이 온다. 모바일 상품 화면의 수량 칸·담기 단추 구조는 아직 맞춘 적 없음(F3-40 몫과 같음) |
| 9 | Safari 확장 `matches`에 로그인 화면이 있나 | **없다** | `extension/entrypoints/coupang.content/index.tsx`(main·`v3/f3-38-safari` 6dcc7e2 같음) `matches: ["https://www.coupang.com/*", "https://cart.coupang.com/*"]`, Safari 개발 빌드만 `http://127.0.0.1/*` 더함(`wxt.config.ts`). `login.coupang.com`은 없음 → 1장 5.1.1(vi) 비교 문장 그대로 맞음 |

### 10-2. 웹뷰("모두 담기"만)로 갈 때 기술 위험

1. (**근거 약해짐 — 위 정정, 390행 ①.** 거부 화면은 비로그인 때의 평소 화면이라는 심바 관찰. 로그인 뒤 다시 본다) **쿠팡 봇 판별(Akamai)에 걸림 — 가장 큼.** 사람이 아닌 웹뷰에서 몇 번 연 것만으로 검색 화면이 거부됐다. 담기 자동화는 이보다 훨씬 많은 요청을 보낸다. 거부는 IP 기준일 수도 있어(거부 화면에 접속 IP가 찍힘) **심바 집 인터넷에서 쿠팡이 한동안 막힐 위험**이 있다. Safari 확장은 진짜 Safari라 이 판별에서 사람과 구분이 덜 된다(추정).
2. 모바일 쿠팡 화면 구조에 맞춘 담기 코드가 새로 필요(PC 코드 그대로는 실제 화면에서 미확인). 사용자 에이전트를 PC로 바꾸면 PC 코드를 쓸 수 있지만 2-2장 "신원 은닉" 걱정과 봇 판별 위험이 커진다.
3. 쿠팡 첫 화면이 스스로 `applink.coupang.com` 유니버설 링크로 보냄 → 가로채기 처리 필요(가능, 위 5번).
4. 담는 동안 집밥 앱이 앞에 있어야 함(백그라운드에서 멈출 수 있음). 웹뷰는 화면 밖·투명이어도 담김.
5. 쿠팡 로그인이 앱 안에 따로 필요(Safari·쿠팡 앱 로그인 못 씀, 3-2장). 패스키 로그인은 웹뷰에서 막힐 가능성.
### 10-3. 심바 손작업 1회와 그 뒤 fe가 할 일

- 계속 진행 (심바, 리더십 전달 2026-12-09): 검토를 계속한다. 1번의 접근 거부 화면은 심바 설명으로는 **쿠팡에 로그인하지 않은 채 상품·검색 화면에 들어가면 늘 뜨는 화면**이고 IP 차단이 아니다(fe는 확인하지 못함 — 로그인한 뒤 상품 화면이 열리는지로 함께 본다).
- 준비(fe, 끝남): 시뮬레이터 `webview-probe`에 시험 앱 "웹뷰시험"을 다시 띄우고 쿠팡 첫 화면까지만 열어 둠. **로그인하는 동안은 주입 스크립트를 빼 두었다**(로그인 화면에 우리 코드가 들어가지 않음). 시험 앱은 이동 주소만 기록하고 입력 칸 값·쿠키 값은 기록하지 않는다.

**Mac 화면에서**: 시뮬레이터 창이 여러 개 떠 있다. 메뉴 막대 **Window(윈도우)** 메뉴 아래쪽 목록에서 **"webview-probe"** 를 고르면 그 창이 앞으로 온다. 창 안은 아이폰 화면이고, 맨 위에 파란 글자 단추 줄 **쿠팡 · 로그인 · 장바구니 · 뒤로 · 새로**, 그 아래가 쿠팡 화면이다. 마우스 클릭이 손가락 누르기, 글자는 Mac 키보드로 친다(입력 소스를 영문으로). 쿠팡 화면의 **"쿠팡앱으로 보기" 덮개는 오른쪽 위 X**로 닫는다(파란 단추는 누르지 않는다).

1. 맨 위 단추 줄의 **"로그인"** → 아이디 칸을 클릭한 뒤 **⌘K**(아이폰 키보드 보이기)를 누르고, 키보드 바로 위에 **열쇠 모양이나 "암호"** 가 보이는지 본다. 다시 ⌘K로 키보드를 숨기고 이메일·비밀번호를 쳐서(⌘V 붙여넣기도 됨) 로그인한다. "자동 로그인" 체크는 그대로 둔다. 추가 인증이 나오면 평소대로 한다. → 리더십에 **"로그인 끝"**.
2. (fe가 앱을 껐다 켬, 10초) → 맨 위 **"장바구니"** 단추: 로그인된 장바구니가 보이는지.
3. 쿠팡 화면 위쪽 검색 칸에서 싼 상품 하나를 찾아 열고, 수량 1로 **"장바구니 담기"를 한 번** 누른다. "바로구매"·"쿠팡앱으로 보기"는 누르지 않는다. 결제하지 않는다.
4. 폰의 쿠팡 앱 → 장바구니에 그 상품이 있는지 본다. **아직 지우지 않는다**(아래 fe 시험 뒤에 한꺼번에 지움).

답 네 줄: ① 열쇠/"암호" 보임·안 보임 ② 다시 켠 뒤 로그인 유지 예·아니요 ③ 담기 눌렀을 때 담김 알림이 떴나(또는 무슨 일이 있었나) ④ 쿠팡 앱 장바구니에 보임 예·아니요. 캡처는 필요 없다.

**그 뒤 fe가 이어서 할 일** (심바 허락 범위: 3번에서 심바가 손으로 담은 **그 상품만, 수량 1, 결제 금지**)

1. 주입 스크립트를 다시 넣고 웹뷰를 새로 만든다(쿠팡 로그인은 저장소에 남아 있음).
2. 3번에서 연 상품 주소를 이동 기록에서 찾아 연다. 로그인 뒤 상품 화면이 정상으로 열리는지(접근 거부가 아닌지) 본다.
3. **읽기만**: PC 담기 코드의 찾기 함수로 수량 칸·"장바구니 담기" 단추·묶음 옵션을 모바일 화면에서 찾는지 기록하고, 못 찾으면 모바일 화면의 해당 요소 구조(태그·글자·클래스)를 기록한다.
4. **담기 시도 1회**: 그 상품 주소일 때만 누르기를 허락하는 시험 빌드로 수량 1 담기를 한 번 돌린다(찾지 못하면 누르지 않고 멈춘다). 누를 때 쿠팡이 여는 주소(`coupang://`·applink)를 기록한다. 웹뷰는 화면에 보이는 채로 한다.
5. 장바구니 화면(`cart.coupang.com`)을 열어 **읽기만** 해서 그 상품 수량이 늘었는지 본다(심바에게 다시 묻지 않음).
6. 끝나면 심바에게 **쿠팡 앱 장바구니에서 그 상품 지우기** 한 번만 부탁하고, 시험 앱 쿠팡 로그인은 저장소 지우기로 지운다.

### 10-4. 로그인 뒤 실제 쿠팡 결과 (2026-12-10, 심바 손작업 + fe 시험)

**심바 손작업 답**: ① 아이디 칸에서 키보드 위에 열쇠/"암호" 제안이 **보임**(3번 질문: 뜬다). ② 앱을 다시 켠 뒤 로그인 **유지**(4번: 된다). ③ "곰곰 무항생제 신선한 대란, 15구"(상품 1271064981)를 수량 1로 손으로 담음. ④ 폰의 **쿠팡 앱 장바구니에 보임**(6번: 된다 — 웹뷰에서 담은 것이 계정 장바구니로 감).

**쿠팡이 담기 때 여는 주소 (5번 실제)**: 심바가 손으로 누를 때와 fe 주입으로 누를 때 모두, 담기 직후 메인 프레임이 `coupang://cart_from_mweb?…&mWebIsLogin=true&mWebEntrance=sdp`로 이동하려 했다(Safari에서 "'쿠팡'에서 열겠습니까?" 창을 띄우는 것이 이것으로 보임). 시험 앱이 `decidePolicyFor`에서 취소했고 **창은 뜨지 않았으며 담기는 그대로 됐다**. 로그인 상태의 첫 화면에서도 `applink.coupang.com/open?page=coupang://home…` 이동이 있었다(쿠팡 앱이 깔린 폰에서는 취소하고 fallbackUrl을 열어야 함).

**fe 시험** (범위: 그 상품만, 수량 1, 담기 1회, 결제 없음. 주입 스크립트는 로그인 동안 빼 두었다가 이때만 넣음):

| 단계 | 결과 |
|---|---|
| 로그인 뒤 상품 화면 | **정상으로 열림**(접근 거부 아님, 제목 "곰곰 무항생제 신선한 대란, 15구, 1개 …"). 10-1의 거부 화면은 심바 설명대로 로그인 전 화면이었다고 봐도 맞는 결과(비로그인 거부를 다시 재현해 보지는 않음) |
| 찾기 — PC 코드(main `fill-quantity.ts`·`add-to-cart.ts`·`bundle-option.ts`) | 수량 칸 찾음(값 1), "장바구니 담기" 단추 **하나** 찾음(`button.prod-cart-btn` — 웹뷰 폭 402에서도 PC와 같은 단추), 묶음 옵션 표 찾음 |
| 찾기 — `extension/src/mobile-cart/`(브랜치 `v3/f3-38-safari` 47519d3, 고치지 않고 읽어 묶음) | 보이는 수량 칸 찾음(값 1), 덮개 `#fullBanner` 없음(이 화면 아래쪽 "이 상품을 앱에서 확인하세요 / 앱 열기" 띠는 다른 요소), 크기 탭 0개 |
| 옵션 표 | 한 줄 `15구 × 1개 / 30구 × 1개 / 60구 × 1개`(15구 골라짐). 묶음 찾기는 셋을 모두 **"1개" 묶음**으로 읽음 → `planBundle`은 옵션을 건드리지 않고 수량 칸 1(안전). 다만 "30구가 필요할 때 30구를 고르는" 일은 지금 코드가 못 함 — "구"가 옵션 이름 앞에 오는 줄은 크기 탭이 아니라 옵션 표에 있다(F3-44 참고) |
| 담기 1회 (`runMobileCartStep`, 개수 1, 품목 단위 없음, 화면에 보이는 웹뷰) | **`added`**(1.7초, 누른 뒤 0.4초 안에 담김 확인). 누르기 허락은 상품 번호 1271064981일 때 한 번만 주게 막아 둠 |
| 장바구니 읽기(`cart.coupang.com`, 읽기만) | 그 상품 수량 **1 → 2**(6,180원 → 12,360원) |
| 끝 | 시험 앱 저장소 지움(쿠키 0개), 주입 스크립트 뺌. 쿠팡 앱 장바구니에서 지우기는 심바 몫(리더십이 전함) |

**정리 (이 형태일 때 기술 판단 재료)**
- 된다: 웹뷰 안 쿠팡 로그인·유지·지우기, iOS 암호 제안, 웹뷰에서 담은 것이 쿠팡 앱 장바구니에 보임, 확장 담기 코드(PC·mobile-cart 순수 모듈)를 고치지 않고 주입해 실제 쿠팡에 담기, 담기 때 `coupang://` 앱 전환을 막아 확인 창 없이 담기.
- 남은 위험: ① 쿠팡 봇 판별(Akamai)은 로그인 전 화면 거부를 봤을 뿐, 여러 품목을 잇달아 담을 때 걸리는지는 **미확인**(이번은 1품목 1회). ② 쿠팡 앱이 깔린 폰에서 `applink.coupang.com` 유니버설 링크가 앱을 여는지(취소 처리 필요)는 실기기 미확인. ③ 패스키 로그인은 웹뷰에서 막힐 가능성(미확인, 심바는 이메일 로그인 씀). ④ 담는 동안 앱이 앞에 있어야 함. ⑤ react-native-webview 넣은 새 빌드 필요. ⑥ 정책(1·2장)은 기술과 별개로 그대로.

### 10-5. 여러 품목 잇달아 담기 (2026-12-10, 1회)

- 심바 결정(decisions 392행): Safari/웹뷰는 이 시험 결과로 고른다. 쿠팡 자동화 차단(Akamai)에 걸리면 Safari.
- 범위(심바 허락): 실제 쿠팡, 품목마다 수량 1, 결제 없음, 장바구니는 읽기만, 시험 1회. 차단 화면·로그인 재요구가 보이면 바로 멈춤.
- 품목(리더십 1안 — 개발 DB 읽기는 권한 분류기가 막아 쓰지 않음, 문서에 있는 실제 링크 4개): 계란 `7311127161`(stack-v2 E.14.8), 곰곰 대란 15구 `1271064981`(10-4), 양반 현미밥 `9273425203`(v2-plan), 목살 `7335597976`(api-v2 예시).
- 흐름(앱이 할 일을 흉내 낸 진행기, 시뮬레이터 `webview-probe`, 웹뷰는 화면에 보임): 상품 주소로 이동 → 1초 뒤 화면 확인(차단·로그인 표시·크기 탭·묶음 크기) → `runMobileCartStep`(브랜치 `v3/f3-38-safari` 47519d3, 개수 1, 크기 탭·묶음 옵션 누르기 허락 안 함) → 품목 사이 2.5~4.5초(`CART_BETWEEN_ITEMS_MS`) → 다음. 이동 제한 20초, 한 품목 30초. 누르기는 위 4개 번호일 때만, 상품마다 1번(`sessionStorage` 표시, 가짜 쿠팡에서 다시 읽어도 안 누르는 것 확인). 크기 탭이 있거나 묶음 크기가 둘 이상이면 누르지 않고 건너뜀. 주입 스크립트는 심바 로그인 뒤에만 넣음.

| # | 상품 번호 | 지금 쿠팡이 보여 준 상품 | 화면 확인 | 결과 | 이동 / 품목 전체 |
|---|---|---|---|---|---|
| 1 | 7311127161 | 곰곰 무항생제 신선한 왕란 30구 | 로그인됨, 담기 단추 1, 옵션 없음 | **added** (담기 4.8초) | 2.0초 / 9.7초 |
| 2 | 1271064981 | 곰곰 무항생제 신선한 대란, 15구 | 로그인됨, 담기 단추 1, 묶음 크기 1뿐 | **added** (1.7초) | 1.8초 / 6.3초 |
| 3 | 9273425203 | 오뚜기 식이섬유플러스 현미밥 130g 12개+작은밥 12개 (문서 이름 "양반 현미밥"과 다름) | 묶음 크기 24·30 둘 | **건너뜀**(옵션, 누르지 않음) | 1.6초 / — |
| 4 | 7335597976 | 관계없는 상품(아크릴 호실 문패, 문서 이름 "목살"과 다름) | 담기 단추 없음 | `quantity_not_found` — **누르지 않음** | 2.4초 / 10.5초 |

- 4품목 전체 37초(품목 사이 기다림 포함).
- **차단 징후 없음**: 접근 거부·보안 문자·로그인 재요구 없음, 품목마다 로그인 표시 그대로, 경고창(alert/confirm) 없음, 웹 프로세스 종료 없음.
- 앱 열기: 담기마다 메인 프레임이 `coupang://cart_from_mweb?…`로 가려 해 취소(2번). 상품 화면에서 `applink.coupang.com` 이동은 이번에는 없었다. 확인 창 없이 담김.
- 장바구니(읽기만, 시험 앞뒤): 왕란 30구 `7311127161` **0 → 1**, 대란 15구 `1271064981` **2 → 3**(10-4에서 담은 2가 남아 있었음). 그 밖의 장바구니 품목은 수량 그대로.
- 끝: 시험 앱 저장소 지움(쿠키 0개), 주입 스크립트 뺌.

**알게 된 것**
- 짧은 연속 담기(4품목, 담기 2회) 정도에서는 웹뷰가 차단되지 않았다. 다만 품목 수가 많거나 매주 되풀이할 때도 그런지는 이번 한 번으로 말할 수 없다(미확인).
- 저장한 상품 번호가 시간이 지나면 **다른 상품을 보여 줄 수 있다**(3·4번). 4번은 담기 단추가 없어 안전하게 멈췄지만, 담기 단추가 있는 다른 상품이었다면 담겼을 것이다 — 웹뷰·Safari 어느 쪽이든 "열린 상품이 저장한 것과 같은가" 확인(상품 이름 등)이 따로 필요하다(지금 코드는 상품 번호만 본다).
- 계란처럼 옵션 없는 상품은 웹뷰 주입으로 그대로 담긴다. 옵션 상품은 이번 범위에서 누르지 않았다.
- (po 덧붙임, 2026-12-10) 3·4번 번호는 심바가 저장한 상품이 아니라 문서의 예로 든 번호다. 3번 9273425203은 `docs/v2-plan.md` 395행 출처 목록의 "양반 현미밥" 링크인데, 그 줄 자체가 "이름·옵션은 검색 요약 기준, 상품과 링크의 정확한 대응은 **미확인**"이다. 4번 7335597976은 `docs/api-v2.md` 771~774행 상품 저장 **예시 요청**의 번호(목살)다. 그래서 "쿠팡이 번호를 다른 상품에 다시 붙였다"는 근거는 약하다 — 처음부터 그 상품이 아니었을 수 있다. 심바가 실제로 저장한 상품에서 일어난 기록은 없다(**미확인**). 확인 단계는 방어로 넣는다 → `docs/tickets-v3.md` F3-50, 질문 Q-V3-45.

### 10-6. 결정 (2026-12-10, decisions 393행)

심바: **자동 담기는 앱 안 웹뷰로 한다.** "모두 담기"만 웹뷰, 나머지 조회는 기존과 같다. Safari 확장 자동 담기로는 가지 않는다. 여러 품목·매주 되풀이에서 막히면 쿠팡 링크로 열기로 돌아간다. 6-2의 po 추천(Safari 유지)은 받아들여지지 않았다 — 1·2장의 정책 위험(5.2.2·5.1.1(vi)·쿠팡 AI 이용정책)은 그대로 남아 처리방침·심사 메모 일(`docs/tickets-v3.md` PO3-06)로 이어진다. 티켓: `docs/tickets-v3.md` 라-2W.
