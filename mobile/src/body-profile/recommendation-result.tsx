import { StyleSheet, Text, View } from "react-native";
import type { BodyProfileView } from "../../../domain/body-profile.ts";
import type { BodyRecommendationView } from "../../../domain/body-recommendation.ts";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { formatBodyDate, formatTenths } from "./body-profile-format";
import {
  CHECK_HEADER,
  CLOSE,
  DONT_SAVE,
  EDIT_BMR,
  EDIT_PROFILE,
  ENTER_DIRECTLY,
  GOAL_REACHED_NOTICE,
  remeasureText,
  SAVE_NOTE_CHANGED,
  SAVE_NOTE_SAME,
  SAVE_RECOMMENDATION,
  SAVING,
  SET_NEW_GOAL,
  STANDARD_HEADER,
  staleWeightText,
  UNSAVABLE_NOTICE,
  WARNING_FOOTER,
} from "./body-profile-messages";
import type { InputFocus } from "./body-profile-paths";
import {
  recommendationRowsOf,
  sameAsCurrent,
  warningTextOf,
} from "./recommendation-format";
import { RecommendationNoticeRow } from "./recommendation-notice-row";
import { RecommendationValueRow } from "./recommendation-value-row";

type RecommendationResultProps = {
  view: BodyRecommendationView;
  current: { dailyKcal: number; dailyProteinG: number } | null;
  profile: BodyProfileView | null;
  today: string;
  saving: boolean;
  /** 단추 아래 알림 줄 (실패) */
  failure: string | null;
  onSave: () => void;
  onLeave: () => void;
  onEditProfile: (focus?: InputFocus) => void;
  onEnterDirectly: () => void;
};

/**
 * 추천이 나왔을 때 (docs/design-v3/18-body-profile.md 48.4 A): 하루 기준 묶음(꼬리말 = 의학 조언 문구) → 알림 묶음 →
 * 확인해 주세요(경고) 또는 저장 불가 → 단추 위 글과 단추 → 알림 줄 자리.
 */
export function RecommendationResult({
  view,
  current,
  profile,
  today,
  saving,
  failure,
  onSave,
  onLeave,
  onEditProfile,
  onEnterDirectly,
}: RecommendationResultProps) {
  const colors = useColors();
  const rows = recommendationRowsOf(view, current, profile, today);
  const same = sameAsCurrent(view, current);
  const bmrWeightKg = profile?.bmrWeightKg ?? null;
  const note = !view.savable ? null : same ? SAVE_NOTE_SAME : SAVE_NOTE_CHANGED;

  return (
    <>
      <FormGroup header={STANDARD_HEADER} footer={view.disclaimer}>
        {rows.map((row) => (
          <RecommendationValueRow key={row.key} row={row} />
        ))}
      </FormGroup>
      {view.goalReached && (
        <FormGroup>
          <RecommendationNoticeRow
            tone="warn"
            text={GOAL_REACHED_NOTICE}
            action={{
              label: SET_NEW_GOAL,
              onPress: () => onEditProfile("goal"),
            }}
            testID="recommendation-goal-reached"
          />
        </FormGroup>
      )}
      {view.remeasureBmr && bmrWeightKg !== null && (
        <FormGroup>
          <RecommendationNoticeRow
            tone="warn"
            text={remeasureText(
              formatTenths(bmrWeightKg),
              formatTenths(view.currentWeight.weightKg),
            )}
            action={{ label: EDIT_BMR, onPress: () => onEditProfile("bmr") }}
            testID="recommendation-remeasure"
          />
        </FormGroup>
      )}
      {view.staleWeight !== null && (
        <FormGroup>
          <RecommendationNoticeRow
            tone="warn"
            text={staleWeightText(
              formatBodyDate(view.staleWeight.since, today),
            )}
            testID="recommendation-stale-weight"
          />
        </FormGroup>
      )}
      {view.savable && view.warnings.length > 0 && (
        <FormGroup
          header={CHECK_HEADER}
          footer={WARNING_FOOTER}
          testID="recommendation-warnings"
        >
          {view.warnings.map((warning) => (
            <RecommendationNoticeRow
              key={warning}
              tone="warn"
              text={warningTextOf(warning, view)}
            />
          ))}
        </FormGroup>
      )}
      {!view.savable && (
        <FormGroup>
          <RecommendationNoticeRow
            tone="danger"
            text={UNSAVABLE_NOTICE}
            testID="recommendation-unsavable"
          />
        </FormGroup>
      )}
      <View style={styles.actions}>
        {note !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.note, { color: colors.inkMuted }]}
          >
            {note}
          </Text>
        )}
        {!view.savable ? (
          <>
            <PrimaryButton
              label={EDIT_PROFILE}
              onPress={() => onEditProfile()}
            />
            <SecondaryButton label={ENTER_DIRECTLY} onPress={onEnterDirectly} />
          </>
        ) : same ? (
          <SecondaryButton label={CLOSE} onPress={onLeave} />
        ) : (
          <>
            <PrimaryButton
              label={SAVE_RECOMMENDATION}
              busy={saving}
              busyLabel={SAVING}
              onPress={onSave}
            />
            <SecondaryButton
              label={DONT_SAVE}
              disabled={saving}
              onPress={onLeave}
            />
          </>
        )}
        {failure !== null && <NoticeLine kind="failure" text={failure} />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // 단추 위 글 → 단추 → 8 → 단추 → 8 → 알림 줄
  actions: { gap: space.xs, marginTop: space.lg, paddingHorizontal: space.md },
  note: { ...font.footnote, marginBottom: space.md - space.xs },
});
