/** 가짜 서버의 JSON 응답 (testing/fake-server.ts와 화면별 가짜 API가 함께 쓴다) */
export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
