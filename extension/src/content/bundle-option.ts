/**
 * 쿠팡 상품 화면의 묶음 옵션 ("모두 담기" F2-41, decisions.md 2026-11-30 "묶음 옵션"·"묶음 옵션 규칙 보강" 행).
 * 필요한 수량 n을 나누어떨어지게 하는 묶음 중 가장 큰 k(k ≤ n)를 골라 수량 칸에 n/k (두부 4모 → "2모" × 2, 등심 4개 → "4개" × 1).
 * 나누어떨어지는 묶음이 없으면 지금처럼 수량 n (1단위 옵션이 있으면 그 옵션이 k = 1로 골라진다).
 * 쿠팡을 누르는 코드는 add-to-cart.ts의 pressCartButton과 이 파일의 pressBundleOption 둘뿐이다 (src/no-page-clicks.test.ts).
 * 부르는 곳은 "모두 담기"의 한 품목(cart-step.ts) 하나다. 품목 하나를 눌러 여는 동작(F2-39)은 옵션을 고르지 않는다.
 *
 * 쿠팡 PC 상품 화면 (2026-11-30 심바 PC에서 받은 HTML, 2026-12-01 등심 상품의 옵션 표 outerHTML로 다시 확인):
 *   div.option-table-list__options(.option-table-list__options--SHORT_ATTR)
 *     div.option-table-list__option(.option-table-list__option--selected)
 *       div.option-table-list__option-radio   (input이 아니라 div)
 *       div.option-table-list__option-name    ("1개" · "2개" · "3개" · "4개" · "6개", 두부는 "2모" 등)
 *       div.option-table-list__option-info > div.option-table-list__option-price > span ("47,260원" …) + 배송 배지,
 *         그 옆에 "4개 사면 4,500원 절약" 같은 글 (이름 칸만 읽으므로 상관없다)
 * - 묶음을 고르면 쿠팡이 수량 칸을 1로 되돌릴 수 있다 (그래서 cart-step.ts는 고른 뒤에 n/k를 채운다, e2e 9027.
 *   실제 쿠팡에서 되돌리는지는 미확인, 383행 ③ 심바 손작업).
 *   값 1에서 "수량더하기" 글자 단추가 disabled인 것은 한도가 아니다: 그 단추는 실제로는 빼기다 (stack-v2 E.14.8 (마)).
 *   쿠팡이 넣은 값을 다시 되돌리면, 채운 뒤 다시 읽기(cart-step.ts)에서 달라 누르지 않고 멈춘다 (e2e 9025).
 * - 찾기: 이름 글자(공백·줄바꿈·폭 없는 글자를 지움)가 "{k}{단위}"(앞에 "1kg ×" 같은 중량이 붙어도 됨)인 option.
 *   단위는 품목의 수량 단위(CartTarget.unit — 모·봉·개 등)와 "개"다. "{n}개"만이 아니다(v3-plan F-11). 같은 k가 둘 이상이면 그 k는 쓰지 않는다.
 *   곱하기 앞 글자는 `prefix`로 둔다. 모바일 쿠팡 "모두 담기"는 그 글자가 크기로 읽히고 이 덩어리의 크기와 다른 줄("15구 × 1개"
 *   품목에서 "30구 × 1개")을 `keep` 조건으로 뺀다(F3-44 15번, 팀 기본값 18). PC는 `keep`을 주지 않아 지금과 같다.
 * - 옵션 표가 늦게 그려질 수 있어 수량 칸이 보인 뒤에도 잠시 기다리며 다시 찾는다 (2026-11-30 심바 PC: 등심 "4개"를 찾지 못함).
 * - 누르는 것은 그 옵션의 라디오 칸 하나(사람이 누르는 이벤트 차례). 누른 뒤 다시 찾아 `--selected`를 읽는다.
 * - 크기 탭(1kg/200g)은 이름이 "{k}{단위}"로 끝나지 않아 이 파일은 건드리지 않는다. 모바일 쿠팡 "모두 담기"는 크기 탭(옵션 첫째 단계의
 *   탭 이름·골라짐, decisions 371행)을 src/mobile-cart/size-tab.ts가 읽고 누른 **뒤에** 이 파일로 그 크기 안의 묶음을 고른다(F3-44 4번).
 *   PC는 크기 탭을 누르지 않는다(저장한 상품 주소의 크기 그대로). 가격은 읽지 않는다.
 */
import type { CartBundle, CartUnit } from "../cart-targets.ts";

const OPTION = ".option-table-list__option";
const OPTION_NAME = ".option-table-list__option-name";
const SELECTED = "option-table-list__option--selected";

export type BundleOption = CartBundle & {
  element: HTMLElement;
  selected: boolean;
  /**
   * 이름에서 곱하기 앞 글자(공백을 지움). "15구 × 1개" → "15구", "1kg × 2개" → "1kg", "2개" → null.
   * 앱 웹뷰 담기가 저장한 1개의 양과 다른 크기 줄을 빼는 데 쓴다 (F3-44 15번, 팀 기본값 18). PC는 쓰지 않는다
   */
  prefix: string | null;
};

/** 고를 수 있는 묶음 옵션만 남기는 조건 (주지 않으면 모두) */
export type BundleOptionFilter = (option: BundleOption) => boolean;

/** 찾는 단위: 품목의 수량 단위와 "개" */
export function bundleUnitsFor(unit: CartUnit): CartUnit[] {
  return unit === "개" ? ["개"] : [unit, "개"];
}

/** 공백·줄바꿈·폭 없는 글자를 지운다 */
function compact(text: string): string {
  return text.replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, "");
}

/** 이름이 "{k}{단위}"(앞에 "… ×"가 붙어도 됨)면 그 묶음, 아니면 null */
export function bundleOf(
  name: string | null | undefined,
  units: readonly CartUnit[],
): CartBundle | null {
  const text = compact(name ?? "");
  for (const unit of units) {
    const match = new RegExp(`^(?:.*[×xX*])?(\\d+)${unit}$`).exec(text);
    const size = match === null ? Number.NaN : Number(match[1]);
    if (Number.isSafeInteger(size) && size > 0) return { size, unit };
  }
  return null;
}

/** 이름의 곱하기 앞 글자 (없으면 null) */
function prefixOf(name: string | null | undefined): string | null {
  const match = /^(.+)[×xX*]/.exec(compact(name ?? ""));
  return match?.[1] ?? null;
}

/** 이름이 "{k}{단위}"인 묶음 옵션들. keep을 주면 그 조건에 맞는 것만 */
export function findBundleOptions(
  root: ParentNode,
  units: readonly CartUnit[],
  keep?: BundleOptionFilter,
): BundleOption[] {
  const found = Array.from(root.querySelectorAll<HTMLElement>(OPTION)).flatMap(
    (element) => {
      const name = element.querySelector(OPTION_NAME)?.textContent;
      const bundle = bundleOf(name, units);
      return bundle === null
        ? []
        : [
            {
              ...bundle,
              element,
              selected: element.classList.contains(SELECTED),
              prefix: prefixOf(name),
            },
          ];
    },
  );
  return keep === undefined ? found : found.filter(keep);
}

/** 옵션 표가 늦게 그려질 수 있어 잠시 기다리며 다시 찾는다. 끝까지 없으면 [] */
export async function waitBundleOptions(
  root: ParentNode,
  units: readonly CartUnit[],
  options: { timeoutMs: number; wait: (ms: number) => Promise<void> },
): Promise<BundleOption[]> {
  const step = 100;
  for (let waited = 0; waited < options.timeoutMs; waited += step) {
    const found = findBundleOptions(root, units);
    if (found.length > 0) return found;
    await options.wait(step);
  }
  return findBundleOptions(root, units);
}

export type BundlePlan =
  /** 묶음 옵션을 건드리지 않고 수량 칸에 fill */
  | { kind: "none"; fill: number }
  /** 이 묶음을 골라 두고 수량 칸에 fill (= n / k) */
  | { kind: "select"; bundle: CartBundle; fill: number }
  /** 맞게 고를 수 없다: 나누어떨어지는 묶음이 없는데 1단위가 아닌 묶음이 골라져 있음 */
  | { kind: "unsure"; bundle: CartBundle };

/** 그 크기의 묶음이 정확히 하나면 그것 */
function only(options: readonly BundleOption[], size: number) {
  const matching = options.filter((o) => o.size === size);
  return matching.length === 1 ? matching[0] : undefined;
}

/**
 * 필요한 수량 n에 맞는 계획: n을 나누어떨어지게 하는 묶음 중 가장 큰 k를 골라 수량 n/k.
 * 없으면 지금처럼 수량 n. 다만 1단위가 아닌 묶음이 골라져 있으면 그대로 담으면 n배가 되므로 멈춘다 (리더십 판단 2026-11-30).
 */
export function planBundle(
  options: readonly BundleOption[],
  quantity: number,
): BundlePlan {
  const sizes = [...new Set(options.map((o) => o.size))]
    .filter((size) => size <= quantity && quantity % size === 0)
    .filter((size) => only(options, size) !== undefined)
    .sort((a, b) => b - a);
  const [best] = sizes;
  const chosen = best === undefined ? undefined : only(options, best);
  if (chosen !== undefined) {
    return {
      kind: "select",
      bundle: { size: chosen.size, unit: chosen.unit },
      fill: quantity / chosen.size,
    };
  }
  const selected = options.find((o) => o.selected);
  if (selected === undefined || selected.size === 1) {
    return { kind: "none", fill: quantity };
  }
  return { kind: "unsure", bundle: { size: 1, unit: selected.unit } };
}

/** 그 묶음이 지금 골라져 있나 (다시 찾아 읽기) */
export function isBundleSelected(
  root: ParentNode,
  bundle: CartBundle,
  keep?: BundleOptionFilter,
): boolean {
  const option = only(
    findBundleOptions(root, [bundle.unit], keep),
    bundle.size,
  );
  return option?.selected === true;
}

/** 라디오 칸 (input이 아니라 div). 없으면 옵션 요소 */
const OPTION_RADIO = ".option-table-list__option-radio";

/**
 * 사람이 마우스로 누를 때와 같은 차례의 이벤트 (2026-11-30 심바 PC: option 요소의 `click()`으로는 골라지지 않았다).
 * 쿠팡이 click이 아니라 pointerdown·mousedown 등에 반응할 수 있어 모두 보낸다. 모두 bubbles·composed라
 * 라디오 칸에 보내면 옵션 요소와 그 위 부모의 처리기에도 닿는다.
 */
const USER_PRESS_SEQUENCE = [
  ["pointerover", "pointer", 0],
  ["mouseover", "mouse", 0],
  ["pointerdown", "pointer", 1],
  ["mousedown", "mouse", 1],
  ["pointerup", "pointer", 0],
  ["mouseup", "mouse", 0],
  ["click", "mouse", 0],
] as const;

function pressLikeUser(target: HTMLElement): void {
  const rect = target.getBoundingClientRect();
  const init = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: target.ownerDocument.defaultView,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2,
    button: 0,
  };
  for (const [type, kind, buttons] of USER_PRESS_SEQUENCE) {
    target.dispatchEvent(
      kind === "pointer"
        ? new PointerEvent(type, {
            ...init,
            buttons,
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
          })
        : new MouseEvent(type, { ...init, buttons, detail: 1 }),
    );
  }
}

/**
 * 그 개수의 묶음 옵션을 누른다 (이미 골라져 있으면 누르지 않는다). 하나로 찾지 못하면 false.
 * 누르는 곳은 그 옵션의 라디오 칸(없으면 옵션 요소). 이벤트가 위로 올라가 옵션·부모의 처리기에도 닿는다.
 */
export function pressBundleOption(
  root: ParentNode,
  bundle: CartBundle,
  keep?: BundleOptionFilter,
): boolean {
  const option = only(
    findBundleOptions(root, [bundle.unit], keep),
    bundle.size,
  );
  if (option === undefined) return false;
  if (!option.selected) {
    pressLikeUser(
      option.element.querySelector<HTMLElement>(OPTION_RADIO) ?? option.element,
    );
  }
  return true;
}

/**
 * 누른 뒤 골라질 때까지 기다린다. 쿠팡이 노드를 다시 그려도 되게 매번 새로 찾아 읽는다. 시간 안에 안 되면 false
 */
export async function waitBundleSelected(
  root: ParentNode,
  bundle: CartBundle,
  options: {
    timeoutMs: number;
    wait: (ms: number) => Promise<void>;
    keep?: BundleOptionFilter;
  },
): Promise<boolean> {
  const step = 100;
  for (let waited = 0; waited <= options.timeoutMs; waited += step) {
    if (isBundleSelected(root, bundle, options.keep)) return true;
    await options.wait(step);
  }
  return isBundleSelected(root, bundle, options.keep);
}
