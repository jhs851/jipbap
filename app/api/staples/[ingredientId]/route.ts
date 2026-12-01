/**
 * `PUT /api/staples/{ingredientId}` 본문 `{ isStaple: boolean }`: 상시 재고 추가(true)·해제(false) (B2-08, docs/api-v2.md 5.4).
 *
 * 웹 설정 화면과 같은 data/ 함수(setStapleIngredient)를 부르고 결과를 그대로 200으로 돌려준다.
 * 분량을 정하지 않는 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)는 해제할 수 없어 not_removable이다 (v1 N5).
 * 추가한 품목은 장보기(5.1)에서 수량 대신 "재고 확인"으로 나온다.
 *
 * - 재료 id는 주소에서만 가져온다. 양의 정수 숫자가 아니면 400 invalid_input이다 (5.2와 같은 readPathId).
 * - isStaple의 모양 검사(참/거짓)는 data/가 한다 (200 invalid_input).
 */

import { setStapleIngredient } from "../../../../data/staples.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { readPathId } from "../../_shared/path-id.ts";
import { runApi } from "../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/staples/[ingredientId]">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = { ingredientId, isStaple: body.body.isStaple };
    return apiJson(await setStapleIngredient(userId, input));
  });
}
