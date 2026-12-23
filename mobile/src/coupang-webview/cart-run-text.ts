/**
 * 앱 웹뷰 "모두 담기"의 글 (design-v3 54.5~54.9, design-v2 20.15 — 문구는 명세의 굵은 글자 그대로).
 * 결과 줄은 20.15 "결과 목록"·"담은 모양"·"실패 이유"와 54.8 "결과 줄에 더하는 것"의 표를 따른다.
 */

import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { SizeCount } from "../../../domain/size-plan.ts";
import type { CartBundle } from "../../../extension/src/cart-targets.ts";
import type { MobileCartPart } from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import type { SizeName } from "../../../extension/src/webview/webview-messages.ts";
import { formatNumber } from "../plan/plan-format";
import { formatAmount } from "../shopping/shopping-format";
import type {
  CartRunItem,
  CartTally,
  FailReason,
  ItemResult,
  StopReason,
} from "./cart-run-model";

export const CART_RUN_TEXT = {
  title: "쿠팡 장바구니 담기",
  confirmTitle: (n: number) => `장바구니에 ${n}개 품목을 담을까요?`,
  confirmNothing: "이번에 담을 품목이 없습니다",
  /** 확인에 재고 확인 줄만 있고 모두 0 (바-11, 20.15 1번) */
  confirmStockOnly: "떨어진 재고 확인 품목을 담을까요?",
  /** 재고 확인 묶음 머리말·꼬리말 (바-11, 54.5 "재고 확인 묶음") */
  stockHeader: "재고 확인",
  stockFooter:
    "떨어진 품목만 개수를 올려 주세요. 1개는 저장한 상품 하나입니다.",
  otherDevice:
    "다른 기기에서 오늘 담은 품목은 여기에서 알 수 없습니다. 이미 담았다면 0으로 두세요.",
  caution:
    '집밥이 앱 안 쿠팡 화면에서 상품 화면을 차례로 열고 수량을 채운 뒤 "장바구니 담기"를 누릅니다. 바로 구매나 결제는 누르지 않습니다. 담는 동안 집밥 앱을 켜 두세요.',
  blockedByInvalid: "개수가 맞지 않는 품목이 있어 담기를 시작할 수 없습니다.",
  blockedByZero:
    "모든 품목을 0으로 두었습니다. 담으려면 개수를 1 이상으로 바꿔 주세요.",
  /** 재고 확인 줄만 있고 모두 0 (바-11, 20.15 6번 — inkMuted, 아이콘 없음) */
  blockedByStockZero: "아직 개수를 올린 품목이 없습니다.",
  cancel: "취소",
  start: "담기 시작",
  progressCount: (k: number, n: number) => `담는 중 ${k} / ${n}`,
  opening: "쿠팡을 여는 중…",
  stop: "멈추기",
  stopping: "멈추는 중…",
  progressNotice:
    "담는 동안 집밥 앱을 켜 두세요. 쿠팡 화면은 누를 수 없습니다.",
  cartNote:
    "담은 상품은 내 쿠팡 장바구니에 있습니다. 결제하기 전에 쿠팡 앱에서 장바구니를 꼭 확인해 주세요.",
  openCart: "쿠팡 앱에서 장바구니 열기",
  resume: "남은 품목 담기",
  close: "닫기",
  closeLabel: "닫기",
  back: "돌아가기",
} as const;

/** 멈춘 이유 알림 줄 (54.9 표). 실패 종류는 danger, 앱을 떠남은 알림(warn) */
export const STOP_NOTICE: Partial<
  Record<StopReason, { kind: "notice" | "failure"; text: string }>
> = {
  left_app: {
    kind: "notice",
    text: "집밥 앱을 떠나 담기를 멈췄습니다. 담는 동안에는 집밥 앱을 켜 두세요.",
  },
  blocked: {
    kind: "failure",
    text: "쿠팡이 담기를 막았거나 쿠팡 로그인이 풀렸습니다. 남은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
  },
  webview_failed: {
    kind: "failure",
    text: "앱 안에서 쿠팡 화면을 열지 못했습니다. 남은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
  },
  offline: {
    kind: "failure",
    text: "인터넷 연결이 끊겨 멈췄습니다. 연결을 확인한 뒤 남은 품목을 담아 주세요.",
  },
};

/** 담기 전 실패 (54.9 "담기 전 실패", 웹뷰 자리의 오류 화면) */
export const BEFORE_START_FAILURE = {
  webview_failed: {
    title: "쿠팡 화면을 열지 못했습니다",
    body: "앱 안에서 쿠팡 화면을 열지 못해 아무것도 담지 않았습니다. 이번에는 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
    action: "close",
  },
  offline: {
    title: "인터넷에 연결되어 있지 않습니다",
    body: "아무것도 담지 않았습니다. 연결을 확인한 뒤 다시 해 주세요.",
    action: "back",
  },
  blocked: {
    title: "쿠팡 화면을 열지 못했습니다",
    body: "쿠팡이 화면을 보여 주지 않아 아무것도 담지 않았습니다. 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
    action: "close",
  },
} as const;

export type BeforeStartFailure = keyof typeof BEFORE_START_FAILURE;

/** 결과 첫 줄: `{k}개 담음 · {f}개 실패 · {r}개 남음 · {s}개 품절` (0인 뒤 셋은 적지 않는다, design-v3 54.8) */
export function resultTitleOf(tally: CartTally): string {
  return [
    `${tally.added}개 담음`,
    ...(tally.failed > 0 ? [`${tally.failed}개 실패`] : []),
    ...(tally.remaining > 0 ? [`${tally.remaining}개 남음`] : []),
    ...(tally.soldOut > 0 ? [`${tally.soldOut}개 품절`] : []),
  ].join(" · ");
}

/**
 * 빠지는 품목의 수 (20.15 "빠지는 품목의 셈" 표). stock = 재고 확인 (상품을 저장하지 않은 상시 재고 ㉡ + 개수 0인 재고 확인 줄 ㉠),
 * skipped = 이번에 뺌 (개수 0인 일반 줄)
 */
export type CartExcluded = {
  stock: number;
  noProduct: number;
  home: number;
  already: number;
  skipped: number;
};

/** 빠지는 품목 (0인 것은 적지 않는다). withGuide: 확인에서만 뒤 안내 (54.5 3번 앱 문장) */
export function excludedLineOf(
  excluded: CartExcluded,
  withGuide: boolean,
): string | null {
  const parts = [
    ["재고 확인", excluded.stock],
    ["상품을 저장하지 않은 품목", excluded.noProduct],
    ["집에 있음", excluded.home],
    ["이미 담은 품목", excluded.already],
    ["이번에 뺌", excluded.skipped],
  ] as const;
  const listed = parts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  if (listed.length === 0) return null;
  const guide =
    withGuide && excluded.noProduct > 0
      ? " 상품을 저장하지 않은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요."
      : "";
  return `빠지는 품목: ${listed.join(", ")}.${guide}`;
}

/** 사는 양: 개수 × 1개의 양 (1.13 표기). 분량 없는 살 것은 개수만 (20.15 "T") */
function boughtAmountOf(item: CartRunItem, count: number): string {
  if (item.unitAmount === null || item.itemUnit === null) {
    return `${formatNumber(count)}개`;
  }
  return formatAmount(count * item.unitAmount, item.itemUnit as IngredientUnit);
}

/**
 * 확인 품목 줄의 둘째 줄 조각 (design-v3 54.5 "둘째 줄의 줄 바꿈", C-40): 앞말 / 사는 양의 수량 / `· 원래 {n}{단위}`.
 * 줄은 조각 사이에서만 바뀐다. 조각을 공백 하나로 이으면 둘째 줄 글(20.15 표: 처음 / 바꿈 / 0)과 같다.
 * 재고 확인 줄은 담지 않음 / 사는 양 {n}개 ("원래" 없음, 바-11)
 */
export function confirmSecondLinePiecesOf(
  item: CartRunItem,
  count: number,
): string[] {
  if (item.stockCheck) {
    return count === 0
      ? ["담지 않음"]
      : ["사는 양", `${formatNumber(count)}개`];
  }
  const original = `· 원래 ${formatNumber(item.original)}${item.cartUnit}`;
  if (count === 0) return ["이번에 뺌", original];
  const bought = ["사는 양", boughtAmountOf(item, count)];
  return count === item.original ? bought : [...bought, original];
}

/**
 * ±로 바뀐 뒤 한 번 읽는 글 (20.15 스크린 리더): "{등심} {4}개, 사는 양 800 g" / "{두부} 이번에 뺌".
 * 재고 확인 줄 (바-11): "{김치} {1}개" / "{김치} 담지 않음"
 */
export function confirmChangeAnnouncementOf(
  item: CartRunItem,
  count: number,
): string {
  if (item.stockCheck) {
    return count === 0
      ? `${item.name} 담지 않음`
      : `${item.name} ${formatNumber(count)}개`;
  }
  if (count === 0) return `${item.name} 이번에 뺌`;
  return `${item.name} ${formatNumber(count)}${item.cartUnit}, 사는 양 ${boughtAmountOf(item, count)}`;
}

/** 진행 줄의 품목 부분 (20.15 "진행", 55.14-3에서 담는 중 k / n 뒤에 붙음): `{목살} · {3}개` */
export function progressLineOf(item: CartRunItem): string {
  return `${item.name} · ${formatNumber(item.count)}${item.cartUnit}`;
}

/** 크기 이름: 쿠팡 탭 이름 그대로. 읽지 못했으면 품목 단위로 적는다(드묾) */
function sizeLabelOf(
  size: number,
  names: readonly SizeName[],
  itemUnit: string | null,
): string {
  const found = names.find((entry) => entry.size === size);
  return found?.name ?? `${formatNumber(size)}${itemUnit ?? ""}`;
}

function bundleText(bundle: CartBundle, count: number): string {
  return `${bundle.size}${bundle.unit} 묶음 ${count / bundle.size}개`;
}

/** 담은 모양 하나 (20.15 "담은 모양") */
function partShapeOf(
  part: Pick<MobileCartPart, "size" | "count" | "bundle">,
  item: CartRunItem,
  names: readonly SizeName[],
): string {
  if (part.size === null) {
    return part.bundle === null
      ? `${formatNumber(part.count)}${item.cartUnit}`
      : bundleText(part.bundle, part.count);
  }
  const size = sizeLabelOf(part.size, names, item.itemUnit);
  return part.bundle === null
    ? `${size} ${formatNumber(part.count)}개`
    : `${size} ${bundleText(part.bundle, part.count)}`;
}

function partsShapeOf(
  parts: readonly Pick<MobileCartPart, "size" | "count" | "bundle">[],
  item: CartRunItem,
  names: readonly SizeName[],
): string {
  return parts.map((part) => partShapeOf(part, item, names)).join(" + ");
}

function failTextOf(
  reason: FailReason,
  failed: MobileCartPart | null,
  item: CartRunItem,
): string {
  switch (reason) {
    case "not_opened":
      return "상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.";
    case "quantity_not_found":
      return "수량 칸을 찾지 못했습니다. 품절이거나 로그인이 필요할 수 있습니다.";
    case "quantity_mismatch":
      return `수량이 ${formatNumber(failed?.count ?? item.count)}개로 들어가지 않아 담지 않았습니다.`;
    case "button_not_found":
      return "장바구니 담기 단추를 찾지 못해 담지 않았습니다. 품절이거나 로그인이 필요할 수 있습니다.";
    case "bundle_not_selected": {
      const bundle = failed?.bundle ?? null;
      const label =
        bundle === null
          ? `${formatNumber(failed?.count ?? item.count)}개`
          : `${bundle.size}${bundle.unit}`;
      return `${label} 묶음 옵션을 고르지 못해 담지 않았습니다. 옵션과 수량을 직접 골라 담아 주세요.`;
    }
    case "unconfirmed":
      return "장바구니 담기를 눌렀지만 담겼는지 확인하지 못했습니다. 장바구니에서 확인해 주세요.";
    case "size_not_selected":
      return "크기 탭을 눌렀지만 골라지지 않아 담지 않았습니다. 크기와 수량을 직접 골라 담아 주세요.";
    case "product_changed":
      return "크기 탭을 누르자 다른 상품 화면이 열려 담지 않았습니다. 크기와 수량을 직접 골라 담아 주세요.";
  }
}

const REMAIN_TEXT = {
  after_failure: "실패에서 멈춤",
  stopped: "멈춤",
  left_app: "앱을 떠나 멈춤",
} as const;

export type ResultMark = "added" | "failed" | "remaining" | "skipped";

/** 결과 한 줄 (54.8 4번). extras: 덧붙임 줄 (색 이름은 토큰) */
export type ResultRowText = {
  mark: ResultMark;
  line: string;
  extras: { text: string; tone: "warn" | "danger" | "inkMuted" }[];
};

const SIZE_NOT_CHOSEN = "크기를 고르지 못해 열린 화면 그대로 담았습니다.";
const SOLD_OUT_NEXT =
  "다른 상품은 장보기의 검색으로 찾기에서 골라 담아 주세요.";

function leftoverOf(
  item: CartRunItem,
  done: readonly MobileCartPart[],
  failed: MobileCartPart | null,
  notTried: readonly SizeCount[],
): Pick<MobileCartPart, "size" | "count" | "bundle">[] {
  // 크기 탭 없이 묶음을 섞어 담다 멈춤: 담을 개수에서 담은 개수를 뺀 나머지 하나 (실패한 덩어리와 해 보지 않은 덩어리를 합침)
  const plain =
    (failed === null || failed.size === null) &&
    done.length > 0 &&
    done.every((part) => part.size === null);
  if (plain) {
    const left = item.count - done.reduce((sum, part) => sum + part.count, 0);
    return left > 0 ? [{ size: null, count: left, bundle: null }] : [];
  }
  const failedPart =
    failed !== null && failed.size !== null
      ? [{ size: failed.size, count: failed.count, bundle: null }]
      : [];
  return [
    ...failedPart,
    ...notTried.map((left) => ({
      size: left.size,
      count: left.count,
      bundle: null,
    })),
  ];
}

export function resultRowOf(
  item: CartRunItem,
  result: ItemResult,
): ResultRowText {
  const name = item.name;
  switch (result.kind) {
    case "added":
      return {
        mark: "added",
        line: `${name} · ${partsShapeOf(result.parts, item, result.sizeNames)}`,
        // 처음 담음 줄 → 크기를 고르지 못함 줄 (54.8)
        extras: [
          ...(result.firstName === null
            ? []
            : [
                {
                  text: `처음 담은 상품: ${result.firstName}. 맞는 상품인지 장바구니에서 확인해 주세요.`,
                  tone: "warn" as const,
                },
              ]),
          ...(result.sizeNotChosen
            ? [{ text: SIZE_NOT_CHOSEN, tone: "warn" as const }]
            : []),
        ],
      };
    case "other_product":
      return {
        mark: "failed",
        line: `${name} 저장한 상품과 다른 상품이 열려 담지 않았습니다.`,
        extras: [
          { text: `열린 상품: ${result.openedName}`, tone: "danger" },
          {
            text: "상품이 바뀌었으면 장보기에서 저장한 상품 바꾸기로 다시 저장해 주세요.",
            tone: "inkMuted",
          },
        ],
      };
    case "name_unread":
      return {
        mark: "failed",
        line: `${name} 상품 이름을 읽지 못해 담지 않았습니다.`,
        extras: [
          {
            text: "상품 화면에서 직접 확인하고 담아 주세요.",
            tone: "inkMuted",
          },
        ],
      };
    case "failed": {
      const reason = failTextOf(result.reason, result.failed, item);
      const size = result.failed?.size ?? null;
      const prefixed =
        size === null
          ? reason
          : `${sizeLabelOf(size, result.sizeNames, item.itemUnit)}: ${reason}`;
      if (result.done.length === 0) {
        return { mark: "failed", line: `${name} ${prefixed}`, extras: [] };
      }
      const leftover = leftoverOf(
        item,
        result.done,
        result.failed,
        result.notTried,
      );
      return {
        mark: "failed",
        line: `${name} · ${partsShapeOf(result.done, item, result.sizeNames)} 담음 · ${partsShapeOf(leftover, item, result.sizeNames)} 확인 필요`,
        extras: [{ text: prefixed, tone: "danger" }],
      };
    }
    case "partial": {
      const leftover = leftoverOf(item, result.done, null, result.notTried);
      const tail =
        leftover.length === 0
          ? ""
          : ` · ${partsShapeOf(leftover, item, result.sizeNames)} 확인 필요`;
      return {
        mark: "remaining",
        line: `${name} · ${partsShapeOf(result.done, item, result.sizeNames)} 담음${tail}`,
        extras: [{ text: REMAIN_TEXT[result.why], tone: "inkMuted" }],
      };
    }
    case "sold_out":
      // design-v3 54.8 "품절" (designer 확인 2026-12-11): 할 일은 결과 밖(장보기의 검색으로 찾기)이라 덧붙임 줄 하나
      return {
        mark: "skipped",
        line: `${name} · 품절이라 담지 않음`,
        extras: [{ text: SOLD_OUT_NEXT, tone: "inkMuted" }],
      };
    case "left_unknown":
      return {
        mark: "failed",
        line: `${name} 앱을 떠난 사이 담겼는지 확인하지 못했습니다. 장바구니에서 확인해 주세요.`,
        extras: [],
      };
    case "blocked":
      return {
        mark: "failed",
        line: `${name} 쿠팡이 상품 화면을 보여 주지 않아 담지 않았습니다.`,
        extras: [],
      };
    case "webview_failed":
      return {
        mark: "failed",
        line: `${name} 앱 안 쿠팡 화면이 열리지 않아 담지 않았습니다.`,
        extras: [],
      };
    case "offline":
      return {
        mark: "failed",
        line: `${name} 인터넷 연결이 끊겨 담지 않았습니다.`,
        extras: [],
      };
    case "remaining":
      return {
        mark: "remaining",
        line: `${name} ${REMAIN_TEXT[result.why]}`,
        extras: [],
      };
  }
}

/** 상태 글자와 VoiceOver 이름 (20.15: 글자는 숨기고 "담음·실패·남음"으로 읽는다) */
export const RESULT_MARK = {
  added: { glyph: "✓", spoken: "담음", tone: "ok" },
  failed: { glyph: "!", spoken: "실패", tone: "danger" },
  remaining: { glyph: "–", spoken: "남음", tone: "inkMuted" },
  // 품절이라 건너뜀 (2026-12-11). 모양은 남음과 같고 읽는 말만 다르다 (design-v3 54.8)
  skipped: { glyph: "–", spoken: "건너뜀", tone: "inkMuted" },
} as const;

/** 결과 줄을 한 줄로 읽는 이름: "{목살}, 실패, …" (가운뎃점은 쉼표로) */
export function resultRowLabelOf(
  item: CartRunItem,
  row: ResultRowText,
): string {
  const rest = row.line.slice(item.name.length).replace(/^ · | /, "");
  return [
    item.name,
    RESULT_MARK[row.mark].spoken,
    rest,
    ...row.extras.map((extra) => extra.text),
  ]
    .map((part) =>
      part
        .replaceAll(" · ", ", ")
        .replaceAll(" + ", ", 더하기 ")
        // "처음 담은 상품: {이름}. 맞는…" → "처음 담은 상품, {이름}, 맞는…" (54.8 스크린 리더)
        .replace(/^(처음 담은 상품|열린 상품): /, "$1, ")
        .replace(/\. (맞는 상품인지)/, ", $1"),
    )
    .filter((part) => part !== "")
    .join(", ");
}
