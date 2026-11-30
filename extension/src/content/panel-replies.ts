/**
 * 서비스 워커의 답을 확인한다. 모양이 틀리면 실패로 본다 (서비스 워커가 다시 뜨는 중이었거나 확장이 다시 로드됨).
 */
import type {
  OpenItemResult,
  PanelStateResult,
  PendingFillReply,
  RemoveProductResult,
  ResultNotice,
  SaveProductResult,
  ShoppingViewResult,
} from "../messages.ts";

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
  if (
    isRecord(value) &&
    isRecord(value.ui) &&
    "cached" in value &&
    "notice" in value
  ) {
    return value as PanelStateResult;
  }
  return null;
}

export function asOpenItemResult(value: unknown): OpenItemResult {
  if (
    isRecord(value) &&
    (value.kind === "opened" ||
      value.kind === "not_coupang" ||
      value.kind === "unknown_item")
  ) {
    return value as OpenItemResult;
  }
  return { kind: "unknown_item" };
}

export function asSaveProductResult(value: unknown): SaveProductResult {
  if (
    isRecord(value) &&
    (value.kind === "saved" ||
      value.kind === "unexpected" ||
      (value.kind === "rejected" &&
        (value.reason === "invalid_product_url" ||
          value.reason === "invalid_unit_amount")))
  ) {
    return value as SaveProductResult;
  }
  return { kind: "unexpected" };
}

export function asRemoveProductResult(value: unknown): RemoveProductResult {
  return isRecord(value) && value.kind === "removed"
    ? { kind: "removed" }
    : { kind: "unexpected" };
}

export function asPendingFillReply(value: unknown): PendingFillReply {
  if (isRecord(value)) {
    if (value.kind === "fill" && typeof value.quantity === "number") {
      return { kind: "fill", quantity: value.quantity };
    }
    if (value.kind === "notice" && isRecord(value.notice)) {
      return value as PendingFillReply;
    }
  }
  return { kind: "none" };
}

export function asNoticeReply(value: unknown): ResultNotice | null {
  return isRecord(value) && isRecord(value.notice)
    ? (value.notice as ResultNotice)
    : null;
}
