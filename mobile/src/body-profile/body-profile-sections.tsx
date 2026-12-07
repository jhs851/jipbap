import { router, useFocusEffect } from "expo-router";
import { type RefObject, useCallback, useRef } from "react";
import {
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { HealthAppGroup } from "../health-app/health-app-group";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { useSettings } from "../settings/settings-requests";
import { size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
import { WeightRecordGroup } from "../weight-records/weight-record-group";
import {
  RECORDS_HEADER,
  SAME_DAY_FOOTER,
} from "../weight-records/weight-record-messages";
import {
  clearWeightRecordNotice,
  useWeightRecordNotice,
} from "../weight-records/weight-record-notice";
import { savedGoalFinished } from "./body-profile-format";
import { BodyProfileGroup } from "./body-profile-group";
import { CURRENT_WEIGHT_HEADER, PROFILE_HEADER } from "./body-profile-messages";
import { bodyInputHref } from "./body-profile-paths";
import {
  useBodyProfile,
  useServerToday,
  useWeightRecords,
} from "./body-profile-requests";
import { BodyStandardGroup } from "./body-standard-group";
import {
  clearBodyStandardNotice,
  useBodyStandardNotice,
} from "./body-standard-notice";
import { CurrentWeightGroup } from "./current-weight-group";
import { startRecalc } from "./start-recalc";

/**
 * 몸 정보 화면의 1·2·3·5번 묶음 (docs/design-v3/18-body-profile.md 48.2, 19-weight-records.md 49.1):
 * 하루 기준(**하루 기준 다시 계산** 칸), 몸 정보, 지금 몸무게, 건강 앱(51장, 기기 값으로 바로 그린다), 몸무게 기록.
 * - 처음 읽는 동안 머리말은 바로, 칸 자리 뼈대. 보일 것 없이 실패하면 v2 1.11 오류 화면
 * - 다시 나타나면 조용히 다시 읽고, 실패하면 맨 위 알림 줄 (v2 1.11)
 * - 추천 저장 뒤 완료 알림 줄과 몸무게 넣기·고치기·지우기 뒤 완료 알림 줄은 이 화면을 떠나면 지운다.
 *   몸무게 쪽 알림 줄은 지금 몸무게 묶음 아래 (49.3은 "그 화면의 완료 알림 줄"까지만 정함: 값이 바뀌는 곳이자 넣기 단추가 있는 곳)
 */
type BodyProfileSectionsProps = {
  /** 몸 정보 화면의 스크롤 (완료 알림 줄과 함께 돌아올 때 알림이 보이게, 48.2) */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 머리 막대 아래 끝 (창 기준 y) */
  visibleTop: number;
};

export function BodyProfileSections({
  scrollRef,
  visibleTop,
}: BodyProfileSectionsProps) {
  const read = useBodyProfile();
  const settings = useSettings();
  const today = useServerToday();
  const records = useWeightRecords();
  const notice = useBodyStandardNotice();
  const weightNotice = useWeightRecordNotice();
  const standardNoticeRef = useRef<HostInstance>(null);
  const weightHeaderRef = useRef<HostInstance>(null);
  const weightNoticeRef = useRef<HostInstance>(null);
  // 완료 알림 줄과 함께 돌아올 때 (48.2): 하루 기준 알림은 맨 위로, 몸무게 알림은 지금 몸무게 머리말을 위 끝으로.
  // 그래도 알림이 막대에 가리면 알림 아래 끝을 막대 위 16에
  useRevealNoticeOn({
    notice,
    scrollRef,
    noticeRef: standardNoticeRef,
    headingRef: null,
    visibleTop,
  });
  useRevealNoticeOn({
    notice: weightNotice,
    scrollRef,
    noticeRef: weightNoticeRef,
    headingRef: weightHeaderRef,
    visibleTop,
  });
  const firstFocus = useRef(true);
  const queries = useRef({ read, settings, records });
  queries.current = { read, settings, records };

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else {
        void queries.current.read.refetch();
        void queries.current.settings.refetch();
        void queries.current.records.refetch();
      }
      return () => {
        clearBodyStandardNotice();
        clearWeightRecordNotice();
      };
    }, []),
  );

  const standard =
    settings.data === undefined
      ? null
      : {
          dailyKcal: settings.data.dailyKcal,
          dailyProteinG: settings.data.dailyProteinG,
        };

  if (read.data === undefined || today === null) {
    if (read.isError) {
      return (
        <LoadError
          onRetry={() => void read.refetch()}
          retrying={read.isFetching}
        />
      );
    }
    return (
      <View testID="body-profile-skeleton">
        <BodyStandardGroup standard={null} hasProfile={false} notice={null} />
        <FormGroup header={PROFILE_HEADER} skeletonHeight={size.row * 8} />
        <FormGroup
          header={CURRENT_WEIGHT_HEADER}
          skeletonHeight={size.row * 2}
        />
        <HealthAppGroup />
        <FormGroup
          header={RECORDS_HEADER}
          footer={SAME_DAY_FOOTER}
          skeletonHeight={size.row * 5}
        />
      </View>
    );
  }

  const data = read.data;
  const profile = data.profile;
  return (
    <>
      {read.isRefetchError && (
        <View style={styles.refreshFailed}>
          <NoticeLine kind="failure" text={REFRESH_FAILED} />
        </View>
      )}
      <BodyStandardGroup
        standard={standard}
        hasProfile={profile !== null}
        notice={notice}
        noticeRef={standardNoticeRef}
        onRecalc={() => startRecalc(data, today)}
      />
      <BodyProfileGroup
        profile={profile}
        goalFinished={
          profile !== null &&
          savedGoalFinished(
            profile,
            data.currentWeight?.weightKg ?? null,
            today,
          )
        }
        today={today}
        onEdit={() => router.push(bodyInputHref("settings"))}
      />
      <CurrentWeightGroup
        read={data}
        today={today}
        headerRef={weightHeaderRef}
      />
      {weightNotice !== null && (
        <View
          ref={weightNoticeRef}
          style={styles.weightNotice}
          testID="body-weight-notice"
        >
          <NoticeLine kind="done" text={weightNotice} />
        </View>
      )}
      <HealthAppGroup />
      <WeightRecordGroup records={records.data ?? []} today={today} />
    </>
  );
}

const styles = StyleSheet.create({
  refreshFailed: { paddingHorizontal: space.md, paddingTop: space.xs },
  // 묶음 → 8 → 알림 줄 (하루 기준 묶음 아래 알림 줄과 같은 자리, 48.2)
  weightNotice: { marginTop: space.xs, paddingHorizontal: space.md },
});
