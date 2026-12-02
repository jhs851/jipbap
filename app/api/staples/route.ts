/**
 * `GET /api/staples`: 설정 화면의 상시 재고 품목 카드 (B2-08, docs/api-v2.md 5.4).
 * `POST /api/staples` 본문 `{ name, category }`: 새 재료 만들기 (v3 B3-29, docs/api-v3.md 5.4).
 *
 * GET은 웹 설정 화면과 같은 data/ 함수(getStapleSettingsView)의 결과를 `view`에 싣는다.
 * 상시 재고 품목(해제할 수 없는 기본 품목 5개가 먼저, removable: false)과 추가할 수 있는 재료 목록이 들어 있다.
 * POST는 분량 없는 재료를 상시 재고로 만든다 (createStapleIngredient). 거절은 200 invalid_input(errors)·name_taken.
 * 캐시: DB를 읽어 요청마다 돈다 (6장).
 */

import {
  createStapleIngredient,
  getStapleSettingsView,
} from "../../../data/staples.ts";
import type {
  CreateStapleIngredientResponse,
  StapleSettingsSuccess,
} from "../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../_shared/api-json.ts";
import { readJsonObjectBody } from "../_shared/json-body.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: StapleSettingsSuccess = {
      ok: true,
      view: await getStapleSettingsView(userId),
    };
    return apiJson(body);
  });
}

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result: CreateStapleIngredientResponse = await createStapleIngredient(
      userId,
      body.body,
    );
    return apiJson(result);
  });
}
