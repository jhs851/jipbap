/**
 * 확장 안의 메시지 (docs/stack-v2.md 쿠팡 확장 절 E.3 "서버를 부르는 곳").
 *
 * 콘텐츠 스크립트는 쿠팡 출처로 요청해서 우리 API(CORS 허용 없음, docs/api-v2.md 8.3)를 읽지 못한다.
 * 그래서 서버 호출과 저장은 서비스 워커만 하고, 콘텐츠 스크립트·팝업은 여기 적힌 정해진 메시지만 보낸다.
 * 주소를 통째로 받아 대신 부르는 메시지는 두지 않는다 (Chrome 문서 "Content scripts are less trustworthy").
 */
import type { ShoppingListView } from "../../domain/shopping-list-view.ts";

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
};

export type ShoppingViewResult =
  | ShoppingViewReady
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
  | { type: "reportMount"; status: MountStatus };

/** 팝업(확장 화면) → 서비스 워커 */
export type PopupMessage = { type: "getActiveTabStatus" };

/** 서비스 워커 → 콘텐츠 스크립트 (도구 막대 아이콘을 눌렀을 때) */
export type TabMessage = { type: "toggleExpanded" };

export type PanelStateResult = {
  ui: PanelUiState;
  cached: ShoppingViewReady | null;
};

/** 팝업이 보일 안내 (design-v2 20.9). */
export type ActiveTabStatus = "failed" | "hidden" | "not-coupang";

const WEEK_START_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MOUNT_STATUSES: readonly MountStatus[] = ["mounted", "failed", "hidden"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
    default:
      return null;
  }
}

export function parsePopupMessage(value: unknown): PopupMessage | null {
  return isRecord(value) && value.type === "getActiveTabStatus"
    ? { type: "getActiveTabStatus" }
    : null;
}

export function isTabMessage(value: unknown): value is TabMessage {
  return isRecord(value) && value.type === "toggleExpanded";
}
