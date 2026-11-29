import type { NextRequest } from "next/server";
import { RECIPE_LIST_HREF } from "../recipe-href";

/**
 * 옛 수정 주소 `/recipes/edit?id=12`를 새 주소 `/recipes/12`로 보낸다 (2026-11-29 주소 모양 변경, docs/decisions.md).
 * 숫자가 아닌 id도 새 주소의 같은 자리로 보내 그쪽에서 "레시피를 찾을 수 없습니다"가 보이게 한다. id가 없으면 레시피 목록으로 보낸다.
 * 요청의 주소를 읽으므로 요청 때마다 돈다 (Cache Components의 Route Handler).
 */
export function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const target =
    id === null || id === ""
      ? RECIPE_LIST_HREF
      : `${RECIPE_LIST_HREF}/${encodeURIComponent(id)}`;
  return Response.redirect(new URL(target, request.url), 308);
}
