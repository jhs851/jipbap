/**
 * 서비스 워커의 답을 확인한다. 모양이 틀리면 실패로 본다 (서비스 워커가 다시 뜨는 중이었거나 확장이 다시 로드됨).
 */
import { CART_UNITS, type CartBundle, type CartUnit } from "../cart-targets.ts";
import {
  type CartRunView,
  isCartBundle,
  type OpenItemResult,
  type PanelStateResult,
  type PendingFillReply,
  type RemoveProductResult,
  type ResultNotice,
  type SaveProductResult,
  type ShoppingViewResult,
  type StartCartRunReply,
} from "../messages.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asShoppingViewResult(value: unknown): ShoppingViewResult {
  if (isRecord(value) && value.kind === "signed-out")
    return { kind: "signed-out" };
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

function asCartRunView(value: unknown): CartRunView | null {
  return isRecord(value) &&
    typeof value.weekStart === "string" &&
    Array.isArray(value.items) &&
    typeof value.index === "number"
    ? (value as CartRunView)
    : null;
}

/** "모두 담기"의 답에 실린 지금 한 번. 답이 없으면 undefined (모르는 상태: 앞의 값을 둔다) */
export function asCartRun(value: unknown): CartRunView | null | undefined {
  if (!isRecord(value) || !("run" in value)) return undefined;
  return value.run === null ? null : (asCartRunView(value.run) ?? undefined);
}

export function asStartCartRunReply(value: unknown): StartCartRunReply {
  if (isRecord(value) && (value.kind === "started" || value.kind === "busy")) {
    const run = asCartRunView(value.run);
    if (run !== null) return { kind: value.kind, run };
  }
  return { kind: "changed" };
}

/** takeCartStep의 채울 수량과 단위 (이 탭이 지금 품목의 상품 화면일 때만) */
export function asCartStep(
  value: unknown,
): { quantity: number; unit: CartUnit } | null {
  return isRecord(value) &&
    typeof value.quantity === "number" &&
    Number.isSafeInteger(value.quantity) &&
    value.quantity > 0 &&
    (CART_UNITS as readonly unknown[]).includes(value.unit)
    ? { quantity: value.quantity, unit: value.unit as CartUnit }
    : null;
}

export function asCartDelay(value: unknown): number | null {
  return isRecord(value) &&
    typeof value.delayMs === "number" &&
    Number.isFinite(value.delayMs) &&
    value.delayMs >= 0
    ? value.delayMs
    : null;
}

export function asCartGo(value: unknown): boolean {
  return isRecord(value) && value.go === true;
}

/** takeCartStep의 묶음 이어 하기 (묶음 옵션을 누르자 쿠팡이 화면을 새로 읽음) */
export function asCartResumeBundle(value: unknown): CartBundle | null {
  return isRecord(value) && isCartBundle(value.resumeBundle)
    ? value.resumeBundle
    : null;
}
