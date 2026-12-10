// F3-26 7번: 대화 중에 E2E 관리자(e2e@example.com, 흐름이 로그인한 그 사람)가 자기 AI를 끈다 (api-v3 3.2, 앱의 사용자 관리와 같은 요청).
// 관리자 비밀번호는 db/e2e/account.ts의 개발 전용 값이다. 다음 흐름은 시작 상태 스크립트가 DB를 지우므로 되돌리지 않는다.
const base = "http://127.0.0.1:3100";
const origin = { "expo-origin": "jipbap://" };
const signIn = http.post(`${base}/api/auth/sign-in/email`, {
  headers: { "Content-Type": "application/json", "expo-origin": "jipbap://" },
  body: JSON.stringify({
    email: "e2e@example.com",
    password: "e2e-dev-password-1234",
  }),
});
const cookie = String(signIn.headers["set-cookie"]).split(";")[0];
const users = json(
  http.get(`${base}/api/admin/users`, {
    headers: { Cookie: cookie, "expo-origin": origin["expo-origin"] },
  }).body,
);
const self = users.view.filter((user) => user.isSelf)[0];
const turnedOff = http.put(`${base}/api/admin/users/${self.userId}/features`, {
  headers: {
    "Content-Type": "application/json",
    "expo-origin": "jipbap://",
    Cookie: cookie,
  },
  body: JSON.stringify({ aiEnabled: false }),
});
output.aiOffStatus = turnedOff.status;
