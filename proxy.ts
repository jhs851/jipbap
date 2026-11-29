import { type NextRequest, NextResponse } from "next/server";

/**
 * 레시피 수정 주소 `/recipes/{id}`의 id가 숫자가 아니면(`/recipes/edit`, `/recipes/abc`, `/recipes/1.5`)
 * HTTP 404 상태로 일반 404 화면(app/not-found.tsx)을 보인다 (2026-11-29 심바 결정, docs/decisions.md).
 *
 * Cache Components에서는 페이지 안의 notFound()가 껍데기를 보낸 뒤에 돌아 상태가 200으로 남는다.
 * 그래서 응답이 시작되기 전인 Proxy에서 주소만 보고 어느 경로에도 없는 주소로 rewrite한다
 * (Next 문서 loading.md "Status codes"). 브라우저 주소창은 그대로다.
 * 숫자인데 없는 레시피(`/recipes/9999`)는 그대로 통과해 4.5 "레시피를 찾을 수 없습니다"가 된다.
 */
export function proxy(request: NextRequest) {
  const id = request.nextUrl.pathname.slice("/recipes/".length);
  if (id === "new" || Number.isSafeInteger(Number(id))) return;
  return NextResponse.rewrite(new URL("/_recipe-id-not-found", request.url));
}

export const config = {
  // 레시피 아래 한 단계 주소에서만 돈다. 다른 화면과 정적 파일은 Proxy를 거치지 않는다.
  matcher: "/recipes/:id",
};
