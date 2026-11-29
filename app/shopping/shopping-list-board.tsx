"use client";

import {
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import type { IngredientCategory } from "@/domain/ingredient";
import type {
  ShoppingCategoryView,
  ShoppingItemView,
} from "@/domain/shopping-list-view";
import { type PlanNotice, SAVE_FAILED_NOTICE } from "../(plan)/plan-notice";
import { saveShoppingCheckAction } from "./actions";
import { AtHomeItemCard } from "./at-home-item-card";
import { checkNoticeOf } from "./check-notice";
import { ItemGroup } from "./item-group";
import { ShoppingItemCard } from "./shopping-item-card";
import { useOpenedCoupang } from "./use-opened-coupang";

interface ShoppingListBoardProps {
  /** 그 주의 월요일 (view.weekStart). 체크를 저장할 때 그대로 돌려보낸다 */
  weekStart: string;
  /** 서버의 오늘 (view.today). "열어봄" 표시를 날짜가 바뀌면 지우는 데 쓴다 (3.4, N7) */
  today: string;
  categories: readonly ShoppingCategoryView[];
  isPast: boolean;
}

type CheckChange = { ingredientId: number; haveAtHome: boolean };

function withCheck(
  categories: readonly ShoppingCategoryView[],
  { ingredientId, haveAtHome }: CheckChange,
): readonly ShoppingCategoryView[] {
  return categories.map((group) => ({
    ...group,
    items: group.items.map((item) =>
      item.ingredientId === ingredientId ? { ...item, haveAtHome } : item,
    ),
  }));
}

function withNotice(
  notices: ReadonlyMap<number, PlanNotice>,
  ingredientId: number,
  notice: PlanNotice | null,
): ReadonlyMap<number, PlanNotice> {
  const next = new Map(notices);
  if (notice === null) next.delete(ingredientId);
  else next.set(ingredientId, notice);
  return next;
}

const CATEGORY_TITLES: Record<IngredientCategory, string> = {
  protein: "단백질",
  carb: "탄수화물",
  veg_seasoning: "채소·양념",
};

/**
 * 확정된 주의 장보기 목록 (docs/design.md 3.2, 3.5, 3.6, 3.7).
 *
 * - be가 준 묶음 순서(단백질 → 탄수화물 → 채소·양념)와 묶음 안 순서(일반 품목 → 재고 확인)를 그대로 쓴다.
 * - 체크한 품목(haveAtHome)은 살 목록에서 빠져 맨 아래 "집에 있음" 묶음에 살 목록 순서대로 모인다.
 * - 체크하지 않은 품목이 없는 묶음은 제목까지 숨긴다. 전 품목이 체크됐으면 "살 것이 없습니다".
 *
 * "집에 있음" 체크 (3.5): 누르면 서버를 기다리지 않고 바로 옮겨 보인다(useOptimistic). 저장이 거절되거나
 * 실패하면 품목이 원래 자리와 상태로 돌아가고 그 카드 안에 문구가 나온다. 저장 중에도 다른 체크박스를 누를 수 있다
 * (마지막으로 보낸 값이 남는다, docs/api.md 17장). 과거 주는 누를 수 없다 (3.7).
 *
 * 쿠팡 "열어봄" 표시 (3.4): 브라우저에만 기억한다(useOpenedCoupang). 주마다 따로이고 날짜가 바뀌면 지운다.
 * "집에 있음" 체크와는 따로라 품목을 옮기지 않고 개수 줄에도 영향이 없다.
 *
 * 품목이 다른 묶음으로 옮겨지면 체크박스가 새로 그려져 포커스를 잃는다. 키보드로 이어 쓸 수 있게
 * 옮겨진 자리의 같은 체크박스로 포커스를 옮긴다 (화면은 스크롤하지 않는다).
 *
 * 화면을 떠나면(하단 탭, 뒤로 가기) 카드 안의 저장 실패 문구를 지운다 (1.9 "화면을 떠나면의 뜻"). Next가 떠난 화면을
 * 숨겨 두었다(Activity) 돌아오면 그대로 보이므로 숨겨질 때 도는 정리 함수에서 비운다. "열어봄" 표시는 브라우저에 기억하는
 * 값이라 남는다 (3.4).
 */
export function ShoppingListBoard({
  weekStart,
  today,
  categories,
  isPast,
}: ShoppingListBoardProps) {
  const [shownCategories, showCheck] = useOptimistic(categories, withCheck);
  const [notices, setNotices] = useState<ReadonlyMap<number, PlanNotice>>(
    () => new Map(),
  );
  const [, startTransition] = useTransition();
  const coupang = useOpenedCoupang(weekStart, today);
  // 다음에 새로 그려질 때 포커스를 줄 체크박스의 재료 id
  const focusAfterMove = useRef<number | null>(null);

  useLayoutEffect(() => {
    return () => setNotices(new Map());
  }, []);

  const toBuy = shownCategories
    .map((group) => ({
      category: group.category,
      items: group.items.filter((item) => !item.haveAtHome),
    }))
    .filter((group) => group.items.length > 0);
  const atHome: ShoppingItemView[] = shownCategories.flatMap((group) =>
    group.items.filter((item) => item.haveAtHome),
  );
  const unchecked = toBuy.flatMap((group) => group.items);
  const buyCount = unchecked.filter((item) => item.kind === "quantity").length;
  const stockCount = unchecked.length - buyCount;

  function changeCheck(ingredientId: number, haveAtHome: boolean) {
    focusAfterMove.current = ingredientId;
    setNotices((current) => withNotice(current, ingredientId, null));
    startTransition(async () => {
      showCheck({ ingredientId, haveAtHome });
      let notice: PlanNotice | null;
      try {
        notice = checkNoticeOf(
          await saveShoppingCheckAction({
            weekStart,
            ingredientId,
            haveAtHome,
          }),
        );
      } catch {
        // 서버에 닿지 못했을 때(연결 끊김 등)도 저장 실패로 보인다 (V5)
        notice = SAVE_FAILED_NOTICE;
      }
      // 실패하면 품목이 원래 자리로 돌아가며 다시 그려진다. 그 체크박스로 포커스를 돌려준다
      if (notice !== null) focusAfterMove.current = ingredientId;
      startTransition(() => {
        setNotices((current) => withNotice(current, ingredientId, notice));
      });
    });
  }

  function checkboxRef(ingredientId: number) {
    return (element: HTMLInputElement | null) => {
      if (
        element === null ||
        focusAfterMove.current !== ingredientId ||
        document.activeElement === element
      ) {
        return;
      }
      focusAfterMove.current = null;
      element.focus({ preventScroll: true });
    };
  }

  return (
    <>
      <p className="mt-1 font-bold text-caption tabular-nums">
        살 것 {buyCount} · 재고 확인 {stockCount} · 집에 있음 {atHome.length}
      </p>
      <p className="mt-1 text-caption text-ink-muted">
        {isPast
          ? "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다."
          : "집에 있는 품목은 체크하면 살 목록에서 빠집니다."}
      </p>
      {toBuy.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <h2 className="text-title">살 것이 없습니다</h2>
          <p className="text-body text-ink-muted">
            모든 품목을 집에 있음으로 표시했습니다.
          </p>
        </div>
      ) : (
        toBuy.map((group) => (
          <ItemGroup
            key={group.category}
            title={CATEGORY_TITLES[group.category]}
          >
            {group.items.map((item) => (
              <ShoppingItemCard
                key={item.ingredientId}
                item={item}
                checkDisabled={isPast}
                notice={notices.get(item.ingredientId) ?? null}
                onCheckedChange={(checked) =>
                  changeCheck(item.ingredientId, checked)
                }
                checkboxRef={checkboxRef(item.ingredientId)}
                coupangOpened={coupang.opened.has(item.ingredientId)}
                onCoupangOpen={() => coupang.markOpened(item.ingredientId)}
              />
            ))}
          </ItemGroup>
        ))
      )}
      {atHome.length > 0 && (
        <ItemGroup title={`집에 있음 ${atHome.length}`} muted>
          {atHome.map((item) => (
            <AtHomeItemCard
              key={item.ingredientId}
              item={item}
              checkDisabled={isPast}
              notice={notices.get(item.ingredientId) ?? null}
              onCheckedChange={(checked) =>
                changeCheck(item.ingredientId, checked)
              }
              checkboxRef={checkboxRef(item.ingredientId)}
            />
          ))}
        </ItemGroup>
      )}
    </>
  );
}
