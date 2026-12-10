import { type RefObject, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, type HostInstance, Linking } from "react-native";
import type {
  ShoppingCategoryView,
  ShoppingItemView,
} from "../../../domain/shopping-list-view.ts";
import { AtHomeRow } from "./at-home-row";
import { NothingToBuy } from "./nothing-to-buy";
import { CATEGORY_LABELS } from "./shopping-format";
import { ShoppingGroup } from "./shopping-group";
import { ShoppingItemRow } from "./shopping-item-row";
import { useOpenedCoupang } from "./use-opened-coupang";

type ShoppingListBoardProps = {
  weekStart: string;
  today: string;
  categories: readonly ShoppingCategoryView[];
  readOnly: boolean;
  haveAtHomeOf: (item: ShoppingItemView) => boolean;
  noticeOf: (ingredientId: number) => string | null;
  onToggleCheck: (item: ShoppingItemView) => void;
  /** 앱 안 쿠팡 화면에서 상품 저장 (design-v3 55.2). 자동 담기가 꺼진 사람은 null */
  onSaveInApp: ((item: ShoppingItemView) => void) | null;
  /** 저장 화면에서 돌아온 완료 알림과 그 품목 (55.5·55.7) */
  saveNotice: { ingredientId: number; text: string } | null;
  saveNoticeRef: RefObject<HostInstance | null>;
};

/**
 * 장보기 목록 (docs/design-v2.md 3.2~3.5): 카테고리 묶음 3개(체크하지 않은 품목만) → 집에 있음 묶음.
 * 체크하면 그 품목이 집에 있음 묶음으로 옮겨 가고, VoiceOver 포커스도 옮긴 자리의 같은 체크로 간다.
 */
export function ShoppingListBoard({
  weekStart,
  today,
  categories,
  readOnly,
  haveAtHomeOf,
  noticeOf,
  onToggleCheck,
  onSaveInApp,
  saveNotice,
  saveNoticeRef,
}: ShoppingListBoardProps) {
  // 펼친 합산 내역 (여러 칸을 동시에 펼칠 수 있다). 처음에는 모두 접혀 있다
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const { opened, markOpened } = useOpenedCoupang(weekStart, today);
  const checkRefs = useRef(new Map<number, HostInstance>());
  const [focusId, setFocusId] = useState<number | null>(null);

  useEffect(() => {
    if (focusId === null) return;
    const target = checkRefs.current.get(focusId);
    if (target !== undefined) {
      AccessibilityInfo.sendAccessibilityEvent(target, "focus");
    }
    setFocusId(null);
  }, [focusId]);

  function registerCheck(ingredientId: number) {
    return (node: HostInstance | null) => {
      if (node === null) checkRefs.current.delete(ingredientId);
      else checkRefs.current.set(ingredientId, node);
    };
  }

  function toggleCheck(item: ShoppingItemView) {
    onToggleCheck(item);
    setFocusId(item.ingredientId);
  }

  const toBuy = categories
    .map((category) => ({
      category,
      items: category.items.filter((item) => !haveAtHomeOf(item)),
    }))
    .filter(({ items }) => items.length > 0);
  // 집에 있음 묶음의 순서는 살 목록에서의 순서
  const atHome = categories.flatMap((category) =>
    category.items.filter((item) => haveAtHomeOf(item)),
  );

  return (
    <>
      {toBuy.length === 0 ? (
        <NothingToBuy />
      ) : (
        toBuy.map(({ category, items }) => (
          <ShoppingGroup
            key={category.category}
            title={CATEGORY_LABELS[category.category]}
            titleColor="ink"
            rows={items.map((item) => ({
              key: item.ingredientId,
              node: (
                <ShoppingItemRow
                  item={item}
                  expanded={expanded.has(item.ingredientId)}
                  onToggleExpanded={() =>
                    setExpanded((current) => {
                      const next = new Set(current);
                      if (next.has(item.ingredientId)) {
                        next.delete(item.ingredientId);
                      } else {
                        next.add(item.ingredientId);
                      }
                      return next;
                    })
                  }
                  opened={opened.has(item.ingredientId)}
                  onOpenCoupang={() => {
                    markOpened(item.ingredientId);
                    // 앱 안 브라우저가 아니라 쿠팡 앱(없으면 Safari)으로 연다 (3.4).
                    // PC 확장에서 저장한 상품이 있으면 그 상품 주소, 없으면 검색 주소 (22.3)
                    Linking.openURL(
                      item.coupangProduct?.url ?? item.coupangUrl,
                    );
                  }}
                  onSearchCoupang={() => {
                    // 저장한 상품이 품절일 때 다른 상품을 찾는 길. 열어봄은 둘 중 어느 쪽이든 (22.3)
                    markOpened(item.ingredientId);
                    Linking.openURL(item.coupangUrl);
                  }}
                  onSaveInApp={
                    onSaveInApp === null ? null : () => onSaveInApp(item)
                  }
                  readOnly={readOnly}
                  onCheck={() => toggleCheck(item)}
                  notice={noticeOf(item.ingredientId)}
                  doneNotice={
                    saveNotice?.ingredientId === item.ingredientId
                      ? saveNotice.text
                      : null
                  }
                  doneNoticeRef={
                    saveNotice?.ingredientId === item.ingredientId
                      ? saveNoticeRef
                      : undefined
                  }
                  checkRef={registerCheck(item.ingredientId)}
                />
              ),
            }))}
          />
        ))
      )}
      {atHome.length > 0 && (
        <ShoppingGroup
          title={`집에 있음 ${atHome.length}`}
          titleColor="inkMuted"
          rows={atHome.map((item) => ({
            key: item.ingredientId,
            node: (
              <AtHomeRow
                item={item}
                readOnly={readOnly}
                onUncheck={() => toggleCheck(item)}
                notice={noticeOf(item.ingredientId)}
                checkRef={registerCheck(item.ingredientId)}
              />
            ),
          }))}
        />
      )}
    </>
  );
}
