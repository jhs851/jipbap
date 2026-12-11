/**
 * 앱 웹뷰 쿠팡 상품 저장의 값과 판정 (design-v3 55장, F3-51). 화면 없이 시험한다.
 */
import type { ExtensionAutoCartView } from "../../../domain/auto-cart-consent.ts";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { formatAmount } from "../shopping/shopping-format";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import { productIdOfPage } from "./page-message";

/** 1개의 양을 넣는지: 단위가 있는 품목만. 분량 없는 살 것·단위 없는 재료는 넣지 않는다 (55.5, v2 20.14) */
export type SaveAmountKind =
  | { kind: "unit"; unit: IngredientUnit }
  | { kind: "no_amount" }
  | { kind: "unitless" };

export type SavedProduct = {
  url: string;
  unitAmount: number | null;
  productName: string | null;
};

/** 저장 화면을 여는 품목 하나 */
export type SaveTarget = {
  ingredientId: number;
  name: string;
  /** 쿠팡 검색 주소 (3.4와 같은 검색어) */
  searchUrl: string;
  saved: SavedProduct | null;
  amount: SaveAmountKind;
};

/** 저장이 끝나 장보기 품목 칸에 보이는 완료 알림의 종류 (55.5·55.7) */
export type SaveDone = "saved" | "changed" | "fixed" | "removed";

/**
 * 저장 입구가 보이는 사람 (55.0, 팀 기본값 21): `on`, 또는 동의 전이면서 문구 버전이 있는 `consent_required`.
 * 꺼진 사람·`consentVersion` 없음·자동 담기 값이 없는 응답(심사용 계정 등)에는 없다.
 */
export function canSaveInApp(autoCart: ExtensionAutoCartView | null): boolean {
  if (autoCart === null) return false;
  if (autoCart.state === "on") return true;
  return (
    autoCart.state === "consent_required" && autoCart.consentVersion !== null
  );
}

export function saveTargetOf(item: ShoppingItemView): SaveTarget {
  const product = item.coupangProduct;
  return {
    ingredientId: item.ingredientId,
    name: item.name,
    searchUrl: item.coupangUrl,
    saved:
      product === null
        ? null
        : {
            url: product.url,
            unitAmount: product.unitAmount,
            productName: product.productName ?? null,
          },
    amount:
      item.kind === "no_amount"
        ? { kind: "no_amount" }
        : item.unit === null
          ? { kind: "unitless" }
          : { kind: "unit", unit: item.unit },
  };
}

/** 처음 여는 화면 (55.3, 395행 ① A): 저장한 상품이 있으면 그 상품, 없으면 검색 */
export function firstUrlOf(target: SaveTarget): string {
  return target.saved?.url ?? target.searchUrl;
}

/** 저장 화면이 상품 화면에서 받은 것 (save-page 메시지) */
export type PageInfo = { href: string; productName: string | null };

export type PanelState =
  | { kind: "opening" }
  | { kind: "not-product" }
  | { kind: "reading" }
  | { kind: "name-unread" }
  | { kind: "new"; page: PageInfo & { productName: string } }
  | { kind: "other"; page: PageInfo & { productName: string } }
  | { kind: "same"; page: PageInfo & { productName: string } };

/**
 * 아래 판 상태 (55.4 표).
 * - 상품 화면이고 그 상품의 save-page를 받았으면 이름으로 가른다(싣는 중이어도 — 메시지가 싣기 끝보다 먼저 올 수 있다)
 * - 아직이면: 싣는 중은 여는 중, 상품 화면이 아니면 상품 화면이 아님, 기다림이 지났으면 이름을 읽지 못함, 아니면 읽는 중
 * 같은 상품인지는 저장된 주소의 상품 번호로 본다(크기 탭이 달라도 같다).
 */
export function panelStateOf(input: {
  url: string | null;
  loading: boolean;
  page: PageInfo | null;
  pageWaitOver: boolean;
  saved: SavedProduct | null;
}): PanelState {
  const { url, loading, page, pageWaitOver, saved } = input;
  const productId = url === null ? null : productIdOfPage(url);
  if (
    productId !== null &&
    page !== null &&
    productIdOfPage(page.href) === productId
  ) {
    const { productName } = page;
    if (productName === null) return { kind: "name-unread" };
    const named = { href: page.href, productName };
    if (saved === null) return { kind: "new", page: named };
    return productIdOfPage(saved.url) === productId
      ? { kind: "same", page: named }
      : { kind: "other", page: named };
  }
  if (url === null || loading) return { kind: "opening" };
  if (productId === null) return { kind: "not-product" };
  return pageWaitOver ? { kind: "name-unread" } : { kind: "reading" };
}

/** `1개 500 g` (단위·1개의 양이 있을 때만, 아니면 null) */
export function unitAmountTextOf(
  amount: SaveAmountKind,
  unitAmount: number | null,
): string | null {
  if (amount.kind !== "unit" || unitAmount === null) return null;
  return `1개 ${formatAmount(unitAmount, amount.unit)}`;
}

/** 같은 상품 막대의 라벨 뒤 1개의 양 (55.14-3): `1개 500 g` / `1개의 양 없음` / `수량은 직접` */
export function savedAmountLineOf(
  amount: SaveAmountKind,
  unitAmount: number | null,
): string {
  if (amount.kind === "unitless") return COUPANG_SAVE_TEXT.manualCount;
  return unitAmountTextOf(amount, unitAmount) ?? COUPANG_SAVE_TEXT.noAmount;
}

/** 막대 왼쪽 글 덩어리 (55.14-3 표) */
export type SaveBarContent =
  | { kind: "progress"; text: string }
  | { kind: "statement"; text: string }
  | { kind: "failure"; text: string }
  | {
      kind: "product";
      /** 위 줄 `지금 보는 상품` / `저장한 상품 · 1개 100 g` */
      label: string;
      /** 아래 줄 (한 줄 끝 줄임, VoiceOver는 전체) */
      name: string;
      /** VoiceOver: `저장한 상품, 1개 100 g, {전체 이름}` */
      spoken: string;
    };

/** 막대 오른쪽 단추 하나 (없으면 null). menu는 "…" — fix면 메뉴에 **1개의 양 고치기**가 있다 */
export type SaveBarAction =
  | { kind: "save" }
  | { kind: "change" }
  | { kind: "reload" }
  | { kind: "menu"; fix: boolean };

export type SaveBar = { content: SaveBarContent; action: SaveBarAction | null };

function productContentOf(label: string, name: string): SaveBarContent {
  return {
    kind: "product",
    label,
    name,
    spoken: `${label.replaceAll(" · ", ", ")}, ${name}`,
  };
}

/**
 * 저장 화면 아래 판의 한 줄 막대 (design-v3 55.14-3 안 A 표). 판 상태(55.4)와 지우기(55.7)에서 글 덩어리와 단추를 정한다.
 * - "…"는 저장한 상품이 있고 막대에 다른 단추가 없을 때만. 누를 수 없는 단추는 두지 않는다
 * - 지우기 실패는 "…"가 있는 상태(여는 중·상품 화면이 아님·읽는 중·같은 상품)에서만 글 자리에 보인다 — 다른 상품·이름을 읽지 못함은 제 단추가 먼저다
 */
export function saveBarOf(input: {
  state: PanelState;
  target: SaveTarget;
  removing: boolean;
  removeFailed: boolean;
}): SaveBar {
  const { state, target, removing, removeFailed } = input;
  if (removing) {
    return {
      content: { kind: "progress", text: COUPANG_SAVE_TEXT.removing },
      action: null,
    };
  }
  const menu: SaveBarAction | null =
    target.saved === null
      ? null
      : {
          kind: "menu",
          fix: state.kind === "same" && target.amount.kind === "unit",
        };
  if (
    removeFailed &&
    menu !== null &&
    state.kind !== "other" &&
    state.kind !== "name-unread"
  ) {
    return {
      content: { kind: "failure", text: COUPANG_SAVE_TEXT.failure.remove },
      action: menu,
    };
  }
  switch (state.kind) {
    case "opening":
      return {
        content: { kind: "progress", text: COUPANG_SAVE_TEXT.opening },
        action: menu,
      };
    case "not-product":
      return {
        content: { kind: "statement", text: COUPANG_SAVE_TEXT.notProduct },
        action: menu,
      };
    case "reading":
      return {
        content: { kind: "progress", text: COUPANG_SAVE_TEXT.readingName },
        action: menu,
      };
    case "name-unread":
      return {
        content: { kind: "failure", text: COUPANG_SAVE_TEXT.nameUnread },
        action: { kind: "reload" },
      };
    case "new":
      return {
        content: productContentOf(
          COUPANG_SAVE_TEXT.nowViewing,
          state.page.productName,
        ),
        action: { kind: "save" },
      };
    case "other":
      return {
        content: productContentOf(
          COUPANG_SAVE_TEXT.otherLabel,
          state.page.productName,
        ),
        action: { kind: "change" },
      };
    case "same":
      return {
        content: productContentOf(
          `${COUPANG_SAVE_TEXT.savedLabel} · ${savedAmountLineOf(target.amount, target.saved?.unitAmount ?? null)}`,
          state.page.productName,
        ),
        action: menu,
      };
  }
}

/** 1개의 양 도움말 (55.5 4번, v2 20.6 셋째 줄) */
export function amountHelpOf(unit: IngredientUnit): string {
  if (unit === "g") return COUPANG_SAVE_TEXT.amountHelp.g;
  if (unit === "ml") return COUPANG_SAVE_TEXT.amountHelp.ml;
  return COUPANG_SAVE_TEXT.amountHelp.other;
}

/** 고치기는 지금 값, 저장·바꾸기는 빈 칸에서 시작 (55.5 "값") */
export function amountStartTextOf(
  mode: "save" | "fix",
  unitAmount: number | null,
): string {
  return mode === "fix" && unitAmount !== null ? String(unitAmount) : "";
}

/** 완료 알림 글 (55.5 성공·55.7 성공) */
export function saveDoneTextOf(done: SaveDone, name: string): string {
  return COUPANG_SAVE_TEXT.done[done](name);
}
