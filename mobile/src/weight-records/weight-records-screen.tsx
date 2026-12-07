import { router, useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useRef } from "react";
import {
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { useWeightRecords } from "../body-profile/body-profile-requests";
import { RecommendationBlank } from "../body-profile/recommendation-blank";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
import {
  formatMonthHeader,
  formatRecordDay,
  groupByMonth,
} from "./weight-record-format";
import {
  ADD_WEIGHT_BUTTON,
  BLANK_BODY,
  BLANK_TITLE,
  SAME_DAY_FOOTER,
} from "./weight-record-messages";
import {
  clearWeightRecordNotice,
  useWeightRecordNotice,
} from "./weight-record-notice";
import { addWeightHref, editWeightHref } from "./weight-record-paths";
import { WeightRecordRow } from "./weight-record-row";
import { WeightRecordsSkeleton } from "./weight-records-skeleton";
import { WeightRecordsToolbar } from "./weight-records-toolbar";

/**
 * 몸무게 기록 화면 (docs/design-v3/19-weight-records.md 49.2): 달마다 묶음(머리말 `2026년 12월`, 최신순), 마지막 묶음 아래 꼬리말.
 * 줄을 누르면 고치기 화면. 막대 오른쪽 `plus`는 넣기 화면.
 * - 처음 읽는 동안 뼈대, 보일 것 없이 실패하면 v2 1.11 오류 화면, 다시 나타나 읽기 실패면 알림 줄(목록은 그대로)
 * - 다시 나타나면 조용히 다시 읽는다. 당겨서 새로 고침은 없다
 * - 넣기·고치기·지우기 결과는 막대 아래 완료 알림 줄. 이 화면을 떠나면 지운다
 * - 밀어서 지우기는 두지 않는다: 앱에 시스템 밀기 동작을 쓸 목록 부품이 없어 고치기 화면의 지우기만 둔다 (49.2 "fe 캡처 뒤 확정")
 */
export function WeightRecordsScreen() {
  const records = useWeightRecords();
  const notice = useWeightRecordNotice();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const noticeRef = useRef<HostInstance>(null);
  // 넣기·고치기·지우기에서 알림과 함께 돌아오면 맨 위로 (48.2, 알림 줄이 목록 맨 위). 내린 채 떠났으면 알림이 화면 밖이었다
  useRevealNoticeOn({
    notice,
    scrollRef,
    noticeRef,
    headingRef: null,
    visibleTop: useHeaderHeight(),
  });
  const firstFocus = useRef(true);
  const query = useRef(records);
  query.current = records;

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void query.current.refetch();
      return () => clearWeightRecordNotice();
    }, []),
  );

  if (records.data === undefined) {
    return (
      <ReadableScroll
        testID="weight-records-screen"
        scrollRef={scrollRef}
        scrollToOverflowEnabled
      >
        <WeightRecordsToolbar />
        {records.isError ? (
          <LoadError
            onRetry={() => void records.refetch()}
            retrying={records.isFetching}
          />
        ) : (
          <WeightRecordsSkeleton />
        )}
      </ReadableScroll>
    );
  }

  const groups = groupByMonth(records.data);
  return (
    <ReadableScroll
      testID="weight-records-screen"
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      <WeightRecordsToolbar />
      {records.isRefetchError && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={REFRESH_FAILED} />
        </View>
      )}
      {notice !== null && (
        <View
          ref={noticeRef}
          style={styles.notice}
          testID="weight-records-notice"
        >
          <NoticeLine kind="done" text={notice} />
        </View>
      )}
      {groups.length === 0 ? (
        <RecommendationBlank
          icon="scalemass"
          title={BLANK_TITLE}
          body={BLANK_BODY}
          primary={{
            label: ADD_WEIGHT_BUTTON,
            onPress: () => router.push(addWeightHref()),
          }}
          testID="weight-records-blank"
        />
      ) : (
        groups.map((group, index) => (
          <FormGroup
            key={group.month}
            header={formatMonthHeader(`${group.month}-01`)}
            footer={index === groups.length - 1 ? SAME_DAY_FOOTER : undefined}
          >
            {group.records.map((record) => (
              <WeightRecordRow
                key={record.date}
                record={record}
                dateText={formatRecordDay(record.date)}
                onPress={() => router.push(editWeightHref(record.date))}
              />
            ))}
          </FormGroup>
        ))
      )}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  // 막대 바로 아래(첫 머리말 위) 8 (49.2 상태 표 "완료 알림 줄 자리")
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
