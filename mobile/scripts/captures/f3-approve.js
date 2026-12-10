// 캡처 묶음 f3-new-user: 앱이 승인 대기를 본 뒤 E2E 관리자로 그 사람(EMAIL)을 승인한다 (api-v3 3.2, 앱의 사용자 관리와 같은 요청).
// 관리자 비밀번호는 db/e2e/account.ts의 개발 전용 값이다.
const base = "http://127.0.0.1:3100";
const headers = {
  "Content-Type": "application/json",
  "expo-origin": "jipbap://",
};
const signIn = http.post(`${base}/api/auth/sign-in/email`, {
  headers: headers,
  body: JSON.stringify({
    email: "e2e@example.com",
    password: "e2e-dev-password-1234",
  }),
});
const cookie = String(signIn.headers["set-cookie"]).split(";")[0];
const list = json(
  http.get(`${base}/api/admin/applicants`, {
    headers: { Cookie: cookie, "expo-origin": "jipbap://" },
  }).body,
);
const found = list.view.filter((applicant) => applicant.email === EMAIL)[0];
const approved = http.post(
  `${base}/api/admin/applicants/${found.userId}/approve`,
  {
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      Cookie: cookie,
    },
    body: "{}",
  },
);
output.approveStatus = approved.status;
