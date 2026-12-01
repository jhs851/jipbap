// 캡처 묶음 account-entry: 승인 대기 계정을 서버에 바로 만든다 (앱의 신청서 보안 칸은 iOS 강한 비밀번호 제안이 Maestro 입력을 가로챈다).
// 앱과 같은 요청이다 (POST /api/auth/sign-up/email, api-v3 3.1). 동의 버전은 domain/account.ts의 TERMS_VERSION.
const response = http.post("http://127.0.0.1:3100/api/auth/sign-up/email", {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: output.email,
    password: "capture-pass-1",
    name: "캡처",
    age14: true,
    termsVersion: TERMS_VERSION,
  }),
});
output.signUpStatus = response.status;
