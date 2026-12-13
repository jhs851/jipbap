/**
 * 쿠팡 상품 화면 옵션 표의 **크기 줄** 읽기 (C-25, F3-62, decisions 424행 — 371행 범위를 옵션 표의 크기 줄까지 넓힘).
 * 운반 층과 상관없는 순수 모듈이다: 받은 문서(root)만 읽는다. 누르지 않는다.
 *
 * 크기 줄: 옵션 표 줄 이름이 "{크기} × 1개" 꼴이다 (실제 상품 1271064981 `15구 × 1개 / 30구 × 1개 / 60구 × 1개`, 웹뷰 10-4).
 * - **모든** 줄이 이 꼴일 때만 크기 줄로 쓴다(★ 팀 기본값 6). `30구 × 2개`·`1개`·크기로 읽히지 않는 앞 글자가 하나라도 섞이면,
 *   또는 같은 크기 줄이 둘이면 [] — 지금 동작(F3-44 15번, 팀 기본값 18)으로 간다.
 * - "{크기}"는 크기 탭 이름 규칙(size-tab-name.ts)으로 읽는다. "× 1개"의 단위는 묶음 옵션 단위(수량 단위와 "개", bundle-option.ts)다.
 * - 크기 탭 줄이 있으면 이 파일의 결과를 쓰지 않는다(탭이 이긴다, stack-v2 E.15.19). 부르는 쪽(mobile-cart-step.ts)이 정한다.
 *
 * 읽는 것: 옵션 표 줄(`.option-table-list__option`)의 **이름 칸과 골라짐**만. 가격(`option-price`)·상품명·리뷰·재고는 읽지 않는다.
 * 크기 줄을 누르는 것은 묶음 옵션 누르기(bundle-option.ts pressBundleOption)가 그 크기 줄만 남기는 조건(keep)으로 한다.
 * 크기 줄 하나는 그 크기의 1개 묶음이기 때문이다. 그래서 이 파일에는 누르는 코드가 없다(src/no-page-clicks.test.ts).
 */
import type { CartUnit } from "../cart-targets.ts";
import { bundleOf, bundleUnitsFor } from "../content/bundle-option.ts";
import { type SizeTabUnits, sameSize } from "./size-tab.ts";
import { parseSizeTabName } from "./size-tab-name.ts";

const OPTION = ".option-table-list__option";
const OPTION_NAME = ".option-table-list__option-name";
const SELECTED = "option-table-list__option--selected";

export type SizeRow = {
  /** 곱하기 앞 글자 (앞뒤 공백만 뺌). 결과 목록의 크기 이름("30구")으로 쓴다 */
  name: string;
  /** 품목 단위로 읽은 크기 */
  size: number;
  selected: boolean;
};

/** 이름에서 마지막 곱하기의 앞 글자(앞뒤 공백 뺌)와 뒤 글자 (bundle-option.ts prefix와 같은 자리). 곱하기가 없으면 null */
function splitAtTimes(name: string): { head: string; tail: string } | null {
  const match = /^(.+)[×xX*](.+)$/.exec(name.trim());
  if (match === null) return null;
  const [, head = "", tail = ""] = match;
  return { head: head.trim(), tail };
}

/** 한 줄 이름이 "{크기} × 1{단위}"면 그 크기와 이름, 아니면 null */
function sizeRowOf(
  name: string,
  units: SizeTabUnits,
  bundleUnits: readonly CartUnit[],
): { name: string; size: number } | null {
  const parts = splitAtTimes(name);
  if (parts === null) return null;
  if (bundleOf(parts.tail, bundleUnits)?.size !== 1) return null;
  const size = parseSizeTabName(parts.head, units.itemUnit, units.cartUnit);
  return size === null ? null : { name: parts.head, size };
}

/** 옵션 표의 크기 줄들. 모든 줄이 "{크기} × 1개" 꼴이고 크기가 서로 다를 때만, 아니면 [] */
export function readSizeRows(root: ParentNode, units: SizeTabUnits): SizeRow[] {
  const bundleUnits = bundleUnitsFor(units.cartUnit);
  const rows: SizeRow[] = [];
  for (const element of Array.from(
    root.querySelectorAll<HTMLElement>(OPTION),
  )) {
    const name = element.querySelector(OPTION_NAME)?.textContent ?? "";
    const row = sizeRowOf(name, units, bundleUnits);
    if (row === null) return [];
    if (rows.some((other) => sameSize(other.size, row.size))) {
      return [];
    }
    rows.push({ ...row, selected: element.classList.contains(SELECTED) });
  }
  return rows;
}

/** 그 크기의 크기 줄이 지금 골라져 있나 (다시 찾아 읽기) */
export function isSizeRowSelected(
  root: ParentNode,
  size: number,
  units: SizeTabUnits,
): boolean {
  return readSizeRows(root, units).some(
    (row) => row.selected && sameSize(row.size, size),
  );
}
