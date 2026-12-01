/**
 * 확장 안의 메시지 (docs/stack-v2.md 쿠팡 확장 절 E.3 "서버를 부르는 곳").
 *
 * 콘텐츠 스크립트는 쿠팡 출처로 요청해서 우리 API(CORS 허용 없음, docs/api-v2.md 8.3)를 읽지 못한다.
 * 그래서 서버 호출과 저장은 서비스 워커만 하고, 콘텐츠 스크립트·팝업은 여기 적힌 정해진 메시지만 보낸다.
 * 주소를 통째로 받아 대신 부르는 메시지는 두지 않는다 (Chrome 문서 "Content scripts are less trustworthy").
 */
import type { ShoppingListView } from "../../domain/shopping-list-view.ts";
import {
  CART_UNITS,
  type CartBundle,
  type CartExcluded,
  type CartMarkEntry,
  type CartUnit,
} from "./cart-targets.ts";

/** 펼침·보던 주·스크롤 위치. 쿠팡 안에서 화면을 옮겨도 그대로다 (design-v2 20.2, Chrome을 끌 때까지). */
export type PanelUiState = {
  expanded: boolean;
  /** 주 넘기기로 고른 주의 월요일. null이면 Q51(다음 주가 확정이면 다음 주, 아니면 이번 주). */
  weekStart: string | null;
  scrollTop: number;
};

export const INITIAL_PANEL_UI_STATE: PanelUiState = {
  expanded: false,
  weekStart: null,
  scrollTop: 0,
};

export type ShoppingViewReady = {
  kind: "ready";
  /** 보여 줄 주의 장보기. 확정된 식단이 없으면 view.list가 null이다 (빈 화면, 오류 아님). */
  view: ShoppingListView;
  /** 오늘이 속한 주의 월요일 (주 넘기기의 기준). */
  thisWeekStart: string;
  /** 이 PC에서 이 주에 확장 목록으로 쿠팡을 연 품목 (design-v2 20.5 "열어봄"). 서비스 워커가 답할 때마다 채운다 */
  opened: number[];
  /** 오늘 이 주에 "모두 담기"로 담은 품목 (design-v2 20.13-3 "두 번 담기 막기"). opened와 같이 답할 때마다 채운다 */
  cartMarks: CartMarkEntry[];
};

// ---- "모두 담기" (F2-41, design-v2 20.13-3) ----

/** 한 품목에서 멈춘 이유 (20.13-3 실패 이유 표) */
export type CartFailReason =
  /** 상품 화면이 열리지 않음 (탭 주소가 저장한 상품이 아님, 시간 안에 화면이 뜨지 않음) */
  | "not_opened"
  | "quantity_not_found"
  /** 채운 수량이 다르게 보임 (채운 직후 또는 담기를 누르기 직전에 다시 읽은 값) */
  | "quantity_mismatch"
  /** "장바구니 담기" 단추가 없거나, 둘 이상이거나, 누를 수 없음 */
  | "button_not_found"
  /** 묶음 옵션을 맞게 고르지 못함 (누른 뒤 다시 읽으니 골라지지 않음, 고를 옵션이 애매함). decisions.md "묶음 옵션" 행 */
  | "bundle_not_selected"
  /** 눌렀지만 담겼다는 표시가 시간 안에 보이지 않음 */
  | "unconfirmed";

/** 처리하지 않은 품목의 이유: 실패에서 멈춤 / 멈추기 / 탭을 떠남 */
export type CartRemainReason = "after_failure" | "stopped" | "tab_left";

export type CartItemOutcome =
  | { kind: "added" }
  | { kind: "failed"; reason: CartFailReason }
  | { kind: "remaining"; reason: CartRemainReason };

export type CartRunItem = {
  ingredientId: number;
  name: string;
  quantity: number;
  /** 수량 단위 (CartTarget.unit) */
  unit: CartUnit;
  /**
   * 묶음 옵션 (design-v2 20.13-3 "묶음 옵션", decisions.md "묶음 옵션 규칙 보강"). 묶음으로 담으려 고른 "{k}{단위}",
   * 또는 고르지 못한 묶음. 묶음 없이(1단위 옵션에) 수량을 넣었거나 아직 모르면 null
   */
  bundle: CartBundle | null;
  /** 아직 처리 중이거나 차례가 오지 않았으면 null */
  outcome: CartItemOutcome | null;
};

/** 콘텐츠 스크립트가 보는 "모두 담기" 한 번 */
export type CartRunView = {
  weekStart: string;
  /** running: 도는 중 / stopping: 멈추기를 눌렀고 지금 품목을 마치는 중 / finished: 결과 목록 */
  state: "running" | "stopping" | "finished";
  /** 지금 품목 (0부터) */
  index: number;
  items: CartRunItem[];
  /** 시작할 때 빠진 품목 수 (결과 목록의 "빠지는 품목") */
  excluded: CartExcluded;
};

/** 상품 화면에서 한 품목을 해 본 결과 (콘텐츠 스크립트 → 서비스 워커) */
export type CartStepResult =
  | "added"
  | "quantity_not_found"
  | "quantity_mismatch"
  | "button_not_found"
  | "bundle_not_selected"
  | "unconfirmed";

const CART_STEP_RESULTS: readonly CartStepResult[] = [
  "added",
  "quantity_not_found",
  "quantity_mismatch",
  "button_not_found",
  "bundle_not_selected",
  "unconfirmed",
];

export type CartRunReply = { run: CartRunView | null };

/** startCartRun의 답. busy: 이미 도는 중(두 번째는 시작하지 않는다), changed: 확인한 품목이 지금 대상과 다르다 */
export type StartCartRunReply =
  | { kind: "started"; run: CartRunView }
  | { kind: "busy"; run: CartRunView }
  | { kind: "changed" };

/**
 * takeCartStep의 답. quantity가 있으면 이 탭이 지금 품목의 상품 화면이다: 채우고 담는다.
 * resumeBundle: 묶음 옵션을 누른 뒤 쿠팡이 화면을 새로 읽었다 (주소가 바뀜). 그 n개가 골라졌는지부터 이어서 한다
 */
export type TakeCartStepReply = CartRunReply & {
  quantity: number | null;
  /** 수량 단위 (묶음 옵션 이름을 찾는 단위) */
  unit: CartUnit | null;
  resumeBundle: CartBundle | null;
};

/** beginBundleSelect의 답. go가 거짓이면 누르지 않는다 (멈추기를 눌렀다) */
export type BeginBundleSelectReply = CartRunReply & { go: boolean };

/** beginCartClick의 답. go가 거짓이면 누르지 않는다 (멈추기를 눌렀다) */
export type BeginCartClickReply = CartRunReply & { go: boolean };

/** reportCartStep의 답. delayMs가 있으면 그만큼 기다렸다가 continueCartRun (품목 사이 간격) */
export type ReportCartStepReply = CartRunReply & { delayMs: number | null };

/**
 * 결과 알림 (design-v2 20.7). 서비스 워커가 기억해, 쿠팡 안에서 다른 화면으로 옮겨도 한 번은 남는다.
 * 글은 콘텐츠 스크립트가 만든다 (src/content/notice-text.ts). F2-38·F2-39의 결과는 그 티켓에서 더한다.
 */
export type ResultNotice =
  /** 여는 주소가 쿠팡이 아니라 열지 않음 (20.7) */
  | { kind: "not_coupang"; itemName: string }
  /** 상품 저장 (20.6) */
  | { kind: "product_saved"; itemName: string }
  /** 저장한 상품 지움 (20.6) */
  | { kind: "product_removed"; itemName: string }
  /** 수량을 채움 (20.7, F2-39) */
  | { kind: "fill_done"; itemName: string; quantity: number }
  /** 수량 칸을 찾지 못함 (품절·로그아웃·쿠팡 화면 바뀜을 가르지 못한다) */
  | { kind: "fill_not_found"; itemName: string; quantity: number }
  /** 넣었는데 다시 읽으니 다른 값 */
  | { kind: "fill_mismatch"; itemName: string; quantity: number }
  /** 채울 일을 받지 못함 (시간 초과 등) */
  | { kind: "fill_failed"; itemName: string; quantity: number }
  /** 옮긴 뒤 탭 주소가 저장한 상품 화면이 아님 (상품이 내려감 등). 검색으로 가는 길을 함께 보인다 */
  | { kind: "product_not_opened"; itemName: string; ingredientId: number }
  /** 판의 연결 칸에서 앱과 연결함 (design-v3 35.3) */
  | { kind: "paired" };

/** 수량 칸 채우기 결과 (F2-39, src/content/fill-quantity.ts) */
export type FillResult = "filled" | "not_found" | "mismatch";

/** takePendingFill의 답 */
export type PendingFillReply =
  /** 이 탭에 채울 일이 없다 (심바가 직접 연 화면, 새로 고침, 화면 안 이동: Q-EXT3) */
  | { kind: "none" }
  | { kind: "fill"; quantity: number }
  /** 채울 일이 있었지만 채우지 않는다 (결과 알림이 함께 온다) */
  | { kind: "notice"; notice: ResultNotice };

export type ShoppingViewResult =
  | ShoppingViewReady
  /** 앱과 연결이 안 됐거나 끝남 (design-v3 35.3·35.4). 연결 칸을 보인다 */
  | { kind: "signed-out" }
  /** 서버에 닿지 못함, 500, JSON이 아님, 모르는 거절 (docs/api-v2.md 2.2). */
  | { kind: "unexpected" };

/** 끼워 넣기 결과 (design-v2 20.9). 팝업이 이 값으로 안내를 고른다. */
export type MountStatus = "mounted" | "failed" | "hidden";

/** 콘텐츠 스크립트 → 서비스 워커 */
export type ContentMessage =
  /** 장보기 읽기. weekStart가 없으면 Q51로 고른다. 결과는 서비스 워커가 기억해 둔다(다음 화면의 첫 그림). */
  | { type: "getShoppingView"; weekStart?: string }
  /** 펼침·보던 주·스크롤과, 그 주의 마지막으로 읽은 장보기 (없으면 null). */
  | { type: "getPanelState" }
  | { type: "setPanelState"; patch: Partial<PanelUiState> }
  | { type: "reportMount"; status: MountStatus }
  /**
   * 품목을 눌러 쿠팡을 연다 (F2-29, design-v2 20.4). 주소는 보내지 않는다: 서비스 워커가 기억한 그 주의 장보기에서 찾는다.
   * collapse: 창이 `ext.wideWidth`보다 좁아 옮긴 화면에서 목록을 접어 둘지 (20.2)
   */
  | {
      type: "openItem";
      weekStart: string;
      ingredientId: number;
      collapse: boolean;
    }
  /** 결과 알림 닫기 (× 단추) */
  | { type: "closeNotice" }
  /**
   * 지금 탭의 쿠팡 상품을 그 품목에 저장 (F2-38, Q-EXT4). 주소는 보내지 않는다: 서비스 워커가 탭 주소를 쓴다.
   * unitAmount: 1개에 든 양 (단위가 없는 재료는 null). weekStart는 품목 이름을 찾고 저장 뒤 다시 읽을 주
   */
  | {
      type: "saveProduct";
      weekStart: string;
      ingredientId: number;
      unitAmount: number | null;
    }
  /** 저장한 상품 지우기 (F2-38) */
  | { type: "removeProduct"; weekStart: string; ingredientId: number }
  /** 이 탭에 채울 일을 한 번 받아 간다 (받으면 지워진다, F2-39·Q-EXT3) */
  | { type: "takePendingFill" }
  /** 채우기 결과를 알린다. 답으로 결과 알림이 온다 */
  | { type: "reportFill"; result: FillResult }
  /** 저장한 상품이 있어도 쿠팡 검색을 연다 ("…" 메뉴의 "쿠팡에서 검색", 20.6) */
  | {
      type: "openSearch";
      weekStart: string;
      ingredientId: number;
      collapse: boolean;
    }
  /** "모두 담기" 시작. 누르기 전 확인에 보인 품목(순서 그대로). 서비스 워커가 지금 대상과 같은지 다시 본다 */
  | { type: "startCartRun"; weekStart: string; ingredientIds: number[] }
  /** 지금 "모두 담기"의 모습 (없으면 null) */
  | { type: "getCartRun" }
  /** 새 화면이 뜰 때 한 번: 이 탭이 "모두 담기"의 지금 품목 화면인지 */
  | { type: "takeCartStep" }
  /** "장바구니 담기"를 누르기 직전. 멈추기를 눌렀으면 누르지 않는다 */
  /** 묶음 옵션을 누르기 직전 (누르면 쿠팡이 화면을 새로 읽을 수 있어 서비스 워커가 알아 둔다) */
  | { type: "beginBundleSelect"; bundle: CartBundle }
  | { type: "beginCartClick"; bundle: CartBundle | null }
  | {
      type: "reportCartStep";
      result: CartStepResult;
      bundle: CartBundle | null;
    }
  /** 품목 사이 간격을 기다린 뒤 다음 품목을 연다 */
  | { type: "continueCartRun" }
  | { type: "stopCartRun" }
  /** 결과 목록 닫기 */
  | { type: "closeCartRun" }
  /** 쿠팡 장바구니 화면을 지금 탭에서 연다 (결과 목록의 "장바구니 보기") */
  | { type: "openCart" }
  | ConnectionMessage;

/** 연결 메시지 (design-v3 35.3·35.5). 판(콘텐츠 스크립트)과 작은 창(팝업)이 같이 쓴다 */
export type ConnectionMessage =
  /** 연결됐는가와 연결 칸 위 알림 */
  | { type: "getConnection" }
  /** 앱에서 받은 연결 코드로 연결. 코드는 숫자 8개만 받는다 */
  | { type: "pair"; code: string }
  /** 이 PC에서 연결 끊기 */
  | { type: "unpair" }
  /** 연결 칸 위 알림 닫기 */
  | { type: "closeConnectionNotice" };

/**
 * 연결 칸 위 알림 (design-v3 35.4·35.5).
 * ended: 목록·상품 요청이 401 또는 403 auto_cart_disabled를 받아 연결이 끝남 (warn)
 * unpaired: 연결 끊기를 서버가 받음(성공 또는 401) (ok)
 * unpaired-unreported: 이 PC에서는 지웠지만 서버에 알리지 못함 (warn)
 */
export type ConnectionNotice = "ended" | "unpaired" | "unpaired-unreported";

export type ConnectionState = {
  connected: boolean;
  notice: ConnectionNotice | null;
};

/** pair의 답 (35.3 "누른 뒤") */
export type PairReply =
  | { kind: "paired" }
  /** 400 pairing_code_invalid */
  | { kind: "invalid-code" }
  /** 429 too_many_attempts. Retry-After(초)가 없으면 null */
  | { kind: "too-many"; retryAfterSeconds: number | null }
  /** 서버에 닿지 못함 */
  | { kind: "unreachable" }
  | { kind: "failed" };

/** 팝업(확장 화면) → 서비스 워커 */
export type PopupMessage = { type: "getActiveTabStatus" } | ConnectionMessage;

/**
 * 서비스 워커 → 콘텐츠 스크립트.
 * toggleExpanded: 도구 막대 아이콘을 눌렀을 때. connectionChanged: 연결됨·안 됨이 바뀜 (다른 탭·작은 창에서 연결·끊기, 35.3)
 */
export type TabMessage =
  | { type: "toggleExpanded" }
  | { type: "connectionChanged" };

export type PanelStateResult = {
  ui: PanelUiState;
  cached: ShoppingViewReady | null;
  /** 이 화면에서 보일 결과 알림 (없으면 null) */
  notice: ResultNotice | null;
};

/** saveProduct의 답. 성공하면 결과 알림이 함께 생긴다 */
export type SaveProductResult =
  | { kind: "saved" }
  | { kind: "rejected"; reason: "invalid_product_url" | "invalid_unit_amount" }
  | { kind: "unexpected" };

export type RemoveProductResult = { kind: "removed" } | { kind: "unexpected" };

/** openItem·openSearch의 답 */
export type OpenItemResult =
  | { kind: "opened" }
  /** 여는 주소가 쿠팡이 아니라 열지 않았다 (결과 알림이 함께 생긴다) */
  | { kind: "not_coupang"; notice: ResultNotice }
  /** 기억한 장보기에 그 품목이 없다 (목록을 다시 읽는다) */
  | { kind: "unknown_item" };

/**
 * 팝업이 보일 안내 (design-v2 20.9, 20.13-1 ①).
 * needs-reload: 쿠팡 탭인데 목록이 붙었다는 알림이 없다 (확장을 켜기 전에 연 탭, 확장을 다시 읽어 들인 뒤의 탭).
 */
export type ActiveTabStatus =
  /** 목록이 붙은 쿠팡 탭. 연결이 안 된 동안에만 이 탭에서 작은 창이 뜬다 (design-v3 35.3) */
  "mounted" | "failed" | "hidden" | "needs-reload" | "not-coupang";

export type ActiveTabReply = { status: ActiveTabStatus; tabId: number | null };

const WEEK_START_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MOUNT_STATUSES: readonly MountStatus[] = ["mounted", "failed", "hidden"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 정해진 칸 말고 다른 칸이 있으면 받지 않는다 (예: 품목 열기에 주소를 끼워 보내기) */
function hasOnlyKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isIngredientId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 묶음 칸: { size: 양의 정수, unit: 정해진 단위 } */
export function isCartBundle(value: unknown): value is CartBundle {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, ["size", "unit"]) &&
    isIngredientId(value.size) &&
    (CART_UNITS as readonly unknown[]).includes(value.unit)
  );
}

function isBundleField(value: unknown): value is CartBundle | null {
  return value === null || isCartBundle(value);
}

function isWeekStartString(value: unknown): value is string {
  return typeof value === "string" && WEEK_START_PATTERN.test(value);
}

function parsePanelPatch(value: unknown): Partial<PanelUiState> | null {
  if (!isRecord(value)) return null;
  const patch: Partial<PanelUiState> = {};
  for (const [key, field] of Object.entries(value)) {
    if (key === "expanded" && typeof field === "boolean") {
      patch.expanded = field;
    } else if (
      key === "weekStart" &&
      (field === null || isWeekStartString(field))
    ) {
      patch.weekStart = field;
    } else if (
      key === "scrollTop" &&
      typeof field === "number" &&
      Number.isFinite(field) &&
      field >= 0
    ) {
      patch.scrollTop = field;
    } else {
      return null;
    }
  }
  return patch;
}

/**
 * 콘텐츠 스크립트가 보낸 메시지가 정해진 모양인지 본다. 모양이 틀리면 null이고, 서비스 워커는 아무것도 하지 않는다.
 * 주의 날짜 모양만 보고, 월요일인지는 서버가 본다 (아니면 400 invalid_input → unexpected).
 */
export function parseContentMessage(value: unknown): ContentMessage | null {
  if (!isRecord(value)) return null;
  switch (value.type) {
    case "getShoppingView":
      if (value.weekStart === undefined) return { type: "getShoppingView" };
      return isWeekStartString(value.weekStart)
        ? { type: "getShoppingView", weekStart: value.weekStart }
        : null;
    case "getPanelState":
      return { type: "getPanelState" };
    case "setPanelState": {
      const patch = parsePanelPatch(value.patch);
      return patch === null ? null : { type: "setPanelState", patch };
    }
    case "reportMount":
      return MOUNT_STATUSES.includes(value.status as MountStatus)
        ? { type: "reportMount", status: value.status as MountStatus }
        : null;
    case "openItem":
    case "openSearch":
      return hasOnlyKeys(value, [
        "type",
        "weekStart",
        "ingredientId",
        "collapse",
      ]) &&
        isWeekStartString(value.weekStart) &&
        isIngredientId(value.ingredientId) &&
        typeof value.collapse === "boolean"
        ? {
            type: value.type,
            weekStart: value.weekStart,
            ingredientId: value.ingredientId,
            collapse: value.collapse,
          }
        : null;
    case "closeNotice":
      return { type: "closeNotice" };
    case "saveProduct":
      return hasOnlyKeys(value, [
        "type",
        "weekStart",
        "ingredientId",
        "unitAmount",
      ]) &&
        isWeekStartString(value.weekStart) &&
        isIngredientId(value.ingredientId) &&
        (value.unitAmount === null ||
          (typeof value.unitAmount === "number" &&
            Number.isFinite(value.unitAmount)))
        ? {
            type: "saveProduct",
            weekStart: value.weekStart,
            ingredientId: value.ingredientId,
            unitAmount: value.unitAmount as number | null,
          }
        : null;
    case "takePendingFill":
      return { type: "takePendingFill" };
    case "reportFill":
      return value.result === "filled" ||
        value.result === "not_found" ||
        value.result === "mismatch"
        ? { type: "reportFill", result: value.result }
        : null;
    case "startCartRun":
      return hasOnlyKeys(value, ["type", "weekStart", "ingredientIds"]) &&
        isWeekStartString(value.weekStart) &&
        Array.isArray(value.ingredientIds) &&
        value.ingredientIds.length > 0 &&
        value.ingredientIds.every(isIngredientId) &&
        new Set(value.ingredientIds).size === value.ingredientIds.length
        ? {
            type: "startCartRun",
            weekStart: value.weekStart,
            ingredientIds: value.ingredientIds,
          }
        : null;
    case "reportCartStep":
      return CART_STEP_RESULTS.includes(value.result as CartStepResult) &&
        isBundleField(value.bundle)
        ? {
            type: "reportCartStep",
            result: value.result as CartStepResult,
            bundle: value.bundle,
          }
        : null;
    case "beginBundleSelect":
      return isCartBundle(value.bundle)
        ? { type: "beginBundleSelect", bundle: value.bundle }
        : null;
    case "beginCartClick":
      return isBundleField(value.bundle)
        ? { type: "beginCartClick", bundle: value.bundle }
        : null;
    case "getCartRun":
    case "takeCartStep":
    case "continueCartRun":
    case "stopCartRun":
    case "closeCartRun":
    case "openCart":
      return { type: value.type };
    case "removeProduct":
      return hasOnlyKeys(value, ["type", "weekStart", "ingredientId"]) &&
        isWeekStartString(value.weekStart) &&
        isIngredientId(value.ingredientId)
        ? {
            type: "removeProduct",
            weekStart: value.weekStart,
            ingredientId: value.ingredientId,
          }
        : null;
    default:
      return parseConnectionMessage(value);
  }
}

/** 연결 코드: 숫자 정확히 8개 (화면이 숫자만 골라 보낸다, design-v3 35.3) */
const PAIRING_CODE_PATTERN = /^\d{8}$/;

function parseConnectionMessage(
  value: Record<string, unknown>,
): ConnectionMessage | null {
  switch (value.type) {
    case "getConnection":
    case "unpair":
    case "closeConnectionNotice":
      return { type: value.type };
    case "pair":
      return hasOnlyKeys(value, ["type", "code"]) &&
        typeof value.code === "string" &&
        PAIRING_CODE_PATTERN.test(value.code)
        ? { type: "pair", code: value.code }
        : null;
    default:
      return null;
  }
}

export function parsePopupMessage(value: unknown): PopupMessage | null {
  if (!isRecord(value)) return null;
  return value.type === "getActiveTabStatus"
    ? { type: "getActiveTabStatus" }
    : parseConnectionMessage(value);
}

export function isTabMessage(value: unknown): value is TabMessage {
  return (
    isRecord(value) &&
    (value.type === "toggleExpanded" || value.type === "connectionChanged")
  );
}
