# v3 조사: 공개 운영의 법·정책 (po)

- 작성: po, 2026-12-01. 근거: `docs/decisions.md` 261행(Q-V3-1 공개한다). 리더십 배정: po가 개인정보보호법, App Store 심사 지침, 쿠팡 이용약관, Chrome 웹 스토어 정책을 웹으로 조사한다.
- 조사 날짜: 모든 원문은 **2026-12-01**에 열어 확인했다. 원문을 열지 못한 것은 **미확인**으로 표시했다.
- po는 법률 판단을 하지 않는다. 아래 "우리에게 생기는 일"은 문구와 기능을 맞대 본 것이고, 공개 전에 필요하면 전문가 확인을 받는다 (Q-V3-P8).
- 이어 쓰는 자료: `docs/v2-plan.md` 6.1~6.3(쿠팡 약관·Chrome 정책, 2026-11-29), 12장(공개할 때 할 일). 이 문서는 그것을 공개 기준으로 다시 본 것이다.

---

## 1. 한국 개인정보 보호법

출처: 국가법령정보센터 영문·국문 법령(한국법제연구원 제공 대역본), 개인정보 보호법 최신 개정 법률 제21445호(2026-03-10) 기준 화면. 시행일은 화면에 표시되지 않아 **미확인**.

| 조항 | 원문 (발췌) | 우리에게 생기는 일 |
|---|---|---|
| 민감정보 처리 제한 (제23조 제1항) | 1호 "정보주체에게 제15조제2항 각 호 또는 제17조제2항 각 호의 사항을 알리고 다른 개인정보의 처리에 대한 동의와 별도로 동의를 받은 경우", 2호 "법령에서 민감정보의 처리를 요구하거나 허용하는 경우" | 건강 정보는 민감정보다(제23조). **몸 정보(N1)·건강 앱 데이터는 가입 동의와 따로 받는 별도 동의**가 필요하다. 먹은 식단·평가가 "건강 정보"에 드는지는 **미확인 — 개인정보보호위원회 해설서 확인 필요** |
| 만 14세 미만 (제22조의2 제1항) | "만 14세 미만 아동의 개인정보를 처리하기 위하여 이 법에 따른 동의를 받아야 할 때에는 그 법정대리인의 동의를 받아야 하며, 법정대리인이 동의하였는지를 확인하여야 한다." | 가입을 만 14세 이상으로 제한하거나, 법정대리인 동의 절차를 둔다 (Q-V3-P5) |
| 국외 이전 (제28조의8 제1항) | 1호 "정보주체로부터 국외 이전에 관한 별도의 동의를 받은 경우", 3호 "정보주체와의 계약의 체결 및 이행을 위하여 개인정보의 처리위탁ㆍ보관이 필요한 경우로서" 가) 처리방침에 공개하거나 나) 전자우편 등으로 알린 경우. 그 밖에 법률·조약, 인증, 보호수준 인정 | AI 호출(Anthropic, 미국)은 사용자의 문장·식단·몸 정보를 미국으로 보낸다. Vercel 함수의 실행 지역은 **미확인 — be 확인**. 서비스 제공에 필요한 위탁이면 3호(처리방침 공개)로 될 수 있으나, 건강 정보가 함께 가면 별도 동의를 받는 쪽이 안전하다 (po 의견, 판단은 전문가) |
| 처리방침 공개 (제30조 제1항) | 처리 목적, "개인정보의 처리 및 보유 기간", 제3자 제공, 파기 절차, 처리 위탁, "정보주체와 법정대리인의 권리ㆍ의무 및 그 행사방법", 보호책임자 연락처 등 | 처리방침 문서를 쓴다. 국외 이전·민감정보 관련 기재 사항이 2024년 3월 시행령 개정으로 늘었다는 해설이 있다 (법률사무소 해설, 원문 시행령 31조는 **미확인**) |
| 보호책임자 (제31조 제1항) | "개인정보처리자는 개인정보의 처리 및 보호에 관한 업무를 총괄해서 담당할 개인정보 보호책임자를 지정하여야 한다." 시행령이 정한 규모 아래는 예외가 있다 | 개인 운영이면 예외 대상일 수 있다 (**미확인 — 시행령 기준 확인 필요**). 예외여도 문의 창구는 처리방침에 둔다 |
| 파기 (제21조 제1항) | "그 개인정보가 불필요하게 되었을 때에는 지체 없이 그 개인정보를 파기하여야 한다." | 계정 삭제 때 그 사용자 데이터를 지운다. 백업(GitHub Actions 암호화 백업 90일, 259행)에 남은 데이터의 처리도 처리방침에 적는다 |
| 처리 정지·동의 철회 (제37조 제1항) | "정보주체는 개인정보처리자에 대하여 자신의 개인정보 처리의 정지를 요구하거나 개인정보 처리에 대한 동의를 철회할 수 있다." | 몸 정보·건강 앱 연동은 동의를 철회하면(설정에서 끄기) 그 데이터를 지우거나 쓰지 않는다 |

**적용 대상**: 이 법은 영리 여부와 관계없이 "개인정보처리자"에 적용된다는 것이 일반적인 해설이다. 개인이 운영하는 무료 서비스도 적용되는지에 대한 법 원문 확인은 **미확인 — 공개 전 전문가 확인** (v2-plan 12.2에서 이어진 질문).

---

## 2. App Store 심사 지침 (App Review Guidelines)

출처: [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (2026-12-01 확인, 페이지에 개정일 표시 없음). 5.2 이후 일부는 읽지 못했다.

| 조항 | 원문 (발췌) | 우리에게 생기는 일 |
|---|---|---|
| 4.8 Login Services | 소셜 로그인으로 주 계정을 만들면 "must also offer as an equivalent option another login service" (이름·이메일만 수집, 이메일 숨기기 가능, 동의 없는 광고 추적 없음). 예외: "Your app exclusively uses your company's own account setup and sign-in systems." | 이메일 + 비밀번호(자체 계정)만 쓰면 Apple 로그인이 필수가 아니다. Google 로그인 등을 넣으면 Apple 로그인 같은 것을 함께 둔다 (Q-V3-P3) |
| 5.1.1(i) 처리방침 | "All apps must include a link to their privacy policy in the App Store Connect metadata field and within the app" + 수집 데이터·용도, 제3자도 같은 보호, 보관·삭제 정책과 철회·삭제 요청 방법 | 처리방침 링크를 앱 안(설정 등)과 App Store Connect에 둔다 |
| 5.1.1(v) 계정 삭제 | "If your app supports account creation, you must also offer account deletion within the app." | 앱 안에 계정 삭제를 둔다 (웹 안내가 아니라 앱 안) |
| 5.1.2(i) 제3자 AI | "You must clearly disclose where personal data will be shared with third parties, including with third-party AI, and obtain explicit permission before doing so." | 대화 입력·레시피 초안·일요일 판정이 Anthropic으로 데이터를 보낸다. 처음 AI 기능을 쓸 때 명시적 동의 화면이 필요하다. 일요일 초안의 싫어하는 재료 판정(서버 예약 작업)도 사용자 문장을 보내므로 같은 동의에 포함한다 |
| 5.1.3 건강 | (i) HealthKit 등에서 얻은 데이터를 광고·마케팅 등에 쓰거나 제3자에게 주지 말 것, "only with permission", 수집하는 건강 데이터를 밝힐 것. (ii) "Apps must not write false or inaccurate data into HealthKit … and may not store personal health information in iCloud." | 건강 앱에서 읽은 몸무게를 AI(제3자)에 보내도 되는지가 걸린다. "건강 관리 개선" 목적이고 허락을 받으면 되는 것으로 읽히나 **미확인 — 공개 전 원문 전체와 Apple 문의로 확인**. 건강 앱에 쓰기를 하면 추정값은 쓰지 않는다 (fe9 R-3와 같음) |
| 1.2 사용자 생성 콘텐츠 | 콘텐츠를 만들거나 공유하는 앱(AI 콘텐츠 생성 앱 포함)은 걸러 내기, 신고, 차단, 연락처 공개가 필요 | 레시피 풀 공유(V3-5)를 하면 해당한다. 공유하지 않으면 AI 레시피 초안이 본인에게만 보여 해당 여부가 낮다 (**미확인**) |
| 4.7 (챗봇 등) | 5.1을 따를 것, 사용자 동의 없이 데이터·권한을 넘기지 말 것 | 대화형 AI(N3)는 5.1.2(i) 동의로 함께 해결 |
| 2.1 데모 계정 | 로그인이 있으면 심사용 데모 계정 정보 | v2-plan 12.1과 같다. 가입을 열면 심사자가 직접 가입할 수도 있다 |

---

## 3. 쿠팡 이용약관

- **원문 확인 실패**: `https://www.coupang.com/np/policies/terms`를 2026-12-01에 다시 열었으나 HTTP 403이었다 (2026-11-29와 같음). 검색 결과도 자동화 금지 조항 원문을 보여 주지 않았다. **미확인 — 심바가 브라우저로 원문을 열어 대조할 것을 권함** (v2에서는 Q3 B로 대조 없이 진행했다).
- 이미 아는 것 (v2-plan 6.1, 검색 엔진 발췌, 2026-11-29): 서비스 이용 정책이 "쿠팡이용약관 제12조 제2항에 따라 금지되는 회원의 행위"를 예시하고, "회사의 사전 승인 또는 협의 없이 로봇, 스파이더, 스크레이퍼 또는 기타 자동화된 수단을 이용하여 회사의 사이버몰에 액세스하는 것"이 금지 행위로 요약되며, 위반 회원(연관 계정 포함)은 이용 종료·제한까지 받을 수 있다. 2026-09-03 시행 개정에서 자동화 프로그램 금지를 명확히 했다는 보도가 있다 (이데일리, 2026-08-04).
- **우리에게 생기는 일 (공개 기준)**: 확장의 "모두 담기"(decisions.md 220행)는 상품 화면을 열고 수량 칸을 채우고 "장바구니 담기"를 누른다. v2에서는 심바 본인 계정의 위험으로 받아들였다 (Q3·Q4·220행). **외부에 배포하면 그 위험이 다른 사용자의 쿠팡 계정으로 번진다** (v2-plan 12.3). 또 다른 사람이 쓰도록 배포하는 것은 "회사의 사전 승인 또는 협의 없이" 자동화 수단을 퍼뜨리는 일이라 위반 판단 가능성이 본인 사용보다 높다고 본다 (po 의견).
  - 선택지는 Q-V3-P7: 확장을 외부 배포하지 않음 / 자동화 없는 기능만 배포(목록·검색 열기) / 쿠팡과 협의 / 그대로 배포.

---

## 4. Chrome 웹 스토어 정책

출처: [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies) (2026-12-01 확인, 개정일 표시 없음, "Chrome Web Store policies are subject to change").

| 조항 | 원문 (발췌) | 우리에게 생기는 일 |
|---|---|---|
| 한 가지 목적 | "An extension must have a single purpose that is narrow and easy to understand." | 집밥 장보기 목록을 쿠팡에서 담는 한 목적이라 맞는 것으로 본다 |
| 사용자 데이터 | "If your Product handles any user data, then you must post an accurate and up to date privacy policy." 수집·사용·공유와 받는 쪽을 밝힐 것 | 확장도 장보기 목록·계정 정보를 다루므로 처리방침이 필요하다 (앱과 같은 문서로 가능) |
| 제한된 사용 | "You must limit your use of the data to the practices you disclosed." | 쿠팡 탭 주소만 읽는다는 v2 설계(Q-EXT4)와 맞다 |
| 공개와 동의 | 설치 전에 "Prominently disclose what user data will be collected and how it will be used", "the user's affirmative and informed consent" | 스토어 설명과 첫 실행에 공개·동의 화면 |
| 허락 없는 접근 | "Do not facilitate unauthorized access to content on websites, such as circumventing paywalls or login restrictions." | 로그인 우회는 하지 않으므로 직접 해당하지 않는 것으로 읽힌다. 다른 사이트 약관을 지키라는 직접 문장은 정책에 없다 (v2-plan 6.3과 같음) |
| 사용자 대신 보내기 | "We don't allow extensions that send messages on behalf of the user without giving the user the ability to confirm" | "모두 담기"는 메시지 보내기는 아니지만, 누르기 전 확인 단계(F2-41)를 두고 있어 같은 취지에 맞춘다 |
| 제휴 링크 | "Related user action is required before the inclusion of each affiliate code, link, or cookie." | 쿠팡 파트너스(V3-6)를 붙인다면 해당 |
| 등록비 | 이 문서에는 없다 | 1회 등록비가 있다는 안내(v2-plan 6.3)는 있었으나 금액 **미확인** |

---

## 5. 정리: 공개 전에 꼭 있어야 하는 것

1. 개인정보 처리방침 (앱 안 링크, App Store Connect, Chrome 웹 스토어, 운영 주소 안내 페이지). 민감정보(몸 정보)·국외 이전(AI, 미국)·보관 기간·파기·백업·문의 창구를 담는다.
2. 가입 동의 + **몸 정보 별도 동의** + **AI로 데이터를 보낸다는 명시적 동의** (개인정보 보호법 제23조, App Store 5.1.2(i)).
3. 앱 안 계정 삭제 (App Store 5.1.1(v)), 삭제 때 데이터 파기 (제21조).
4. 만 14세 미만 처리 방법 (제22조의2).
5. 쿠팡 확장 외부 배포 여부 결정 (3장).
6. 심사용 데모 계정 (2.1).

## 6. 미확인 목록 (조사 맡김)

| 항목 | 누가 | 어떻게 |
|---|---|---|
| 개인이 운영하는 무료 서비스에 개인정보 보호법 의무가 그대로 적용되는지, 보호책임자 지정 예외 기준 (시행령) | po | 개인정보보호위원회 해설서·시행령 원문. 필요하면 전문가 확인 (Q-V3-P8) |
| 먹은 식단·평가가 "건강에 관한 정보"(민감정보)에 드는지 | po | 개인정보보호위원회 해설서 |
| Vercel 함수 실행 지역(국외 이전 여부), Anthropic 데이터 보관 정책 | be2 | Vercel 프로젝트 설정, Anthropic 약관 |
| HealthKit 데이터를 제3자 AI에 보내는 것이 5.1.3에 맞는지 | po·fe9 | 심사 지침 원문 전체, Apple 문의 |
| 쿠팡 이용약관 자동화 금지 조항 원문과 시행일 | 심바 (브라우저) | 쿠팡 약관 페이지가 자동 요청에 403 |
| Chrome 웹 스토어 등록비 금액 | fe | 개발자 등록 화면 |
| 유료로 하면 통신판매업 신고·App Store 인앱 결제 의무 | po | 전자상거래법, App Store 3.1 (Q-V3-P1이 유료일 때만) |
| 공개 서비스를 Vercel Hobby로 돌려도 되는지 (상업적 이용 제한). Supabase 무료의 멈춤·백업 없음은 be2 R-5로 확인됨 | be2 | Vercel 요금제 약관 (Q-V3-P10) |
| 개인으로 등록한 Apple Developer 계정이면 App Store에 개인 실명이 판매자로 보이는지 | po | Apple 개발자 등록 안내 |
| 지운 계정의 데이터가 암호화 백업에 90일 남는 것이 파기 의무(제21조)에 맞는지 | po → 법률 확인 | 해설서, Q-V3-P8 (be2 R-5에서 넘어옴) |

## 7. 출처 (2026-12-01 확인)

- [개인정보 보호법 (한국법제연구원 국문·영문 대역, 법률 제21445호)](https://elaw.klri.re.kr/kor_service/lawViewMultiContent.do?hseq=75275) — 제21조, 제22조의2, 제23조, 제28조의8, 제30조, 제31조, 제37조
- [개정 개인정보 처리방침 작성 방법 (로톡)](https://www.lawtalk.co.kr/posts/85853), [신&김 뉴스레터](https://shinkim.com/kor/media/newsletter/pdf/2371) — 2024년 시행령 개정 해설. **검색 결과의 요약으로만 봤고 본문은 열지 않았다** (2차 자료, 시행령 원문은 미확인)
- [App Review Guidelines (Apple)](https://developer.apple.com/app-store/review/guidelines/) — 1.2, 2.1, 4.7, 4.8, 5.1.1, 5.1.2, 5.1.3
- [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies)
- [쿠팡 이용약관](https://www.coupang.com/np/policies/terms) — 403, 열지 못함. 앞선 발췌는 `docs/v2-plan.md` 6.1·6.5
