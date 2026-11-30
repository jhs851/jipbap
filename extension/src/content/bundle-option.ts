/**
 * 쿠팡 상품 화면의 "n개" 묶음 옵션 ("모두 담기" F2-41, decisions.md 2026-11-30 "묶음 옵션" 행).
 * 필요한 수량과 딱 맞는 "n개" 묶음이 있으면 그 옵션을 고르고 수량 칸은 1. 없으면 지금처럼 1개 옵션에 수량 n.
 * 쿠팡을 누르는 코드는 add-to-cart.ts의 pressCartButton과 이 파일의 pressBundleOption 둘뿐이다 (src/no-page-clicks.test.ts).
 * 부르는 곳은 "모두 담기"의 한 품목(cart-step.ts) 하나다. 품목 하나를 눌러 여는 동작(F2-39)은 옵션을 고르지 않는다.
 *
 * 쿠팡 PC 상품 화면 (2026-11-30 심바 PC에서 받은 HTML):
 *   div.option-table-list__options
 *     div.option-table-list__option(.option-table-list__option--selected)
 *       div.option-table-list__option-radio   (input이 아니라 div)
 *       div.option-table-list__option-name    ("1개" · "2개" · "3개" · "4개" · "6개")
 *       div.option-table-list__option-price > span ("40,170원" …)
 * - 찾기: 이름 글자가 정확히 "{n}개"인 option. 정확히 하나일 때만 쓴다 (없거나 둘 이상이면 그 개수 묶음은 없는 것으로 본다).
 * - 누르는 것은 그 option 요소 하나. 누른 뒤 그 option에 `--selected`가 붙었는지 다시 읽는다.
 * - 중량 탭(1kg/200g 등)은 건드리지 않는다: 이름이 "{n}개"인 것만 고르므로 중량은 저장한 상품 주소의 것 그대로다.
 * - 가격은 읽지 않는다.
 */

const OPTION = ".option-table-list__option";
const OPTION_NAME = ".option-table-list__option-name";
const SELECTED = "option-table-list__option--selected";

export type BundleOption = {
  element: HTMLElement;
  count: number;
  selected: boolean;
};

/** 이름 글자가 정확히 "{n}개"면 n (공백 무시), 아니면 null */
export function bundleCountOf(name: string | null | undefined): number | null {
  const match = /^(\d+)개$/.exec((name ?? "").replace(/\s+/g, ""));
  const count = match === null ? Number.NaN : Number(match[1]);
  return Number.isSafeInteger(count) && count > 0 ? count : null;
}

/** 이름이 "{n}개"인 묶음 옵션들 */
export function findBundleOptions(root: ParentNode): BundleOption[] {
  return Array.from(root.querySelectorAll<HTMLElement>(OPTION)).flatMap(
    (element) => {
      const count = bundleCountOf(
        element.querySelector(OPTION_NAME)?.textContent,
      );
      return count === null
        ? []
        : [{ element, count, selected: element.classList.contains(SELECTED) }];
    },
  );
}

export type BundlePlan =
  /** 묶음 옵션을 건드리지 않고 수량 칸에 fill */
  | { kind: "none"; fill: number }
  /** 이 개수의 묶음을 골라 두고 수량 칸에 fill */
  | { kind: "select"; count: number; fill: number }
  /** 맞게 고를 수 없다: 딱 맞는 묶음이 없는데 1개가 아닌 묶음이 골라져 있고 "1개"도 하나로 찾을 수 없음 */
  | { kind: "unsure" };

function only(options: readonly BundleOption[], count: number) {
  const matching = options.filter((o) => o.count === count);
  return matching.length === 1 ? matching[0] : undefined;
}

/**
 * 필요한 수량 n에 맞는 계획.
 * - "n개"가 하나 있으면 그것 + 수량 1 (n이 1이면 "1개" + 수량 1).
 * - 없으면 지금처럼 수량 n. 다만 1개가 아닌 묶음이 골라져 있으면 "1개"를 골라 두고 수량 n (결정 행 "1개 옵션에 수량 n").
 *   "1개"가 없으면 고르지 않고 멈춘다 (2개 묶음에 n개를 담는 일을 막는다).
 */
export function planBundle(
  options: readonly BundleOption[],
  quantity: number,
): BundlePlan {
  if (only(options, quantity) !== undefined) {
    return { kind: "select", count: quantity, fill: 1 };
  }
  const selected = options.find((o) => o.selected);
  if (selected === undefined || selected.count === 1) {
    return { kind: "none", fill: quantity };
  }
  return only(options, 1) !== undefined
    ? { kind: "select", count: 1, fill: quantity }
    : { kind: "unsure" };
}

/** 그 개수의 묶음이 지금 골라져 있나 (다시 읽기) */
export function isBundleSelected(root: ParentNode, count: number): boolean {
  return only(findBundleOptions(root), count)?.selected === true;
}

/** 그 개수의 묶음 옵션 요소를 누른다 (이미 골라져 있으면 누르지 않는다). 하나로 찾지 못하면 false */
export function pressBundleOption(root: ParentNode, count: number): boolean {
  const option = only(findBundleOptions(root), count);
  if (option === undefined) return false;
  if (!option.selected) option.element.click();
  return true;
}
