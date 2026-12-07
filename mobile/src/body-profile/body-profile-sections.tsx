import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { useSettings } from "../settings/settings-requests";
import { size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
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

/**
 * 몸 정보 화면의 1~3번 묶음 (docs/design-v3/18-body-profile.md 48.2): 하루 기준, 몸 정보, 지금 몸무게.
 * - 처음 읽는 동안 머리말은 바로, 칸 자리 뼈대. 보일 것 없이 실패하면 v2 1.11 오류 화면
 * - 다시 나타나면 조용히 다시 읽고, 실패하면 맨 위 알림 줄 (v2 1.11)
 * - 몸무게 기록은 입력 화면(오늘 직접 기록의 골격근량)을 위해 미리 읽어 둔다. 기록 묶음(49.1)은 F3-30이 더한다
 * - 추천 저장 뒤 완료 알림 줄은 이 화면을 떠나면 지운다
 */
export function BodyProfileSections() {
  const read = useBodyProfile();
  const settings = useSettings();
  const today = useServerToday();
  useWeightRecords();
  const notice = useBodyStandardNotice();
  const firstFocus = useRef(true);
  const queries = useRef({ read, settings });
  queries.current = { read, settings };

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else {
        void queries.current.read.refetch();
        void queries.current.settings.refetch();
      }
      return () => clearBodyStandardNotice();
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
      <CurrentWeightGroup read={data} today={today} />
    </>
  );
}

const styles = StyleSheet.create({
  refreshFailed: { paddingHorizontal: space.md, paddingTop: space.xs },
});
