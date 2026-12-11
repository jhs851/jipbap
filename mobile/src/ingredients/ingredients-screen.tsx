import { router, useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  INGREDIENT_CATEGORIES,
  type IngredientCategory,
} from "../../../domain/ingredient.ts";
import type { IngredientManageItem } from "../../../domain/ingredient-manage.ts";
import { formatNumber } from "../plan/plan-format";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { CATEGORY_LABELS } from "../shopping/shopping-format";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
import { IngredientBlank } from "./ingredient-blank";
import { IngredientManageRow } from "./ingredient-manage-row";
import {
  MANAGE_EMPTY_BODY,
  MANAGE_EMPTY_TITLE,
  MANAGE_GUIDE,
} from "./ingredient-messages";
import {
  clearManageListNotice,
  useManageListNotice,
} from "./ingredient-notice";
import { useIngredientManageList } from "./ingredient-requests";
import { IngredientsSkeleton } from "./ingredients-skeleton";

function groupsOf(items: readonly IngredientManageItem[]) {
  return INGREDIENT_CATEGORIES.map((category: IngredientCategory) => ({
    category,
    items: items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);
}

/**
 * 재료 관리 화면 (design-v3 58.2): 설정 탭 안으로 밀어 들어온다. 알림 줄 자리 → 안내 → 카테고리 묶음(단백질·탄수화물·채소·양념).
 * 당겨서 새로 고침, 다시 나타나면 다시 읽는다. 재료가 0개면 안내 대신 빈 화면. 넓은 배치도 한 칸.
 */
export function IngredientsScreen() {
  const colors = useColors();
  const query = useIngredientManageList();
  const notice = useManageListNotice();
  const [pulling, setPulling] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const noticeRef = useRef<HostInstance>(null);
  const firstFocus = useRef(true);
  const latest = useRef(query);
  latest.current = query;
  const items = query.data;

  // 지우기에서 알림과 함께 돌아오면 맨 위로 (58.5 "1번 자리에 알림 줄")
  useRevealNoticeOn({
    notice,
    scrollRef,
    noticeRef,
    headingRef: null,
    visibleTop: useHeaderHeight(),
  });

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void latest.current.refetch();
      return () => clearManageListNotice();
    }, []),
  );

  useEffect(() => {
    if (items === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [items, query.isError]);

  async function refresh() {
    clearManageListNotice();
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  const guide = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.guide, { color: colors.inkMuted }]}
    >
      {MANAGE_GUIDE}
    </Text>
  );

  if (items === undefined) {
    return (
      <ReadableScroll
        testID="ingredients-screen"
        onRefresh={query.isError ? refresh : undefined}
        refreshing={pulling}
      >
        {query.isError ? (
          <LoadError
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <View style={styles.top}>
            {guide}
            <IngredientsSkeleton />
          </View>
        )}
      </ReadableScroll>
    );
  }

  return (
    <ReadableScroll
      testID="ingredients-screen"
      onRefresh={refresh}
      refreshing={pulling}
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      <View style={styles.top}>
        {query.isError && (
          <View style={styles.notice}>
            <NoticeLine
              kind="failure"
              text={REFRESH_FAILED}
              action={{ label: "다시 시도", onPress: () => query.refetch() }}
            />
          </View>
        )}
        {notice !== null && !query.isError && (
          <View
            ref={noticeRef}
            style={styles.notice}
            testID="ingredients-notice"
          >
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
        {items.length === 0 ? (
          <IngredientBlank
            title={MANAGE_EMPTY_TITLE}
            body={MANAGE_EMPTY_BODY}
            testID="ingredients-empty"
          />
        ) : (
          <>
            {guide}
            {groupsOf(items).map((group, index) => (
              <View
                key={group.category}
                style={index === 0 ? styles.firstGroup : undefined}
              >
                <FormGroup
                  header={`${CATEGORY_LABELS[group.category]} · ${formatNumber(group.items.length)}개`}
                >
                  {group.items.map((item) => (
                    <IngredientManageRow
                      key={item.id}
                      item={item}
                      onPress={() =>
                        router.push(`/settings/ingredients/${item.id}`)
                      }
                    />
                  ))}
                </FormGroup>
              </View>
            ))}
          </>
        )}
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: space.xs, paddingBottom: space.lg },
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  // 안내 아래 16 (FormGroup은 위 24를 스스로 두므로 첫 묶음은 16만큼 당긴다)
  guide: { ...font.footnote, paddingHorizontal: space.md },
  firstGroup: { marginTop: space.md - space.lg },
});
