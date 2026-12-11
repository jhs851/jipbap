/**
 * `GET /api/ingredients/manage`: 재료 관리 목록 (v3 묶음 바 C-9, B3-67·B3-68, docs/api-v3.md 13.2, 화면 명세(v3) 58.2).
 *
 * 재료마다 이름·카테고리·단위·상시 재고·기본 품목·쓰는 레시피 수(휴지통 포함)·분량 빈 레시피 수가 온다.
 * 순서는 카테고리(단백질, 탄수화물, 채소·양념) → 이름 가나다순이다. 레시피 폼의 재료 선택 칸(`GET /api/ingredients`)과 따로다.
 */
import { getIngredientManageList } from "../../../../data/ingredient-manage.ts";
import type { IngredientManageListResponse } from "../../../../domain/api-responses.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: IngredientManageListResponse = {
      ok: true,
      view: await getIngredientManageList(userId),
    };
    return apiJson(body);
  });
}
