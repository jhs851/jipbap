import { router, useFocusEffect } from "expo-router";
import { Fragment, useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { logStatusOf } from "../ai/log-consent-status";
import { useAuth } from "../auth/auth-context";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { TextButtonRow } from "../ui/text-button-row";
import { HistoryBlank } from "./history-blank";
import { takeDoneNotice } from "./history-done-notice";
import { HistoryListSkeleton } from "./history-list-skeleton";
import {
  DELETE_ALL,
  DELETING,
  HISTORY_EMPTY_BODY,
  HISTORY_EMPTY_TITLE,
  HISTORY_GUIDE,
} from "./history-messages";
import { useConversationList } from "./history-requests";
import { HistoryRow } from "./history-row";
import { useHistoryDelete } from "./use-history-delete";

/**
 * 대화 기록 화면 (design-v3 46.2): 설정 탭 안으로 밀어 들어온다. 알림 줄 자리 → 안내 → 묶음(대화마다 칸, 최신이 위)
 * → 24 → 모두 지우기 묶음 → 그 아래 8 실패 알림 줄. 비면 안내·목록 대신 빈 기록. 당겨서 새로 고침.
 */
export function HistoryListScreen() {
  const colors = useColors();
  const query = useConversationList();
  const remove = useHistoryDelete();
  const { session } = useAuth();
  // 말로 시키기 기록 상태 (46.4·46.5): 칸이 없거나 서버가 버전을 주지 않으면 none과 같이 그린다 (33.9 "보이는 때")
  const log = logStatusOf(session.kind === "signed-in" ? session.me : null);
  const [pulling, setPulling] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const view = query.data;

  // 한 대화 화면에서 지우고 돌아왔으면 그 완료 알림 줄. 나타날 때마다 조용히 다시 읽는다 (v2 1.11)
  useFocusEffect(
    useCallback(() => {
      const text = takeDoneNotice();
      if (text !== null) setDone(text);
    }, []),
  );

  useEffect(() => {
    if (view === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [view, query.isError]);

  async function refresh() {
    setDone(null);
    remove.clearNotice();
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  const guide = (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.guide, { color: colors.inkMuted }]}
    >
      {HISTORY_GUIDE}
    </Text>
  );

  if (view === undefined) {
    return (
      <ReadableScroll
        testID="history-screen"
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
            <HistoryListSkeleton />
          </View>
        )}
      </ReadableScroll>
    );
  }

  // 대화 기록 모두 지우기 묶음과 그 알림 줄 (46.2 4번). 빈 기록에서도 말로 시키기 기록이 있을 수 있으면 둔다 (46.5)
  const deleteGroup = (
    <>
      <View
        style={[
          styles.group,
          styles.deleteGroup,
          { backgroundColor: colors.surface },
        ]}
      >
        <TextButtonRow
          label={DELETE_ALL}
          tone="danger"
          busy={remove.busy}
          busyLabel={DELETING}
          testID="history-delete-all"
          onPress={() =>
            remove.deleteAll(view.length, log, (text) => setDone(text))
          }
        />
      </View>
      {remove.notice !== null && (
        <View style={styles.below}>
          <NoticeLine kind={remove.notice.kind} text={remove.notice.text} />
        </View>
      )}
    </>
  );

  const now = new Date();
  return (
    <ReadableScroll
      testID="history-screen"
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
        {done !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="done" text={done} />
          </View>
        )}
        {view.length === 0 ? (
          <>
            <HistoryBlank
              title={HISTORY_EMPTY_TITLE}
              body={HISTORY_EMPTY_BODY}
              testID="history-empty"
            />
            {log !== "none" && deleteGroup}
          </>
        ) : (
          <>
            {guide}
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
              {view.map((item, index) => (
                <Fragment key={item.id}>
                  {index > 0 && (
                    <View
                      style={[
                        styles.separator,
                        { backgroundColor: colors.line },
                      ]}
                    />
                  )}
                  <HistoryRow
                    item={item}
                    now={now}
                    disabled={remove.busy}
                    onOpen={() => {
                      setDone(null);
                      remove.clearNotice();
                      router.push(`/settings/conversations/${item.id}`);
                    }}
                  />
                </Fragment>
              ))}
            </View>
            {deleteGroup}
          </>
        )}
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: space.xs, paddingBottom: space.lg },
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  // 묶음 머리말 자리 (좌우 32, 묶음과 8, v2 1.7)
  guide: {
    ...font.footnote,
    paddingHorizontal: space.xl,
    paddingBottom: space.xs,
  },
  group: {
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  deleteGroup: { marginTop: space.lg },
  below: { paddingHorizontal: space.md, paddingTop: space.xs },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
