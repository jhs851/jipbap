/**
 * 앱 웹뷰 "모두 담기" 한 회의 품목과 결과 (F3-48, design-v3 54.7·54.8·54.9, design-v2 20.15 "결과 목록").
 * 화면·웹뷰와 떨어진 순수 함수다. 웹뷰가 보낸 한 품목의 끝(cart-outcome)이나 앱이 알아챈 멈춤을 결과 줄로 바꾸고 센다.
 * 이 기록은 앱 메모리에만 있다(공통 사실 2). 기기에 남기는 것은 담은 기록(carted-today-storage.ts)뿐이다.
 */

import type { SizeCount } from "../../../domain/size-plan.ts";
import type { CartUnit } from "../../../extension/src/cart-targets.ts";
import type {
  MobileCartOutcome,
  MobileCartPart,
  MobileStepResult,
} from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import type { SizeName } from "../../../extension/src/webview/webview-messages.ts";

export type CartRunItem = {
  ingredientId: number;
  name: string;
  /** 담을 개수 (확인에서 바꾼 값, 0 = 이번에 뺌. 재고 확인 줄은 0 = 담지 않음) */
  count: number;
  /** 계산값 (서버 fillQuantity). 재고 확인 줄은 계산값이 없어 0 */
  original: number;
  /**
   * 재고 확인 줄 (바-11, design-v2 20.15·design-v3 54.5 "재고 확인 묶음"): 상품을 저장한 상시 재고.
   * 처음 값 0, 필요량을 계산하지 않고 1개 = 저장한 상품 1개. 담는 동작은 분량 없는 살 것과 같다(itemUnit·unitAmount null)
   */
  stockCheck: boolean;
  cartUnit: CartUnit;
  /** 품목 단위 (분량 없는 살 것이면 null) */
  itemUnit: string | null;
  /** 저장한 상품 1개의 양 (분량 없는 살 것이면 null) */
  unitAmount: number | null;
  productUrl: string;
  /** 저장한 주소의 상품 번호 (이 번호의 화면에서 온 메시지만 받는다) */
  productId: string;
  /** 저장한 상품 이름 (B3-55, F3-50). 이름 없이 저장한 옛 상품이면 null — 담은 뒤 "처음 담음"(A-1) */
  savedName: string | null;
};

/** 한 품목이 끝나지 않고 멈춘 까닭 (결과 줄 "남음") */
export type RemainWhy = "after_failure" | "stopped" | "left_app";

/** 회 전체가 멈춘 까닭. 알림 줄(54.9)은 left_app·blocked·webview_failed·offline 넷만 */
export type StopReason =
  | "failure"
  | "stopped"
  | "left_app"
  | "blocked"
  | "webview_failed"
  | "offline";

/** 실패 이유: 순수 모듈의 결과(added 빼고) + 상품 화면이 열리지 않음 */
export type FailReason = Exclude<MobileStepResult, "added"> | "not_opened";

export type ItemResult =
  /** 모두 담음. firstName: 이름 없이 저장한 상품을 처음 담았을 때 열린 상품 이름 (A-1, 54.8 "처음 담음") */
  | {
      kind: "added";
      parts: MobileCartPart[];
      sizeNotChosen: boolean;
      sizeNames: SizeName[];
      firstName: string | null;
    }
  /** 저장한 상품과 다른 상품이 열림 (F3-50 2·3번). 아무것도 누르지 않았다 */
  | { kind: "other_product"; openedName: string }
  /** 열린 상품 이름을 읽지 못함 (F3-50 4번). 아무것도 누르지 않았다 */
  | { kind: "name_unread" }
  /** 품절이라 담지 않음 (2026-12-11). 아무것도 누르지 않았다 — 회를 멈추지 않고 다음 품목으로, 담은 기록에 넣지 않는다 */
  | { kind: "sold_out" }
  /** 실패: done은 그 전에 담은 크기들, failed는 실패한 덩어리, notTried는 해 보지 않은 크기 */
  | {
      kind: "failed";
      reason: FailReason;
      failed: MobileCartPart | null;
      done: MobileCartPart[];
      notTried: SizeCount[];
      sizeNames: SizeName[];
    }
  /** 크기 일부를 담고 멈추기·앱을 떠나 멈춤 */
  | {
      kind: "partial";
      why: "stopped" | "left_app";
      done: MobileCartPart[];
      notTried: SizeCount[];
      sizeNames: SizeName[];
    }
  /** 앱을 떠난 사이 누른 품목 (담겼는지 모름, 54.8) */
  | { kind: "left_unknown" }
  /** 쿠팡이 막았거나 로그인이 풀림 · 앱 안 화면이 열리지 않음 · 인터넷이 끊김 (그 품목) */
  | { kind: "blocked" }
  | { kind: "webview_failed" }
  | { kind: "offline" }
  /** 하지 않음 */
  | { kind: "remaining"; why: RemainWhy };

export type CartRunRow = { item: CartRunItem; result: ItemResult };

/** 웹뷰가 보낸 한 품목의 끝 (cart-outcome에서 runId를 뺀 것) */
export type ItemEnd = {
  outcome: Exclude<MobileCartOutcome, { kind: "skipped" }>;
  /** 크기로 나눠 담는 계획 (크기를 쓰지 않으면 []) */
  plan: SizeCount[];
  sizeNames: SizeName[];
  noCartParts: boolean;
};

/**
 * 한 품목의 끝을 결과로. stoppedWhy: 그때 멈추기를 눌렀는지·앱을 떠났는지 (멈춘 결과의 이름).
 * savedName: 그 품목의 저장한 상품 이름 (null이면 담았을 때 "처음 담음")
 */
export function itemResultOf(
  end: ItemEnd,
  stoppedWhy: "stopped" | "left_app",
  savedName: string | null,
): ItemResult {
  const { outcome, sizeNames } = end;
  if (outcome.kind === "other_product") {
    return outcome.openedName === null
      ? { kind: "name_unread" }
      : { kind: "other_product", openedName: outcome.openedName };
  }
  if (outcome.kind === "sold_out") return { kind: "sold_out" };
  if (outcome.kind === "stopped") {
    return outcome.done.length === 0
      ? { kind: "remaining", why: stoppedWhy }
      : {
          kind: "partial",
          why: stoppedWhy,
          done: outcome.done,
          notTried: notTriedOf(end.plan, outcome.done),
          sizeNames,
        };
  }
  const last = outcome.parts.at(-1);
  if (last === undefined) {
    return end.noCartParts
      ? { kind: "blocked" }
      : {
          kind: "failed",
          reason: "quantity_not_found",
          failed: null,
          done: [],
          notTried: outcome.notTried,
          sizeNames,
        };
  }
  if (last.result === "added") {
    return {
      kind: "added",
      parts: outcome.parts,
      sizeNotChosen: outcome.sizeNotChosen,
      sizeNames,
      firstName: savedName === null ? outcome.openedName : null,
    };
  }
  const done = outcome.parts.filter((part) => part.result === "added");
  // 수량 칸도 담기 단추도 없는 화면에서 아무것도 담지 못함 = 접근 거부 화면 모양 (54.9, F3-48 7번)
  if (end.noCartParts && done.length === 0) return { kind: "blocked" };
  return {
    kind: "failed",
    reason: last.result,
    failed: last,
    done,
    notTried: outcome.notTried,
    sizeNames,
  };
}

/** 계획에서 담은 개수를 뺀 나머지 크기 (멈춘 결과의 "확인 필요"). 한 크기를 묶음으로 섞어 일부만 담았으면 그 나머지가 남는다 */
function notTriedOf(
  plan: readonly SizeCount[],
  done: readonly MobileCartPart[],
): SizeCount[] {
  return plan
    .map((planned) => ({
      size: planned.size,
      count:
        planned.count -
        done
          .filter((part) => part.size === planned.size)
          .reduce((sum, part) => sum + part.count, 0),
    }))
    .filter((left) => left.count > 0);
}

/** 이 결과에서 회를 멈추나 (실패면 남은 품목은 하지 않는다, 20.15) */
export function stopReasonOf(result: ItemResult): StopReason | null {
  switch (result.kind) {
    case "added":
    case "sold_out":
      return null;
    case "failed":
    case "other_product":
    case "name_unread":
    case "left_unknown":
      return result.kind === "left_unknown" ? "left_app" : "failure";
    case "partial":
      return result.why;
    case "blocked":
      return "blocked";
    case "webview_failed":
      return "webview_failed";
    case "offline":
      return "offline";
    case "remaining":
      return result.why === "after_failure" ? "failure" : result.why;
  }
}

/** 남은 품목의 이유: 멈추기·앱을 떠남이면 그대로, 실패 계열이면 "실패에서 멈춤" */
export function remainWhyOf(reason: StopReason): RemainWhy {
  return reason === "stopped" || reason === "left_app"
    ? reason
    : "after_failure";
}

export type CartTally = {
  added: number;
  failed: number;
  remaining: number;
  /** 품절이라 담지 않은 품목 (2026-12-11) */
  soldOut: number;
};

/** 첫 줄 셈 (54.8): 전부 담은 품목만 담음, 실패로 멈춘 일부는 실패, 멈추기·앱을 떠난 일부는 남음 */
export function tallyOf(rows: readonly CartRunRow[]): CartTally {
  const tally: CartTally = { added: 0, failed: 0, remaining: 0, soldOut: 0 };
  for (const { result } of rows) {
    if (result.kind === "added") tally.added += 1;
    else if (result.kind === "sold_out") tally.soldOut += 1;
    else if (result.kind === "partial" || result.kind === "remaining") {
      tally.remaining += 1;
    } else tally.failed += 1;
  }
  return tally;
}

/**
 * 같은 날 다시 담지 않을 품목 (20.15 "두 번 담기 막기"): 담음, 담겼는지 확인하지 못함, 크기 일부 담음, 앱을 떠난 사이 누른 품목.
 * 0으로 둔 품목은 결과에 없으므로 들지 않는다.
 */
export function cartedIdsOf(rows: readonly CartRunRow[]): number[] {
  return rows.flatMap(({ item, result }) => {
    const remember =
      result.kind === "added" ||
      result.kind === "left_unknown" ||
      result.kind === "partial" ||
      (result.kind === "failed" &&
        (result.reason === "unconfirmed" || result.done.length > 0));
    return remember ? [item.ingredientId] : [];
  });
}

/**
 * 이름을 기억할 품목 (B3-55 3번, A-1): 이름 없이 저장한 상품을 이번에 처음 담은 줄. 결과 목록을 보일 때 한 번씩 부른다
 * (담는 동안에는 서버를 부르지 않는다, F3-48 11번).
 */
export function firstNamesOf(
  rows: readonly CartRunRow[],
): { ingredientId: number; url: string; productName: string }[] {
  return rows.flatMap(({ item, result }) =>
    result.kind === "added" && result.firstName !== null
      ? [
          {
            ingredientId: item.ingredientId,
            url: item.productUrl,
            productName: result.firstName,
          },
        ]
      : [],
  );
}

/** 담음·확인 필요가 1개 이상이면 장바구니 안내와 "쿠팡 앱에서 장바구니 열기"를 보인다 (54.8 5·6번) */
export function hasCartedSomething(rows: readonly CartRunRow[]): boolean {
  return cartedIdsOf(rows).length > 0;
}
