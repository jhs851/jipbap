/**
 * 가짜 AI가 받은 요청을 글자 하나로 (docs/api-v3.md 8.8 "테스트에서 가짜 AI가 받은 요청 보기", B3-40 4번·B3-44 4·5번·B3-46 7번).
 *
 * 가짜 askModel(vi.fn)이 받은 `{ system, tools, messages }`를 모두 JSON으로 이어 붙인다. 테스트는 이 글자에
 * 보내면 안 되는 값(건강 앱 몸무게, 거둔 ② 뒤의 몸 정보 등)이 **없음**과, 같은 경우 보내도 되는 값이 **있음**(검사가 헛돌지 않음)을 함께 본다.
 */
export function sentToAi(requests: readonly unknown[]): string {
  return requests.map((request) => JSON.stringify(request)).join("\n");
}
