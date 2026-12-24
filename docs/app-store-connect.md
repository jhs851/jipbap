# App Store Connect 입력 초안: 앱 개인정보와 심사 정보 (PO3-02)

## 문서 관리 (App Store Connect에 옮기지 않는 부분)

- 작성: po, 2026-12-02. 티켓: `docs/tickets-v3.md` PO3-02. 이 문서를 쓰는 사람: F3-11(심사 제출, fe)과 SB3-01 6·7번(심바).
- 대상 빌드: main `7db2eb2` 기준 코드(계정 묶음 운영 배포 끝, QA3-01 섞임 버그 0건). 홈 화면·앱 안 이름은 **"집밥"**(`mobile/app.json`의 `name`, 285행), App Store 이름은 **"집밥 - 한 주 식단과 장보기"**(301행, "집밥"은 이미 쓰여 저장 안 됨), 출시 국가는 한국뿐(262행), 배포는 Unlisted(264행)다.
- 근거 (모두 2026-12-02에 열어 봄):
  - 우리가 모으는 것: `docs/privacy-policy.md` 게시 본문 1·2·4·7장(PO3-01), `docs/v3-auth-design.md` 1.2·1.4·1.6·2장·5장·6장·7장, `docs/api-v3.md` 3.2(`/api/me`, 관리자 주소, `ai_usage`), 코드 `mobile/package.json`·`mobile/app.json`·`mobile/eas.json`·`mobile/src/`.
  - App Store 규칙: Apple "App privacy details on the App Store"(용어 뜻, 수집의 뜻, 연결·추적의 뜻, 제3자 SDK 몫), "App Review information"(심사 메모 4000바이트), "Unlisted app distribution"(심사 메모에 Unlisted 의도를 적음).
  - Google 로그인 SDK: `@react-native-google-signin/google-signin` 17.0.0이 쓰는 GoogleSignIn iOS **10.1.0**의 privacy manifest(`PrivacyInfo.xcprivacy`, GitHub 태그 10.1.0), Google 문서 "Google Sign-In for iOS: App privacy".
- **decisions.md 301행까지 반영** (2026-12-02). 297행(부제, 스크린샷 4장, 지원 URL `/privacy`, 처리방침 4장 끝 문장 고침·버전 그대로)과 298행(Google SDK manifest대로, Health 아님, 수동 출시, 카테고리, 저작권)으로 4장 질문 넷이 모두 닫혔다. 299·300행(심사용 계정은 팀이 가입, 심바가 승인·AI 켬 — 끝)은 2.3 확인 메모와 2.5 표에, 301행(App Store 이름 "집밥 - 한 주 식단과 장보기", 부제 "레시피로 짜고 장보기까지", 297행 부제를 바꿈)은 이 머리, 2.3·2.4 첫 단락, 3장 표에 넣었다. 다음 갱신은 302행부터 대조한다.
- **표시 읽는 법**
  - `[Q1]`·`[Q2]`·`[Q3]`·`[Q4]`: 4장 질문에 달려 있던 줄이다. **모두 결정됐다** (4장). 적힌 값이 결정된 값이고, App Store Connect에 그대로 넣는다.
  - **미확인**: 조사했지만 확인하지 못한 것. 6장에 누가 확인할지 적었다.
- 이 표와 처리방침은 짝이다. 처리방침 본문 1장(받는 정보)이나 4장(위탁·국외 이전)을 고치면 이 문서 1장도 고친다. 처리방침 "문서 관리"에도 같은 메모를 남겼다.
- **묶음 나 (2026-12-07, PO3-03 준비)**: 몸 정보·건강 앱·대화 기록 때문에 바꿀 것은 **8장**에 미리 적었다. 1장은 처리방침 본문과 같은 때(묶음 나 첫 배포 push) 8장대로 고친다. 그 전까지 1장은 지금 게시된 처리방침과 짝이다.
  - **옮김 (2026-12-08, po, PO3-03)**: 8.1~8.4를 1장(1.3·1.4·1.5·1.6, 새 1.7)에 옮겼다. 이제 1장은 처리방침 시행일 2026-12-07 본문과 짝이다. **App Store Connect 입력은 하지 않았다** — F3-11 때 1.7 순서대로(decisions 360행). 심사 메모(2.3·2.4)·2.5 표는 아직 8.5대로 고치지 않았다(F3-11 때). decisions 367행까지 대조했다(366행 → 1.3 Health 줄·1.4 끝 줄, 365·367행은 해당 없음).
- **묶음 라 (2026-12-09, po, PO3-04)**: decisions 385행까지 대조했다(닿는 것: 374·376·378·380·383·385행). 1장은 처리방침 본문의 묶음 라 고침(1·2장)과 짝으로 1.3 Other User Content·Coarse Location·Other Data Types, 1.4 Browsing History, 1.5 줄 이름 둘·새 줄 하나와 묶음 라 대조를 고쳤다. **Safari 확장이 든 빌드용 심사 메모**는 2.3 "Safari 확장이 든 빌드" 블록, 한국어 대조본은 2.4 같은 이름의 블록, 문장마다의 대조 표는 2.4 끝에 있다. 처음 블록(2.3·2.4 위쪽)은 Safari 확장이 없는 빌드용으로 그대로 둔다. 다음 갱신은 386행부터 대조한다.
- **묶음 라 웹뷰 (2026-12-10, po, PO3-06)**: decisions 402행까지 대조했다. Safari 확장은 빌드에 없고(394행 ①) 자동 담기·상품 저장은 앱 웹뷰로 한다(393·394행). 1장은 처리방침 본문의 PO3-06 고침과 짝으로 1.3 Other User Content·Other Data Types, 1.4 Financial Info·Browsing History·기기 안 줄, 1.5 줄 이름과 웹뷰 대조를 고쳤다. **앱 웹뷰가 든 빌드용 심사 메모**는 2.3 "앱 웹뷰가 든 빌드" 블록(영어판), 2.4 같은 이름의 한국어 대조본과 문장 대조 표에 있다. **Safari 블록은 쓰지 않는다**(기록으로 둠). 다시 보고할 위험은 2.6, 15/15 TestFlight에 꼭 필요한 것과 외부 심사 때 필요한 것의 구분은 2.7. 다음 갱신은 403행부터 대조한다.
- **묶음 라 PC 삭제 (2026-12-11, po, PO3-05)**: decisions 411행까지 대조했다(닿는 것: 403·404행. 405~411행은 이 문서에 닿지 않는다). B3-53으로 확장 연결이 서버에서 없어져(api-v3 10.11) 1.3 Coarse Location·Other Data Types, 1.5 줄 이름 둘과 PC 줄을 처리방침 본문 PO3-05 고침과 짝으로 고쳤다. 신고하는 종류·답은 그대로다(1.5 "PC 확장 삭제 대조"). 쓰는 심사 메모("앱 웹뷰가 든 빌드")에는 PC 문장이 없어 고친 문장이 없다(2.4 웹뷰 대조 표 끝 줄). Safari 블록과 처음 블록은 기록이라 PC 문장을 그대로 둔다. 다음 갱신은 412행부터 대조한다.
- **묶음 바 (2026-12-11 밤, po, PO3-10)**: decisions 450행까지 대조했다(닿는 것: 432행 사진. 그 밖의 412~450행은 이 문서 1장에 닿지 않는다). 처리방침 본문의 PO3-10 고침(1·2·4장)과 짝으로 1.3에 **Photos or Videos** 줄을 더했고, Product Interaction 글에 "사진 판독"을, 1.4에서 Photos or Videos를 빼고 사진의 위치 정보 줄을, 1.5에 "묶음 바 대조"를 더했다. **1.6 미리보기는 그대로다**(Photos or Videos는 이미 있는 User Content 묶음 안). App Store Connect 입력은 F3-11 때 1.7 순서대로다. 심사 메모(2.3·2.4)는 고치지 않았다 — 이 묶음의 위험 다시 보고와 메모는 PO3-09·PO3-08 몫이다. 다음 갱신은 451행부터 대조한다.
- **451행 말로 시키기 기록 — 1장 고침 (2026-12-12, po, PO3-11)**: decisions 458행까지 대조했다(닿는 것: 451~456행. 457·458행은 이 문서에 닿지 않는다). 처리방침 본문의 PO3-11 고침과 짝으로 1.3 Other User Content·Product Interaction·Other Diagnostic Data의 글과 용도(**Analytics** 더함), Other Data Types의 글, 1.5 새 줄 둘·줄 이름 하나·"말로 시키기 기록 대조", 1.7 순서를 고쳤다. **새 종류는 없고 1.6 미리보기는 그대로다.** 아래는 2026-12-11 밤에 미리 본 기록이다. 다음 갱신은 459행부터 대조한다.
- **바-12 지금 끼니 카톡 공유 (2026-12-22, po, PO3-12)**: decisions 503행까지 대조했다(닿는 것: 500행 ②·④, 502행 ②). 카카오 SDK 몫을 1.3 **(다)**에, 심사 영향(지침 조항·Info.plist)을 **2.8**에, 제출 빌드 보고서 대조 거리를 6장 첫 줄에 더했다. **1.3 종류·용도·답과 1.6 미리보기는 그대로이고, App Store Connect에서 바꿀 답이 없다** — 1.7 순서(F3-11 때)도 그대로다. 심사 메모에 더할 문장 초안은 2.8 끝(PO3-08 1번이 블록에 넣고 바이트를 센다). 다음 갱신은 504행부터 대조한다.
- **제출 빌드 대조 (2026-12-24, po, PO3-08)**: 제출 빌드는 **운영 빌드 9**(EAS `0ac58bb9`, 커밋 7183067, TestFlight 제출됨, stack-v2 F.16). decisions **510행까지** 대조했다(닿는 것: 504행 ⑤ 처리방침 카카오 줄 → 1.5 끝 문장, 505·506행 그림 → 2.3 공유 문장은 "a picture"만 말해 그대로 맞음, 507행 빌드 9 실기기 → 2.4 판정 근거. 508~510행은 결과 화면·키보드 막대 이야기라 심사용 계정에 보이지 않아 닿지 않는다). 고친 곳: 1.3 (다) 미확인 풀림, 1.4 사진 위치 줄, 1.5 "빌드 9 개인정보 보고서 대조"와 끝 문장, 2.3 웹뷰 블록(빌드 9용으로 다시 씀: 공유·사진·기록 스위치 문장 더함, 사실과 달라진 두 곳 고침, 바이트 때문에 사실인 문장·구절 여섯 뺌), 2.4 웹뷰 대조본과 대조 표, 2.5 표, 2.7 표, 2.8 끝, 6장. **App Store Connect에서 바꿀 답은 PO3-10·PO3-11 몫 그대로이고 카카오 SDK로 늘어나는 답은 없다**(1.7 순서 그대로). 2.3 실제 바이트 수와 빌드 9 글자는 be가 확인해 닫았다(2.3 바이트 줄, 2.4 "코드" 줄). 남은 것: 심사용 계정의 운영 상태(2.5 끝 "제출 전 확인" — 심바·be). 다음 갱신은 511행부터 대조한다.
- (기록) **451행 말로 시키기 기록 (2026-12-11 밤, po, 1장은 아직 고치지 않음)**: 질문 Q-V3-58~62 답 뒤 PO3-11이 처리방침과 짝으로 고친다. 미리 본 것: 새 데이터 종류는 없다(문장·AI 응답은 Other User Content, 사용 사실은 Product Interaction, 기록 동의는 Other Data Types). 바뀌는 것은 **용도**다 — 기록을 읽어 기능이 잘 되는지 보고 고치는 것은 Apple 정의의 **Analytics**("Using data to evaluate user behavior, including to understand the effectiveness of existing product features, plan new features …")에 가장 가깝다(App Functionality 정의는 "enable features, prevent fraud, … improve scalability and performance, or perform customer support"). 그래서 Other User Content·Product Interaction에 Analytics를 더하는 쪽이 po 의견이다. 연결됨 = 예(계정에 붙여 남김), 추적 = 아니요 그대로. Apple의 "Product Improvement Programs" 예외는 연결되지 않는 데이터 등 조건을 모두 채워야 해 해당하지 않는다. Health 줄은 몸 정보 숫자를 가리면(Q-V3-59 A) 용도가 그대로다. Apple은 관행이 바뀌면 답을 고치라 하고, 답은 앱 업데이트 없이 언제든 고칠 수 있다(같은 페이지). 이 문서 1.7 기준으로 App Privacy는 아직 Publish 전이므로(App Store Connect 화면은 po가 보지 않음) F3-11 때 1.7 순서에 함께 넣는다(360행). 출처: developer.apple.com/app-store/app-privacy-details (2026-12-11 po 확인).

---

## 1. 앱 개인정보 (App Privacy)

App Store Connect > 앱 > **앱 개인정보(App Privacy)**에 넣는 값이다. 화면 이름은 영어 화면 기준으로 적고 괄호에 뜻을 붙였다.

### 1.1 개인정보 처리방침 주소 (Privacy Policy URL)

| 칸 | 값 |
|---|---|
| Privacy Policy URL | `https://jipbap.vercel.app/privacy` (F3-12 게시본. 앱의 `EXPO_PUBLIC_PRIVACY_URL`과 같은 주소, `mobile/eas.json`) |
| User Privacy Choices URL (선택 칸) | 비워 둔다. 지우기·AI 동의 거두기는 앱 안 설정에서 되고, 그 밖의 요구는 처리방침 6·9장의 문의 이메일로 받는다 |

### 1.2 첫 질문

- "Do you or your third-party partners collect data from this app?" → **Yes, we collect data from this app**
- Apple의 "수집"은 "기기 밖으로 보내, 요청을 바로 처리하는 데 필요한 시간보다 오래 우리나 제3자가 볼 수 있게 두는 것"이다. 이 앱은 계정·식단을 서버 DB에 두므로 "수집함"이다.

### 1.3 신고할 데이터 종류와 답

모든 줄의 공통 답: **사용자와 연결됨(Linked to the user) = 예**, **추적(Used for tracking) = 아니요**.
- 연결: 계정에 붙여 저장한다. 서버 작동 기록처럼 계정 번호가 없는 것도 접속 IP 주소가 들어 있어, Apple 기준("관련 법의 개인정보는 연결된 것으로 본다")에 따라 "예"로 둔다.
- 추적: 광고 SDK·광고 식별자가 없고, 다른 회사 데이터와 합쳐 광고에 쓰거나 데이터 브로커에 주지 않는다(처리방침 1장 끝, 7장). Google 로그인 SDK의 manifest도 추적 `false`다.

**(가) 우리가 직접 모으는 것** — 모두 넣는다. User ID와 Other Data Types의 Analytics 용도는 (나)에서 더한다.

| App Store Connect 종류 | 이 앱에서 실제로 모으는 것 | 처리방침 | 용도 (Purposes) |
|---|---|---|---|
| Contact Info > **Name** (이름) | 신청 때 받는 이름(심바가 알아볼 이름, 1~30자) | 1장 "가입을 신청할 때" | App Functionality |
| Contact Info > **Email Address** (이메일) | 신청·로그인 이메일. Apple "이메일 가리기"면 Apple 중계 주소 | 1장 "가입을 신청할 때" | App Functionality |
| Identifiers > **User ID** (사용자 ID) | 계정 번호, Apple·Google 계정 식별 번호(`sub`) | 1장 "가입을 신청할 때" | App Functionality, **Analytics** (Analytics는 Google SDK 몫, `[Q1]` A) |
| User Content > **Other User Content** (기타 사용자 콘텐츠) | 주간 식단과 끼니마다 고른 메뉴, 직접 추가·수정한 레시피와 재료, 끼니 평가, 장보기 체크, 기억해 둔 외식·건너뛰기 일정, 설정(하루 영양 기준, 싫어하는 재료 문장, 알림 시각), 재료별 쿠팡 검색어·저장한 쿠팡 상품 주소·그 상품 1개에 든 양·**그 상품의 이름**(앱 웹뷰에서 저장할 때·처음 담을 때, 묶음 라 B3-55), AI에 보낸 문장(붙여 넣은 레시피 글·링크 포함), **AI 대화 기록**(내가 쓴 말, AI의 답, 할 일 목록과 적용한 줄, 대화를 시작한 때·마지막으로 주고받은 때, 끝난 방식), **말로 시키기 기록**(묶음 바, 기록 동의를 켠 사람만: 요청마다 내 문장, AI가 한 일과 서버 결과, AI의 마지막 답·레시피 초안, 걸러 낸 답, 링크 주소. 몸 정보 값은 가림, `assistant_logs`) | 1장 "서비스를 쓸 때", "AI 기능을 쓸 때", "말로 시키기에서 AI가 되물어 대화가 이어질 때", "말로 시키기 기록을 켜 두고 말로 시키기를 쓸 때" | App Functionality, **Product Personalization** (평가가 다음 식단의 추천 빈도를 바꾼다, SPEC 257행 · 처리방침 1장 "평가에 따른 다음 식단 조정"), **Analytics** (묶음 바: 운영자가 말로 시키기 기록을 읽고 기능이 잘 되는지 보고 고침, 1.5 "말로 시키기 기록 대조") |
| User Content > **Photos or Videos** (사진 또는 비디오) — 묶음 바 | 사진으로 영양 채우기에서 사용자가 찍거나 고른 **포장지 영양성분표 사진 한 장**. 집밥 서버는 저장하지 않고(DB·파일·로그 없음) 위치 같은 사진 정보를 뗀 뒤 Anthropic에 한 번 보내고 버린다. Anthropic은 받은 뒤 30일 안에 지운다(정책 위반 검사에 걸리면 최대 2년, 처리방침 4장) | 1장 "AI 기능을 쓸 때", 2장 새 줄, 4장 Anthropic | App Functionality (재료 영양 값 채우기) |
| Usage Data > **Product Interaction** (제품 상호작용) | AI 사용 기록: 호출 시각, 쓴 기능(대화·대화 이어 말하기·레시피 초안·일요일 판정·사진 판독), 토큰 수, 대략 금액(`ai_usage`). 승인 화면에 사람별 이번 달 호출 수·금액으로 보인다. **말로 시키기 기록**(묶음 바, 기록 동의를 켠 사람만)의 요청 시각, 들어온 길(한 문장·대화·초안), 할 일 목록을 적용했는지와 적용한 때, AI에 함께 보낸 것의 종류(어느 주 식단·몸 정보를 넣었나·앞 턴 수), 같은 요청의 `ai_usage` 줄 번호 | 1장 "AI 기능을 쓸 때", "말로 시키기 기록을 켜 두고 말로 시키기를 쓸 때" | App Functionality (사용자별 AI 켜기·끄기 관리와 비용 관리), **Analytics** (묶음 바: 말로 시키기 기록으로 기능이 잘 되는지 보고 고침) |
| Location > **Coarse Location** (대략적 위치) | 접속 IP 주소: 로그인 세션 표(`session.ip_address`), 로그인·가입 시도 한도 표(`rate_limit`), 서버 작동 기록. 우리는 IP로 위치를 계산하지 않지만, Apple 안내("IP를 저장하면 쓰임에 따라 대략적 위치·기기 ID·진단 등으로 신고")에 따라 가장 가까운 이 칸에 넣는다 | 1장 "로그인해 있는 동안", "로그인·가입을 시도할 때", "앱을 쓸 때" | App Functionality (로그인 유지, 무차별 대입·자동 가입 막기) |
| Diagnostics > **Other Diagnostic Data** (기타 진단 데이터) | 서버 작동 기록: 요청 주소, 결과(상태 코드), 시각, 앱·기기 정보(User Agent), 접속 IP. 1시간 보관(Vercel). 식단 내용·비밀번호는 남기지 않는다. **말로 시키기 기록**(묶음 바, 기록 동의를 켠 사람만)의 실패 사유 코드·걸린 시간·AI 호출 수·지시문 판 표시(90일) | 1장 "앱을 쓸 때 자동으로", "말로 시키기 기록을 켜 두고 말로 시키기를 쓸 때", 2장 | App Functionality (오류 찾기, 서비스 보호), **Analytics** (묶음 바: 말로 시키기 기록으로 실패를 보고 고침) |
| Other Data > **Other Data Types** (기타 데이터 유형) | 만 14세 이상 확인 시각, 가입 동의(처리방침 버전·시각), 신청·승인 시각, AI·쿠팡 자동 담기 켜짐 여부, AI 사용 동의 기록(버전·시각·거둔 시각), 로그인 세션의 앱·기기 정보(User Agent), 로그인 수단 정보(비밀번호·임시 비밀번호는 되돌릴 수 없는 해시만, Apple 토큰 취소용 값), **몸 정보 저장 동의·몸 정보 AI 전송 동의 기록**(버전·시각·거둔 시각), **직접 지운 일의 기록**(종류·대화 번호·시각, 90일. 묶음 바부터 종류에 "말로 시키기 기록 끄기"), **쿠팡 위험 안내 동의 기록**(버전·시각, 묶음 라), **말로 시키기 기록 동의 기록**(버전·시각·끈 시각, 묶음 바) | 1장 여러 줄, 8장 | App Functionality, **Analytics** (Analytics는 Google SDK 몫, `[Q1]` A) |
| Health & Fitness > **Health** (건강) — 묶음 나 | 키, 몸무게와 날짜별 몸무게 기록, 골격근량, 체지방률(건강 앱), 직접 넣은 기초대사량과 잰 날, 목표(유지·감량·증량, 양, 기간, 목표 몸무게·날짜), 태어난 해, 계산에 쓰는 성별, **건강 앱(HealthKit)에서 읽은 몸무게·체지방률·키**(처음 연결할 때와 허용 기간을 넓혔을 때 최근 365일, 그 밖에는 새 기록), 대화 기록의 할 일 목록에 든 몸 정보 값 | 1장 "몸 정보를 넣을 때", "아이폰 건강 앱 연동을 켤 때", "말로 시키기에서 AI가 되물어…" | App Functionality |
| Health & Fitness > **Fitness** (피트니스) — 묶음 나 | 활동량(3단계), 근력 운동 여부 | 1장 "몸 정보를 넣을 때" | App Functionality |

묶음 나 줄(Health·Fitness와 Other User Content·Product Interaction·Other Data Types에 더한 굵은 글) 메모 (2026-12-07 po 판단, 2026-12-08 8장에서 옮김):
- **태어난 해·계산에 쓰는 성별을 Health에 둔 이유**: Apple 종류에 나이·성별 칸이 없다. 이 둘은 기초대사량을 계산하는 몸 정보로만 받고(① 동의 안), 처리방침도 민감정보 묶음으로 다룬다. Other Data Types에 두어도 신고의 크기는 같다(그 종류는 이미 신고함).
- **Fitness를 넣는 이유**: Fitness 정의가 "Fitness and exercise data, including but not limited to …"라 API에서 온 값만이 아니다. 근력 운동 여부는 운동에 관한 값이고 활동량도 운동 정도를 고른다(48.3 생활 예). 넓게 신고하는 손해는 제품 페이지 줄 하나이고, 좁게 신고했다가 다르면 지침 위반이다(298행 Q1 A와 같은 판단). Apple 문서만으로 "꼭 Fitness다"를 확정하지는 못했다(**미확인**, 정의 문장 해석).
- **대화 기록을 Emails or Text Messages로 두지 않는 이유**: Apple 안내는 그 종류를 "사용자끼리 주고받는 메시지"의 예로 든다. 대화 기록은 사람과 AI의 주고받음이라 Other User Content다(기존 AI 문장과 같은 자리).
- 건강 앱 값은 AI로 가지 않지만 서버(위탁)에 저장하므로 "수집"이다(1.2의 수집 뜻). 기기 안에만 두는 건강 앱 상태 값은 1.4 끝 줄처럼 수집이 아니다.
- 허용 기간을 넓히면 365일을 다시 읽는 것(design-v3 51.17, decisions 366행)은 읽는 항목·저장하는 곳이 같아 종류와 답이 바뀌지 않는다.

**(나) Google 로그인 SDK 몫** — `[Q1]` **A로 결정 (298행): 아래 줄을 더한다.**

Apple은 "앱에 넣은 제3자 SDK가 모으는 데이터도 개발자가 신고한다"고 한다. 앱에 든 GoogleSignIn iOS 10.1.0의 privacy manifest가 신고한 값은 이렇다(모두 연결됨·추적 아님. po가 2026-12-02 GitHub 원문으로 두 번째 확인). 처리방침 본문 4장 끝에도 같은 항목을 적었다(`[Q2]` a).

| manifest의 종류 | manifest의 용도 | 우리 표에서 |
|---|---|---|
| Name | App Functionality | 이미 (가)에 있음 |
| Email Address | App Functionality | 이미 (가)에 있음 |
| User ID | App Functionality, Analytics | (가)의 User ID에 **Analytics**를 더함 |
| Coarse Location | App Functionality | 이미 (가)에 있음 |
| Other Data Types | App Functionality, Analytics | (가)의 Other Data Types에 **Analytics**를 더함 |
| **Phone Number** | App Functionality | **새 줄**: Contact Info > Phone Number, App Functionality. 우리 서버는 전화번호를 받지 않는다(처리방침 1장 끝). Google 로그인 모듈이 Google 쪽으로 다루는 몫이다(처리방침 4장 끝) |
| **Device ID** | Analytics | **새 줄**: Identifiers > Device ID, Analytics |
| **Other Usage Data** | Analytics | **새 줄**: Usage Data > Other Usage Data, Analytics |

- Google의 공개 안내 페이지("Google Sign-In for iOS: App privacy", 갱신일 표시 없음)는 이보다 좁게 "사용자 식별자(동의한 OAuth 허가 기록용)와 IP 주소(사기 방지를 위한 대략적 위치)"만 적는다. 둘은 이미 (가)에 있다. manifest와 안내 페이지가 다르고, SDK가 실제로 무엇을 보내는지는 우리가 확인할 길이 없다(**미확인**).

**(다) 카카오 SDK 몫 (바-12 카톡 공유, PO3-12, 2026-12-22)** — **새 줄·새 용도 없음.**

앱에 드는 것: `@react-native-kakao/core`·`share` 3.2.0(커뮤니티 RN 감싸기, `core` package.json `sdkVersions.ios` 모두 `2.29.0`) → 카카오 iOS SDK **2.29.0**(SPM, `RNCKakaoShare.podspec`이 KakaoSDKCommon·Auth·User·Template·Talk·Share를, `RNCKakaoCore.podspec`이 KakaoSDKCommon을 끌어옴) → Alamofire 5.9.0 이상 6 미만(KakaoSDKCommon·Auth가 씀). 로그인·사용자 API는 부르지 않는다(`RNCKakaoShareManager.swift`). po가 2026-12-22 원문으로 확인했다.

| SDK | privacy manifest가 신고한 값 | 우리 표에서 |
|---|---|---|
| 카카오 iOS SDK 2.29.0 `KakaoSDKCommon/PrivacyInfo.xcprivacy` | 추적 `false`. 수집: **Other Data Types** — 연결됨 true, 추적 false, 용도 **App Functionality**. 필수 사유 API: `UserDefaults` CA92.1 | 이미 (가)의 Other Data Types에 App Functionality(연결됨 예, 추적 아니요)로 있다 → **바꿀 것 없음** |
| KakaoSDKShare·Template·Talk·Auth·User 2.29.0 | manifest 없음(Package.swift에서 manifest를 처리하는 대상은 Common뿐, 카카오 문서는 Common·CertCore에 있다고 적음. CertCore는 이 앱에 들지 않음) | — |
| `@react-native-kakao/core`·`share` 3.2.0 | manifest 없음(unpkg 파일 목록) | — |
| Alamofire (5.9.0 이상) | Apple "자주 쓰는 SDK" 목록에 있어 manifest가 **필수**다. GitHub master 원문: 추적 false, 수집 없음, 필수 사유 API 없음. (PO3-08) 빌드 9 ipa 안의 Alamofire manifest도 추적·이유 API·수집이 모두 없다(stack-v2 F.16). 빌드 9에 든 Alamofire 판 번호는 기록에 없다(F3-74 시험 빌드는 5.12.2, 504행 ① — 빌드 9도 같은지는 **미확인**, 수집 값에는 영향 없음) | — |

- **manifest 밖에서 카카오로 가는 것도 새 종류가 아니다 (po 판단)**: 공유할 때 카카오로 가는 카드 값(끼니 이름·메뉴 이름·그림 주소·링크, design-v3 62.3)을 카카오가 "수집"으로 본다 해도 Other User Content(이미 App Functionality로 신고), `KA` 앱·기기 정보(SDK·iOS 버전, 언어·지역, 화면 크기, 기기 종류, 번들 ID, 앱 버전 — 기기 식별자 없음)는 Other Data Types, 접속 IP는 Coarse Location(이미 App Functionality)이다. 모두 이미 신고한 종류·용도 안이다.
- **Emails or Text Messages가 아니다**: 앱 안에 사용자끼리 주고받는 기능이 없고, 앱은 받는 사람·보냈는지를 받지 않는다(design-v3 62.7). 메시지는 사용자가 카카오톡 안에서 보낸다. 1.4 Emails or Text Messages 줄의 "남에게 보내는 메시지 기능이 없다"는 "앱 안에는"으로 읽으면 그대로 맞다.
- **추적 아님**: 카카오 manifest 추적 `false`, 광고 식별자 없음(`KA`에 IDFA·IDFV 없음). ATT 창은 그대로 필요 없다(1.6).
- **처리방침과 짝**: 처리방침 문서 관리 "바-12 — PO3-12"의 4장 끝 카카오 줄 수정안(Q-V3-69)이 이 (다)와 짝이다. **수정안은 본문에 들어갔다(504행 ⑤ Q-V3-69 A, 506행 ③ 그림 문구 고침, 본문 3장 둘째 줄·4장 끝 카카오 줄)** — 1.5 끝 문장에 카카오 몫을 더했다(PO3-08). 신고하는 종류가 늘지 않으므로 1.5 표 줄은 늘지 않는다. 운영 `/privacy`에 그 줄이 보이는지는 po가 열어 보지 않았다(**미확인** — 그 고침이 든 push는 5445a41, stack-v2 F.16 둘째 줄).
- **풀림 (2026-12-24, PO3-08 3번)**: 빌드 9 운영 ipa(`0ac58bb9`) 안에 **KakaoSDKCommon의 `PrivacyInfo.xcprivacy`가 들어 있고** 값이 위 표와 같다(추적 없음, UserDefaults CA92.1, OtherDataTypes 연결됨·추적 아님·앱 기능 — stack-v2 F.16 "운영 빌드 개인정보 보고서" 표). Alamofire manifest도 ipa에 있고 추적·이유 API·수집이 모두 없다(같은 표). 대조 결과는 1.5 "빌드 9 개인정보 보고서 대조".

### 1.4 신고하지 않는 종류와 이유

| 종류 | 신고하지 않는 이유 |
|---|---|
| 식단·평가·하루 영양 기준 (Health로 두지 않는 것) | **Health가 아니라 Other User Content** (`[Q3]` A, 298행 그대로). 사용자가 정한 식단 계획이고, 처리방침도 건강 정보(민감정보)가 아닌 쪽으로 가정했다(처리방침 문서 관리 (다)). 몸 정보로 계산해 저장한 하루 기준도 사용자가 정한 설정 값이라 같다. 몸 정보·건강 앱 값은 1.3의 Health·Fitness로 신고한다(묶음 나) |
| Contact Info > Physical Address, Other User Contact Info | 받지 않는다 (처리방침 1장 끝). Phone Number도 우리는 받지 않지만 `[Q1]` A라 Google SDK 몫으로 1.3 (나)에서 신고한다 |
| Financial Info, Purchases | 집밥의 결제·인앱 구매가 없다. **앱 웹뷰가 든 빌드 (PO3-06, 397행 ③)**: 자동 담기가 켜진 사람은 앱 안 쿠팡 화면에서 쿠팡 결제·배송지 화면까지 갈 수 있고 그 값은 그 화면에 입력되지만, 쿠팡으로 바로 가고 집밥 앱 코드는 받거나 저장하거나 서버로 보내지 않는다(`page-message.ts`가 상품 화면 프레임의 담기·저장 메시지만 받음, 주소 가드로 결제 화면 메시지 0 — 처리방침 문서 관리 "PO3-06"). 그래서 우리(와 앱에 넣은 SDK)가 모으는 것이 아니라고 본다(po 판단). 웹뷰에 실린 쿠팡 웹사이트가 모으는 것을 Apple이 이 앱의 "제3자 파트너" 몫으로 보는지는 **미확인**(Apple 정의는 SDK 등 앱에 넣은 제3자 코드를 예로 든다). 쿠팡 단추는 그대로 앱 밖으로 연다(`Linking.openURL`) |
| Location > Precise Location | 위치 권한을 쓰지 않는다 (`mobile/app.json`에 위치 모듈·권한 없음) |
| Sensitive Info | Apple의 Sensitive Info 목록(인종, 성적 지향, 임신·출산, 장애, 종교·신념, 노조, 정치 견해, 유전, 생체 정보)에 드는 것을 받지 않는다. 몸 정보는 Health로 신고한다. 계산에 쓰는 성별(남·여)은 성적 지향이 아니다. 의학 조언 문구의 "임신·수유 중이면"은 안내일 뿐 받지 않는다. 처리방침의 "민감정보"(한국 법)와 Apple의 Sensitive Info는 다른 말이라 섞지 않는다 |
| Contacts, Gameplay Content | 쓰지 않는다. 레시피 그림은 앱에 든 그림이다. (Photos or Videos는 묶음 바부터 1.3에서 신고한다) |
| Location > Precise Location (사진의 위치 정보, 묶음 바) | 포장지 사진에 든 위치(Exif GPS)는 서버가 AI로 보내기 전에 떼고, 사진은 저장하지 않는다(api-v3 15.5). 앱도 떼고 보낸다(design-v3 60.2, F3-65 — 빌드 9에 듦: `mobile/src/photo-fill/take-photo.ts`가 `exif: false`로 새 JPEG를 만들어 원본 사진 정보(EXIF·GPS)가 따라가지 않는다, po가 2026-12-24 지금 트리 코드로 읽음). 위치를 읽거나 남기지 않으므로 신고하지 않는다. 위의 Precise Location 줄(위치 권한 없음)도 그대로다. 카메라 권한(F3-68)은 기기 기능의 접근이라 그 자체로 데이터 종류가 아니다 |
| Audio Data | 말로 시키기의 음성은 iOS 키보드 받아쓰기다(v2 Q34 A, 201행). 앱은 녹음하지 않고 글자만 받는다. 받아쓰기는 Apple의 기능이라 Apple 몫이다 |
| Emails or Text Messages | 남에게 보내는 메시지 기능이 없다 |
| Customer Support | 문의는 앱 밖 이메일로 받는다. 앱이 모으지 않는다 |
| Browsing History, Search History | 앱이 방문·검색 기록을 남기지 않는다. 재료별 쿠팡 검색어는 사용자가 정해 두는 설정 값이라 "Other User Content"에 넣었다. **Safari 확장이 든 빌드 (묶음 라)**: 확장은 쿠팡 페이지에서만 돌고, 서버로 보내는 페이지 주소는 사용자가 "지금 보는 상품으로 저장"을 누른 그 상품 주소 하나다(SPEC 270행, F3-39 3번, PC 확장 `extension/src/background/coupang-product.ts`와 같은 방식). 방문한 페이지 목록을 모으지 않으므로 Browsing History가 아니고, 저장한 주소는 지금처럼 Other User Content다. Safari 확장 코드로는 아직 확인하지 못했다 — 그 빌드에서 QA3-04 6번이 본다. iOS 설정에 보이는 확장 권한 이름 "웹 페이지 콘텐츠 및 브라우저 방문 기록"(stack-v2 E.14.7)은 Safari가 확장에 주는 권한의 이름이고, 서비스가 모으는 것이 아니다. **(PO3-06) Safari 확장은 빌드에 없다(394행 ①) — 위 Safari 문장은 기록으로만 둔다. 앱 웹뷰가 든 빌드**: 웹뷰의 주소 변화는 앱이 화면 판단(로그인 끝, 상품 화면인지)에만 쓰고 서버로 보내지 않는다. 서버로 가는 주소는 사용자가 "이 상품으로 저장"을 누른 상품 주소 하나다(F3-51, `save-coupang-product.ts`). 그래서 Browsing History가 아니고, 저장한 주소·이름은 Other User Content다 |
| Advertising Data | 광고가 없다 |
| Crash Data, Performance Data | 크래시·성능 수집 SDK가 없다(`mobile/package.json`). App Store Connect가 주는 크래시 보고는 Apple이 모으는 것이라 신고 대상이 아니다(Apple: "Apple이 모으는 데이터는 신고할 책임이 없다") |
| Environment Scanning, Hands, Head | 해당 없음 |
| 기기 안에만 있는 것 | 위젯 값(앱 그룹 저장소), 예약한 로컬 알림(서버 푸시 꺼짐, `enableRemoteNotifications: false`), Keychain의 로그인 값, 건강 앱 연결 상태(`healthLinked`, `healthLastNewAt`, 읽은 자리 `healthReadUntil` — HealthKit anchor, `healthLimitedNoticeShown`, `healthAllowedFrom` — 허용 시작일, design-v3 51.3)는 기기 밖으로 나가지 않으므로 "수집"이 아니다. 건강 앱 상태 값은 건강 앱의 값(몸무게·체지방률·키)이 아니고, 그 값은 기기에 두지 않는다(51.3). **(PO3-06, 앱 웹뷰가 든 빌드)** 앱 안 쿠팡 화면의 웹사이트 데이터(쿠팡 쿠키 등, `WKWebsiteDataStore.default()`), 쿠팡 로그인 확인(`CT_AT` 쿠키가 있는지 이름만 보고 참/거짓 — 값은 읽지 않고 결과도 서버로 보내지 않음, 400행), 마지막으로 읽은 자동 담기 상태, 이 아이폰에서 오늘 담은 기록도 기기 안에만 있어 "수집"이 아니다. 모두 로그아웃·계정 삭제 때 지운다(`clear-local-account-data.ts`) |

### 1.5 처리방침과 같은 내용인지 대조 (PO3-02 1번)

| 처리방침 1장의 줄 | 이 문서 1.3 |
|---|---|
| 가입을 신청할 때 | Name, Email Address, User ID, Other Data Types(만 14세 확인·동의·신청 시각, 로그인 수단 정보) |
| 운영자가 승인할 때 | Other Data Types(승인 시각, AI 켜짐) |
| 서비스를 쓸 때 | Other User Content |
| AI 기능을 쓸 때 | Other User Content(문장), **Photos or Videos(포장지 사진, 묶음 바)**, Product Interaction(사용 기록), Other Data Types(AI 동의 기록) |
| 로그인해 있는 동안 자동으로 | Coarse Location(IP), Other Data Types(세션의 앱·기기 정보) |
| 로그인·가입을 시도할 때 자동으로 | Coarse Location(IP) |
| 앱을 쓸 때 자동으로 | Other Diagnostic Data, Coarse Location(IP) |
| 운영자가 비밀번호를 재설정해 줄 때 | Other Data Types(임시 비밀번호 해시와 만료 시각) |
| 앱에서 쿠팡 자동 담기를 쓰기 전에 쿠팡 위험 안내에 동의할 때 | Other Data Types(쿠팡 위험 안내 동의 기록) |
| (1장 아래 묶음) 앱 안 쿠팡 화면 | 새 종류 없음 — 서버로 가는 상품 주소·이름은 "서비스를 쓸 때"의 Other User Content, 나머지는 기기 안(1.4 끝 줄) 또는 쿠팡으로 바로 감(1.4 Financial Info 줄) |
| 몸 정보를 넣을 때 | Health, Fitness, Other Data Types(몸 정보 동의 기록) |
| 아이폰 건강 앱 연동을 켤 때 | Health |
| 말로 시키기에서 AI가 되물어 대화가 이어질 때 | Other User Content(대화 기록), Health(할 일 목록의 몸 정보 값), Product Interaction(대화 이어 말하기 사용 기록) |
| 말로 시키기 기록을 켜 두고 말로 시키기를 쓸 때 (묶음 바) | Other User Content(내 문장·AI 답·도구와 결과·초안), Product Interaction(시각·길·적용 여부·함께 보낸 것의 종류·`ai_usage` 번호), Other Diagnostic Data(실패 사유·걸린 시간), Other Data Types(기록 동의 기록). 용도에 **Analytics** 더함. Health는 아님(몸 정보 값은 가림) |
| 몸 정보나 대화 기록을 직접 지울 때, 말로 시키기 기록을 끌 때 자동으로 | Other Data Types(지운 일의 기록) |
| (1장 아래 묶음) 생성형 AI | 새 종류 없음 — 위 줄들의 요약이다 |

- **묶음 라 대조 (2026-12-09, po, PO3-04 3번)**: Safari 확장으로 새로 모으는 정보는 ① 쿠팡 위험 안내 동의 기록(버전·시각, `consent_records` kind `auto_cart`), ② Safari 확장 연결 기록(PC 확장과 같은 칸 + 어느 확장인지 `client`), ③ 사용자별 자동 담기 켜짐(`auto_cart_enabled`, PC 때부터 있던 칸인데 이 표에 없었음)이다. 셋 다 이미 신고하는 **Other Data Types** 안이다. 상품 주소·1개의 양은 PC 확장 때부터 있는 Other User Content이고, 확장 연결 요청의 IP는 이미 신고한 Coarse Location이다. 확장이 쿠팡 화면에서 읽는 것은 서버로 보내지 않아(decisions 378행) 수집이 아니다. **그래서 새 종류는 없고 1.6 미리보기도 그대로다.** App Store Connect에서 바꿀 답도 없다(무엇을 넣었는지 문장 칸이 없다, 1.7).
- **앱 웹뷰 대조 (2026-12-10, po, PO3-06 2번)**: ① **쿠팡 쿠키**: 웹뷰의 쿠팡 쿠키는 기기 안(앱의 웹사이트 데이터 저장소)에만 있고, 앱이 `CT_AT`이 있는지 이름으로 보는 것도 기기 안의 일이며 그 결과가 서버로 가지 않는다(`WebDataStoreModule.swift`, `has-coupang-sign-in.ts` — 부르는 세 곳 모두 화면 판단에만 씀). Apple의 "수집"은 기기 밖으로 보내는 것이라 **그대로 "수집 아님"**이다(1.4 끝 줄). ② **상품 이름**: 서버로 가서 재료별 저장 상품 줄에 남는다(B3-55, 0044, 계정 삭제 때 지움, 백업에 듦). 사용자가 고른 상품의 이름이라 이미 신고하는 **Other User Content** 안이고, 용도도 App Functionality(열린 상품이 저장한 상품인지 확인)라 **새 종류·새 용도가 없다**. AI로 가지 않는다(`data/assistant/read-tools.ts` 장보기 줄에 상품 칸 없음). ③ **Safari 몫으로 적은 것**: 1.3 Other Data Types의 "PC·Safari 중"을 "어느 확장인지"로, 1.5 Safari 줄 둘을 PC·앱 줄로 바꿨다. 1.4 Browsing History의 Safari 문장은 기록으로 두고 웹뷰 문장을 더했다. 1.5 위 "묶음 라 대조"는 Safari 기준 기록이다. ④ 결제·배송 값은 1.4 Financial Info 줄(쿠팡으로 바로 감, 웹사이트 몫을 Apple이 어떻게 보는지는 미확인). **결론: 1.3 종류·답은 그대로이고 1.6 미리보기도 그대로다.** App Store Connect에서 바꿀 답이 없다. 남은 미확인: react-native-webview 14.0.1과 로컬 모듈의 privacy manifest(6장 첫 줄에 더함).
- **PC 확장 삭제 대조 (2026-12-11, po, PO3-05 2번)**: B3-53으로 확장 연결 코드·토큰 주소와 확장 토큰 표가 없어졌다(PC·Safari 모두, api-v3 10.11). 그래서 1.3 Other Data Types에서 "쿠팡 확장 연결 기록"을, Coarse Location에서 "쿠팡 확장 연결 시도"를 뺐고, 1.5의 줄 이름 둘을 처리방침 본문과 같게("로그인·가입을 시도할 때", "앱을 쓸 때") 고치고 "쿠팡 PC 확장을 연결할 때" 줄을 뺐다. **빠지는 종류는 없다** — Other Data Types(동의 기록·세션 정보 등)와 Coarse Location(세션 IP·로그인 시도 한도·서버 작동 기록)은 다른 항목으로 그대로 모은다. **1.3 종류·답과 1.6 미리보기는 그대로이고, App Store Connect에서 바꿀 답이 없다.** 위 "묶음 라 대조"의 ② Safari·PC 확장 연결 기록은 기록으로만 둔다.
- **묶음 바 대조 (2026-12-11 밤, po, PO3-10 1번)** — 줄마다의 대조 표는 처리방침 문서 관리 "묶음 바 — PO3-10"에 있다. App Privacy 쪽 판단만 여기 적는다.
  - **포장지 사진을 "수집"으로 신고한다 (po 판단)**: Apple의 수집은 "기기 밖으로 보내, 요청을 실시간으로 처리하는 데 필요한 시간보다 오래 우리나 제3자 파트너가 볼 수 있게 두는 것"이다(App privacy details, 2026-12-11 po가 다시 열어 봄, 개정일 표시 없음). 집밥 서버만 보면 수집이 아니다(요청 메모리에서만 다루고 버림, api-v3 15.5). 하지만 사진은 Anthropic에 가서 30일(최대 2년) 남는다(처리방침 4장). Anthropic은 앱에 코드를 넣은 SDK가 아니라 Apple이 말하는 "제3자 파트너"의 예("analytics tools, advertising networks, third-party SDKs, or other external vendors whose code you've added to your app")에 그대로 들지는 않는다. 그러나 우리를 대신해 처리하는 곳이 실시간보다 오래 두므로 수집으로 보는 쪽이 안전하다. 같은 길로 가는 "AI에 보낸 문장"도 이미 Other User Content로 신고한다(한 문장 일은 집밥에 남지 않는데도). 넓게 신고하는 손해는 줄 하나이고 좁게 신고했다가 다르면 지침 위반이라는 298행(Q1 A) 판단과 같다.
  - **선택 신고(Optional disclosure)에 들지 않는다**: Apple 조건 넷을 모두 채워야 하는데, 넷째("the user's name or account name is prominently displayed in the submission form alongside the other data elements being submitted")를 채우지 않는다 — 레시피 폼에 계정 이름이 보이지 않는다. 앞의 셋(추적 아님, 광고 아님, 드물고 주 기능이 아니며 선택)은 채운다.
  - **사용자와 연결됨 = 예, 추적 = 아니요**: Anthropic에 가는 사진에는 계정 번호가 붙지 않는다. 하지만 사진은 로그인한 요청으로만 오고 그 호출이 계정별 AI 사용 기록(`ai_usage` `photo_read`)으로 남는다. 1.3의 다른 줄과 같이 "예"로 둔다(Other User Content의 AI 문장 줄과 같은 판단). "아니요"로 두면 1.6 미리보기에 "Data Not Linked to You" 묶음이 새로 생긴다.
  - **용도 = App Functionality** 하나(재료 영양 값 채우기). 광고·분석·개인화에 쓰지 않는다.
  - **나머지 새 처리는 새 종류가 아니다**: 새 메뉴 추천(평가·레시피·싫어하는 재료 문장, 대화 기록)과 대화로 만든 새 재료는 Other User Content, 사진 판독 사용 기록은 Product Interaction, AI 동의 새 버전은 Other Data Types, 재료 지우기·단위 바꾸기·지난 분량 칸은 Other User Content 안이다. 지운 건강 앱 날짜 표시(B3-65, 구현 전)는 Health 또는 Other Data Types 안으로 본다 — 둘 다 이미 신고한다.
  - **1.6 미리보기는 그대로다**: Photos or Videos는 User Content 묶음 안이라 "Data Linked to You"의 묶음 목록이 바뀌지 않는다.
  - **미확인**: 1월 빌드의 privacy manifest(F3-65·F3-68이 넣는 카메라·사진 고르기 모듈 몫)는 F3-66 3번 개인정보 보고서 → PO3-08 3번에서 대조한다. 그 모듈이 따로 신고하는 데이터 종류가 있으면 1.3을 다시 고친다.
- **말로 시키기 기록 대조 (2026-12-12, po, PO3-11 5번)** — 줄마다의 대조는 처리방침 문서 관리 "묶음 바 — PO3-11". 근거 사실은 `docs/api-v3.md` 19장(19.1 남는 칸, 19.2 가림, 19.6 90일·지우기).
  - **새 종류는 없다**: 내 문장·AI 응답·도구 결과·초안은 이미 신고하는 **Other User Content**(AI에 보낸 문장, AI 대화 기록과 같은 자리), 요청 시각·길·적용 여부는 **Product Interaction**, 실패 사유·걸린 시간은 **Other Diagnostic Data**, 기록 동의는 **Other Data Types**다. 그래서 **1.6 미리보기는 그대로**다.
  - **바뀌는 것은 용도다 — Other User Content·Product Interaction·Other Diagnostic Data에 Analytics를 더한다 (po 판단)**. Apple 정의(App privacy details, developer.apple.com/app-store/app-privacy-details, 2026-12-11 po 확인, 개정일 표시 없음): Analytics = "Using data to evaluate user behavior, including to understand the effectiveness of existing product features, plan new features, or measure audience size or characteristics". App Functionality = "Such as to authenticate the user, enable features, prevent fraud, implement security measures, ensure server up-time, minimize app crashes, improve scalability and performance, or perform customer support". 기록을 읽어 "말로 시키기가 잘 알아듣는지 보고 지시문·도구를 고치는 것"은 기존 기능의 효과를 보는 일이라 Analytics에 가장 가깝다. 실패 사유·걸린 시간을 보는 것은 App Functionality("minimize app crashes, improve … performance")로도 읽히지만, 같은 기록을 같은 목적으로 읽으므로 Analytics를 함께 둔다 — 넓게 신고하는 손해는 용도 한 칸이고 좁게 신고했다가 다르면 지침 위반이라는 298행(Q1 A) 판단과 같다. Other Data Types는 이미 Analytics가 있다(Google SDK 몫).
  - **Product Improvement Programs 예외에 들지 않는다**: Apple이 선택 신고로 빼 주는 조건을 모두 채우지 못한다 — 기록은 계정에 붙여 남긴다(연결됨).
  - **사용자와 연결됨 = 예, 추적 = 아니요** 그대로: `user_id`로 남기고, 광고·데이터 브로커·다른 회사 데이터와 합치지 않는다. 다른 사람 기록은 밖으로 내려받지 않는다(455행, 처리방침 8장).
  - **Health 용도는 그대로 (App Functionality)**: 몸 정보 값은 숫자뿐 아니라 성별·활동량·근력 운동·목표 종류까지 `"[가림]"`으로 남는다(api-v3 19.2, 453행). 미리 보기 줄의 건강 앱 키·몸무게도 가린다. 그래서 Health 데이터를 Analytics로 쓰지 않는다. 내 문장에 쓴 몸 이야기는 Other User Content로 남는다(AI에 보낸 문장·대화 기록과 같은 판단).
  - **선택 신고(Optional disclosure)에 들지 않는다**: 위 "묶음 바 대조"에 적은 넷째 조건(제출 양식에 이름·계정 이름이 크게 보임)을 채우지 않고, 기록은 말로 시키기를 쓸 때마다 남아 "드물게" 조건과도 맞지 않는다.
  - App Store Connect 입력은 1.7 순서(F3-11 때)에 Analytics 체크를 더했다.
- **빌드 9 개인정보 보고서 대조 (2026-12-24, po, PO3-08 3번)** — 근거: stack-v2 F.16 "운영 빌드 개인정보 보고서" 표(fe가 운영 ipa `0ac58bb9` 안의 `PrivacyInfo.xcprivacy` 23개를 모두 읽어 합친 것).
  - **보고서의 종류**: EAS가 archive가 아니라 ipa를 줘서 Xcode Organizer의 "Generate Privacy Report" PDF는 만들지 않았다. Xcode 보고서도 같은 manifest들을 모아 만드는 것이라 같은 원천을 읽은 것으로 보고 이 표로 대조했다(po 판단 — PDF를 따로 만들지 않는다). PDF 자체와 글자가 같은지는 **미확인**.
  - **수집 데이터를 신고한 manifest는 둘뿐이다**: GoogleSignIn(Name, Email Address, Phone Number, Coarse Location, User ID 앱 기능·분석, Device ID 분석, Other Usage Data 분석, Other Data Types 앱 기능·분석 — 모두 연결됨, 추적 아님)과 **KakaoSDKCommon(새, Other Data Types 연결됨·추적 아님·앱 기능)**. 앞의 것은 1.3 (나) 표와 줄마다 같고, 뒤의 것은 1.3 (가) Other Data Types의 App Functionality 안이다. 나머지 manifest(앱 자신, React Native 의존, expo-file-system·application·constants·notifications, GTMSessionFetcher, GoogleUtilities, Alamofire, AppAuthCore, GTMAppAuth, FBLPromises, Promises)는 수집 데이터가 없다.
  - **추적 도메인·추적 true는 하나도 없다** → 1.3 공통 답 "추적 아니요"와 1.6 "Data Used to Track You: 없음" 그대로, ATT 창 필요 없음 그대로.
  - **manifest가 없는 모듈**: react-native-webview, 사진 모듈(expo-image-picker·expo-image-manipulator, F3-65·F3-68)(F.16 표 아래 줄), 카카오 RN 감싸기(core·share)와 KakaoSDKShare·Template·Talk·Auth·User(F.16 표에 줄이 없음, 1.3 (다)와 같음). 로컬 모듈 `WebDataStore`는 F.16에 따로 적히지 않았다(앱 자신의 manifest에 드는지는 **미확인**, 그 모듈은 기기 안 쿠키 이름만 보고 서버로 보내지 않는다 — 1.5 "앱 웹뷰 대조" ①). 이 모듈들이 앱 밖으로 보내는 것은 이미 1.3에 있는 종류다(웹뷰의 쿠팡 몫은 1.4 Financial Info·Browsing History 줄, 사진은 1.3 Photos or Videos, 카카오로 가는 카드 값은 1.3 (다)).
  - **결론: 1.3 표에 없는 새 종류·새 용도는 없다. 1장 표·1.6 미리보기·1.7 순서를 바꾸지 않는다.** App Store Connect에서 카카오 SDK 때문에 바꿀 답은 없다(PO3-12 4번 결론과 같음).
  - 관찰 (App Privacy 답과는 별개): fe는 ipa에서 SDWebImage 이름의 manifest를 찾지 못했다(원인 미확인, F.16). SDWebImage는 Apple "자주 쓰는 SDK" 목록에 있어 manifest가 없으면 업로드 때 막힐 수 있는 이름이다(po 앎 — Apple 문서는 이번에 다시 열지 않음, **미확인**). 빌드 9는 TestFlight에서 설치돼 실기기 확인까지 했으므로(qa-report-v3 "F3-66 4번 실기기 판정") 업로드 처리에서 막히지는 않았다. 업로드 뒤 Apple이 경고 메일(ITMS-9105x 꼴)을 보냈는지는 **미확인** → fe 확인 거리(보고).
- 빠진 줄이 없다. 처리방침 1장에 없는데 표에만 있는 것은 `[Q1]` A의 Google SDK 몫(Phone Number, Device ID, Other Usage Data, Analytics 용도)뿐이다. 이 몫은 처리방침 **4장 끝 둘째 줄**("앱에는 Google로 로그인하기 위한 Google의 로그인 모듈이 들어 있습니다…")에 적었다(`[Q2]` a, 2026-12-02 고침). 그래서 표와 처리방침이 같은 사실을 말한다. **(PO3-08, 504행 ⑤)** 카카오 SDK 몫(1.3 (다), 이미 신고한 Other Data Types 안)도 처리방침 4장 끝 카카오 줄과 3장 둘째 줄에 적었다.

### 1.6 App Store Connect 화면에서의 확인

- 다 넣으면 App Store Connect가 제품 페이지 미리보기를 보인다. 그 미리보기가 아래와 같은지 F3-11에서 본다.
  - **Data Used to Track You**: 없음
  - **Data Linked to You**: Contact Info, **Health & Fitness**, Identifiers, User Content, Usage Data, Location, Diagnostics, Other Data
  - **Data Not Linked to You**: 없음
- 광고 식별자를 쓰지 않으므로 앱 추적 투명성(ATT) 권한 창은 필요 없다.
- 1.1 User Privacy Choices URL은 묶음 나에서도 비운다(①·② 거두기와 대화 기록 지우기도 앱 안 설정에서 된다).

### 1.7 언제, 누가 App Store Connect에 넣나 (묶음 나, 심바 손작업)

- **때 — 결정 (심바, decisions 360행): F3-11(App Store 제출) 때 한 번에 바꾼다.** 묶음 나 push 때 App Store Connect 손작업은 없다. 이 문서 1장은 처리방침 본문과 같은 때(묶음 나 첫 배포 push) 고쳤다 — 문서와 App Store Connect 입력의 때가 다르다.
  - 근거: 이 앱의 제품 페이지는 아직 열리지 않았다(F3-11과 Unlisted는 v3 끝으로 미룸 — 리더십 인계 기록 기준, po가 App Store Connect를 직접 보지는 못함). Apple은 "페이지가 열리지 않았으면 페이지가 열릴 때 게시"한다. 제출 전에 다른 묶음이 끝나도 한 번만 넣으면 된다.
  - 만약 그 전에 App Store에 올라간 버전이 생기면: 묶음 나 기능이 든 새 버전을 심사에 낼 때 넣고 Publish한다("이미 App Store에 있으면 그 버전이 모으는 것만"). 옛 버전은 몸 정보·대화 기록을 만들 수 없다(몸 정보 입구 없음, B3-47 뒤 옛 앱은 AI 동의 업데이트 경고, api-v3 8.2).
- **순서 (심바, F3-11 때)**: App Store Connect > 앱 > **App Privacy** → Data Types 옆 **Edit** → **Health**, **Fitness**, (묶음 바) **Photos or Videos** 체크(1.3) → Save → 새 종류마다 용도 **App Functionality**, Linked **예**, Tracking **아니요** → (묶음 바, 말로 시키기 기록) **Other User Content**, **Product Interaction**, **Other Diagnostic Data**의 용도에 **Analytics**를 더 체크한다(기존 용도는 그대로, Linked 예, Tracking 아니요, 1.5 "말로 시키기 기록 대조") → 그 밖의 기존 종류(Other Data Types 등)는 답을 바꿀 것이 없다(무엇을 넣었는지 문장 칸은 Apple 화면에 없다) → 미리보기가 1.6과 같은지 보고 **Publish**.
  - Analytics를 더하는 때: 기록 동의를 받는 1월 빌드를 심사에 내는 F3-11 때다. App Privacy는 아직 Publish 전이라(1.7 첫 줄) 그때 한 번에 넣는다. 만약 1월 빌드보다 먼저 App Store에 올라간 버전이 생기면 "그 버전이 모으는 것만" 규칙대로 1월 빌드를 낼 때 더한다.
- 앱 ID의 HealthKit 기능 켜기는 App Store Connect 일이 아니라 빌드 일이다(tickets-v3 SB3-02 6번: 운영 프로파일 대화 모드 빌드).
- Apple 문서 (2026-12-07 po가 열어 봄, 모두 개정일 표시 없음):
  - App privacy details on the App Store(https://developer.apple.com/app-store/app-privacy-details/): **Health** = "Health and medical data, including but not limited to data from the Clinical Health Records API, HealthKit API, Movement Disorder API, or health-related human subject research or any other user provided health or medical data". **Fitness** = "Fitness and exercise data, including but not limited to the Motion and Fitness API". **Sensitive Info** = "Such as racial or ethnic data, sexual orientation, pregnancy or childbirth information, disability, religious or philosophical beliefs, trade union membership, political opinion, genetic information, or biometric data".
  - App Store Connect Help, Manage app privacy(https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy): "If your app is currently available on the App Store, make sure your responses reflect the data collected only from that app version." / "If your product page isn't live yet, your responses will be published once your product page goes live." / 고친 뒤 **Publish**를 눌러야 제품 페이지에 나간다.
  - App privacy details(https://developer.apple.com/support/app-privacy-on-the-app-store): "You may update your answers at any time, and you do not need to submit an app update in order to change your answers."
  - App Review Guidelines 2.5.1: "Apps should use APIs and frameworks for their intended purposes and indicate that integration in their app description. For example, … HealthKit should be used for health and fitness purposes and integrate with the Health app." 5.1.3(i) 끝: "You must disclose the specific health data that you are collecting from the device."

---

## 2. 심사 정보 (App Review Information)

App Store Connect > 앱 > 해당 버전 > **App Review Information**에 넣는다.

### 2.1 로그인 정보 (Sign-In Information)

| 칸 | 값 |
|---|---|
| Sign-in required | 체크한다 |
| User name, Password | **심바가 App Store Connect에 직접 넣음** (SB3-01 6번). 이 문서·저장소·심사 메모(Notes)에는 쓰지 않는다 |

- Apple 안내: 데모 계정은 로그인 정보 칸에 넣고, 심사 동안 만료되면 안 된다. 우리 로그인 유지는 마지막 사용부터 90일이고 비밀번호는 만료가 없다. 심사 중에 심사용 계정의 비밀번호를 재설정하거나 계정을 지우지 않는다.

### 2.2 연락처 (Contact Information)

- 이름·전화번호·이메일은 **심바가 App Store Connect에 직접 넣음**. 개인 정보라 이 문서에 쓰지 않는다.

### 2.3 심사 메모 (Notes) — 붙여 넣을 영어판

- 영어로 낸다. 심사자가 읽는 언어이고, 메모 칸은 **4000바이트**까지라 한국어(글자당 3바이트)로는 담기 어렵다. 앱이 한국어뿐이라 단추 이름은 한국어 원문과 영어 뜻을 함께 적었다.
- 아래 글은 약 3,450바이트로 어림했다(영문 약 3,000자 + 한국어 단추 이름·App Store 이름 약 150자). 넣을 때 App Store Connect가 넘친다고 하면 "MAIN FLOW" 3번 줄부터 줄인다.
- 꺾쇠 안의 메모는 붙여 넣기 전에 지운다.

```
Jipbap (집밥) is an invite-only weekly meal planner for people in Korea. The app is in Korean only. On the App Store it is listed as "집밥 - 한 주 식단과 장보기"; on the Home Screen and inside the app it is called "집밥".

UNLISTED DISTRIBUTION
This app is intended for Unlisted App distribution. Anyone can apply in the app, but only people approved by the operator can use it. We will submit the Unlisted app distribution request right after submitting this version.

DEMO ACCOUNT
Please use the demo account in the Sign-In Information fields. It is already approved and has the AI feature turned on.
- On the first screen, tap "이메일로 로그인" (Sign in with email).
- If a screen titled "승인됐습니다" (Approved) appears, you can tap "건너뛰기" (Skip).
- A new account you create yourself (email, Sign in with Apple, or Google) will only see the "승인을 기다리고 있습니다" (Waiting for approval) screen. This is expected: the operator approves each applicant.

MAIN FLOW
1. 식단 (Plan) tab: if the week is empty, tap "새로 짜기" (Generate) to create a weekly plan from 19 default recipes, then tap "확정" (Confirm) at the top right.
2. 장보기 (Shopping) tab: the shopping list of the confirmed week. The Coupang button only opens the Coupang app, or the Coupang website in Safari, with a search link or a saved product link. The app does not add items to a cart, place orders, or take payments. There are no in-app purchases.
3. 레시피 (Recipes) and 설정 (Settings) tabs: edit recipes and preferences.

AI FEATURE (THIRD-PARTY AI)
The "말로 시키기" bar above the tab bar is an AI assistant that uses Anthropic's API (USA). The first time you use an AI feature, a consent sheet titled "AI 사용 동의" (AI consent) shows what is sent, to whom, and when. Nothing is sent to the AI before the user taps "동의하고 쓰기" (Agree). With "동의하지 않음" (Don't agree), every other feature still works. Consent can be withdrawn in 설정 > AI > "동의 거두기" (Withdraw). The operator turns AI on per user; it is off by default.

ACCOUNT DELETION
설정 (Settings) > 내 계정 (My account) > 계정 삭제 (Delete account). The user confirms with their password, or signs in again with Apple or Google, and the account and all its data are deleted immediately. For accounts that use Sign in with Apple, the Apple tokens are also revoked. An applicant who is still waiting for approval can delete their account with "신청 취소" (Cancel application) on the waiting screen.
Please note: a deleted demo account cannot be restored. To try deletion, please create a new account and use "신청 취소", or delete the demo account as your last step.

PRIVACY
The privacy policy is linked on the first screen, in the application form, and in 설정 > 내 계정. The app shows no ads and does not track users.
```

〈붙여 넣기 전에 확인〉
- "the Apple tokens are also revoked" 문장은 **그대로 둔다 (조건 충족, 2026-12-02).** 조건은 "B3-20·F3-13이 운영에서 실제로 됨"이었다. 심바가 실기기에서 Apple로 만든 계정의 신청 취소 뒤 아이폰 "Apple로 로그인" 목록에서 앱이 사라지는 것을 확인했다(tickets-v3 B3-20 3번·F3-13 4번 상태). 계정 삭제·거절 경로는 같은 취소 함수를 쓰는 것을 코드로만 봤다(같은 곳).
- "It is already approved and has the AI feature turned on"은 SB3-01 6번을 마친 뒤에 맞는 문장이다. **맞음 (2026-12-02, 299·300행: 팀이 가입, 심바가 승인·AI 켬).**
- 첫 단락 끝의 이름 문장("On the App Store it is listed as …")은 **지우지 않는다 (301행).** 첫 줄 "Jipbap (집밥)"은 앱 안 이름이고, App Store 이름 "집밥 - 한 주 식단과 장보기"와 글자가 다르다. 심사자는 제품 페이지 이름, 홈 화면 아이콘 아래 이름, 앱 안 제목을 나란히 보므로, 둘이 같은 앱이라는 것을 한 문장으로 먼저 알린다. 앱 안 이름이 App Store 이름의 앞부분이라 헷갈릴 여지는 작지만, 한국어를 못 읽는 심사자에게는 따옴표 안 글자가 같은지 대조할 단서가 이 문장뿐이다. App Store 이름이 또 바뀌면 이 문장과 2.4 첫 단락을 같이 고친다.
- **사실과 다른 문장을 쓰지 않는다 (2026-12-09, decisions 376행 팀 원칙)**: 심사 메모·App Store 설명은 적지 않는 것까지만 하고, 제출하는 빌드에 대해 사실이 아닌 문장은 쓰지 않는다. F3-11은 보류다(375행). 다시 시작할 때 제출 빌드에 묶음 라의 Safari 확장(자동 담기 코드 포함, 374행)이 들어 있으면 MAIN FLOW 2의 "The app does not add items to a cart"와 2.4의 "장바구니 담기 … 하지 않습니다"를 쓰지 않는다("place orders, or take payments", "no in-app purchases"는 사실이라 둔다). 그 빌드용 글은 PO3-04가 이 절에 고쳐 쓴다(`docs/tickets-v3.md` 묶음 라). Safari 확장이 없는 빌드면 지금 글 그대로 사실이다.
- 단추 이름은 `7db2eb2`의 앱 문구(`mobile/src/auth/auth-messages.ts`, `mobile/src/ai/ai-messages.ts`, `mobile/src/auth/login-screen.tsx`, `mobile/src/auth/onboarding-screen.tsx`, `mobile/src/auth/pending-screen.tsx`, `mobile/src/plan/empty-week.tsx`, `mobile/src/navigation/app-tabs.tsx`, `mobile/src/settings/account-screen.tsx`, `mobile/src/settings/account-row.tsx`)를 옮겼다. 제출 빌드에서 문구가 바뀌면 이 글도 고친다.

#### Safari 확장이 든 빌드 (묶음 라, PO3-04, po 2026-12-09)

- **쓰지 않음 (2026-12-10, 394행 ①, PO3-06)**: Safari 확장은 빌드에 들지 않는다. 앱 웹뷰가 든 빌드는 아래 "앱 웹뷰가 든 빌드" 블록을 쓴다. 이 블록은 기록으로만 둔다.
- **언제 쓰나 (옛 글)**: F3-11을 다시 시작할 때 제출 빌드에 묶음 라의 Safari 확장이 들어 있으면 **위 글 대신 이 글 전체**를 붙여 넣는다(tickets-v3 F3-11 8번). Safari 확장이 없는 빌드면 위 글에 8.5를 더해 쓴다.
- **위 글과 다른 것**: ① MAIN FLOW 2에서 "add items to a cart"를 뺐다(376행) — "The app does not place orders or take payments. There are no in-app purchases."만 남는다. ② 새 단락 SAFARI EXTENSION(목록 보기·손잡이로 목록 열기·상품 열기·상품 저장·켜는 법, 지침 4.4, 8장 ㉒). 손잡이 문장은 목록이 처음 접혀 있어(design-v3 53.1) 심사자가 찾도록 더했다(리더십 2026-12-09, po Q1 A). ③ 묶음 나 몫 8.5(AI 대화 기록 한 문장, HEALTH DATA 단락)를 미리 넣었다 — 이 빌드에는 묶음 나 기능도 들어 있다. ④ 4,000바이트 안에 넣으려고 줄였다: MAIN FLOW 1의 "to create a weekly plan from 19 default recipes", DEMO ACCOUNT 셋째 줄의 "(email, Sign in with Apple, or Google)"와 "This is expected: …", AI FEATURE 끝 "The operator turns AI on per user; it is off by default.", PRIVACY 단락(8.5가 정한 짧은 글). 뺀 문장은 모두 사실이었고, 뺀 뒤 남은 문장의 뜻이 바뀌지 않는다.
- **자동 담기는 적지 않는다**(374행, 재확인에서 유지). 심사용 계정은 자동 담기가 꺼져 있어(2.5) 심사자의 Safari 확장에는 목록 보기·상품 열기·상품 저장만 보인다(F3-39 4번). "자동 담기가 없다"는 뜻의 문장도 쓰지 않는다(376행).
- **바이트 어림: 약 3,960** (po가 단락마다 손으로 셈: 영문 1바이트, 한국어 글자 3바이트, 줄바꿈 포함. 2026-12-09 손잡이 문장 약 63바이트를 더함 — 리더십 Q1 A). 여유가 40바이트 남짓이라 F3-11이 실제로 센다. 넘치면 이 순서로 줄인다: DEMO ACCOUNT 둘째 줄("If a screen titled …", 약 100) → ACCOUNT DELETION의 "For accounts that use Sign in with Apple, the Apple tokens are also revoked."(약 80). 그래도 넘치면 리더십에 올린다.
- **붙여 넣기 전에 확인** — 2.4 끝 "Safari 확장이 든 빌드 — 문장 대조 표"에서 **"그 빌드에서 확인"**인 줄을 제출 빌드로 모두 본다(QA3-04 6번). 하나라도 다르면 그 문장을 고치거나 빼고, 맞는 문장을 모르면 넣지 않고 멈춰 리더십에 올린다(F3-11 8번). 확장 이름·켜는 길·목록이 뜨는 자리·단추 이름은 D3-23 명세 초안(design-v3 53장, 1d90952, 2026-12-09)과 대조했다 — 명세와 어긋나는 문장은 없다. 다만 F3-39 구현과 실기기 확인 전이라 해당 줄은 "그 빌드에서 확인"으로 남긴다(376행).

```
Jipbap (집밥) is an invite-only weekly meal planner for people in Korea. The app is in Korean only. On the App Store it is listed as "집밥 - 한 주 식단과 장보기"; on the Home Screen and inside the app it is called "집밥".

UNLISTED DISTRIBUTION
This app is intended for Unlisted App distribution. Anyone can apply in the app, but only people approved by the operator can use it. We will submit the Unlisted app distribution request right after submitting this version.

DEMO ACCOUNT
Please use the demo account in the Sign-In Information fields. It is already approved and has the AI feature turned on.
- On the first screen, tap "이메일로 로그인" (Sign in with email).
- If a screen titled "승인됐습니다" (Approved) appears, you can tap "건너뛰기" (Skip).
- A new account you create yourself will only see the "승인을 기다리고 있습니다" (Waiting for approval) screen.

MAIN FLOW
1. 식단 (Plan) tab: if the week is empty, tap "새로 짜기" (Generate), then tap "확정" (Confirm) at the top right.
2. 장보기 (Shopping) tab: the shopping list of the confirmed week. The Coupang button only opens the Coupang app, or the Coupang website in Safari, with a search link or a saved product link. The app does not place orders or take payments. There are no in-app purchases.
3. 레시피 (Recipes) and 설정 (Settings) tabs: edit recipes and preferences.

SAFARI EXTENSION
The app includes a Safari web extension, "집밥 장보기", for the Coupang website. To try it, sign in to the app with the demo account and confirm a week (MAIN FLOW 1). Turn it on in Settings > Apps > Safari > Extensions, open www.coupang.com in Safari, and allow it for the site from Safari's page menu. It shows the shopping list of the confirmed week. Tap the "장보기" handle at the right edge to open the list. Tapping an item opens its saved product page, or a Coupang search. On a product page, "지금 보는 상품으로 저장" (Save this product) for an item saves the page address and the amount in one pack. It uses the app's sign-in; no code to enter.

AI FEATURE (THIRD-PARTY AI)
The "말로 시키기" bar above the tab bar is an AI assistant that uses Anthropic's API (USA). The first time you use an AI feature, a consent sheet titled "AI 사용 동의" (AI consent) shows what is sent, to whom, and when. Nothing is sent to the AI before the user taps "동의하고 쓰기" (Agree). With "동의하지 않음" (Don't agree), every other feature still works. Consent can be withdrawn in 설정 > AI > "동의 거두기" (Withdraw). If the AI asks a follow-up question, that conversation is kept for 90 days in 설정 > AI > 대화 기록 (Conversation history), where the user can delete it.

HEALTH DATA (READ-ONLY)
Optional: 설정 (Settings) > 몸 정보 (Body info) suggests a daily calorie and protein target from height, weight and goals. A separate consent sheet appears before anything is saved. "건강 앱에서 가져오기" (Import from Health) on that screen reads weight, body fat and height from Apple Health. The app never writes to Health and never sends Health data to the AI. Sending saved body info to the AI needs a second, separate consent. The demo account has given neither consent.

ACCOUNT DELETION
설정 (Settings) > 내 계정 (My account) > 계정 삭제 (Delete account). The user confirms with their password, or signs in again with Apple or Google, and the account and all its data are deleted immediately. For accounts that use Sign in with Apple, the Apple tokens are also revoked. An applicant who is still waiting for approval can delete their account with "신청 취소" (Cancel application) on the waiting screen.
Please note: a deleted demo account cannot be restored. To try deletion, please create a new account and use "신청 취소", or delete the demo account as your last step.

PRIVACY
The privacy policy is linked on the first screen and in 설정 > 내 계정. No ads, no tracking.
```

#### 앱 웹뷰가 든 빌드 (15/15 이후, 묶음 라, PO3-06, po 2026-12-10)

- **언제 쓰나**: 제출 빌드에 앱 웹뷰(react-native-webview, 자동 담기·상품 저장)가 들어 있으면 — 15/15 빌드부터 — **위 두 블록 대신 이 글 전체**를 붙여 넣는다. F3-11(App Store 심사)이든 TestFlight 외부 테스트의 베타 심사든 같다(2.7). **(PO3-08) 아래 글은 빌드 9 기준이다** — 빌드 9보다 앞선 빌드(카카오·사진·기록 스위치가 없는 빌드 8 등)에 붙이면 MAIN FLOW 4와 AI FEATURE 둘째·다섯째 문장이 사실이 아니다. 빌드 9가 아닌 빌드를 내면 이 글을 그 빌드로 다시 대조한다.
- **위 글들과 다른 것**: ① SAFARI EXTENSION 단락과 Safari 문장이 없다(394행 ①). ② **웹뷰(모두 담기·상품 저장·앱 안 쿠팡 로그인)는 적지 않는다** — 자동 담기가 켜진 사람에게만 보이고 심사용 계정(꺼짐)에는 하나도 보이지 않는다(395행 ②, F3-54 7번). 374행의 자동 담기와 같은 처리이고, 395행 ③ "쿠팡 계정을 주지 않고 메모로 설명"은 **설명할 화면이 심사자에게 없으므로 적을 것이 없는 상태**로 정리한다(적지 않는 것까지만, 376행). ③ MAIN FLOW 2에서 "only opens the Coupang app"과 "The app does not place orders or take payments"를 쓰지 않는다 — 앞의 것은 앱이 쿠팡 화면을 품지 않는다는 뜻이고, 뒤의 것은 켜진 사람이 저장 웹뷰에서 쿠팡 주문·결제를 할 수 있어(397행 ③) "앱 안에서 주문·결제가 없다"로 읽힐 수 있다. 대신 "Jipbap does not place orders or process payments for the user"(44.5.4 "집밥은 주문이나 결제를 대신하지 않습니다"와 같은 뜻)를 쓴다. ④ Safari 블록에서 바이트 때문에 뺀 문장 넷(19 default recipes, 새 계정 수단 셋, This is expected, AI 기본 꺼짐)을 PO3-02 글대로 되살렸다 — 모두 PO3-02 대조에서 사실이었다. PRIVACY 단락은 8.5의 짧은 글 그대로.
- **쓰지 않는 문장 (그 빌드에서 사실이 아님, 376행)**: "only opens the Coupang app", "The app does not add items to a cart", "products are saved only in the extension", "The app does not let users pay in the app", "No purchases or payments happen in the app", 그 밖에 앱이 쿠팡 화면을 품지 않는다·저장하지 않는다·앱에서 결제할 수 없다는 뜻의 모든 문장. 자동 담기·웹뷰가 **없다**는 뜻의 문장도 쓰지 않는다.
- (기록) PO3-06 때 바이트 어림은 약 3,500이었다. 아래 "빌드 9 고침" 뒤의 값으로 바뀌었다.
- **메모에 웹뷰를 적어야 사실이 맞는 문장은 없다** — 아래 대조 표에서 그런 문장을 찾지 못했다(3번 끝 "멈추고 올림"에 해당 없음). 빌드 9 고침 뒤에도 같다.
- **빌드 9 고침 (2026-12-24, po, PO3-08 1번)** — 제출 빌드 운영 빌드 9(`0ac58bb9`, 커밋 7183067)용으로 아래 글을 고쳤다. 문장마다의 근거는 2.4 "앱 웹뷰가 든 빌드 — 문장 대조 표".
  - **더한 것 (지침 2.3.1(a) "All new features … must be described", 2.8과 같은 판단)**: ⓐ MAIN FLOW 4 카카오톡 공유(2.8 끝 초안을 빌드 9 코드에 맞춰 고침 — "only the meal name and a menu picture link"는 카드에 집밥 웹 주소·버튼 글자도 들어 사실과 달라 "only"를 뺐고, "in an in-app browser"는 빌드 9 기록에서 앱 안인지 확인되지 않아 뺐고, "No Kakao login is used"는 카카오 웹 공유 화면이 카카오 계정 로그인을 띄우므로 "Jipbap has no Kakao Login"으로 좁힘). ⓑ AI FEATURE에 사진으로 채우기 한 문장(묶음 바 B-6). ⓒ AI FEATURE에 말로 시키기 기록 스위치 한 문장(451행 묶음, 동의 시트 안 선택 항목).
  - **고친 것 (빌드 9에서 사실과 달라진 문장)**: ⓓ "Nothing is sent to the AI before the user taps "동의하고 쓰기"" → "… before the user agrees on that sheet." 설정 > AI에서 연 같은 시트의 단추는 **동의하고 켜기**라(`mobile/src/ai/ai-consent-sheet.tsx` 181~189행, `ai-messages.ts` 45·88행) 그 길에서는 "동의하고 쓰기"를 누르지 않고도 동의가 된다. ⓔ HEALTH DATA의 "설정 > 몸 정보" → **"몸 정보로 추천받기"**. 몸 정보 저장 동의(①) 전인 계정의 설정 칸 이름은 "몸 정보"가 아니라 "몸 정보로 추천받기"다(`mobile/src/body-profile/body-entrance-row.tsx` 22·31행, `body-consent-messages.ts` 79행). 심사용 계정은 ① 전이어야 한다(2.5. 운영에서 그런지는 2.5 끝 "제출 전 확인" 전이라 **미확인**). "건강 앱에서 가져오기 … on that screen"도 그 칸이 여는 것이 ① 시트라 맞지 않아, 동의 뒤 열리는 **몸 정보** 화면에 있다고 고쳤다(`body-consent-sheet.tsx` 35행, `body-profile-sections.tsx` 184행).
  - **뺀 것 (모두 사실, 바이트 때문)**: DEMO 둘째 줄("If a screen titled "승인됐습니다" … "건너뛰기""), 셋째 줄의 "(email, Sign in with Apple, or Google)"와 "This is expected: the operator approves each applicant.", MAIN FLOW 1의 "to create a weekly plan from 19 default recipes", AI FEATURE 끝 "The operator turns AI on per user; it is off by default.", ACCOUNT DELETION의 "For accounts that use Sign in with Apple, the Apple tokens are also revoked.". 뺀 뒤 남은 문장의 뜻이 바뀌지 않는다. 나머지 문장은 PO3-06 글 그대로다.
- **바이트 (실제, be 2026-12-24): LF 3,832 · CRLF 3,860** — be가 블록 글을 `wc -c`와 python으로 셌다. 4,000 안이다. (po 손셈은 3,869·3,896이었다.) 고쳐서 넘치면 이 순서로 줄인다: ① MAIN FLOW 2 둘째 문장을 "Each item's Coupang button opens a Coupang search or a saved product."로(약 −57) ② AI FEATURE의 기록 스위치 문장 빼기(약 −139). 그래도 넘치면 리더십에 올린다.

```
Jipbap (집밥) is an invite-only weekly meal planner for people in Korea. The app is in Korean only. On the App Store it is listed as "집밥 - 한 주 식단과 장보기"; on the Home Screen and inside the app it is called "집밥".

UNLISTED DISTRIBUTION
This app is intended for Unlisted App distribution. Anyone can apply in the app, but only people approved by the operator can use it. We will submit the Unlisted app distribution request right after submitting this version.

DEMO ACCOUNT
Please use the demo account in the Sign-In Information fields. It is already approved and has the AI feature turned on.
- On the first screen, tap "이메일로 로그인" (Sign in with email).
- A new account you create yourself will only see the "승인을 기다리고 있습니다" (Waiting for approval) screen.

MAIN FLOW
1. 식단 (Plan) tab: if the week is empty, tap "새로 짜기" (Generate), then tap "확정" (Confirm) at the top right.
2. 장보기 (Shopping) tab: the shopping list of the confirmed week. Each item's Coupang button opens a Coupang search, or a saved product, in the Coupang app or on the Coupang website. Jipbap does not place orders or process payments for the user. There are no in-app purchases.
3. 레시피 (Recipes) and 설정 (Settings) tabs: edit recipes and preferences.
4. 식단 (Plan) tab, "…" menu at the top left: "오늘 점심 카카오톡 공유" or "오늘 저녁 카카오톡 공유" (share today's lunch or dinner via KakaoTalk; current week only). The card shows the meal, its menu name, a picture and a link to the Jipbap website. Without KakaoTalk, Kakao's web share page opens. Jipbap has no Kakao Login.

AI FEATURE (THIRD-PARTY AI)
The "말로 시키기" bar above the tab bar is an AI assistant that uses Anthropic's API (USA). "사진으로 채우기" (Fill from photo) on a recipe's ingredient row sends one nutrition-label photo to the same AI to fill nutrition fields; Jipbap does not store it. The first time you use an AI feature, a consent sheet titled "AI 사용 동의" (AI consent) shows what is sent, to whom, and when. Nothing is sent to the AI before the user agrees on that sheet. The sheet also has an optional switch, off by default, that lets the operator read that user's 말로 시키기 logs for 90 days. With "동의하지 않음" (Don't agree), every other feature still works. Consent can be withdrawn in 설정 > AI > "동의 거두기" (Withdraw). If the AI asks a follow-up question, that conversation is kept for 90 days in 설정 > AI > 대화 기록 (Conversation history), where the user can delete it.

HEALTH DATA (READ-ONLY)
Optional: 설정 (Settings) > "몸 정보로 추천받기" (Get a target from body info) suggests a daily calorie and protein target from height, weight and goals. A separate consent sheet appears before anything is saved. After that, the 몸 정보 (Body info) screen has "건강 앱에서 가져오기" (Import from Health), which reads weight, body fat and height from Apple Health. The app never writes to Health and never sends Health data to the AI. Sending saved body info to the AI needs a second, separate consent. The demo account has given neither consent.

ACCOUNT DELETION
설정 (Settings) > 내 계정 (My account) > 계정 삭제 (Delete account). The user confirms with their password, or signs in again with Apple or Google, and the account and all its data are deleted immediately. An applicant who is still waiting for approval can delete their account with "신청 취소" (Cancel application) on the waiting screen.
Please note: a deleted demo account cannot be restored. To try deletion, please create a new account and use "신청 취소", or delete the demo account as your last step.

PRIVACY
The privacy policy is linked on the first screen and in 설정 > 내 계정. No ads, no tracking.
```

### 2.4 심사 메모 한국어 대조본 (붙여 넣지 않음, 심바가 뜻을 확인하는 용)

> 집밥은 한국 사람을 위한 초대제 주간 식단 앱입니다. 앱은 한국어로만 되어 있습니다. App Store에는 "집밥 - 한 주 식단과 장보기"로, 홈 화면과 앱 안에서는 "집밥"으로 보입니다.
>
> **Unlisted 배포**: 이 앱은 Unlisted 배포를 위한 앱입니다. 누구나 앱에서 신청할 수 있지만, 운영자가 승인한 사람만 씁니다. 이 버전을 제출한 직후 Unlisted 배포 요청을 내겠습니다.
>
> **데모 계정**: 로그인 정보 칸의 데모 계정을 써 주세요. 이미 승인됐고 AI 기능이 켜져 있습니다. 첫 화면에서 "이메일로 로그인"을 누릅니다. "승인됐습니다" 화면이 나오면 "건너뛰기"를 눌러도 됩니다. 직접 새로 만든 계정(이메일, Apple, Google)은 "승인을 기다리고 있습니다" 화면만 봅니다. 운영자가 신청자를 하나씩 승인하는 앱이라 의도한 동작입니다.
>
> **주요 흐름**: ① 식단 탭에서 주가 비어 있으면 "새로 짜기"로 기본 레시피 19개에서 일주일 식단을 만들고, 오른쪽 위 "확정"을 누릅니다. ② 장보기 탭은 확정한 주의 장보기 목록입니다. 쿠팡 단추는 검색 주소나 저장한 상품 주소로 쿠팡 앱(없으면 Safari의 쿠팡 사이트)을 열 뿐입니다. 장바구니 담기, 주문, 결제를 하지 않습니다. 인앱 구매가 없습니다. ③ 레시피·설정 탭에서 레시피와 설정을 고칩니다.
>
> **AI 기능(제3자 AI)**: 탭 바 위의 "말로 시키기" 막대는 Anthropic(미국)의 API를 쓰는 AI 도우미입니다. AI 기능을 처음 쓸 때 "AI 사용 동의" 시트가 무엇이, 어디로, 언제 가는지 보여 줍니다. "동의하고 쓰기"를 누르기 전에는 AI로 아무것도 보내지 않습니다. "동의하지 않음"을 골라도 다른 기능은 모두 됩니다. 동의는 설정 > AI > "동의 거두기"에서 거둡니다. AI는 운영자가 사용자마다 켜며, 기본은 꺼져 있습니다.
>
> **계정 삭제**: 설정 > 내 계정 > 계정 삭제. 비밀번호를 넣거나 Apple·Google로 다시 로그인해 확인하면 계정과 모든 데이터가 바로 지워집니다. Apple로 로그인한 계정은 Apple 토큰도 취소합니다. 승인을 기다리는 신청자는 대기 화면의 "신청 취소"로 계정을 지웁니다. 지운 데모 계정은 되살릴 수 없습니다. 삭제를 시험하려면 새 계정을 만들어 "신청 취소"를 쓰거나, 데모 계정 삭제를 맨 마지막에 해 주세요.
>
> **개인정보**: 처리방침은 첫 화면, 신청서, 설정 > 내 계정에 링크가 있습니다. 광고가 없고 사용자를 추적하지 않습니다.

PO3-02 2번 대조: 초대제라 새 가입은 승인 대기 화면만 봄(DEMO ACCOUNT 3번째 줄), 심사용 계정은 승인·AI 켜짐(DEMO ACCOUNT 첫 줄), AI 동의 화면이 처음 한 번(AI FEATURE), 계정 삭제 위치(ACCOUNT DELETION), 쿠팡은 앱·사이트를 여는 것뿐(MAIN FLOW 2), Unlisted 신청(UNLISTED DISTRIBUTION). 쿠팡 자동 담기는 메모에 적지 않았다. **빌드에 따라 이유가 다르다 (2026-12-09 고침, PO3-04)**: Safari 확장이 없는 빌드에서는 자동 담기가 PC Chrome 확장(심바만)에만 있어 iOS 앱에 없다(이 블록은 15/15 전 빌드용 기록이다. PC 확장은 라-4로 지운다 — 404행. 15/15부터는 "앱 웹뷰가 든 빌드" 블록을 쓴다). Safari 확장이 든 빌드(묶음 라)에서는 자동 담기 코드가 그 확장 안에 있지만, 운영자가 서버에서 켠 사람만 쓰고 심사용 계정은 꺼져 있어(374행, 2.5) 심사자가 닿는 길이 없다 — 적지 않는 것은 374행 결정이고(심바가 지침 2.5.19·2.3.1(a) 위험을 알고 유지), "자동 담기가 없다"는 문장은 쓰지 않는다(376행).

#### Safari 확장이 든 빌드 (묶음 라, PO3-04) — 한국어 대조본

> 집밥은 한국 사람을 위한 초대제 주간 식단 앱입니다. 앱은 한국어로만 되어 있습니다. App Store에는 "집밥 - 한 주 식단과 장보기"로, 홈 화면과 앱 안에서는 "집밥"으로 보입니다.
>
> **Unlisted 배포**: 이 앱은 Unlisted 배포를 위한 앱입니다. 누구나 앱에서 신청할 수 있지만, 운영자가 승인한 사람만 씁니다. 이 버전을 제출한 직후 Unlisted 배포 요청을 내겠습니다.
>
> **데모 계정**: 로그인 정보 칸의 데모 계정을 써 주세요. 이미 승인됐고 AI 기능이 켜져 있습니다. 첫 화면에서 "이메일로 로그인"을 누릅니다. "승인됐습니다" 화면이 나오면 "건너뛰기"를 눌러도 됩니다. 직접 새로 만든 계정은 "승인을 기다리고 있습니다" 화면만 봅니다.
>
> **주요 흐름**: ① 식단 탭에서 주가 비어 있으면 "새로 짜기"를 누르고, 오른쪽 위 "확정"을 누릅니다. ② 장보기 탭은 확정한 주의 장보기 목록입니다. 쿠팡 단추는 검색 주소나 저장한 상품 주소로 쿠팡 앱(없으면 Safari의 쿠팡 사이트)을 열 뿐입니다. 앱은 주문이나 결제를 하지 않습니다. 인앱 구매가 없습니다. ③ 레시피·설정 탭에서 레시피와 설정을 고칩니다.
>
> **Safari 확장**: 앱에는 쿠팡 웹사이트용 Safari 웹 확장 "집밥 장보기"가 들어 있습니다. 써 보려면 데모 계정으로 앱에 로그인하고 주를 확정합니다(주요 흐름 ①). 설정 > 앱 > Safari > 확장 프로그램에서 켜고, Safari에서 www.coupang.com을 연 뒤 Safari 페이지 메뉴에서 그 사이트에 허용합니다. 확장은 확정한 주의 장보기 목록을 보입니다. 오른쪽 가장자리의 "장보기" 손잡이를 누르면 목록이 열립니다. 품목을 누르면 저장한 상품 화면이나 쿠팡 검색이 열립니다. 상품 화면에서 품목의 "지금 보는 상품으로 저장"을 누르면 그 화면 주소와 상품 1개에 든 양을 저장합니다. 확장은 앱의 로그인을 씁니다. 넣을 코드가 없습니다.
>
> **AI 기능(제3자 AI)**: 탭 바 위의 "말로 시키기" 막대는 Anthropic(미국)의 API를 쓰는 AI 도우미입니다. AI 기능을 처음 쓸 때 "AI 사용 동의" 시트가 무엇이, 어디로, 언제 가는지 보여 줍니다. "동의하고 쓰기"를 누르기 전에는 AI로 아무것도 보내지 않습니다. "동의하지 않음"을 골라도 다른 기능은 모두 됩니다. 동의는 설정 > AI > "동의 거두기"에서 거둡니다. AI가 되물으면 그 대화는 설정 > AI > 대화 기록에 90일 남고, 거기서 지울 수 있습니다.
>
> **건강 데이터(읽기만)**: 8.5 한국어 대조본 그대로.
>
> **계정 삭제**: 위 2.4 그대로.
>
> **개인정보**: 처리방침은 첫 화면과 설정 > 내 계정에 링크가 있습니다. 광고와 추적이 없습니다.

#### Safari 확장이 든 빌드 — 문장 대조 표 (PO3-04 2번, 376행)

"사실"은 근거로 이미 확인된 것, **"그 빌드에서 확인"**은 제출 빌드가 나와야 볼 수 있는 것이다(누가 보는지 적음). 자동 담기에 관한 문장은 없다(374행).

| # | 문장 (영어판 단락) | 근거 | 판정 |
|---|---|---|---|
| 1 | Jipbap (집밥) is an invite-only weekly meal planner … Korean only. (첫 단락) | 262행 초대제, 앱 한국어뿐 | 사실 (PO3-02 그대로) |
| 2 | On the App Store it is listed as "집밥 - 한 주 식단과 장보기"; … called "집밥". | 301행, `mobile/app.json` `name` | 사실 (PO3-02 그대로). 이름이 바뀌면 고침 |
| 3 | UNLISTED 세 문장 | 264행, SB3-01 7번 | 사실. "right after submitting"은 F3-11·SB3-01 7번이 지킴 |
| 4 | It is already approved and has the AI feature turned on. | 299·300행, 2.5 표 | 사실 (제출 전 2.5 표대로 F3-11이 그 계정을 봄) |
| 5 | DEMO 첫·둘째 줄의 "이메일로 로그인", "승인됐습니다", "건너뛰기" | `7db2eb2` 앱 문구(2.3 끝 메모) | 그 빌드에서 확인 (F3-11, 2.3 끝 메모 규칙) |
| 6 | A new account you create yourself will only see the "승인을 기다리고 있습니다" … screen. | 262행, 신청자 대기 화면 | 사실. Safari 확장도 신청자는 연결되지 않는다(F3-39 6번)라 어긋나지 않음 |
| 7 | MAIN FLOW 1 ("새로 짜기", "확정") | `mobile/src/plan/empty-week.tsx` 문구 | 그 빌드에서 확인 (단추 이름만) |
| 8 | MAIN FLOW 2 "the shopping list of the confirmed week. The Coupang button only opens …" | 앱 장보기는 묶음 라에서 바뀌지 않음(공통 사실 2), `mobile/src/shopping/shopping-list-board.tsx` `Linking.openURL` | 사실. "only opens"는 앱의 쿠팡 단추 이야기이고 그 단추는 여는 것뿐이다 |
| 9 | The app does not place orders or take payments. | 확장이 누르는 것은 "장바구니 담기"·묶음 옵션·크기 탭·덮개 X뿐(공통 사실 1, `no-page-clicks` 테스트). 주문·결제 단추를 누르는 코드가 없다 | 사실. "add items to a cart"는 뺐다(376행) — 켜진 사람의 확장은 장바구니에 담으므로 |
| 10 | There are no in-app purchases. | 결제 코드·인앱 구매 없음(1.4 Financial Info 줄) | 사실 |
| 11 | MAIN FLOW 3 | 탭 이름 `mobile/src/navigation/app-tabs.tsx` | 사실 (PO3-02 그대로) |
| 12 | The app includes a Safari web extension, "집밥 장보기", for the Coupang website. | 374행(App Store 빌드에 Safari 확장), 이름은 뼈대 빌드의 확장 이름(stack-v2 E.14.7 설정 화면 "집밥 장보기"), manifest `matches`가 coupang.com. **D3-23 명세: 이름은 "집밥 장보기" 그대로**(design-v3 53.14, 아이폰 설정·페이지 메뉴에 보임) | **그 빌드에서 확인 (F3-39·QA3-04 6번)**: 명세로는 맞음. 제출 빌드의 아이폰 설정에 보이는 이름을 본다. 다르면 고침 |
| 13 | To try it, sign in to the app with the demo account and confirm a week (MAIN FLOW 1). | 380행(앱 로그인을 넘겨받음), F3-39 1번(확정한 주의 목록) | 사실 (결정·티켓). 동작은 14~20번과 함께 그 빌드에서 |
| 14 | Turn it on in Settings > Apps > Safari > Extensions | iOS 26.3 시뮬레이터 한국어 "설정 → 앱 → Safari → 확장 프로그램 → 집밥 장보기 → 확장 프로그램 허용"(stack-v2 E.14.7 1번). 영어 이름은 Apple 지원 문서 "Use Safari extensions on your Mac"(support.apple.com/102343)의 아이폰 경로 "Settings, tap Apps, tap Safari, tap Extensions". **D3-23 뒤 앱 설정 design-v3 52.3 "켜는 법" 1·2번**(다섯 단계 중, 시뮬레이터 실제 글자)과 같은 길 | **그 빌드에서 확인**: 영어 화면은 po가 보지 못함(미확인). 실기기에서 SB3-03 3번 ④. 실기기 글자가 다르면 52.3과 이 문장을 같이 고침 |
| 15 | open www.coupang.com in Safari, and allow it for the site from Safari's page menu. | E.14.7 2번: 사이트 권한 기본값 "묻기", 주소 막대 왼쪽 페이지 메뉴 → 집밥 장보기 → "항상 허용…". **D3-23 뒤 52.3 3·4번**(주소창에 www.coupang.com을 직접 쳐서 엶, 주소창 왼쪽 단추 → 집밥 장보기 > 항상 허용… > 이 웹사이트에서 항상 허용)과 같은 뜻. 사이트 권한이 "묻기"인 동안 확장은 쿠팡 화면에 아무것도 붙이지 못함(53.1) | **그 빌드에서 확인**: 시뮬레이터 뼈대에서만 봄. 주소창 왼쪽 단추의 시스템 이름은 캡처로 보지 못함(52.3), "page menu"가 그 이름과 맞는지 실기기(SB3-03 3번 ④)에서 봄 |
| 16 | It shows the shopping list of the confirmed week. | F3-39 1번. **D3-23 명세: 쿠팡 화면 오른쪽 가장자리의 장보기 손잡이 → 누르면 아래에서 올라오는 시트에 목록**(design-v3 53.1~53.3, 처음은 접힘). 확장 단추(주소창 왼쪽 → 집밥 장보기)로도 펴고 접음(53.1). 이 문장은 자리를 말하지 않아 명세와 어긋나지 않음 | **그 빌드에서 확인 (F3-39, QA3-04 6번)**: 명세로는 맞음. 시트·손잡이 실제 모양은 fe 캡처(53.17)와 실기기(SB3-03 3번) 전 |
| 17 | Tap the "장보기" handle at the right edge to open the list. | **D3-23 명세** design-v3 53.1(목록은 처음 접힘, 손잡이 한 번으로 폄)·53.2(자리: 보이는 영역 오른쪽 가장자리 세로 가운데, 손잡이 안 글자 **장보기** + 숫자, 누르면 시트가 펴짐)·53.3(아래에서 올라오는 시트). 처음 접혀 있어 심사자가 목록을 찾도록 넣었다(리더십 2026-12-09, po Q1 A). 확장 단추로도 펴지만 적지 않았다(한 길이면 충분, 바이트) | **그 빌드에서 확인 (F3-39, QA3-04 6번)**: 명세로는 맞음. 제출 빌드에서 손잡이가 오른쪽 가장자리에 있고 글자가 "장보기"이며 누르면 목록이 열리는지 본다(fe 캡처 53.17, 실기기 SB3-03 3번). 다르면 고치거나 빼고, 모르면 멈춰 올림 |
| 18 | Tapping an item opens its saved product page, or a Coupang search. | F3-39 2·3번(꺼진 사람: 상품 화면만 열고 수량을 채우지 않음, 저장 안 한 품목은 검색) | **그 빌드에서 확인**. 심사용 계정은 꺼진 사람이라 이 문장 그대로다 |
| 19 | On a product page, "지금 보는 상품으로 저장" (Save this product) for an item saves the page address and the amount in one pack. | SPEC 270행(Safari 확장도 상품 저장, 자동 담기 권한과 무관), F3-39 3번, PC 확장 단추 글자(`extension/src/content/item-menu.tsx` "지금 보는 상품으로 저장"). **D3-23 명세: 저장 칸 구성·문구는 PC 그대로**(design-v3 53.6·53.19) — 품목 줄의 "…" 메뉴 안 "지금 보는 상품으로 저장", 1개에 든 양은 숫자 칸(소수점 자판)에 넣고 **저장** 단추로 저장 | **그 빌드에서 확인**: 명세로는 단추 글자가 같음. 제출 빌드의 Safari 확장 글자를 본다. 다르면 고침 |
| 20 | It uses the app's sign-in; no code to enter. | 380행 Q1 A, F3-39 1번, 서버 B3-49(03ee43b) | **그 빌드에서 확인**: 키체인 넘겨받기 실기기 확인은 운영 push 뒤(F3-38 10번, 385행 ②). 안 되면 이 문장과 SAFARI 단락을 다시 쓴다 |
| 21 | AI FEATURE 처음 다섯 문장 | 2.3 위 글(PO3-02), `mobile/src/ai/ai-messages.ts` | 사실 (PO3-02 그대로). 단추 이름은 그 빌드에서 |
| 22 | If the AI asks a follow-up question, that conversation is kept for 90 days in 설정 > AI > 대화 기록 … | 8.5, 330행, 처리방침 2장 | 사실 (묶음 나). 이름은 design-v3 46.1 |
| 23 | HEALTH DATA 여섯 문장 | 8.5(2026-12-07, PO3-03 대조), 처리방침 1장·민감정보 | 사실 (8.5 그대로). 2.5 표의 ①·② "하지 않음"이 맞아야 마지막 문장이 사실(8.5 끝) |
| 24 | ACCOUNT DELETION 단락 | 2.3 위 글(PO3-02), 2.3 확인 메모(Apple 토큰 취소 확인됨) | 사실 (PO3-02 그대로). 계정을 지우면 Safari 확장 연결도 끝나지만 적지 않았다 |
| 25 | The privacy policy is linked on the first screen and in 설정 > 내 계정. No ads, no tracking. | 2.3 위 글의 PRIVACY를 8.5대로 줄임, 처리방침 7장 | 사실 |

#### 앱 웹뷰가 든 빌드 (PO3-06, 빌드 9 고침 PO3-08) — 한국어 대조본

> 집밥은 한국 사람을 위한 초대제 주간 식단 앱입니다. 앱은 한국어로만 되어 있습니다. App Store에는 "집밥 - 한 주 식단과 장보기"로, 홈 화면과 앱 안에서는 "집밥"으로 보입니다.
>
> **Unlisted 배포**: 이 앱은 Unlisted 배포를 위한 앱입니다. 누구나 앱에서 신청할 수 있지만, 운영자가 승인한 사람만 씁니다. 이 버전을 제출한 직후 Unlisted 배포 요청을 내겠습니다.
>
> **데모 계정**: 로그인 정보 칸의 데모 계정을 써 주세요. 이미 승인됐고 AI 기능이 켜져 있습니다. 첫 화면에서 "이메일로 로그인"을 누릅니다. 직접 새로 만든 계정은 "승인을 기다리고 있습니다" 화면만 봅니다.
>
> **주요 흐름**: ① 식단 탭에서 주가 비어 있으면 "새로 짜기"를 누르고, 오른쪽 위 "확정"을 누릅니다. ② 장보기 탭은 확정한 주의 장보기 목록입니다. 품목마다 쿠팡 단추가 쿠팡 검색이나 저장한 상품을 쿠팡 앱 또는 쿠팡 웹사이트에서 엽니다. 집밥은 사용자를 대신해 주문하거나 결제를 처리하지 않습니다. 인앱 구매가 없습니다. ③ 레시피·설정 탭에서 레시피와 설정을 고칩니다. ④ 식단 탭 왼쪽 위 "…" 메뉴: "오늘 점심 카카오톡 공유" 또는 "오늘 저녁 카카오톡 공유"(오늘 점심이나 저녁을 카카오톡으로 공유, 이번 주만). 카드에는 그 끼니, 메뉴 이름, 그림, 집밥 웹사이트 링크가 보입니다. 카카오톡이 없으면 카카오의 웹 공유 화면이 열립니다. 집밥은 카카오 로그인이 없습니다.
>
> **AI 기능(제3자 AI)**: 탭 바 위의 "말로 시키기" 막대는 Anthropic(미국)의 API를 쓰는 AI 도우미입니다. 레시피의 재료 줄에 있는 "사진으로 채우기"는 영양성분표 사진 한 장을 같은 AI에 보내 영양 칸을 채웁니다. 집밥은 그 사진을 저장하지 않습니다. AI 기능을 처음 쓸 때 "AI 사용 동의" 시트가 무엇이, 어디로, 언제 가는지 보여 줍니다. 그 시트에서 동의하기 전에는 AI로 아무것도 보내지 않습니다. 그 시트에는 처음에 꺼져 있는 선택 스위치도 있어, 켜면 운영자가 그 사람의 말로 시키기 기록을 90일 동안 읽을 수 있습니다. "동의하지 않음"을 골라도 다른 기능은 모두 됩니다. 동의는 설정 > AI > "동의 거두기"에서 거둡니다. AI가 되물으면 그 대화는 설정 > AI > 대화 기록에 90일 남고, 거기서 지울 수 있습니다.
>
> **건강 데이터(읽기만)**: 선택 기능입니다. 설정 > "몸 정보로 추천받기"에서 키·몸무게·목표로 하루 칼로리·단백질 기준을 추천합니다. 저장하기 전에 따로 동의 시트가 나옵니다. 그 뒤 **몸 정보** 화면의 "건강 앱에서 가져오기"는 건강 앱의 몸무게·체지방률·키를 읽습니다. 건강 앱에 쓰지 않고, 건강 앱 데이터를 AI로 보내지 않습니다. 저장된 몸 정보를 AI로 보내려면 두 번째 별도 동의가 필요합니다. 데모 계정은 두 동의 모두 하지 않았습니다.
>
> **계정 삭제**: 설정 > 내 계정 > 계정 삭제. 비밀번호를 넣거나 Apple·Google로 다시 로그인해 확인하면 계정과 모든 데이터가 바로 지워집니다. 승인을 기다리는 신청자는 대기 화면의 "신청 취소"로 계정을 지웁니다. 지운 데모 계정은 되살릴 수 없습니다. 삭제를 시험하려면 새 계정을 만들어 "신청 취소"를 쓰거나, 데모 계정 삭제를 맨 마지막에 해 주세요.
>
> **개인정보**: 처리방침은 첫 화면과 설정 > 내 계정에 링크가 있습니다. 광고와 추적이 없습니다.

#### 앱 웹뷰가 든 빌드 — 문장 대조 표 (PO3-06 3번, 376행. 빌드 9로 다시 씀 PO3-08 1번, 2026-12-24)

"사실"은 근거로 확인된 것이다. 판정의 "켜진 사람"은 자동 담기가 켜진 사람이다 — 심사자에게는 보이지 않지만 그 사람에게도 거짓이 되는 문장은 쓰지 않는다(376행). **"빌드 9 글자"** 칸은 단추·화면 이름을 어디서 봤는지다:
- **실기기**: 빌드 9를 심바 아이폰에서 쓴 결과(stack-v2 F.16.1 안내 글 그대로 "됨" — 안내는 "화면이 이 글과 다르면 멈추고 알려 주세요"였다, qa-report-v3 "F3-66 4번 실기기 판정").
- **시뮬레이터**: 같은 커밋 7183067의 EAS 시뮬레이터 빌드 `906c4432`, JS 번들 교체 없이 본 화면(stack-v2 F.16 "시뮬레이터 빌드로 본 것").
- **코드**: po가 2026-12-24 **지금 작업 트리**의 `mobile/src`에서 읽은 글자. **빌드 9 코드와 같음 (be 확인, 2026-12-24)**: 표에 든 17개 파일은 7183067 뒤로 바뀐 것이 없고(`git diff --stat 7183067 HEAD` 비어 있음), 주요 문구 16개를 7183067에서 `git grep`으로 확인했다. 그래서 "코드" 줄은 빌드 9(커밋 7183067)의 앱 글자다.

| # | 문장 (영어판 단락) | 근거 | 판정 | 빌드 9 글자 |
|---|---|---|---|---|
| 1 | 첫 단락 두 문장 | Safari 블록 표 1·2번 | 사실 | — |
| 2 | UNLISTED 세 문장 | Safari 블록 표 3번 | 사실 | — |
| 3 | It is already approved and has the AI feature turned on. | 299·300행, 2.5 표 | **지금은 반만 사실 (2026-12-24 운영 확인)** — 승인은 맞고 `aiEnabled`가 `false`다(2.5 끝 "제출 전 확인" ② 결과 표). 심바가 승인 화면에서 AI 스위치를 켜면 사실이 되므로 문장은 그대로 두고, 켠 뒤 ②를 다시 본다 | — |
| 4 | On the first screen, tap "이메일로 로그인" | `mobile/src/auth/login-screen.tsx` 124행 단추 글자 | 사실 | 코드 |
| 5 | A new account you create yourself will only see the "승인을 기다리고 있습니다" … screen. | PO3-02 2번 대조, 262행, `auth-messages.ts` 121행 `PENDING_TITLE` | 사실 | 코드 |
| 6 | MAIN FLOW 1 ("새로 짜기", "확정" at the top right) | `mobile/src/plan/empty-week.tsx` 55행 "새로 짜기", `plan-header-toolbar.tsx` 86~97행(초안이면 오른쪽 막대 단추 "확정") | 사실 | 코드 |
| 7 | MAIN FLOW 2 "the shopping list of the confirmed week." | 공통 사실 2(앱 장보기 안내는 그대로) | 사실 | — |
| 8 | Each item's Coupang button opens a Coupang search, or a saved product, in the Coupang app or on the Coupang website. | 장보기 쿠팡 단추는 `Linking.openURL`로 앱 밖에서 엶(`mobile/src/shopping/`, F2-44). 켜진 사람의 웹뷰 입구("모두 담기"·"쿠팡 상품 저장"·"저장한 상품 바꾸기")는 이 단추와 다른 단추다(F3-51 stack-v2 E.15.14 "쿠팡에서 찾기" 아래에 저장 입구). "only"를 쓰지 않아 웹뷰가 없다는 뜻이 아니다 | 사실 (켜진 사람에게도). 저장한 상품이 없는 심사용 계정에는 검색만 보인다 — "or"라 어긋나지 않음. 결과 화면 "쿠팡 앱에서 장바구니 열기"가 웹으로 열리는 것(507·508행)은 켜진 사람의 담기 결과 화면 단추라 이 문장과 다른 단추다 | — |
| 9 | Jipbap does not place orders or process payments for the user. | 44.5.4 "집밥은 주문이나 결제를 대신하지 않습니다"(designer 2026-12-10 고침, 14-app-store.md 265행), 52.2 항목 4, 55.9(저장 웹뷰에서 집밥은 결제 화면의 아무것도 읽거나 누르지 않음), 담기 코드가 누르는 것은 담기·묶음·크기 탭·덮개 X뿐(공통 사실 1, `no-page-clicks`) | 사실 (켜진 사람에게도 — 주문·결제는 사용자가 쿠팡 화면에서 직접 함) | — |
| 10 | There are no in-app purchases. | Apple 인앱 구매 코드·상품 없음(1.4 Financial Info 줄) | 사실. 쿠팡 결제는 Apple 인앱 구매가 아니다 | — |
| 11 | MAIN FLOW 3 | Safari 블록 표 11번 | 사실 | — |
| 12 | MAIN FLOW 4 "식단 (Plan) tab, "…" menu at the top left: "오늘 점심 카카오톡 공유" or "오늘 저녁 카카오톡 공유" (…; current week only)" | `plan-header-toolbar.tsx` 46~75행(왼쪽 "…" 메뉴, 접근성 이름 "식단 메뉴", 둘째 구획에 공유 항목), `kakao-share/share-messages.ts` 4~12행(항목 이름 = "오늘 점심"/"오늘 저녁" + " 카카오톡 공유"), `now-meal-share.ts` 33~43행(보고 있는 주가 이번 주이고 식단이 있고 오늘이 그 주 안일 때만), 시간 규칙 한국 시각 00:00~13:59 점심·14:00~23:59 저녁(`share-meal-time.ts` 24~32행, design-v3 62.1) | 사실. 심사용 계정은 MAIN FLOW 1로 이번 주 식단을 만들면 항목이 보인다 | **시뮬레이터**: "식단 메뉴"에 "오늘 저녁 카카오톡 공유 / 돼지 목살 구이 + 밥"(F.16). "오늘 점심 …"은 코드 |
| 13 | The card shows the meal, its menu name, a picture and a link to the Jipbap website. | `kakao-share/feed-template.ts`(제목 = 끼니, 설명 = 메뉴 이름 또는 외식·안 먹어요·자유 메뉴, 그림 주소, 링크 `https://jipbap.vercel.app/`, 버튼 글자 "집밥 앱 소개"), 처리방침 4장 끝 카카오 줄 | 사실. "only"를 쓰지 않았다(버튼 글자도 카드에 들어감) | **실기기**: 6-나 "끼니·메뉴·그림 됨"(qa-report-v3 0절) |
| 14 | Without KakaoTalk, Kakao's web share page opens. | `kakao-share/kakao-sdk.ts` 6행 주석(카카오톡이 없으면 SDK가 웹 공유 주소를 엶), design-v3 62.7 | 사실. 앱 안 브라우저인지는 빌드 9 기록에 없어 쓰지 않았다 | **시뮬레이터**: 카카오톡 없는 시뮬레이터에서 accounts.kakao.com 로그인 화면이 열림(F.16) |
| 15 | Jipbap has no Kakao Login. | 2.8 4.8 줄(`RNCKakaoShareManager.swift`에 로그인·사용자 API 호출 없음), 로그인 화면은 이메일·Apple·Google | 사실. 카카오 웹 공유 화면의 카카오 계정 로그인은 카카오 몫이라 "No Kakao login is used"(2.8 초안)를 이 문장으로 좁혔다 | — |
| 16 | AI FEATURE 첫 문장 ("말로 시키기" bar) | Safari 블록 표 21번 | 사실 | **실기기**: 5번 "말로 시키기를 누르고 … 보냄" |
| 17 | "사진으로 채우기" (Fill from photo) on a recipe's ingredient row sends one nutrition-label photo to the same AI to fill nutrition fields; Jipbap does not store it. | `photo-fill/photo-fill-messages.ts` 8행, 처리방침 1·4장(Anthropic), api-v3 15.5(서버는 사진을 DB·파일·로그에 두지 않음), 동의 시트 "보낸 사진은 집밥에 저장하지 않습니다"(`ai-messages.ts` 83행) | 사실 | **실기기**: 4-나 "그 재료 줄 안의 사진으로 채우기 → 찍어서 채워짐 됨" |
| 18 | The first time you use an AI feature, a consent sheet titled "AI 사용 동의" (AI consent) shows what is sent, to whom, and when. | `ai-consent-sheet.tsx` 165행 시트 제목 `CONSENT_SHEET_TITLE` = "AI 사용 동의"(처음 판·다시 동의 판 모두), 보내는 것·받는 곳·언제 칸(`ai-messages.ts` 68~85행) | 사실. 심사용 계정이 옛 버전에 거두지 않은 동의를 갖고 있으면 시트 안 제목이 "AI 사용 동의 내용이 바뀌었습니다"인 다시 동의 판이 나온다(`consent-sheet-kind.ts`). 시트 제목은 같아 이 문장은 그대로 맞다 — 2.5 "AI 사용 동의" 줄. 운영 확인(2026-12-24): 그런 동의가 없어(`agreedVersion: null`) 심사자는 처음 판을 본다 | **실기기**: 4번 "AI 사용 동의 화면 … 동의하고 계속"(다시 동의 판). 처음 판 글자는 코드 |
| 19 | Nothing is sent to the AI before the user agrees on that sheet. | 33.3, `ai-consent-sheet.tsx`(동의 전 AI 주소를 부르지 않음, 대화·사진·설정 길 모두 같은 시트), 서버는 유효한 동의가 없으면 AI 요청을 `ai_consent_required`로 거절(api-v3 "문구 버전을 올리는 순서" B3-47 줄) | 사실. 빌드 9 고침 ⓓ | — |
| 20 | The sheet also has an optional switch, off by default, that lets the operator read that user's 말로 시키기 logs for 90 days. | `ai-consent-sheet.tsx` 80행(스위치 처음 값 꺼짐), 195~207행(서버가 기록 동의 버전을 줄 때 시트에 보임), `log-consent-messages.ts` 11·19행("말로 시키기 기록 남기기", "켜고 동의하면 운영자가 읽는 기록이 90일 남습니다"), api-v3 19.6(90일) | 사실. 운영 서버가 기록 동의 버전을 주는 것은 빌드 9 실기기에서 스위치가 보인 것으로 확인 | **실기기**: 4-가 "선택 항목의 말로 시키기 기록 남기기를 켜고 동의 — 됨" |
| 21 | With "동의하지 않음" (Don't agree), every other feature still works. | `ai-messages.ts` 90행, `CONSENT_NOTE` 86행 | 사실 | 코드 |
| 22 | Consent can be withdrawn in 설정 > AI > "동의 거두기" | `ai/ai-group.tsx` 132행(설정 AI 묶음, 머리 "AI" `ai-messages.ts` 32행), `WITHDRAW` 46행 | 사실 | 코드 |
| 23 | If the AI asks a follow-up question, … 설정 > AI > 대화 기록 … | 8.5, 330행, 처리방침 2장, `ai-group.tsx` 111행 `HISTORY_TITLE` "대화 기록" | 사실 | 코드 |
| 24 | Optional: 설정 (Settings) > "몸 정보로 추천받기" … suggests a daily calorie and protein target … | `body-entrance-row.tsx` 22·31행(① 전이면 "몸 정보로 추천받기"), `body-consent-messages.ts` 79행 | 사실. 빌드 9 고침 ⓔ(예전 "몸 정보"는 ① 뒤의 칸 이름) | 코드 |
| 25 | A separate consent sheet appears before anything is saved. After that, the 몸 정보 (Body info) screen has "건강 앱에서 가져오기" … | `body-entrance-row.tsx` 42~44행(① 전이면 ① 시트), `body-consent-sheet.tsx` 35행(동의하면 몸 정보 화면 + 입력 화면), `body-profile-sections.tsx` 184행·`health-app/health-app-group.tsx` 59~66행(건강 앱 연결 전이면 "건강 앱에서 가져오기", 건강 앱이 있는 기기에서만) | 사실 | 코드 |
| 26 | HEALTH DATA 나머지 네 문장 | Safari 블록 표 23번 | 사실. 마지막 문장은 2.5 표 ①·② "하지 않음"이 운영에서 맞아야 사실(**미확인**, 2.5 끝 "제출 전 확인" ②) | — |
| 27 | ACCOUNT DELETION 단락 (Apple 토큰 문장 뺌) | Safari 블록 표 24번 | 사실. 계정을 지우면 앱 안 쿠팡 화면 기록도 지우지만(F3-47 4번) 적지 않았다 — 심사자에게 보이지 않는 기능이라서(적지 않는 것까지만) | 코드: `settings/account-screen.tsx` 146행 "계정 삭제", `auth/pending-screen.tsx` 139행 "신청 취소", 설정 칸 "내 계정"(`settings/account-row.tsx` 14행) |
| 28 | PRIVACY 두 문장 | Safari 블록 표 25번, 처리방침 7장. 처리방침 링크: `auth/login-screen.tsx`·`settings/account-screen.tsx`가 처리방침을 엶(po Grep) | 사실. "No tracking"은 앱이 광고 식별자·추적 도구를 쓰지 않는다는 뜻이다. 빌드 9 manifest 모두 추적 없음(1.5 "빌드 9 개인정보 보고서 대조"). 웹뷰의 쿠팡 쿠키는 쿠팡 웹사이트 몫이다(처리방침 7장 새 줄) | 코드 |
| — | (적지 않음) 웹뷰 담기·저장·쿠팡 로그인 | 395행 ②, 374·376행 | 심사용 계정에 없음(자동 담기 꺼짐이 운영에서 맞아야 함 — 2.5 끝 ①). 적지 않는다. 위험은 2.6 | — |
| — | (PO3-05, 2026-12-11) PC 확장을 말하는 문장 | 이 블록(영어판·한국어 대조본)에 PC·Chrome·확장 문장이 하나도 없다(po가 글자로 대조, 빌드 9 고침 뒤에도). "PC 확장이 없다"는 뜻의 새 문장도 넣지 않는다(적지 않는 것까지만, 376행) | 사실 | — |
| — | (적지 않음) 담기 결과 화면 "쿠팡 앱에서 장바구니 열기"가 웹으로 열림(507·508행) | 자동 담기가 켜진 사람의 결과 화면에만 있다 | 심사용 계정에 없음. 메모에 그 단추 문장이 없어 고칠 것이 없다 | — |

### 2.5 심사용 계정을 만들 때 (SB3-01 6번에 더하는 안내)

심사 메모가 맞으려면 심사용 계정이 제출 때 이 상태여야 한다.

| 항목 | 상태 | 이유 |
|---|---|---|
| 신청 수단 | 이메일 + 비밀번호. **팀(be)이 운영 공개 가입 주소로 가입·신청함 (299·300행).** 이메일은 심바가 받는 별칭(저장소에 적지 않음), 비밀번호는 저장소 밖 파일에만 | 심사자는 Apple·Google 계정으로 남의 계정에 들어갈 수 없다. 로그인 정보 칸은 아이디·비밀번호다 |
| 승인 | 승인됨 (심바, 300행) | 메모의 DEMO ACCOUNT |
| AI | 켜짐 (심바, 300행) — **운영은 꺼짐 (2026-12-24 확인, 남은 일: 심바가 켬)** | 팀 기본값(v3-plan 8장). 메모 DEMO ACCOUNT "has the AI feature turned on" |
| **AI 사용 동의** | **하지 않은 채로 둔다** | 메모가 "처음 한 번 동의 시트가 나온다"고 적는다. 팀이나 심바가 그 계정으로 확인하다 동의했다면 설정 > AI > "동의 거두기"로 되돌린다. **맞음 (운영 확인 2026-12-24, 아래 "제출 전 확인" ② 결과 표)**: `aiConsent.agreedVersion`이 `null`이다. 서버는 거두지 않은 동의 가운데 가장 새 버전을 돌려주므로(`data/ai-consent.ts` `latestAgreedAiConsentVersion` 66~90행) 이 계정에는 `2026-12-01` 것을 포함해 거두지 않은 옛 동의가 없다. 앱은 `required`가 true이고 `agreedVersion`이 null이 아닐 때만 다시 동의 판을 고르므로(`mobile/src/ai/consent-sheet-kind.ts`) 심사자는 **처음 판 "AI 사용 동의" 시트**를 본다. (전에 이 줄은 `docs/api-v3.md` B3-47 값 표의 "`2026-12-01` 동의자(심바·심사용 계정)"를 근거로 다시 동의 판을 걱정했는데, 그 표 적힘이 운영과 달랐다 — 그쪽도 2026-12-24 정정. 심바 계정은 확인하지 않았다.) 팀이나 심바가 이 계정으로 확인하다 동의하게 되면 설정 > AI > "동의 거두기"로 되돌린다 |
| **쿠팡 자동 담기** (Safari 확장이 든 빌드) | **꺼짐** (승인 화면 스위치, 기본 꺼짐) | 374행: 심사용 계정은 꺼 두고 메모에 적지 않는다. 메모의 SAFARI EXTENSION 단락(상품 열기만, 수량 채움 없음)이 꺼진 사람의 화면이라 꺼져 있어야 사실이다(F3-42 4번, QA3-04 4번) |
| **쿠팡 자동 담기** (앱 웹뷰가 든 빌드, PO3-06) | **꺼짐** | 395행 ②: 꺼져 있어야 심사용 계정에 웹뷰(모두 담기·상품 저장·쿠팡 로그인)가 하나도 보이지 않는다(F3-54 7번). 켜져 있으면 메모에 없는 화면이 심사자에게 보이므로 제출 전 F3-11이 승인 화면에서 꺼짐을 본다. 이 계정이 서버에서 `off`로 오는지는 **미확인**(F3-54 7번 기록 끝 — 꺼짐이든 없음이든 앱 화면은 같다) |
| **쿠팡 위험 안내 동의** | 하지 않은 채 (꺼져 있으면 물을 자리도 없다) | 꺼진 사람에게는 동의 주소가 403이다(api-v3 10.4) |
| **몸 정보 저장 동의 (①)** — 묶음 나, 8.5 | **하지 않은 채로 둔다** | 메모 HEALTH DATA "The demo account has given neither consent."와 "몸 정보로 추천받기" 칸 이름(① 전에만 이 이름, 2.4 대조 표 24번) |
| **몸 정보 AI 전송 동의 (②)** — 묶음 나, 8.5 | **하지 않은 채로 둔다** | 같은 문장 |
| **말로 시키기 기록 동의** — 묶음 바 (PO3-08) | **하지 않은 채(꺼짐)로 둔다** | 메모가 "off by default" 스위치를 적는다. 켜져 있으면 심사자의 시트에 스위치 대신 "켜짐"이 보인다(`ai-consent-sheet.tsx` 55행 주석). 이 계정으로 말로 시키기를 쓸 일은 심사자 말고 없어야 한다 |
| 온보딩 | 마쳐도 되고 두어도 된다 | (PO3-08) 메모에서 "승인됐습니다 … 건너뛰기" 줄을 바이트 때문에 뺐다. 온보딩 화면이 나와도 그 화면의 단추로 넘어갈 수 있고, 메모에 온보딩이 없다는 문장도 없어 사실과 어긋나지 않는다 |
| 식단 | 비어 있어도 된다 | 메모가 "새로 짜기"부터 적는다. D3-05 스크린샷은 이 계정이 아니라 개발 환경의 시험 계정으로 찍는다(D3-05 1번, design-v3 44.4.1). 그 시험 계정의 상태(승인됨, AI 켜짐, 관리자 아님)를 이 표와 같게 맞춘다 |
| 이 계정의 실제 개인 정보 | 넣지 않는다 | 승인 화면에 보일 이름은 "App Review" 같은 이름으로 둔다(D3-05 1번의 "실제 사람의 개인 정보가 보이지 않는다"와 같은 취지) |

#### 제출 전 확인 — 운영에서 (PO3-08 2번, po 2026-12-24)

- **상태 (2026-12-24): ② 끝, ① 남음. AI가 꺼져 있어 표와 다르다.** ②는 be가 심바 허락을 받아 운영에 심사용 계정으로 로그인해 `/api/me`를 읽기만 했다. ①(승인 화면 스크린샷)은 아직 없다.
- **② 결과 (운영 `/api/me`, 2026-12-24, be)** — 값만 적는다:

  | 칸 | 운영 값 | 2.5 표가 바라는 값 | 맞나 |
  |---|---|---|---|
  | `status` | `approved` | `approved` | 맞음 |
  | `providers` | `email` | 이메일 + 비밀번호 | 맞음 |
  | `mustChangePassword` | `false` | (표에 없음, 심사자가 바로 들어가려면 false) | 맞음 |
  | **`aiEnabled`** | **`false`** | **`true`** | **다름** — 2.3 DEMO ACCOUNT "has the AI feature turned on"과 어긋난다 |
  | `aiConsent` | `required: true`, `version: 2026-12-07`, `agreedVersion: null` | 동의하지 않은 채 | 맞음 (처음 판 시트, 위 "AI 사용 동의" 줄) |
  | `bodyConsent.storage` | `none` (버전 `2026-12-07`) | 하지 않은 채 | 맞음 |
  | `bodyConsent.ai` | `none` (버전 `2026-12-07`) | 하지 않은 채 | 맞음 |
  | `assistantLogConsent` | `none` (버전 `2026-12-11`) | 하지 않은 채(꺼짐) | 맞음 |
  | `autoCartEnabled` | `false` | 꺼짐 | 맞음 |
  | 쿠팡 위험 안내 동의 | `/api/me`로 볼 수 없음 | 하지 않은 채 | **미확인** (자동 담기가 꺼져 있어 심사자 화면 영향 없음, 아래 끝 줄) |

- **남은 일 (PO3-08 2번)**: (1) 심바가 아래 ① 승인 화면에서 심사용 계정의 **AI 스위치를 켠다** — 아래 "결과가 표와 다르면"의 AI 꺼짐 경우. ①은 원래 "스위치는 건드리지 않는다"였지만 이 스위치 하나는 켜는 것이 고치는 법이다. 켜기 전·후 화면을 스크린샷으로 남긴다. (2) 켠 뒤 be가 ②를 한 번 더 읽어 `aiEnabled: true`이고 나머지 칸이 위 표 그대로인지 본다. 2.3 메모의 "has the AI feature turned on" 문장은 **바꾸지 않는다** — 켜면 사실이 된다.
- **승인 화면으로 볼 수 있는 것과 없는 것 (po가 코드로 확인)**: 앱 설정의 **사용자 관리**(관리자 계정에만 보임) 사람 줄에는 이름, "… 승인", **AI** 스위치, **이번 달 AI 사용**, **쿠팡 자동 담기** 스위치, 임시 비밀번호 만들기만 있다(`mobile/src/admin/user-group.tsx` 60~133행, `GET /api/admin/users` 칸 — api-v3 3.2). **AI 사용 동의·①·②·기록 동의·쿠팡 위험 안내 동의는 승인 화면에 없다.** 그래서 티켓 2번의 "승인 화면으로"는 ①(아래)만 채우고, ②는 그 계정의 `/api/me`로 본다.
- ① **승인 화면 (관리자 세션 — 운영 관리자는 심바 계정뿐이라 심바 손작업)**: 아이폰 집밥 → 아래 탭 **설정** → **사용자 관리** → 심사용 계정 이름(2.5 "App Review" 같은 이름) 묶음에서 이름 아래 **"… 승인"** 글자가 있다, **AI** 스위치가 켜져 있다, **쿠팡 자동 담기** 스위치가 꺼져 있다. 스위치는 건드리지 않는다(잘못 눌러 확인 창이 뜨면 **취소** — `mobile/src/admin/admin-screen.tsx`의 확인 창 취소 단추 글자. 그 화면은 po가 미리 따라가 보지 못했다). 이번 달 AI 사용 값도 함께 적는다(0이 아니면 누군가 이 계정으로 AI를 쓴 것이다). 스크린샷 한 장이면 된다. 리더십은 다른 심바 손작업과 묶어 부탁한다.
- ② **동의 상태 (be, 운영 API, 심사용 계정으로 로그인 — 리더십 허락 필요)**: 운영 주소에 심사용 계정 이메일·비밀번호로 `POST /api/auth/sign-in/email` → `GET /api/me` → `POST /api/auth/sign-out`(이 기기 세션만 끝남, api-v3 3.1 표). 요청 머리는 개발에서 쓴 것과 같이 `expo-origin: jipbap://`(api-v3 1009행 근처 기록). `/api/me`에서 적을 값: `status`가 `approved`, `aiEnabled`가 `true`, `aiConsent.agreedVersion`이 `null`, `autoCartEnabled`가 `false`, `bodyConsent.storage.status`·`bodyConsent.ai.status`가 `none`, `assistantLogConsent.status`가 `none`(`domain/api-responses.ts` 610~614행, api-v3 19.5). 값만 적고 이메일·토큰은 어디에도 적지 않는다. 운영에 세션 한 줄을 만들었다 지우는 일이라 auto mode·리더십 판단이 필요하다(be는 운영 DB를 직접 보지 않는다 — 처리방침 문서 관리 빈칸 표, `prod-read`는 심바 계정 줄만 읽는다 — tickets-v3 SB3-04 7번).
- 결과가 표와 다르면: AI 꺼짐·자동 담기 켜짐 → 심바가 승인 화면 스위치로 고친다. `agreedVersion`이 `null`이 아니면(옛 동의) → 메모는 그대로 사실이다(2.4 대조 표 18번). 되돌릴지는 리더십 결정(앱으로는 거둘 수 없다 — 위 "AI 사용 동의" 줄). ①·②·기록 동의가 되어 있으면 → 메모 HEALTH DATA 마지막 문장·기록 스위치 문장이 사실이 아니게 되므로 제출 전에 그 계정으로 거두거나(설정 > 몸 정보의 "동의 거두기", 설정 > AI의 기록 스위치) 문장을 고친다 — 멈추고 리더십에 올린다.
- 쿠팡 위험 안내 동의 기록은 위 둘로 볼 수 없다(**미확인으로 남김**). 자동 담기가 꺼져 있으면 심사자 화면에 영향이 없다(동의 주소 403, api-v3 10.4).

### 2.6 앱 웹뷰가 든 빌드의 심사 위험 — 다시 보고 (PO3-06 4번, 394·395·397행)

지침 원문은 po가 2026-12-10 https://developer.apple.com/app-store/review/guidelines/ 에서 다시 열어 봤다(개정일 표시 없음).

| # | 위험 | 원문 | po 읽기 |
|---|---|---|---|
| ① | **2.5.19(숨긴 기능)가 커졌다** | "Don't include any hidden, dormant, or undocumented features in your app; your app's functionality should be clear to end users and App Review. … is grounds for removal of your app from the App Store and termination of your developer account." 2.3.1(a): "All new features, functionality, and product changes must be described with specificity in the Notes for Review section … and accessible for review." | 374행에서 심바가 알고 고른 것(자동 담기를 서버 권한으로 켜고 메모에 적지 않음)의 범위가 넓어졌다: 자동 담기에 더해 **상품 저장·앱 안 쿠팡 로그인 화면**까지 서버 권한으로 켜고 메모에 적지 않는 화면이 된다(395행 ②). 2.3.1(a)와도 부딪힌다. 걸리면 앱 내리기와 개발자 계정 종료가 함께 올 수 있다(374행 재확인 때 전한 위험 그대로 — App Store 앱·TestFlight·Apple 로그인 설정이 함께 멈출 수 있음) |
| ② | **5.2.2·5.2.1·5.1.1(vi)** (쿠팡 콘텐츠·쿠팡 비밀번호 입력을 앱이 품음, `docs/v3-research-webview.md` 1장) | 5.2.2: "If your app uses, accesses, monetizes access to, or displays content from a third-party service, ensure that you are specifically permitted to do so under the service's terms of use. Authorization must be provided upon request." | 심사용 계정에는 웹뷰가 없어 심사에는 드러나지 않지만 기능 자체에는 그대로 있다. 나중에 드러나면 "Authorization must be provided upon request"에 낼 것이 없다(쿠팡의 허락 없음, 389행 쿠팡 자동화 사전 서면 승인 보도 — 원문 미확인) |
| ③ | 심사자 쿠팡 계정 | — | 생기지 않는다. 심사용 계정에는 웹뷰가 없다(395행 ③, F3-54 7번) |
| ④ | **2.5.19의 범위가 "앱 안에서 쿠팡 결제까지 할 수 있는 화면"으로 넓어졌다** (397행 ③ Q-D328-1 B) | 3.1.3(e): "If your app enables people to purchase physical goods or services that will be consumed outside of the app, you must use purchase methods other than in-app purchase to collect those payments, such as Apple Pay or traditional credit card entry." | 숨긴 화면이 쿠팡 결제·배송지 입력까지 품는다. 3.1 계열은: 쿠팡 식료품은 앱 밖에서 쓰는 실물이고 결제는 쿠팡의 결제 수단이라 **3.1.1(앱 내 구입 의무)과는 부딪히지 않는다고 본다**. 이것은 po의 지침 읽기이고 Apple의 답이 아니다(**미확인**). 거절되면 받은 문구를 그대로 리더십에 올리고 스스로 고쳐 다시 내지 않는다 |

- 이 위험은 **외부 심사(F3-11 App Store 제출, 또는 TestFlight 외부 테스트의 베타 심사)에 내는 때** 생긴다. 15/15를 지금처럼 TestFlight **내부 테스트**로만 올리면 심사가 없다(2.7). 다만 ①의 "개발자 계정 종료"는 심사 때가 아니라도 나중에 드러나면 걸릴 수 있다는 것이 원문 뜻이다(po 읽기).
- 위험을 줄이는 길(예: 웹뷰를 심사 메모에 적고 심사용 계정에서 켬, 외부 제출 빌드에서 웹뷰를 뺌)은 이미 374·395행에서 심바가 고르지 않았다. po는 다시 권하지 않고 사실만 다시 적는다. F3-11을 다시 시작할 때(375행 보류) 리더십이 이 표를 심바에게 함께 올린다.

### 2.7 15/15 TestFlight에 꼭 필요한 것 / 외부 심사 때 필요한 것 (PO3-06, 2026-12-10)

전제: 15/15는 지금까지처럼 **TestFlight 내부 테스트**로 올린다(stack-v2 머리 "배포는 TestFlight 내부 테스트", 117행). 내부 테스트에는 베타 심사가 없었다(tickets-v2 첫 빌드 3번 실제 결과). 15/15를 외부 테스트로 내기로 하면 아래 "외부 심사 때" 칸이 15/15에도 붙는다 — 그 결정은 리더십·심바 몫이다.

- **(PO3-08, 2026-12-24) 아래 표는 빌드 9 기준으로 고쳤다.** 빌드 9(`0ac58bb9`)는 이미 TestFlight에 올라가 내부 테스트로 설치됐다(stack-v2 F.16, F3-66 4번) — 가운데 칸은 그때 한 일의 기록이고, 오른쪽 칸이 남은 일이다. 처음 표(15/15 기준, 2026-12-10)의 가운데 칸 값은 그 빌드 때 그대로 했다.

| 무엇 | TestFlight 내부 테스트 (15/15 ~ 빌드 9, 한 일) | 외부 심사 때 (F3-11 App Store, TestFlight 외부 테스트) — 빌드 9 |
|---|---|---|
| 처리방침 게시 (`docs/privacy-policy.md`) | 빌드 전 push로 게시했다. 빌드 9 앞 push는 5445a41(카카오 줄 포함, 506행 ③ — 운영 `/privacy` 화면은 po가 보지 않음, **미확인**) | 이미 게시돼 있어야 한다(같은 본문). 버전·시행일은 `2026-12-11` 그대로(504행 ⑤ 조건: 카카오 줄 push가 F3-66보다 먼저 — 기록상 5445a41 push 뒤 빌드 9, stack-v2 F.16) |
| `TERMS_VERSION`·본문 시행일 | `2026-12-11` (PO3-10·PO3-11, 504·505행) | 같음. 처리방침 버전을 올리는 일은 없다(카카오 줄은 빌드 9 전 push에 들었다) |
| App Privacy 답 (1장) | 입력하지 않았다(1.7: F3-11 때 한 번에, 360행) | **F3-11 때 1.7 순서로 입력·Publish**: 새 종류 **Health**·**Fitness**(묶음 나)·**Photos or Videos**(묶음 바 PO3-10) 체크 → 새 종류마다 용도 **App Functionality**, Linked **예**, Tracking **아니요** → **Other User Content**·**Product Interaction**·**Other Diagnostic Data**에 용도 **Analytics** 더 체크(PO3-11, 기존 용도 그대로) → 그 밖의 기존 종류는 바꿀 답 없음 → 미리보기가 1.6과 같은지 보고 **Publish**. 카카오 SDK로 늘어나는 답은 없다(1.3 (다), 1.5 "빌드 9 개인정보 보고서 대조"). 입력은 SB3-04 5번(심바) |
| 심사 메모 (2.3 "앱 웹뷰가 든 빌드" 블록) | 필요 없었다 (베타 심사 없음) | **이 블록(빌드 9 고침)을 붙여 넣음**. Safari 블록·처음 블록은 쓰지 않는다. 실제 바이트 LF 3,832 · CRLF 3,860(2.3 바이트 줄, be). TestFlight 외부 테스트의 베타 심사 화면에 같은 칸(Review Notes 등)이 있는지·이름은 **미확인** |
| 심사용 계정 상태 (2.5) | 필요 없었다 | 승인됨, AI **켜짐**, 자동 담기 **꺼짐**, AI 동의·①·②·말로 시키기 기록 동의 하지 않은 채, 쿠팡 위험 안내 동의 없음. **운영에서 본 기록이 아직 없다** — 2.5 끝 "제출 전 확인" ①(심바)·②(be) |
| App Store 설명 (design-v3 44.5.4) | 필요 없었다 | D3-28 4번 글. 이 메모와의 대조는 아래 PO3-06 5번(웹뷰 기준). 빌드 9에 새로 든 카카오톡 공유·사진으로 채우기가 설명에 있어야 하는지·설명과 메모가 같은 사실인지는 이번에 보지 않았다(**미확인**, PO3-08 범위 밖 — 리더십 보고) |
| 위험 보고 (2.6) | 필요 없었다 (심사 없음) | 제출 전 리더십 → 심바 (PO3-09) |
| 앱의 privacy manifest·개인정보 보고서 | 빌드 9: fe가 운영 ipa의 manifest 23개를 읽어 합쳤다(stack-v2 F.16) | **끝 (PO3-08 3번)**: 1.3과 대조해 새 종류 없음(1.5 "빌드 9 개인정보 보고서 대조"). Xcode PDF는 만들지 않는다(같은 원천) |

**PO3-06 5번 — App Store 설명(D3-28 4번, design-v3 44.5.4)과 이 메모 대조 (2026-12-10, po)**: 같은 사실이다. ① 설명 "품목마다 쿠팡 검색 결과를 바로 엽니다. 주문과 결제는 쿠팡에서 직접 합니다." ↔ 메모 MAIN FLOW 2 쿠팡 단추 문장(설명은 검색만, 메모는 검색 또는 저장한 상품 — 저장한 상품 열기는 모두에게 있는 F2-44 동작이라 둘 다 사실이고 어긋나지 않음). ② 설명 "집밥은 주문이나 결제를 대신하지 않습니다." ↔ 메모 "Jipbap does not place orders or process payments for the user." ③ 둘 다 웹뷰(자동 담기·상품 저장)를 적지 않고, 웹뷰가 없다는 뜻의 문장도 없다(14-app-store.md 275행 ↔ 2.3 웹뷰 블록 "쓰지 않는 문장"). ④ 설명 "계정" 묶음의 지워지는 것 목록에 쿠팡 화면 기록이 없지만, 없다고 말하지 않으므로 사실과 어긋나지 않는다. ⑤ Safari 문장은 둘 다 없다. 고칠 것 없음.

### 2.8 카카오톡 공유의 심사 영향 (PO3-12, po, 2026-12-22)

지침 원문은 po가 2026-12-22 https://developer.apple.com/app-store/review/guidelines/ 에서 열어 봤다(개정일 표시 없음. 5.2.5 뒤 부분은 읽지 못함). **결론: 막히는 조항은 찾지 못했다. 할 일은 심사 메모에 기능 한 줄(2.3.1(a))뿐이다.** 2.6 위험 표에 더할 줄은 없다.

| 조항 | 원문 | po 읽기 |
|---|---|---|
| 4.8 Login Services | "Apps that use a third-party or social login service … to set up or authenticate the user's primary account with the app must also offer as an equivalent option another login service …" | **해당 없음.** 카카오 로그인을 쓰지 않는다(공유만, `RNCKakaoShareManager.swift`에 로그인·사용자 API 호출 없음). 공유 모듈이 KakaoSDKAuth·User를 함께 끌어와 앱에 코드는 들지만 로그인 화면이 없다. 로그인은 지금처럼 이메일·Apple·Google이고 Apple 로그인이 이미 있다 |
| 4.2.3(i) | "Your app should work on its own without requiring installation of another app to function." | **걸리지 않음.** 공유는 덧붙는 기능이고, 카카오톡이 없으면 카카오 웹 공유 화면을 앱 안 브라우저로 연다(design-v3 62.7) |
| 2.5.9 | 앱은 "should not block links out to other apps or other features that users would expect to work a certain way" | 해당 없음(우리가 다른 앱을 여는 쪽이다) |
| 5.1.1(i) | 처리방침이 "third-party SDKs"와 나누는 데이터를 밝힌다 | 처리방침 4장 끝 카카오 줄 수정안(Q-V3-69)이 이것을 채운다. 고치지 않으면(Q-V3-69 B) 처리방침이 SDK로 가는 앱·기기 정보를 말하지 않는다 |
| 5.1.1(iii) | "Apps should only request access to data relevant to the core functionality of the app and should only collect and use data that is required to accomplish the relevant task." | 새 권한(연락처·사진 등)을 묻지 않는다. 넘기는 값은 메뉴 이름만(500행 ②) + 그림 주소(502행 ②) |
| 5.1.2(i) | 남의 개인 데이터를 허락 없이 쓰거나 보내지 않는다 | 사용자가 누르고 받는 사람을 직접 고른다. 넘기는 값은 그 사람 자신의 끼니 메뉴다 |
| 2.3.1(a) | "All new features, functionality, and product changes must be described with specificity in the Notes for Review section … and accessible for review." | **할 일**: 심사 메모(2.3 웹뷰 블록)에 공유 한 줄을 더한다(아래 초안). 심사용 계정에서 식단을 만들면 그 주에 메뉴가 보여 심사자가 눌러 볼 수 있다(심사 기기에 카카오톡이 없으면 카카오 웹 화면이 열린다) |
| 2.5.19 숨긴 기능 | (2.6 ①) | 걸리지 않음 — 메뉴에 보이고 서버 권한으로 숨기지 않는다 |
| 나이 등급 Capabilities | Messaging and Chat: "Users can directly communicate with one another **through features within the app**." Social Media: "… through a social feed or similar discovery method that visibly spreads content to many users." (Age ratings values and definitions, 2026-12-22 po 확인) | **아니요 그대로 (8.6 표, 302행).** 주고받기는 카카오톡 안에서 일어나고 앱 안에는 대화·피드가 없다. 등급은 9+ 계산·16+ 재정의 그대로 |

**Info.plist에 드는 것** (리더십이 전한 fe prebuild 목록 + `@react-native-kakao/core` 3.2.0 `expo-config-plugin/build/withIos.js` 원문. 1월 재시도 빌드 목록이 다르면 차이만 다시 본다, F3-74 5번)

| 항목 | 무엇 | 심사 영향 |
|---|---|---|
| `CFBundleURLTypes` 이름 `Kakao`, 스킴 `kakao{네이티브 앱 키}` | 카카오톡에서 앱으로 돌아오는 주소(카카오 문서 "iOS > 시작하기": 카카오톡 공유·메시지는 `kakao${NATIVE_APP_KEY}://kakaolink`). 우리 카드는 앱 실행 값을 넘기지 않아(62.5) 이 주소로 앱이 열릴 일은 없다 | 조항 없음. 키는 빌드된 앱 안에 들어가 누구나 볼 수 있는 값이다(카카오 설계가 그렇다). 공개 문서에 적지 않는 규칙(F3-75 8번)은 그대로 |
| `LSApplicationQueriesSchemes`: `kakaokompassauth`, `kakaolink`, `kakaoplus` | `canOpenURL`로 카카오톡이 깔렸는지 보려는 목록. 카카오 문서: 카카오 로그인 `kakaokompassauth`, 카카오톡 공유 `kakaolink`, 카카오톡 채널 `kakaoplus`. config plugin이 셋을 **늘 넣는다**(설정으로 뺄 수 없음, `kakaotalk`·`kakaonavi-sdk`는 옵션일 때만) | 조항 없음. Apple 문서(`canOpenURL(_:)`): "Apps linked on or after iOS 15 are limited to a maximum of 50 entries … Apps linked on or after iOS 27 are limited to a maximum of 25 entries." 우리 앱의 다른 항목은 없어 3개다(`mobile/app.json`에 이 키 없음, po Grep). 쓰는 것은 `kakaolink` 하나다 — 둘은 기능에 쓰이지 않지만 지침에 걸리는 조항은 찾지 못했다 |
| 새 권한 문구(`NS…UsageDescription`) | 없음(plugin 원문) | — |

- 관찰 (막지 않음): 같은 Apple 문서의 사용 가능 범위가 "iOS 3.0.0 – 27.0.0"이라 `canOpenURL`은 iOS 27 SDK부터 쓰지 않기를 권하는 쪽으로 보인다(대체 안내 문장은 문서에 없음). 카카오 SDK 2.29.0 `ShareApi.isKakaoTalkSharingAvailable()`이 이것을 부른다. 심사 거절 사유는 아니고, 1월 빌드의 Xcode·SDK 판에서 경고가 나는지는 fe 몫(**미확인**).
- **(PO3-08, 2026-12-24) 넣음 — 아래 초안은 기록이다.** 2.3 웹뷰 블록 MAIN FLOW 4에 빌드 9 코드에 맞춰 고쳐 넣었다(고친 이유: 2.3 "빌드 9 고침" ⓐ). 아래 초안은 그대로 쓰지 않는다 — "only the meal name and a menu picture link"는 카드에 집밥 웹 링크·버튼 글자도 들어 빌드 9에서 사실과 다르고, "No Kakao login is used"는 카카오 웹 공유 화면이 카카오 계정 로그인을 띄워(stack-v2 F.16) 잘못 읽힐 수 있다.
- **심사 메모에 더할 문장 초안 (기록, PO3-12)**:

```
KakaoTalk share: on the 식단 (Plan) screen, the … menu has "오늘 점심 카카오톡 공유" / "오늘 저녁 카카오톡 공유" (share today's lunch/dinner via KakaoTalk, shown only for the current week). It sends only the meal name and a menu picture link through the Kakao SDK; the user picks recipients in KakaoTalk. Without KakaoTalk, Kakao's web share page opens in an in-app browser. No Kakao login is used.
```

  - 한국어 대조: "카카오톡 공유: 식단 화면 … 메뉴의 '오늘 점심 카카오톡 공유'/'오늘 저녁 카카오톡 공유'(이번 주를 볼 때만). 카카오 SDK로 끼니의 메뉴 이름과 메뉴 그림 주소만 보내고, 받는 사람은 사용자가 카카오톡에서 고릅니다. 카카오톡이 없으면 카카오의 웹 공유 화면이 앱 안 브라우저로 열립니다. 카카오 로그인은 쓰지 않습니다." 단추 이름은 design-v3 62.6에서 옮겼다. 제출 빌드 글자와 다르면 고친다(2.3 끝 메모와 같은 규칙). 어림 약 430바이트.

---

## 3. 제출 때 함께 맞출 것 (다른 티켓 몫, 참고)

PO3-02가 정하는 값이 아니다. F3-11에서 빠뜨리지 않도록 적어 둔다.

| 항목 | 담당 | 메모 |
|---|---|---|
| 버전 출시 방식 (Version Release) | F3-11, 심바 | `[Q4]` **A로 결정 (298행): 수동 출시(Manually release this version).** Unlisted 요청이 받아들여지기 전에 심사가 통과하면, 자동 출시는 앱을 일반 목록에 공개한다. 심바가 Unlisted 승인을 본 뒤 출시를 누른다 |
| Unlisted 요청 양식 | SB3-01 7번 | Apple 안내: 요청은 "App Review에 제출한 뒤" 낸다(승인을 기다릴 필요는 없다). 심사 메모에 Unlisted 의도를 적어야 한다 → 2.3에 넣었다 |
| 나이 등급 | F3-11 | 만 14세 이상 결정(262행)과 어긋나지 않게. 문항 답은 302행(계산 9+). **재정의 "Override to Higher Age Rating"은 16+** (480행, 심바 — 302행의 13+를 바꿈. 만 14세 조건을 지키는 가장 낮은 등급). App Store Connect에 넣어 둔 13+(303행)는 F3-11 때 16+로 고친다. 묶음 바 기능으로 다시 본 답 안은 8.6 "나이 등급 문항 답 안"(PO3-07) |
| 앱 설명·부제·스크린샷 | D3-05 | App Store 이름 **"집밥 - 한 주 식단과 장보기"** (301행. 홈 화면·앱 안 이름은 "집밥" 그대로). 부제 **"레시피로 짜고 장보기까지"** (301행, 297행의 "한 주 식단과 장보기를 한 번에"를 바꿈). 스크린샷은 말로 시키기를 뺀 **4장**(297행), 중간(1206 × 2622)·큰(1320 × 2868) 화면 **두 벌**(298행). 설명·프로모션 문구·키워드는 design-v3 44.5 |
| 카테고리 | F3-11 | 주 **음식 및 음료**, 보조 **라이프스타일** (298행, design-v3 44.7 Q5 가) |
| 저작권 (Copyright) | F3-11 | **`2026 집밥`** (298행, design-v3 44.7 Q6 가). 개인 개발자 계정이라 판매자 이름(실명)은 제품 페이지에 따로 보인다(design-v3 44.9) |
| App Store 이름이 저장되지 않을 때 | F3-11 → 리더십 | "집밥" 저장이 막혀 멈추고 물었고(298행 Q7 가대로), 301행으로 위 이름이 정해졌다. 이 이름도 막히면 다시 멈추고 묻는다 |
| 수출 규정(암호화) | F3-11 | `mobile/app.json`에 `ITSAppUsesNonExemptEncryption: false`가 이미 있다 |
| 지원 URL (Support URL) | F3-11 | **`https://jipbap.vercel.app/privacy`** (297행, design-v3 44.7 Q4 가). 처리방침 주소와 같다. Apple 조건 "연락처가 있는 페이지"는 처리방침 9장의 문의 이메일로 채운다. 처리방침 게시(F3-12)가 먼저다 |

---

## 4. 리더십 결정 — 모두 결정됨 (2026-12-02, decisions.md 297·298행)

| # | 결정 | 반영한 곳 |
|---|---|---|
| Q1 | **A** (po 추천대로). Google 로그인 SDK 몫을 privacy manifest대로 넓게 신고한다 | 1.3 (가) User ID·Other Data Types의 Analytics, 1.3 (나), 1.4 |
| Q2 | **a** (po 추천대로). 처리방침 4장 끝을 고쳐 Google 로그인 모듈이 모을 수 있는 정보를 설명한다. 문구 버전은 `2026-12-01` 그대로(심바 결정, 이번 한 번 예외) | `docs/privacy-policy.md` 본문 4장 끝 둘째 줄, 그 문서 "문서 관리"의 문구 버전 예외, 1.5 |
| Q3 | **A** (po 추천대로). 식단·평가·하루 영양 기준은 Health가 아니라 Other User Content | 1.4 첫 줄 |
| Q4 | **A** (po 추천대로). 수동 출시 | 3장 |

같은 결정 묶음에서 3장 몫(D3-05·F3-11)도 정해졌다: 지원 URL `/privacy`, 부제, 스크린샷 4장 두 벌, 카테고리, 저작권, 이름이 막힐 때 멈추고 질문. 모두 3장 표에 넣었다.

<details>
<summary>물을 때의 선택지와 po 추천 (기록)</summary>

| # | 질문 | 선택지 | po 추천과 이유 | 걸리는 곳 |
|---|---|---|---|---|
| Q1 | Google 로그인 SDK 몫을 앱 개인정보에 어디까지 넣나 | A) SDK의 privacy manifest대로 넣는다: Phone Number·Device ID·Other Usage Data 줄을 더하고, User ID·Other Data Types에 Analytics 용도를 더한다 / B) Google 공개 안내 페이지대로: 사용자 ID·IP(대략적 위치)만. 이미 (가)에 있어 표가 바뀌지 않는다 | **A**. manifest는 우리 빌드에 실제로 들어가는 Google의 공식 신고이고, Xcode가 만드는 개인정보 보고서에도 이 값이 나온다. Apple은 SDK 몫도 개발자 책임이라고 한다. 더 넓게 신고해서 생기는 손해는 제품 페이지에 줄이 늘어나는 것뿐이고(Unlisted라 보는 사람도 적다), 좁게 신고했다가 다르면 지침 위반이 된다. B는 표가 깔끔하지만 manifest와 다르게 남는다 | 1.3 (나) |
| Q2 | Q1이 A일 때 처리방침 4장 끝 문장("서비스가 Apple·Google에 내 서비스 이용 정보를 보내지는 않습니다")을 어떻게 하나 | a) 문장을 고친다(예: "Google로 로그인을 고르면, 로그인하는 동안 Google의 로그인 모듈이 Google의 방침에 따라 계정 식별 번호, 접속 IP 주소, 기기·사용 정보를 Google에 보낼 수 있습니다. 서비스의 식단·레시피 등 이용 정보는 보내지 않습니다"). 문구 버전은 그대로 둔다 / b) a처럼 고치고 버전을 올린다(설계 7.1 세 단계: 서버가 두 버전 받기 → 새 버전을 담은 제출 빌드 → 옛 버전 빼기) / c) 고치지 않는다 | **a**. 지금 문장은 "서비스가" 보내지 않는다는 뜻이라 틀렸다고 단정할 수는 없지만, SDK가 기기·사용 정보를 Google로 보낸다면 읽는 사람이 오해할 수 있다. 버전 규칙("누가 이미 동의한 뒤 본문이 바뀌면 올린다")대로면 b인데, 운영에서 승인된 사람은 심바뿐이고(295행) 바뀌는 것이 우리 처리가 아니라 Google 몫의 설명이라 a를 추천한다. 다만 신청자·신청서 전 계정 중 이미 이 버전에 동의한 사람이 있는지는 **미확인**(be가 상태별 계정 수로 확인할 수 있다). b는 처리방침 10장 "바뀐 방침에 다시 동의를 받습니다"를 지키는 길이지만, 이미 승인된 사람에게 다시 동의를 받는 화면이 앱에 있는지 **미확인**이라 일이 더 커질 수 있다. c는 표와 처리방침이 어긋난 채 남는다 | `docs/privacy-policy.md` 4장, F3-12 게시본 |
| Q3 | 식단·평가·하루 영양 기준을 Health로 신고하나 | A) 신고하지 않고 Other User Content로 둔다. 묶음 나(몸 정보)를 시작할 때 Health를 넣는다 / B) 지금 Health로도 신고한다 | **A**. 처리방침이 식단·평가를 건강 정보가 아닌 쪽으로 가정했고(문서 관리 (다), 심바 결정 272행), App Store 표만 Health로 두면 두 문서가 다른 말을 한다. Apple의 Health 정의는 "건강·의료 데이터"이고, 우리 값은 사용자가 정한 식단 계획과 영양 목표다. B는 더 안전해 보이지만 처리방침 (다) 가정을 뒤집는 것과 같아, 하려면 처리방침도 함께 고쳐야 한다 | 1.4 첫 줄 |
| Q4 | 버전 출시 방식 | A) 수동 출시 / B) 자동 출시 | **A**. Unlisted 요청은 심사 제출 뒤에 내고 처리 시점을 우리가 정할 수 없다. 자동 출시면 심사가 먼저 통과했을 때 앱이 일반 목록에 나온다. 그러면 "지인용 앱" 거절 위험(정책 2-1)을 스스로 키운다. 수동이면 Unlisted 승인을 본 뒤 심바가 출시를 누른다 | 3장, F3-11, SB3-01 7번 |

</details>

---

## 5. 처리방침 본문에서 확인한 것

- 처음 초안(2026-12-02 오전)에서는 게시 본문을 고치지 않고 "문서 관리"에 "이 문서와 짝" 메모만 더했다.
- **`[Q2]` a 결정 뒤 본문 4장 끝을 고쳤다 (2026-12-02):**
  - 첫째 줄의 "서비스가 Apple·Google에 내 서비스 이용 정보를 보내지는 않습니다"를 "서비스는 식단·레시피 같은 내 서비스 이용 정보를 Apple·Google에 보내지 않습니다"로 좁혔다.
  - 둘째 줄을 새로 더했다: Google 로그인 모듈이 이름, 이메일 주소, 전화번호, 계정 식별 번호, 기기 식별자, 대략적인 위치(접속 IP 주소), 사용 정보 같은 정보를 모을 수 있고, 로그인 기능과 분석에 쓰며 추적에는 쓰지 않는다고 Google이 밝힌 것. Google 로그인으로 서비스가 받는 것은 이름·이메일·계정 식별 번호뿐이라는 것.
  - 문구 버전은 올리지 않았다(심바 결정 297행, 처리방침 "문서 관리"에 예외로 적음).
- 운영 `/privacy` 페이지는 이 문서를 **빌드 때 읽어 그린다**(`app/privacy/page.tsx` → `data/privacy-policy.ts`가 `docs/privacy-policy.md`를 `readFileSync`, README 5-8). 따로 옮겨 적은 사본이 없어 페이지 코드는 고칠 것이 없다. 고친 문서가 main에 push되어 배포되면 페이지가 바뀐다. 새 줄은 `domain/simple-markdown.ts`가 다루는 `- ` 목록 문법만 쓴다(링크·들여쓴 목록 없음).
- 처리방침과 이 표가 같은 사실을 가리키는지 코드로 다시 본 것:
  - 광고·분석·크래시 SDK 없음: `mobile/package.json` 의존성 32개를 하나씩 봤다. 분석·광고·크래시 수집 패키지는 없다. 데이터를 Google로 보낼 수 있는 것은 `@react-native-google-signin/google-signin`(→ GoogleSignIn iOS 10.1.0)뿐이다.
  - 서버 푸시 없음: `mobile/app.json`의 `expo-notifications`가 `enableRemoteNotifications: false`다. 푸시 토큰을 받는 코드(`getExpoPushTokenAsync`, `getDevicePushTokenAsync`)가 `mobile/src`에 없다.
  - 녹음 없음: `mobile/src`에 마이크·음성 인식 코드가 없다.
  - 클립보드: 문의 이메일·임시 비밀번호를 **복사**만 한다. 읽는 코드(`getStringAsync`)가 없다.

---

## 6. 미확인 (확인 맡김)

| 항목 | 누가 | 어떻게 |
|---|---|---|
| 제출 빌드에 든 모든 SDK의 privacy manifest가 신고한 수집 데이터 (GoogleSignIn 말고 AppAuth·GTMAppAuth·GTMSessionFetcher, Expo 모듈, React Native, **(PO3-06) react-native-webview 14.0.1, 로컬 모듈 `WebDataStore`**, **(PO3-12) 카카오 iOS SDK 2.29.0(KakaoSDKCommon manifest가 번들에 들었는지)·Alamofire 실제 버전**) | fe | EAS 빌드의 archive를 받아 Xcode Organizer의 "Generate Privacy Report"로 보고서(PDF)를 만들고, 1.3 표에 없는 수집 종류가 있으면 po에게 넘긴다. po는 GoogleSignIn의 manifest만 GitHub 원문으로 봤다. **닫음 (2026-12-24, PO3-08 3번)**: 빌드 9 운영 ipa의 manifest 23개로 대조했다(stack-v2 F.16 — EAS가 archive를 주지 않아 PDF 대신). 새 종류 없음(1.5 "빌드 9 개인정보 보고서 대조"). 남은 미확인: `WebDataStore` 몫이 앱 manifest에 드는지, SDWebImage manifest가 없는 까닭과 업로드 경고 메일 유무, 빌드 9의 Alamofire 판 번호 — 모두 App Privacy 답에는 영향 없음 |
| GoogleSignIn SDK가 실제로 Google에 보내는 것 | 확인 길 없음 | manifest는 "모을 수 있다"는 신고다. 실행 중 동작은 보지 않았다 (`[Q1]`의 전제) |
| Better Auth가 `account` 표에 Apple·Google의 ID 토큰 자체를 저장하는지 | be | 저장해도 안의 값은 이름·이메일·계정 번호라 1.3 종류는 바뀌지 않는다. 처리방침 1장 "로그인 수단 정보"의 범위 확인용 |
| 운영에서 문구 버전 `2026-12-01`에 동의한 계정이 심바 말고 있는지 (신청자 포함) | be | **닫음 (2026-12-02)**: 심바가 "동의자가 심바뿐"을 전제로 버전을 올리지 않기로 정했다(297행). po가 운영 DB로 확인한 값은 아니다. 신청자가 있었는지 궁금하면 be가 `wake-db`의 상태별 계정 수 로그로 볼 수 있다 |
| 이미 승인된 사용자에게 바뀐 처리방침을 다시 동의받는 화면이 앱에 있는지 | fe | **닫음**: `[Q2]` b를 고르지 않아 이번에는 필요 없다. 다음에 버전을 올릴 때 다시 본다 |
| 운영 안내 페이지(`/`)에 문의 길이 있어 지원 URL로 쓸 수 있는지 | fe | **닫음**: 지원 URL은 `/privacy`로 정해졌다(297행) |
| 심사 메모의 실제 바이트 수 | F3-11 (fe) | po는 어림만 했다(약 3,450바이트, 301행 이름 문장 포함). App Store Connect가 넘친다고 하면 2.3 안내대로 줄인다. **(PO3-08)** 쓰는 블록은 2.3 "앱 웹뷰가 든 빌드"(빌드 9 고침), **닫음 (2026-12-24, be)**: 실제 LF 3,832 · CRLF 3,860(`wc -c`·python), 4,000 안 |
| 빌드 9 화면 글자 (2.4 웹뷰 대조 표 "빌드 9 글자" 칸의 "코드" 줄) | be (PO3-08 1번) | **닫음 (2026-12-24, be)**: 17개 파일 7183067 뒤 변경 없음(`git diff --stat` 비어 있음), 주요 문구 16개 `git grep` 확인 |
| 심사용 계정의 운영 상태 | 심바(승인 화면)·be(`/api/me`) (PO3-08 2번) | 2.5 끝 "제출 전 확인" |

## 7. 출처 (모두 2026-12-02 확인)

- Apple, App privacy details on the App Store: https://developer.apple.com/app-store/app-privacy-details/ (수집·연결·추적의 뜻, 데이터 종류와 용도, 제3자 SDK, IP 주소, Apple이 모으는 데이터). 페이지에 개정일 표시 없음.
- Apple, App Store Connect Help — App Review information: https://developer.apple.com/help/app-store-connect/reference/app-review-information (Notes 4000바이트, 데모 계정은 로그인 정보 칸, 만료되면 안 됨).
- Apple, Unlisted app distribution: https://developer.apple.com/support/unlisted-app-distribution/ (요청 시점, 심사 메모에 Unlisted 의도를 적을 것). 개정일 표시 없음.
- Apple, Third-party SDK requirements: https://developer.apple.com/support/third-party-SDK-requirements (Xcode가 SDK manifest를 보고서 하나로 묶음). 검색 요약으로 확인했고 본문은 열지 않았다.
- GoogleSignIn-iOS 10.1.0 `PrivacyInfo.xcprivacy`: https://github.com/google/GoogleSignIn-iOS/blob/10.1.0/GoogleSignIn/Sources/Resources/PrivacyInfo.xcprivacy . 버전은 `node_modules/.pnpm/@react-native-google-signin+google-signin@17.0.0…/package.json`의 `GoogleSignInPodVersion: "10.1.0"`.
- Google, Google Sign-In for iOS — App privacy: https://developers.google.com/identity/sign-in/ios/app-privacy . 갱신일 표시 없음.
- 앞선 조사: `docs/v3-research-policy.md` 2장(5.1.1, 5.1.2(i), 2.1) · 2-1장(Unlisted), 2026-12-01.

---

## 8. 묶음 나에서 바꿀 것 (PO3-03 준비, po, 2026-12-07) — 8.1~8.4는 1장으로 옮김 (2026-12-08)

- **옮김 (2026-12-08, po, PO3-03)**: 8.1 → 1.3 (가) 표의 Health·Fitness 줄과 굵은 글, 표 아래 묶음 나 메모. 8.2 → 1.4 첫 줄·Sensitive Info 줄. 8.3 → 1.5 줄 넷, 1.6 미리보기와 User Privacy Choices URL 줄. 8.4 → 1.7. Apple 문서 인용도 1.7로 옮겼다. 옮길 때 더한 것: 1.3 Health 줄에 건강 앱 읽는 범위(허용 기간을 넓히면 365일 다시 읽기, design-v3 51.17, decisions 366행), 1.4 "기기 안에만 있는 것"에 건강 앱 상태 값(`healthAllowedFrom` 포함). 아래 8.1~8.4 원문은 기록으로 둔다.
- **8.5·8.6은 그대로 둔다**: 심사 메모(2.3·2.4)·2.5 표는 F3-11 때 8.5대로 붙여 넣는다. PO3-03에서는 1장만 고쳤다(리더십 지시 2026-12-08).
- 근거: `docs/privacy-policy.md` "묶음 나 초안"(2026-12-07 대조본, 본문 1장에 더할 줄 넷과 민감정보 묶음), `docs/api-v3.md` 8.1·8.2, design-v3 51.1(건강 앱에서 읽는 것), decisions 298행(식단·평가는 Health 아님 — 그대로).
- Apple 문서 (2026-12-07 po가 열어 봄, 모두 개정일 표시 없음):
  - App privacy details on the App Store(https://developer.apple.com/app-store/app-privacy-details/): **Health** = "Health and medical data, including but not limited to data from the Clinical Health Records API, HealthKit API, Movement Disorder API, or health-related human subject research or any other user provided health or medical data". **Fitness** = "Fitness and exercise data, including but not limited to the Motion and Fitness API". **Sensitive Info** = "Such as racial or ethnic data, sexual orientation, pregnancy or childbirth information, disability, religious or philosophical beliefs, trade union membership, political opinion, genetic information, or biometric data".
  - App Store Connect Help, Manage app privacy(https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy): "If your app is currently available on the App Store, make sure your responses reflect the data collected only from that app version." / "If your product page isn't live yet, your responses will be published once your product page goes live." / 고친 뒤 **Publish**를 눌러야 제품 페이지에 나간다.
  - App privacy details(https://developer.apple.com/support/app-privacy-on-the-app-store): "You may update your answers at any time, and you do not need to submit an app update in order to change your answers."
  - App Review Guidelines 2.5.1: "Apps should use APIs and frameworks for their intended purposes and indicate that integration in their app description. For example, … HealthKit should be used for health and fitness purposes and integrate with the Health app." 5.1.3(i) 끝: "You must disclose the specific health data that you are collecting from the device."

### 8.1 1.3 표에 더하거나 고칠 줄 (모두 연결됨 = 예, 추적 = 아니요)

| App Store Connect 종류 | 더하거나 고칠 것 | 처리방침 (초안 → 본문) | 용도 |
|---|---|---|---|
| **새** Health & Fitness > **Health** | 키, 몸무게와 날짜별 몸무게 기록, 골격근량, 체지방률(건강 앱), 직접 넣은 기초대사량과 잰 날, 목표(유지·감량·증량, 양, 기간, 목표 몸무게·날짜), 태어난 해, 계산에 쓰는 성별, **건강 앱(HealthKit)에서 읽은 몸무게·체지방률·키**, 대화 기록의 할 일 목록에 든 몸 정보 값 | 1장 "몸 정보를 넣을 때", "아이폰 건강 앱 연동을 켤 때", "말로 시키기에서 AI가 되물어…" | App Functionality |
| **새** Health & Fitness > **Fitness** | 활동량(3단계), 근력 운동 여부 | 1장 "몸 정보를 넣을 때" | App Functionality |
| Other User Content (고침) | 끝에 더함: **AI 대화 기록**(내가 쓴 말, AI의 답, 할 일 목록과 적용한 줄, 대화를 시작한 때·마지막으로 주고받은 때, 끝난 방식) | 1장 "말로 시키기에서 AI가 되물어 대화가 이어질 때" | 그대로 (App Functionality, Product Personalization) |
| Product Interaction (고침) | "쓴 기능" 목록에 **대화 이어 말하기**(`ai_usage` `assistant_turn`, api-v3 8.1)를 더함 | 1장 "AI 기능을 쓸 때" | 그대로 |
| Other Data Types (고침) | 끝에 더함: **몸 정보 저장 동의·몸 정보 AI 전송 동의 기록**(버전·시각·거둔 시각), **직접 지운 일의 기록**(종류·대화 번호·시각, 90일) | 1장 "몸 정보를 넣을 때", "몸 정보나 대화 기록을 직접 지울 때 자동으로" | 그대로 |

- **태어난 해·계산에 쓰는 성별을 Health에 둔 이유 (po 판단)**: Apple 종류에 나이·성별 칸이 없다. 이 둘은 기초대사량을 계산하는 몸 정보로만 받고(① 동의 안), 처리방침도 민감정보 묶음으로 다룬다. 그래서 몸 정보와 한 줄로 둔다. Other Data Types에 두어도 신고의 크기는 같다(그 종류는 이미 신고함).
- **Fitness를 넣는 이유 (po 판단)**: Fitness 정의가 "Fitness and exercise data, including but not limited to …"라 API에서 온 값만이 아니다. 근력 운동 여부는 운동에 관한 값이고 활동량도 운동 정도를 고른다(48.3 생활 예). 넓게 신고하는 손해는 제품 페이지 줄 하나이고, 좁게 신고했다가 다르면 지침 위반이다(298행 Q1 A와 같은 판단). Apple 문서만으로 "꼭 Fitness다"를 확정하지는 못했다(**미확인**, 정의 문장 해석).
- **대화 기록을 Emails or Text Messages로 두지 않는 이유**: Apple 안내는 그 종류를 "사용자끼리 주고받는 메시지"의 예로 든다. 대화 기록은 사람과 AI의 주고받음이라 Other User Content다(기존 AI 문장과 같은 자리).
- 건강 앱 값은 AI로 가지 않지만 서버(위탁)에 저장하므로 "수집"이다(1.2의 수집 뜻). 기기 안에만 두는 값(`healthLinked` 등 51.3 표)은 1.4 끝 줄처럼 수집이 아니다.

### 8.2 1.4 고칠 줄

| 지금 줄 | 바꿀 것 |
|---|---|
| Health & Fitness > Health, Fitness — "넣지 않는다 … 묶음 나를 시작하면 반드시 Health로 넣는다" | 줄을 지우고 새 줄: **"식단·평가·하루 영양 기준 — Health가 아니라 Other User Content (298행 Q3 그대로). 몸 정보로 계산해 저장한 하루 기준도 사용자가 정한 설정 값이라 같다."** |
| Sensitive Info — "1.4 첫 줄과 같은 가정" | 이유를 바꿈: **"Apple의 Sensitive Info 목록(인종, 성적 지향, 임신·출산, 장애, 종교·신념, 노조, 정치 견해, 유전, 생체 정보)에 드는 것을 받지 않는다. 몸 정보는 Health로 신고한다. 계산에 쓰는 성별(남·여)은 성적 지향이 아니다. 의학 조언 문구의 '임신·수유 중이면'은 안내일 뿐 받지 않는다."** 처리방침의 "민감정보"(한국 법)와 Apple의 Sensitive Info는 다른 말이라 섞지 않는다 |

### 8.3 1.5·1.6 고칠 것

- 1.5 표에 줄 넷: "몸 정보를 넣을 때" → Health, Fitness, Other Data Types(동의 기록) / "아이폰 건강 앱 연동을 켤 때" → Health / "말로 시키기에서 AI가 되물어 대화가 이어질 때" → Other User Content(대화 기록), Health(할 일 목록의 몸 정보 값), Product Interaction(대화 이어 말하기 사용 기록) / "몸 정보나 대화 기록을 직접 지울 때 자동으로" → Other Data Types.
- 1.5 끝 문장 "빠진 줄이 없다 …"는 그대로 맞다(새 줄도 모두 대응).
- 1.6 미리보기 **Data Linked to You**: Contact Info, **Health & Fitness**, Identifiers, User Content, Usage Data, Location, Diagnostics, Other Data. Data Used to Track You·Not Linked는 그대로 없음.
- 1.1 User Privacy Choices URL은 그대로 비운다(①·② 거두기와 대화 기록 지우기도 앱 안 설정에서 된다).

### 8.4 언제, 누가 App Store Connect에 넣나 (심바 손작업)

- **때 — 결정 (심바, decisions 360행): F3-11(App Store 제출) 때 한 번에 바꾼다.** 묶음 나 push 때 App Store Connect 손작업은 없다.
  - 근거: 이 앱의 제품 페이지는 아직 열리지 않았다(F3-11과 Unlisted는 v3 끝으로 미룸 — 리더십 인계 기록 기준, po가 App Store Connect를 직접 보지는 못함). Apple은 "페이지가 열리지 않았으면 페이지가 열릴 때 게시"한다. 제출 전에 다른 묶음이 끝나도 한 번만 넣으면 된다.
  - 만약 그 전에 App Store에 올라간 버전이 생기면: 묶음 나 기능이 든 새 버전을 심사에 낼 때 넣고 Publish한다("이미 App Store에 있으면 그 버전이 모으는 것만"). 옛 버전은 몸 정보·대화 기록을 만들 수 없다(몸 정보 입구 없음, B3-47 뒤 옛 앱은 AI 동의 업데이트 경고, api-v3 8.2).
  - 1장 표(이 문서)는 처리방침 본문과 같은 때(묶음 나 첫 배포 push) 8장대로 고친다. 문서와 App Store Connect 입력의 때가 다르다.
- **순서 (심바, F3-11 때)**: App Store Connect > 앱 > **App Privacy** → Data Types 옆 **Edit** → **Health**, **Fitness** 체크(8.1) → Save → 새 종류마다 용도 **App Functionality**, Linked **예**, Tracking **아니요** → 기존 Other User Content·Product Interaction·Other Data Types는 종류가 그대로라 답을 바꿀 것이 없다(무엇을 넣었는지 문장 칸은 Apple 화면에 없다) → 미리보기가 8.3과 같은지 보고 **Publish**.
- 앱 ID의 HealthKit 기능 켜기는 App Store Connect 일이 아니라 빌드 일이다(SB3-02 6번: 운영 프로파일 대화 모드 빌드).

### 8.5 심사 메모(2.3·2.4)에 더할 것 (F3-11 때 붙여 넣음)

- AI FEATURE 단락 끝에 한 문장 더함:

```
If the AI asks a follow-up question, that conversation is kept for 90 days in 설정 > AI > 대화 기록 (Conversation history), where the user can delete it.
```

- PRIVACY 단락 앞에 새 단락:

```
HEALTH DATA (READ-ONLY)
Optional: 설정 (Settings) > 몸 정보 (Body info) suggests a daily calorie and protein target from height, weight and goals. A separate consent sheet appears before anything is saved. "건강 앱에서 가져오기" (Import from Health) on that screen reads weight, body fat and height from Apple Health. The app never writes to Health and never sends Health data to the AI. Sending saved body info to the AI needs a second, separate consent. The demo account has given neither consent.
```

- 2.4 한국어 대조본: "AI가 되물으면 그 대화는 설정 > AI > 대화 기록에 90일 남고, 거기서 지울 수 있습니다." / "**건강 데이터(읽기만)**: 선택 기능입니다. 설정 > 몸 정보에서 키·몸무게·목표로 하루 칼로리·단백질 기준을 추천합니다. 저장하기 전에 따로 동의 시트가 나옵니다. 그 화면의 '건강 앱에서 가져오기'는 건강 앱의 몸무게·체지방률·키를 읽습니다. 건강 앱에 쓰지 않고, 건강 앱 데이터를 AI로 보내지 않습니다. 저장된 몸 정보를 AI로 보내려면 두 번째 별도 동의가 필요합니다. 데모 계정은 두 동의 모두 하지 않았습니다."
- **바이트**: 더하는 글이 약 750바이트다(어림). 지금 어림 약 3,450바이트와 합치면 4,000을 넘을 수 있다. 넘으면 2.3 안내대로 "MAIN FLOW" 3번 줄부터 줄이고, 그래도 넘으면 PRIVACY 단락을 "The privacy policy is linked on the first screen and in 설정 > 내 계정. No ads, no tracking."로 줄인다. 실제 바이트는 F3-11이 센다.
- 단추 이름("몸 정보", "건강 앱에서 가져오기", "대화 기록")은 명세(48.1, 51.3, 46.1)에서 옮겼다. 제출 빌드의 앱 문구와 다르면 고친다(2.3 끝 메모와 같은 규칙).
- 2.5 표에 줄 둘: **몸 정보 저장 동의(①)** — 하지 않은 채로 둔다 / **몸 정보 AI 전송 동의(②)** — 하지 않은 채로 둔다. 이유: 메모가 "두 동의 모두 하지 않았다"고 적고, 심사자가 동의 시트를 직접 본다. AI 사용 동의는 B3-47로 버전이 올라 이미 동의했어도 다시 나온다.

### 8.6 다른 역할 몫 (po가 고치지 않음, 보고에 올림)

| 무엇 | 누구 | 이유 | 상태 |
|---|---|---|---|
| App Store 설명(design-v3 44.5.4)에 건강 앱 연동 문장 | designer (D3-05 문서) | 지침 2.5.1 "indicate that integration in their app description". 지금 설명에 건강 앱이 없다 | **끝남 (2026-12-07, designer)**: 44.5.4에 새 묶음 "몸 정보와 Apple 건강 앱 (선택)"(읽기만, 쓰지 않음, AI로 보내지 않음). 기록: design-v3 14-app-store.md 머리 "2026-12-07 고침", 44.8 대조 표(2026-12-07 줄 셋). App Store Connect 입력은 F3-11 때(360행) |
| 같은 설명의 "말로 시키기" 문단(보내는 것에 대화·몸 정보), "계정" 문단(지워지는 것에 몸 정보·대화 기록), 몸 정보 기준 추천 문단 | designer | 처리방침·47.7 계정 삭제 문구와 같은 사실로 | **끝남 (2026-12-07, designer)**: 44.5.4 "말로 시키기"(되묻기·대화 기록 90일·몸 정보 두 번째 동의), "하지 않는 일"(48.5 의학 조언 문구), "계정"(몸 정보와 몸무게 기록, AI 대화 기록 지움), 몸 정보 묶음의 기준 추천. 기록은 위 줄과 같음. 2026-12-08 po가 처리방침 초안과 같은 사실인지 다시 봄 |
| 나이 등급 문항의 "Medical/Treatment Information" 답 | F3-11 | 몸 정보 기준 추천이 생겨 다시 본다. 의학 조언 문구(48.5)가 "진단·처방 아님"이라 답을 정하는 근거가 된다 | **답 안 있음 (2026-12-14, po PO3-07)** — 아래 "나이 등급 문항 답 안". 입력은 F3-11 때 심바 |

#### 나이 등급 문항 답 안 (PO3-07, po, 2026-12-14)

**출처 (2026-12-14 po가 열어 봄)**

- Apple, App Store Connect Help — Age ratings values and definitions: https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions (항목 정의, 등급표, 한국 등급표). 개정일 표시 없음, iOS 26 기준 문장이 있음.
- Apple, App Store Connect Help — Set an app age rating: https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating (입력 순서, 재정의). 개정일 표시 없음.
- Apple Developer News, "Updated age ratings in App Store Connect" (2025-07-24): https://developer.apple.com/news/?id=ks775ehf (새 등급 13+·16+·18+, 새 필수 문항 묶음, 마감 2026-01-31).

**원문에서 답을 정하는 데 쓴 문장**

- Medical or Treatment Information: "Content that provides diagnoses or guidance around the management of medical conditions or health and wellness. May include: medication guidance, emergency medical care, or treatment information." 드묾(Infrequent) → 13+ (한국 12+), 잦음(Frequent) → 16+ (한국 15+).
- Health or Wellness Topics: "Content that provides self-care or lifestyle recommendations. May include: calorie tracking, dieting advice, or exercise recommendations." → 9+ (한국 All).
- Unrestricted Web Access: "Users can navigate to any webpage within the app or freely browse the web. May include: embedded browser functionality or browser app." → 16+ (한국 15+).
- User-Generated Content: "broad distribution of content created by users". Messaging and Chat: "Users can directly communicate with one another". Age Assurance: "Mechanism to confirm an individual's age meets the age requirement for accessing specific content or services. May include: declared age range API; age estimation capabilities; age verification via government-issued …". 모두 4+ (한국 All).
- 뉴스: "consider how all features, including AI assistants and chatbot functionality, affect how often sensitive content appears". 도움말: "If your app has a EULA with minimum age requirements that exceed the rating that Apple calculated, you must override to a rating that adheres to the requirements."

**답 안** (302행 답을 이 묶음 기능으로 다시 봄. 바뀐 답은 없다)

| 묶음 | 항목 | 답 안 | 근거 |
|---|---|---|---|
| Medical or Wellness | Medical or Treatment Information | **없음** (302행 그대로) | 진단·약·응급·치료 안내를 주는 화면이 없다. 몸 정보 기준 추천(묶음 나)은 일반 계산식의 하루 칼로리·단백질 제안이고, 늘 48.5 문구 "일반적인 계산식에 따른 참고 제안이며 의학적 진단·처방이 아닙니다. 질환이 있거나 임신·수유 중이면 먼저 의사와 상담해 주세요."가 붙는다(`domain/body-recommendation.ts`). B-2 새 메뉴 추천은 이유 줄에서 건강 효과·의학 표현을 걸러 그 메뉴를 뺀다(`domain/menu-recommendation.ts`, design-v3 59.1). B-6 포장지 사진은 영양성분표 숫자를 읽어 재료 영양 칸을 채울 뿐이다. 말로 시키기(AI)는 할 일 목록으로 답하고, 몸무게 변화 답은 서버가 짓는다(api-v3 18장) — 뉴스의 "AI assistants" 문장에 대한 근거 |
| Medical or Wellness | Health or Wellness Topics | **예** (302행 그대로) | 정의의 예 "calorie tracking, dieting advice, exercise recommendations"에 든다: 끼니별 칼로리·단백질 목표와 벗어남 경고, 몸 정보 기준 추천과 기초대사량 경고, 감량·증량 목표, 몸무게 기록, 활동량·근력 운동 입력. 9+ |
| Capabilities | Unrestricted Web Access | **아니요** (302행 그대로, 묶음 라 웹뷰로 다시 봄) | 앱 웹뷰는 쿠팡(`*.coupang.com`) 밖 https 메인 프레임 이동과 다른 앱 스킴을 취소한다(398행, F3-46 4번). "any webpage … freely browse the web"이 아니다. 걱정은 아래 |
| Capabilities | User-Generated Content / Messaging and Chat / Social media / Advertising / Shared Location | **모두 아니요** (302행 그대로) | 레시피·사진·대화 기록은 본인만 본다(남에게 퍼지지 않음). 말로 시키기는 사람과 AI 사이라 사용자끼리 소통이 아니다. 광고·위치 공유 없음 |
| In-App Controls | Parental Controls / Age Assurance | **모두 아니요** (302행 그대로) | 신청 때 "만 14세 이상입니다" 확인 칸은 가입 조건의 본인 확인이고, 정의의 연령 확인 장치(declared age range API·추정·신분증)가 아니다(po 판단). 골라도 등급은 4+라 결과는 같다 |
| 그 밖 (Mature Themes, Sexuality or Nudity, Violence, Chance-Based Activities) | 모든 항목 | **없음·아니요** (302행 그대로) | 식단·레시피·장보기 앱이다. 레시피 재료 "맛술" 같은 조리용 술은 술 사용 묘사로 보지 않았다(po 판단, Apple 문서에 예 없음) |

- **결과**: Apple 계산 **9+** (Health or Wellness Topics). 문항 답으로 등급이 바뀌는 것은 없다(PO3-07 2번). **"Override to Higher Age Rating"은 16+** (480행, 심바 — 302행의 13+를 바꿈). 이미 넣어 둔 13+(303행)는 F3-11 때 16+로 고친다.
- **규제 의료기기 신고**: Apple 안내는 EU/EEA·영국·미국에 내는 앱 가운데 Health & Fitness·Medical 카테고리이거나 Medical "Frequent"인 앱에 요구한다. 한국만 출시(262행), 카테고리 음식 및 음료·라이프스타일(298행), Medical 없음이라 해당하지 않는다고 본다(검색 요약으로 확인, 해당 도움말 본문은 열지 않음).

**재정의 결정 — 16+ (480행, 심바, 2026-12-14)**: 도움말의 "must override to a rating that adheres to the requirements"대로, 만 14세 가입 조건을 지키는 가장 낮은 등급 16+로 한다(14+ 단계 없음). 302행은 가장 가까운 13+를 골랐었다. 스크린 타임 제한을 건 14~15세는 내려받을 수 없게 되지만 초대제라 영향이 작다. 고르지 않은 안: 13+ 그대로.

**미확인**

- App Store Connect 화면의 문항 문구와 선택지 낱말(None/Infrequent/Frequent, Yes/No). Apple 도움말에는 묶음 이름과 정의만 있고, 화면은 po가 볼 수 없다. Health or Wellness Topics가 예/아니요인지 빈도인지도 문서로는 확인하지 못했다(등급표에 빈도 없이 나옴). F3-11 때 심바 화면으로 대조한다.
- 전체 등급 16+가 한국 App Store에서 어떤 값(All·12+·15+·19+)으로 보이는지. 한국 등급표는 내용 항목별로만 적혀 있다(16+로 가는 항목들이 한국에서는 15+라 15+로 보일 것으로 보지만 문서로 확인하지 못함).
- 쿠팡 안에서는 자유롭게 다닐 수 있다. 심사자가 이 웹뷰를 Unrestricted Web Access로 볼지는 문서로 알 수 없다. 그렇게 보면 계산이 16+(한국 15+)인데, 재정의도 16+라 결과 등급은 같다.
