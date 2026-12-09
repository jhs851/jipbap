/**
 * 쿠팡 상품 화면의 크기 탭 읽기·누르기 (C-22, F3-44 1·4·12번, decisions 371행 첫째 단계, stack-v2 E.14.8 (가)(나)).
 * 운반 층과 상관없는 순수 모듈이다: 받은 문서(root)만 읽고 누른다.
 *
 * 읽는 범위 (371행): 옵션 표(`.option-table-v2`) 안 **첫째 단계 탭의 이름과 골라짐**만. 가격("원")·상품명·둘째 단계 옵션 목록은
 * 이 파일에서 읽지 않는다(옵션 목록은 bundle-option.ts가 이름 칸만 읽는다).
 * 누르는 것: 크기가 정해진 탭 하나(pressSizeTab). 쿠팡의 단추를 누르는 함수는 src/no-page-clicks.test.ts가 목록으로 지키고,
 * pressSizeTab을 부르는 곳은 "모두 담기"의 한 품목(mobile-cart-step.ts) 하나다. 품목 하나 누르기는 탭을 읽지도 누르지도 않는다.
 *
 * 구조 (2026-12-09 아이폰 Safari 등심 7006325087, g-open·g-tab):
 *   .option-table-v2 > .tab-selector-container > .tab-selector.tab-selector--TAB > .tab-selector__tabbar > .tab-selector__tab-list
 *     > div.tab-selector__tab(.tab-selector__tab--selected) > div.tab-selector__tab-title ("1kg" · "200g")
 * 탭은 `div`이고 `role`·`aria-*`가 없다. 누르면 **같은 주소에서** 옵션 목록과 품목 번호가 다시 그려진다(E.14.8 (나)).
 * 탭 `div`가 `click()`으로 바뀌는지는 미확인이라, 묶음 라디오처럼 사람이 누를 때의 이벤트 차례를 보낸다(bundle-option.ts와 같은 차례).
 */
import type { CartUnit } from "../cart-targets.ts";
import { parseSizeTabName } from "./size-tab-name.ts";

const TAB = ".option-table-v2 .tab-selector__tab";
const TAB_TITLE = ".tab-selector__tab-title";
const SELECTED = "tab-selector__tab--selected";
const STEP_MS = 100;

export type SizeTab = {
  element: HTMLElement;
  /** 공백을 다듬은 이름 */
  name: string;
  /** 품목 단위로 읽은 크기, 크기로 읽지 않으면 null (size-tab-name.ts) */
  size: number | null;
  selected: boolean;
};

/** 탭 이름을 크기로 읽는 데 쓰는 품목 정보 */
export type SizeTabUnits = { itemUnit: string; cartUnit: CartUnit };

/** 옵션 표 안의 크기 탭들 (탭 줄이 없으면 []) */
export function readSizeTabs(root: ParentNode, units: SizeTabUnits): SizeTab[] {
  return Array.from(root.querySelectorAll<HTMLElement>(TAB)).map((element) => {
    const name = element.querySelector(TAB_TITLE)?.textContent?.trim() ?? "";
    return {
      element,
      name,
      size: parseSizeTabName(name, units.itemUnit, units.cartUnit),
      selected: element.classList.contains(SELECTED),
    };
  });
}

/** 크기를 100배 정수로 맞춰 비교 (size-plan.ts와 같은 기준, 소수 두 자리) */
export function sameSize(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}

/** 그 크기의 탭이 정확히 하나면 그것 */
function only(tabs: readonly SizeTab[], size: number): SizeTab | undefined {
  const matching = tabs.filter(
    (tab) => tab.size !== null && sameSize(tab.size, size),
  );
  return matching.length === 1 ? matching[0] : undefined;
}

/** 그 크기의 탭이 지금 골라져 있나 (다시 찾아 읽기) */
export function isSizeTabSelected(
  root: ParentNode,
  size: number,
  units: SizeTabUnits,
): boolean {
  return only(readSizeTabs(root, units), size)?.selected === true;
}

/** 사람이 마우스로 누를 때와 같은 차례의 이벤트 (bundle-option.ts pressLikeUser와 같다. PC 파일은 고치지 않으므로 여기에 둔다) */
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
 * 그 크기의 탭을 누른다 (이미 골라져 있으면 누르지 않는다). 하나로 찾지 못하면 false.
 * 누르는 곳은 탭의 이름 칸(없으면 탭). 이벤트가 위로 올라가 탭·부모의 처리기에도 닿는다.
 */
export function pressSizeTab(
  root: ParentNode,
  size: number,
  units: SizeTabUnits,
): boolean {
  const tab = only(readSizeTabs(root, units), size);
  if (tab === undefined) return false;
  if (!tab.selected) {
    pressLikeUser(
      tab.element.querySelector<HTMLElement>(TAB_TITLE) ?? tab.element,
    );
  }
  return true;
}

/** 누른 뒤 골라질 때까지 기다린다. 매번 새로 찾아 읽는다. 시간 안에 안 되면 false */
export async function waitSizeTabSelected(
  root: ParentNode,
  size: number,
  units: SizeTabUnits,
  options: { timeoutMs: number; wait: (ms: number) => Promise<void> },
): Promise<boolean> {
  for (let waited = 0; waited <= options.timeoutMs; waited += STEP_MS) {
    if (isSizeTabSelected(root, size, units)) return true;
    await options.wait(STEP_MS);
  }
  return isSizeTabSelected(root, size, units);
}
