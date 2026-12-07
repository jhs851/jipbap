import { useQueryClient } from "@tanstack/react-query";
import {
  type Href,
  router,
  useLocalSearchParams,
  usePreventRemove,
} from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type { BodyRecommendationResult } from "../../../domain/body-recommendation.ts";
import type { SettingsView } from "../../../domain/settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { SETTINGS_QUERY_KEY, useSettings } from "../settings/settings-requests";
import { haptic, radius, size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { ReadableScroll } from "../ui/readable-scroll";
import { SkeletonBlock } from "../ui/skeleton-block";
import { addWeightHref } from "../weight-records/weight-record-paths";
import { markStandardApplied } from "./applied-standard";
import { formatKcal } from "./body-profile-format";
import {
  ADD_PROFILE,
  ADD_WEIGHT,
  BLANK_AGE_TITLE,
  BLANK_PROFILE_TITLE,
  BLANK_WEIGHT_BODY,
  BLANK_WEIGHT_TITLE,
  blankAgeBody,
  EDIT_PROFILE,
  ENTER_DIRECTLY,
  PROFILE_EMPTY_FOOTER,
  PROFILE_SAVED_STANDARD_KEPT,
  RECOMMENDATION_CHANGED,
  STANDARD_HEADER,
  standardAppliedText,
  WARNING_ALERT_ADVICE,
  WARNING_ALERT_CANCEL,
  WARNING_ALERT_SAVE,
  WARNING_ALERT_TITLE,
} from "./body-profile-messages";
import {
  type BodyPlace,
  bodyInputHref,
  type InputFocus,
  returnHref,
  standardInputHref,
} from "./body-profile-paths";
import {
  applyBodyRecommendation,
  useBodyProfile,
  useBodyRecommendation,
  useServerToday,
} from "./body-profile-requests";
import { setBodyStandardNotice } from "./body-standard-notice";
import { requestKcalFocus } from "./kcal-focus-request";
import { RecommendationBlank } from "./recommendation-blank";
import { warningTextOf } from "./recommendation-format";
import { RecommendationResult } from "./recommendation-result";

type BodyRecommendationScreenProps = {
  place: BodyPlace;
};

/**
 * 추천 기준 화면 (docs/design-v3/18-body-profile.md 48.4). 입력 화면에서 저장한 뒤(from=input)나 다시 계산(from=recalc, 49장)에서 온다.
 * - 들어올 때 한 번 읽고 다시 나타나도 다시 읽지 않는다. 저장 결과가 다르면(recommendation_changed) 받은 새 값으로 다시 그린다
 * - 저장 성공·저장하지 않음은 "돌아갈 곳"(몸 정보 화면·온보딩)으로 한 번에 돌아가고, 그 화면의 하루 기준 묶음 아래에 알림 줄
 * - 저장 중에는 뒤로 막힘
 */
export function BodyRecommendationScreen({
  place,
}: BodyRecommendationScreenProps) {
  const queryClient = useQueryClient();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const recommendation = useBodyRecommendation();
  const settings = useSettings();
  const profile = useBodyProfile();
  const today = useServerToday();
  // 저장이 돌려준 새 결과 (recommendation_changed, 추천을 낼 수 없게 됨). 없으면 읽은 결과
  const [answered, setAnswered] = useState<BodyRecommendationResult | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // 돌아갈 곳. 정해지면 다음 그리기 뒤에 간다 (저장 중 막힘이 풀린 뒤에)
  const [leaveTo, setLeaveTo] = useState<Href | null>(null);

  usePreventRemove(saving && leaveTo === null, () => {
    // 저장 중에는 떠나지 않는다 (48.4 동작 표)
  });

  useEffect(() => {
    if (leaveTo !== null) router.dismissTo(leaveTo);
  }, [leaveTo]);

  const result = answered ?? recommendation.data;

  function leave(target: Href, notice: string | null) {
    if (notice !== null) setBodyStandardNotice(notice);
    setLeaveTo(target);
  }

  function leaveWithoutSaving() {
    leave(
      returnHref(place),
      from === "input" ? PROFILE_SAVED_STANDARD_KEPT : null,
    );
  }

  /** 입력 화면으로: 입력 화면에서 왔으면 스택에 남은 그 화면으로 돌아가고, 아니면 밀어 들어간다 */
  function editProfile(focus?: InputFocus) {
    const href = bodyInputHref(place, focus);
    if (from === "input") router.dismissTo(href);
    else router.push(href);
  }

  function enterDirectly() {
    requestKcalFocus();
    leave(standardInputHref(place), null);
  }

  async function apply(kcal: number, proteinG: number) {
    if (saving) return;
    setSaving(true);
    setFailure(null);
    const outcome = await applyBodyRecommendation(kcal, proteinG);
    switch (outcome.kind) {
      case "saved":
        setSaving(false);
        haptic.success();
        queryClient.setQueryData<SettingsView>(SETTINGS_QUERY_KEY, (old) =>
          old === undefined
            ? old
            : { ...old, dailyKcal: kcal, dailyProteinG: proteinG },
        );
        // 이미 짠 식단의 칸은 그대로이고 하루 합계의 판정만 새 기준으로 (api-v3 8.13)
        void queryClient.invalidateQueries({ queryKey: ["week-plan"] });
        markStandardApplied();
        leave(
          returnHref(place),
          standardAppliedText(formatKcal(kcal), formatKcal(proteinG)),
        );
        return;
      case "changed":
        setSaving(false);
        setAnswered({ ok: true, view: outcome.view });
        setFailure(RECOMMENDATION_CHANGED);
        haptic.error();
        return;
      case "out_of_range": {
        // 다시 읽어 저장 불가 모양으로. 알림 줄 없음
        const reread = await recommendation.refetch();
        setSaving(false);
        if (reread.data !== undefined) setAnswered(reread.data);
        haptic.error();
        return;
      }
      case "unavailable":
        setSaving(false);
        setAnswered(outcome.result);
        haptic.error();
        return;
      case "failed":
        setSaving(false);
        setFailure(SAVE_FAILED);
        haptic.error();
        return;
    }
  }

  if (result === undefined || today === null || profile.data === undefined) {
    const failed = recommendation.isError || profile.isError;
    return (
      <ReadableScroll testID="body-recommendation-screen">
        {failed ? (
          <LoadError
            onRetry={() => {
              void recommendation.refetch();
              void profile.refetch();
            }}
            retrying={recommendation.isFetching || profile.isFetching}
          />
        ) : (
          <>
            <FormGroup header={STANDARD_HEADER} skeletonHeight={size.row * 5} />
            <View style={styles.buttonSkeleton}>
              <SkeletonBlock
                width="100%"
                height={size.buttonLarge}
                borderRadius={radius.control}
              />
            </View>
          </>
        )}
      </ReadableScroll>
    );
  }

  if (!result.ok) {
    return (
      <ReadableScroll testID="body-recommendation-screen">
        {result.reason === "age_out_of_range" ? (
          <RecommendationBlank
            title={BLANK_AGE_TITLE}
            body={blankAgeBody(result.age)}
            primary={{ label: ENTER_DIRECTLY, onPress: enterDirectly }}
            secondary={{ label: EDIT_PROFILE, onPress: () => editProfile() }}
          />
        ) : result.reason === "no_current_weight" ? (
          <RecommendationBlank
            title={BLANK_WEIGHT_TITLE}
            body={BLANK_WEIGHT_BODY}
            // 설정 쪽은 몸무게 넣기 화면(49.3, 다시 계산 길): 저장하면 이 화면으로 돌아와 다시 읽는다.
            // 온보딩은 입력 화면이 늘 오늘 몸무게를 저장해 보통 오지 않는다. 오면 몸무게 칸이 있는 입력 화면으로
            primary={{
              label: ADD_WEIGHT,
              onPress: () =>
                place === "settings"
                  ? router.push(addWeightHref("recommendation"))
                  : editProfile(),
            }}
          />
        ) : (
          <RecommendationBlank
            title={BLANK_PROFILE_TITLE}
            body={PROFILE_EMPTY_FOOTER}
            primary={{ label: ADD_PROFILE, onPress: () => editProfile() }}
          />
        )}
      </ReadableScroll>
    );
  }

  const view = result.view;
  const current =
    settings.data === undefined
      ? null
      : {
          dailyKcal: settings.data.dailyKcal,
          dailyProteinG: settings.data.dailyProteinG,
        };

  function save() {
    if (view.warnings.length === 0) {
      void apply(view.kcal, view.proteinG);
      return;
    }
    // 경고가 있으면 한 번 더 확인 (48.4, v3-plan 2.5 ③). 저장은 데이터를 버리는 일이 아니라 기본 모양
    const lines = view.warnings
      .map((warning) => warningTextOf(warning, view))
      .join("\n");
    Alert.alert(WARNING_ALERT_TITLE, `${lines}\n\n${WARNING_ALERT_ADVICE}`, [
      { text: WARNING_ALERT_CANCEL, style: "cancel" },
      {
        text: WARNING_ALERT_SAVE,
        onPress: () => void apply(view.kcal, view.proteinG),
      },
    ]);
  }

  return (
    <ReadableScroll testID="body-recommendation-screen">
      <RecommendationResult
        view={view}
        current={current}
        profile={profile.data.profile}
        today={today}
        saving={saving}
        failure={failure}
        onSave={save}
        onLeave={leaveWithoutSaving}
        onEditProfile={editProfile}
        onEnterDirectly={enterDirectly}
      />
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  buttonSkeleton: { marginTop: space.lg, paddingHorizontal: space.md },
});
