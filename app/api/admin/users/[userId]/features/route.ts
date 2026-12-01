/**
 * `PUT /api/admin/users/{userId}/features`: AI·자동 담기 켜고 끄기 (v3 B3-12, B3-13 1번, docs/api-v3.md 3.2).
 *
 * 본문 `{ aiEnabled?: boolean, autoCartEnabled?: boolean }`. 보낸 칸만 바꾼다.
 * 둘 다 없거나 불리언이 아닌 값이면 400 invalid_input. 승인된 사용자가 아니면 200 not_found.
 */
import { setUserFeatures } from "../../../../../../data/admin.ts";
import type { SetUserFeaturesInput } from "../../../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathUserId } from "../../../../_shared/path-id.ts";
import { runAdminApi } from "../../../../_shared/run-api.ts";

const FEATURES = ["aiEnabled", "autoCartEnabled"] as const;

/** 본문에서 바꿀 칸을 고른다. 칸이 하나도 없거나 불리언이 아니면 null. */
function readFeatures(
  body: Record<string, unknown>,
): SetUserFeaturesInput | null {
  const input: SetUserFeaturesInput = {};
  for (const name of FEATURES) {
    const value = body[name];
    if (value === undefined) continue;
    if (typeof value !== "boolean") return null;
    input[name] = value;
  }
  return Object.keys(input).length === 0 ? null : input;
}

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/admin/users/[userId]/features">,
): Promise<Response> {
  return runAdminApi(request, async () => {
    const userId = readPathUserId((await ctx.params).userId);
    if (userId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = readFeatures(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    return apiJson(await setUserFeatures(userId, input));
  });
}
