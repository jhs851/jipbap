import { useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import {
  clearShoppingAppliedNotice,
  useShoppingAppliedNotice,
} from "../assistant/shopping-applied-notice";
import {
  cartExcludedOf,
  cartRunItemsOf,
} from "../coupang-webview/cart-run-items";
import { openCartRun } from "../coupang-webview/cart-run-session";
import { readCartedToday } from "../coupang-webview/carted-today-storage";
import {
  canSaveInApp,
  saveDoneTextOf,
  saveTargetOf,
} from "../coupang-webview/coupang-save-model";
import { openCoupangSave } from "../coupang-webview/coupang-save-session";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { AllCartButton } from "./all-cart-button";
import { NoConfirmedPlan } from "./no-confirmed-plan";
import { ShoppingHeader } from "./shopping-header";
import { ShoppingListBoard } from "./shopping-list-board";
import { ShoppingSkeleton } from "./shopping-skeleton";
import { itemsOf, useAllCart } from "./use-all-cart";
import { useShoppingChecks } from "./use-shopping-checks";
import { useShoppingList } from "./use-shopping-list";

/**
 * 장보기 화면 (docs/design-v2.md 3장, F2-08·F2-09). 보던 주의 목록이다 (식단 탭과 같은 주, 1.3·3.1).
 * 구매량·합산 내역·쿠팡 주소는 서버 값 그대로 그린다. 넓은 배치에서도 한 칸이다 (3.9).
 */
export function ShoppingScreen() {
  const { viewed, phase, retry } = useViewedWeek();
  const query = useShoppingList(viewed?.weekStart ?? null);
  const checks = useShoppingChecks(viewed?.weekStart ?? "");
  // 말로 시키기로 "집에 있음"만 적용한 뒤의 완료 알림 (16.8, 머리말 아래)
  const appliedNotice = useShoppingAppliedNotice(viewed?.weekStart ?? null);
  const [pulling, setPulling] = useState(false);
  const [dismissedErrorAt, setDismissedErrorAt] = useState(0);
  const errorAtRef = useRef(0);
  const clearRef = useRef(checks.clearNotices);
  const view = query.data?.view;
  // 모두 담기 (design-v3 54.2) → 담는 화면 (54.4, F3-48)
  const allCart = useAllCart({
    data: query.data,
    haveAtHomeOf: checks.haveAtHomeOf,
    onStart: (targets, stockTargets, fresh) =>
      openCartRun({
        items: cartRunItemsOf(targets, stockTargets),
        excluded: cartExcludedOf({
          items: itemsOf(fresh),
          haveAtHomeOf: checks.haveAtHomeOf,
          cartedToday: readCartedToday(fresh.view.today),
        }),
        today: fresh.view.today,
        onClosed: () => void query.refetch(),
      }),
  });
  const clearAllCartRef = useRef(allCart.clearNotice);
  // 앱 안 쿠팡 상품 저장에서 돌아온 완료 알림 (design-v3 55.5·55.7): 그 품목 칸 맨 위, 칸이 보이게 스크롤
  const [saveNotice, setSaveNotice] = useState<{
    ingredientId: number;
    text: string;
  } | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const saveNoticeRef = useRef<HostInstance>(null);
  useRevealNoticeOn({
    notice: saveNotice,
    scrollRef,
    noticeRef: saveNoticeRef,
    headingRef: saveNoticeRef,
    visibleTop: useHeaderHeight(),
  });
  const loading = viewed !== null && view === undefined && !query.isError;

  useEffect(() => {
    errorAtRef.current = query.errorUpdatedAt;
    clearRef.current = checks.clearNotices;
    clearAllCartRef.current = allCart.clearNotice;
  });

  useEffect(() => {
    if (loading) AccessibilityInfo.announceForAccessibility("불러오는 중");
  }, [loading]);

  // 화면을 떠나면 알림 줄을 지운다 (1.11)
  useFocusEffect(
    useCallback(
      () => () => {
        setDismissedErrorAt(errorAtRef.current);
        clearRef.current();
        clearAllCartRef.current();
        clearShoppingAppliedNotice();
        setSaveNotice(null);
      },
      [],
    ),
  );

  async function refresh() {
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  if (viewed === null && phase === "failed") {
    return (
      <ReadableScroll testID="shopping-screen" onRefresh={retry}>
        <LoadError onRetry={retry} retrying={false} />
      </ReadableScroll>
    );
  }
  if (view === undefined && query.isError) {
    return (
      <ReadableScroll
        testID="shopping-screen"
        onRefresh={refresh}
        refreshing={pulling}
      >
        <LoadError
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      </ReadableScroll>
    );
  }
  if (view === undefined) {
    return (
      <ReadableScroll testID="shopping-screen">
        <ShoppingSkeleton />
      </ReadableScroll>
    );
  }

  const refreshFailed =
    query.isError && query.errorUpdatedAt !== dismissedErrorAt;
  const items = view.list?.categories.flatMap((category) => category.items);
  const counts =
    items === undefined
      ? null
      : {
          buy: items.filter(
            // 분량 없는 살 것도 살 것에 센다 (design-v3 40.4)
            (item) => item.kind !== "stock_check" && !checks.haveAtHomeOf(item),
          ).length,
          stock: items.filter(
            (item) => item.kind === "stock_check" && !checks.haveAtHomeOf(item),
          ).length,
          home: items.filter((item) => checks.haveAtHomeOf(item)).length,
        };

  const autoCart = query.data?.autoCart ?? null;
  return (
    <ReadableScroll
      testID="shopping-screen"
      onRefresh={refresh}
      refreshing={pulling}
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      {refreshFailed && (
        <View style={styles.notice}>
          <NoticeLine
            kind="failure"
            text={REFRESH_FAILED}
            action={{ label: "다시 시도", onPress: () => query.refetch() }}
          />
        </View>
      )}
      <ShoppingHeader view={view} counts={counts} />
      {allCart.notice?.place === "below-header" && (
        <View style={styles.allCartNotice}>
          <NoticeLine kind={allCart.notice.kind} text={allCart.notice.text} />
        </View>
      )}
      {allCart.entry.kind !== "none" && (
        <View style={styles.allCart}>
          <AllCartButton
            entry={allCart.entry}
            busy={allCart.busy}
            onPress={() => {
              clearShoppingAppliedNotice();
              void allCart.press();
            }}
          />
          {allCart.notice?.place === "below-button" && (
            <View style={styles.allCartNotice}>
              <NoticeLine
                kind={allCart.notice.kind}
                text={allCart.notice.text}
              />
            </View>
          )}
        </View>
      )}
      {appliedNotice !== null && (
        <View style={styles.applied}>
          <NoticeLine kind="done" text={appliedNotice} />
        </View>
      )}
      {view.list === null ? (
        <NoConfirmedPlan past={view.period === "past"} />
      ) : (
        <ShoppingListBoard
          // 주나 오늘이 바뀌면 펼친 합산 내역을 남기지 않는다
          key={`${view.weekStart}/${view.today}`}
          weekStart={view.weekStart}
          today={view.today}
          categories={view.list.categories}
          readOnly={view.period === "past"}
          haveAtHomeOf={checks.haveAtHomeOf}
          noticeOf={checks.noticeOf}
          onToggleCheck={(...args: Parameters<typeof checks.toggle>) => {
            clearShoppingAppliedNotice();
            checks.toggle(...args);
          }}
          onSaveInApp={
            canSaveInApp(autoCart)
              ? (item) => {
                  const target = saveTargetOf(item);
                  openCoupangSave({
                    target,
                    onDone: (done) =>
                      setSaveNotice({
                        ingredientId: target.ingredientId,
                        text: saveDoneTextOf(done, target.name),
                      }),
                    onClosed: () => void query.refetch(),
                  });
                }
              : null
          }
          saveNotice={saveNotice}
          saveNoticeRef={saveNoticeRef}
        />
      )}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  applied: { paddingHorizontal: space.md, paddingTop: space.xs },
  allCart: { marginTop: space.md },
  allCartNotice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
