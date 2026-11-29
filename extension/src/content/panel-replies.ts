/**
 * 서비스 워커의 답을 확인한다. 모양이 틀리면 실패로 본다 (서비스 워커가 다시 뜨는 중이었거나 확장이 다시 로드됨).
 */
import type { PanelStateResult, ShoppingViewResult } from "../messages.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asShoppingViewResult(value: unknown): ShoppingViewResult {
  if (isRecord(value) && value.kind === "ready" && isRecord(value.view)) {
    return value as ShoppingViewResult;
  }
  return { kind: "unexpected" };
}

export function asPanelStateResult(value: unknown): PanelStateResult | null {
  if (isRecord(value) && isRecord(value.ui) && "cached" in value) {
    return value as PanelStateResult;
  }
  return null;
}
