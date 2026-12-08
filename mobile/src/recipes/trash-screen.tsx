import { Fragment, useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useRecipeTrash } from "./recipe-trash-requests";
import { TrashEmpty } from "./trash-empty";
import { TRASH_GUIDE } from "./trash-messages";
import { TrashRow } from "./trash-row";
import { TrashSkeleton } from "./trash-skeleton";
import { useTrashActions } from "./use-trash-actions";

/**
 * 휴지통 화면 (design-v3 36.4): 레시피 탭 안으로 밀어 들어온다. 알림 줄 자리 → 안내 → 묶음 하나(삭제한 날이 늦은 것부터).
 * 비면 안내 대신 빈 화면. 넓은 배치도 한 칸이다 (v2 4.8과 같은 이유).
 */
export function TrashScreen() {
  const colors = useColors();
  const query = useRecipeTrash();
  const actions = useTrashActions();
  const [pulling, setPulling] = useState(false);
  const view = query.data;

  useEffect(() => {
    if (view === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [view, query.isError]);

  async function refresh() {
    actions.clearNotice();
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  const guide = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.guide, { color: colors.inkMuted }]}
    >
      {TRASH_GUIDE}
    </Text>
  );

  if (view === undefined) {
    return (
      <ReadableScroll
        testID="trash-screen"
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
            <TrashSkeleton />
          </View>
        )}
      </ReadableScroll>
    );
  }

  return (
    <ReadableScroll
      testID="trash-screen"
      onRefresh={refresh}
      refreshing={pulling}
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
        {actions.notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind={actions.notice.kind} text={actions.notice.text} />
          </View>
        )}
        {view.recipes.length === 0 ? (
          <TrashEmpty />
        ) : (
          <>
            {guide}
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
              {view.recipes.map((recipe, index) => (
                <Fragment key={recipe.id}>
                  {index > 0 && (
                    <View
                      style={[
                        styles.separator,
                        { backgroundColor: colors.line },
                      ]}
                    />
                  )}
                  <TrashRow
                    recipe={recipe}
                    busy={
                      actions.busy?.id === recipe.id ? actions.busy.kind : null
                    }
                    disabled={actions.busy !== null}
                    onRestore={() => actions.restore(recipe)}
                    onPurge={() => actions.purge(recipe)}
                  />
                </Fragment>
              ))}
            </View>
          </>
        )}
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: space.xs, paddingBottom: space.lg },
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  guide: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingBottom: space.md,
  },
  group: {
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
