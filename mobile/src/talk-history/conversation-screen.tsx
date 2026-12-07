import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { todayInKorea } from "../../../domain/today.ts";
import { useAiState } from "../ai/use-ai-state";
import { useLineFormat } from "../assistant/use-line-format";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { TextButtonRow } from "../ui/text-button-row";
import { ConversationSkeleton } from "./conversation-skeleton";
import { ConversationTurn } from "./conversation-turn";
import { HistoryBlank } from "./history-blank";
import { leaveDoneNotice } from "./history-done-notice";
import {
  DELETE_ONE,
  DELETING,
  NOT_FOUND_BODY,
  NOT_FOUND_TITLE,
  READ_ONLY,
  READ_ONLY_WITH_TALK,
  STATE_SENTENCES,
} from "./history-messages";
import { useConversation } from "./history-requests";
import { formatHistoryMoment } from "./history-time";
import { useHistoryDelete } from "./use-history-delete";

/**
 * 대화 화면 (design-v3 46.3): 대화 기록 안으로 밀어 들어온다. 읽기만 한다 (입력칸·적용 막대 없음).
 * 머리 줄 → 16 → 주고받은 말 → 24 → 보기만 안내 → 24 → 이 대화 지우기 묶음 → 그 아래 8 실패 알림 줄.
 * 당겨서 새로 고침은 없다 (다시 나타날 때 조용히 다시 읽는 것만).
 */
export function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const query = useConversation(Number(id));
  const remove = useHistoryDelete();
  const ai = useAiState();
  const result = query.data;
  const view = result?.ok === true ? result.view : null;
  const format = useLineFormat(
    (view?.turns ?? []).flatMap((turn) => turn.replyLines?.lines ?? []),
    todayInKorea(new Date()),
  );

  useEffect(() => {
    if (result === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [result, query.isError]);

  if (result === undefined) {
    return (
      <ReadableScroll testID="conversation-screen">
        {query.isError ? (
          <LoadError
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <ConversationSkeleton />
        )}
      </ReadableScroll>
    );
  }

  const now = new Date();
  return (
    <ReadableScroll testID="conversation-screen">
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
        {view === null ? (
          <HistoryBlank
            title={NOT_FOUND_TITLE}
            body={NOT_FOUND_BODY}
            testID="conversation-not-found"
          />
        ) : (
          <>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.head, { color: colors.inkMuted }]}
            >
              {`${formatHistoryMoment(view.startedAt, now)} 시작 · ${STATE_SENTENCES[view.state]}`}
            </Text>
            <View style={styles.turns}>
              {view.turns.map((turn) => (
                <ConversationTurn
                  key={turn.turnNo}
                  turn={turn}
                  format={format}
                />
              ))}
            </View>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.readOnly, { color: colors.inkMuted }]}
            >
              {ai === "disabled" ? READ_ONLY : READ_ONLY_WITH_TALK}
            </Text>
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
              <TextButtonRow
                label={DELETE_ONE}
                tone="danger"
                busy={remove.busy}
                busyLabel={DELETING}
                testID="conversation-delete"
                onPress={() =>
                  remove.deleteOne(view.id, (text) => {
                    leaveDoneNotice(text);
                    router.back();
                  })
                }
              />
            </View>
            {remove.notice !== null && (
              <View style={styles.below}>
                <NoticeLine
                  kind={remove.notice.kind}
                  text={remove.notice.text}
                />
              </View>
            )}
          </>
        )}
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: space.xs, paddingBottom: space.lg },
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  // 머리 줄은 화면 위 16 (알림 줄 자리 8 + 8)
  head: {
    ...font.footnote,
    textAlign: "center",
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
  turns: { gap: space.md, marginTop: space.md, paddingHorizontal: space.md },
  readOnly: {
    ...font.footnote,
    marginTop: space.lg,
    paddingHorizontal: space.md,
  },
  group: {
    marginTop: space.lg,
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  below: { paddingHorizontal: space.md, paddingTop: space.xs },
});
