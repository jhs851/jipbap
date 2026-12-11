/**
 * 두 계정 섞임 회귀 검사(scripts/mixing-e2e/run.ts)가 부르는 주소 표 (QA3-01, docs/qa-report-v3.md 3절).
 *
 * 열쇠는 `메서드 app/api 아래 폴더`(예: "PUT meals/[date]/[slot]/recipe")다. 값은 둘 중 하나다.
 * - "call": 섞임 검사가 이 주소를 실제로 부른다. 검사 끝에 부르지 않은 "call" 주소가 있으면 실패한다 (run.ts).
 * - { skip: 이유 }: 부르지 않는다. 사용자 번호를 받지 않거나 사용자 데이터를 읽지 않는 주소만 둔다.
 *
 * app/api의 route.ts와 이 표가 어긋나면 endpoints.test.ts(표준 검사의 vitest)가 실패한다.
 * 새 주소를 만들면 여기에 한 줄을 더하고, "call"이면 check.ts의 Y 공격·Z 거절·훑기 중 맞는 곳에서 부른다.
 */
export type EndpointPlan = "call" | { skip: string };

export const ENDPOINTS: Record<string, EndpointPlan> = {
  // 식단
  "GET weeks/[weekStart]/plan": "call",
  "POST weeks/[weekStart]/plan/confirm": "call",
  "POST weeks/[weekStart]/plan/regenerate": "call",
  "PUT meals/[date]/[slot]/recipe": "call",
  "PUT meals/[date]/[slot]/out": "call",
  "DELETE meals/[date]/[slot]/out": "call",
  "PUT meals/[date]/[slot]/rating": "call",
  "GET meals/[date]/[slot]/leftover": "call",
  "PUT meals/[date]/[slot]/leftover": "call",
  "DELETE meals/[date]/[slot]/rating": "call",
  // 장보기
  "GET weeks/[weekStart]/shopping-list": "call",
  "PUT weeks/[weekStart]/shopping-checks/[ingredientId]": "call",
  // 기억해 둔 일정
  "GET weeks/[weekStart]/remembered-meals": "call",
  "GET remembered-meals": "call",
  "DELETE remembered-meals/[date]/[slot]": "call",
  // 레시피·재료
  "GET recipes": "call",
  "POST recipes": "call",
  "GET recipes/[recipeId]": "call",
  "PUT recipes/[recipeId]": "call",
  "PUT recipes/[recipeId]/active": "call",
  "PUT recipes/[recipeId]/hidden": "call",
  "GET recipes/trash": "call",
  "DELETE recipes/[recipeId]": "call",
  "GET recipes/[recipeId]/hide-preview": "call",
  "POST recipes/nutrition-estimate": "call",
  "POST recipes/disliked-check": "call",
  "GET ingredients": "call",
  "GET staples": "call",
  "POST staples": "call",
  "PUT staples/[ingredientId]": "call",
  "PUT ingredients/[ingredientId]/coupang-product": "call",
  "DELETE ingredients/[ingredientId]/coupang-product": "call",
  // 이름 없는 저장한 상품에 처음 담을 때 이름 기억 (묶음 라 B3-55 3번, 앱 세션만)
  "POST ingredients/[ingredientId]/coupang-product/name": "call",
  // 재료 관리: 목록·재료 하나·지우기·단위 바꾸기 (묶음 바 B3-67·B3-68)
  "GET ingredients/manage": "call",
  "GET ingredients/[ingredientId]": "call",
  "DELETE ingredients/[ingredientId]": "call",
  "GET ingredients/[ingredientId]/delete-preview": "call",
  "GET ingredients/[ingredientId]/unit-preview": "call",
  "PUT ingredients/[ingredientId]/unit": "call",
  // 사진으로 영양 채우기 (묶음 바 B3-70 7번: 섞임 해당 없음)
  "POST ingredients/nutrition-photo": {
    skip: "번호를 받지 않고 사진과 단위만 받는다. 사용자 데이터를 읽지도 저장하지도 않는다(AI 사용량 한 줄만). api-v3 15.5",
  },
  // 설정
  "GET settings": "call",
  "PUT settings": "call",
  "PUT settings/disliked-ingredients": "call",
  "PUT settings/nutrition-extra": "call",
  "PUT settings/rating-reminders": "call",
  // 대화 입력
  "POST assistant/proposals": "call",
  "POST assistant/proposals/apply": "call",
  // 대화 기록 (B3-37)
  "GET conversations": "call",
  "DELETE conversations": "call",
  "GET conversations/[conversationId]": "call",
  "DELETE conversations/[conversationId]": "call",
  // 되묻기 대화 (B3-38)
  "POST conversations/[conversationId]/messages": "call",
  "POST conversations/[conversationId]/end": "call",
  // 계정
  "GET me": "call",
  "POST me/ai-consent": "call",
  "DELETE me/ai-consent": "call",
  // 몸 정보 동의 둘 (B3-40). B3-47 전에는 받는 버전이 없어 동의는 거절된다
  "POST me/body-storage-consent": "call",
  "DELETE me/body-storage-consent": "call",
  "POST me/body-ai-consent": "call",
  "DELETE me/body-ai-consent": "call",
  // 말로 시키기 기록 동의 (묶음 바 B3-75). D3-38 전에는 받는 버전이 없어 운영·개발에서는 거절되고, E2E는 시험 버전을 받는다
  "POST me/assistant-log-consent": "call",
  "DELETE me/assistant-log-consent": "call",
  // 몸 정보·몸무게 기록 (B3-41)
  "GET body-profile": "call",
  "PUT body-profile": "call",
  "GET weight-records": "call",
  "PUT weight-records/[date]": "call",
  "DELETE weight-records/[date]": "call",
  // 건강 앱 값 받기 (B3-46)
  "POST weight-records/health": "call",
  // 공식 추천·다시 계산 (B3-43)
  "GET body-profile/recommendation": "call",
  "POST body-profile/recommendation/apply": "call",
  "POST me/application": {
    skip: "번호를 받지 않고 부른 사람 자신의 신청서만 쓴다 (승인된 사람은 already_applied). qa-report-v3 3절",
  },
  "POST me/apple-authorization": {
    skip: "번호를 받지 않고 부른 사람 자신의 Apple 로그인 수단에만 쓴다. E2E에는 Apple 키가 없다",
  },
  // 관리자
  "GET admin/applicants": "call",
  "POST admin/applicants/[userId]/approve": "call",
  "POST admin/applicants/[userId]/reject": "call",
  "GET admin/users": "call",
  "PUT admin/users/[userId]/features": "call",
  "POST admin/users/[userId]/temporary-password": "call",
  // 쿠팡 위험 안내 동의 (앱). 확장 연결 코드·토큰 주소는 라-4(B3-53)로 없어졌다
  "POST extension/auto-cart-consent": "call",
  // 예약 작업
  "GET cron/sunday-draft": "call",
  "GET cron/wake-db": {
    skip: "DB에 select 1만 한다. 사용자 데이터를 읽지 않는다",
  },
  // 로그인 라이브러리 (가입·로그인·계정 삭제를 이 검사가 부른다)
  "GET auth/[...all]": {
    skip: "Better Auth 주소 묶음. 이 검사는 POST(가입·로그인·계정 삭제)만 쓴다. 세션 확인은 scripts/auth-smoke",
  },
  "POST auth/[...all]": "call",
  // 세션 없이 열린 주소
  "GET today": {
    skip: "서버의 오늘 날짜만 돌려준다. 사용자 데이터를 읽지 않는다",
  },
  "GET week-to-show": {
    skip: "오늘에서 보여 줄 주만 계산한다. 사용자 데이터를 읽지 않는다",
  },
  "GET [...path]": { skip: "없는 주소의 404 unknown_endpoint" },
  "POST [...path]": { skip: "없는 주소의 404 unknown_endpoint" },
  "PUT [...path]": { skip: "없는 주소의 404 unknown_endpoint" },
  "PATCH [...path]": { skip: "없는 주소의 404 unknown_endpoint" },
  "DELETE [...path]": { skip: "없는 주소의 404 unknown_endpoint" },
};

/** "PUT /api/meals/2026-12-10/lunch/recipe?x" → "PUT meals/[date]/[slot]/recipe". 표에 맞는 열쇠가 없으면 null */
export function endpointKeyOf(method: string, path: string): string | null {
  const segments = path
    .split("?")[0]
    .replace(/^\/api\//, "")
    .split("/");
  let best: { key: string; score: number } | null = null;
  for (const key of Object.keys(ENDPOINTS)) {
    const [keyMethod, dir] = key.split(" ");
    if (keyMethod !== method) continue;
    const pattern = dir.split("/");
    const catchAll = pattern.at(-1)?.startsWith("[...") === true;
    const fixed = catchAll ? pattern.slice(0, -1) : pattern;
    if (
      catchAll
        ? segments.length < fixed.length + 1
        : segments.length !== fixed.length
    )
      continue;
    if (!fixed.every((part, i) => part.startsWith("[") || part === segments[i]))
      continue;
    // 고정 칸이 많이 맞는 주소가 이긴다 (예: "recipes/nutrition-estimate"가 "recipes/[recipeId]"보다 먼저)
    const score =
      fixed.filter((part) => !part.startsWith("[")).length * 2 +
      (catchAll ? 0 : 1);
    if (best === null || score > best.score) best = { key, score };
  }
  return best?.key ?? null;
}
