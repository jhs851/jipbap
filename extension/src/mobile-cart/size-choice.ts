/**
 * 읽은 크기 탭으로 "어느 크기를 몇 개" 담을지 정한다 (C-22, F3-44 6·8·10·11번, api-v3 10.10 "부르는 쪽 몫").
 * 문서를 읽지 않는 순수 함수다. 크기를 고르는 규칙은 `domain/size-plan.ts` `planSizes` 하나이고, 여기에는 부르는 쪽 몫만 있다:
 *
 * - 담을 개수 0(이번에 뺌)·분량 없는 살 것(1개의 양 없음): 탭을 보지 않는다 → "plain" (planSizes를 부르지 않는다, 10.10 4·5)
 * - 탭 줄이 없음: 지금 동작, 표시 없음 → "plain" (10.10 6, 계산 예 파)
 * - 탭 줄은 있는데 읽을 수 있는 탭이 없음 / 저장한 1개의 양과 같은 탭이 골라져 있지 않음 / 같은 크기 탭이 둘 / planSizes가 null:
 *   지금 동작 + "크기를 고르지 못함" → "unsure" (10.10 3, 계산 예 타)
 * - 그 밖: planSizes의 결과대로 큰 크기부터 → "sizes"
 *
 * 크기 후보는 크기 탭(size-tab.ts) 또는 옵션 표의 크기 줄(size-row.ts, F3-62)이다. 셈은 같고, 어디서 읽었는지(`from`)만 달라
 * 한 품목 파일이 누르는 곳을 가른다(탭: pressSizeTab / 크기 줄: 그 줄만 남긴 묶음 옵션 누르기). 둘 다 있으면 탭(stack-v2 E.15.19).
 */
import { planSizes, type SizeCount } from "../../../domain/size-plan.ts";
import { type SizeTab, sameSize } from "./size-tab.ts";

/** 크기를 읽은 곳: 크기 탭 / 옵션 표의 크기 줄 (F3-62) */
export type SizeSource = "tab" | "row";

export type SizeChoice =
  /** 크기 탭을 건드리지 않고 열린 화면 그대로 담는다. 표시 없음 */
  | { kind: "plain" }
  /** 크기 탭을 건드리지 않고 열린 화면 그대로 담는다. 결과에 "크기를 고르지 못함" */
  | { kind: "unsure" }
  /** 이 크기들을 이 순서(큰 것부터)로 담는다. from: 크기를 고르는 곳 */
  | { kind: "sizes"; plan: SizeCount[]; from: SizeSource };

export type SizeChoiceItem = {
  /** 담을 개수 (계산값 또는 C-21로 바꾼 값) */
  count: number;
  /** 저장한 상품 1개의 양 (품목 단위). 분량 없는 살 것이면 null */
  unitAmount: number | null;
};

/** 탭을 읽어야 하나 (아니면 탭 줄도 보지 않는다) */
export function needsSizeTabs(item: SizeChoiceItem): boolean {
  return item.count > 0 && item.unitAmount !== null;
}

/** tabs: 크기 탭 또는 크기 줄 (from이 가른다). 크기로 읽지 못한 탭은 size null */
export function chooseSizes(
  tabs: readonly Pick<SizeTab, "size" | "selected">[],
  item: SizeChoiceItem,
  from: SizeSource,
): SizeChoice {
  const { count, unitAmount } = item;
  if (!needsSizeTabs(item) || unitAmount === null) return { kind: "plain" };
  if (tabs.length === 0) return { kind: "plain" };
  const sizes = tabs.flatMap((tab) => (tab.size === null ? [] : [tab.size]));
  const selected = tabs.filter((tab) => tab.selected);
  const selectedSize = selected.length === 1 ? selected[0]?.size : null;
  const savedSelected =
    selectedSize !== null &&
    selectedSize !== undefined &&
    sameSize(selectedSize, unitAmount);
  if (sizes.length === 0 || !savedSelected) return { kind: "unsure" };
  const plan = planSizes({ sizes, unitAmount, count });
  return plan === null || plan.length === 0
    ? { kind: "unsure" }
    : { kind: "sizes", plan, from };
}
