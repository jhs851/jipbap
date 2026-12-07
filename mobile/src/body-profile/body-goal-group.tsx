import type { ReactNode } from "react";
import { useWindowDimensions } from "react-native";
import { BODY_GOAL_KINDS } from "../../../domain/body-profile.ts";
import type { BodyProfileField } from "../../../domain/body-profile-input.ts";
import { fontScale } from "../theme/tokens";
import { ChoiceList } from "../ui/choice-list";
import { FormGroup } from "../ui/form-group";
import { NumberInputRow } from "../ui/number-input-row";
import { SegmentedChoice } from "../ui/segmented-choice";
import {
  type BodyInputDraft,
  limitDecimal,
  limitInteger,
} from "./body-input-draft";
import {
  GOAL_AMOUNT_LABEL,
  GOAL_LABELS,
  GOAL_WEEKS_LABEL,
  LABEL,
} from "./body-profile-messages";

type BodyGoalGroupProps = {
  draft: BodyInputDraft;
  /** 목표 꼬리말 (48.3 "목표 꼬리말", 부르는 쪽이 goalFooterOf로 낸다). 없으면 꼬리말 없음 */
  footer: string | null;
  onChange: (patch: Partial<BodyInputDraft>) => void;
  errorOf: (field: BodyProfileField) => ReactNode;
  invalid: (field: BodyProfileField) => boolean;
  disabled: boolean;
};

/**
 * 목표 (design-v3 48.3): 분할 단추 **유지 | 감량 | 증량** (폭 전체, 묶음 첫 칸). 감량·증량이면 양·기간 칸.
 * 유지를 고르면 양·기간 칸이 사라지고 입력하던 값은 버린다 (다시 감량을 고르면 비어 있다).
 * 글자 배율 1.5 이상이면 분할 단추 대신 고르기 칸 셋이 묶음 첫 칸들이다 (48.6).
 */
export function BodyGoalGroup({
  draft,
  footer,
  onChange,
  errorOf,
  invalid,
  disabled,
}: BodyGoalGroupProps) {
  const kind = draft.goalKind;
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const options = BODY_GOAL_KINDS.map((goal) => ({
    label: GOAL_LABELS[goal],
    value: goal,
  }));

  function choose(value: string) {
    const next = BODY_GOAL_KINDS.find((goal) => goal === value);
    if (next === undefined) return;
    onChange(
      next === "maintain"
        ? { goalKind: next, goalAmountKg: "", goalWeeks: "" }
        : { goalKind: next },
    );
  }

  return (
    <FormGroup header={LABEL.goal} footer={footer ?? undefined}>
      {stacked ? (
        <ChoiceList
          options={options}
          value={kind}
          onChange={choose}
          disabled={disabled}
        />
      ) : (
        <SegmentedChoice
          label={LABEL.goal}
          options={options}
          value={kind}
          disabled={disabled}
          onChange={choose}
        />
      )}
      {errorOf("goalKind")}
      {(kind === "lose" || kind === "gain") && (
        <NumberInputRow
          label={GOAL_AMOUNT_LABEL[kind]}
          value={draft.goalAmountKg}
          onChangeText={(value) =>
            onChange({ goalAmountKg: limitDecimal(value) })
          }
          unit="kg"
          decimal
          invalid={invalid("goalAmountKg")}
          editable={!disabled}
          testID="body-goal-amount"
        />
      )}
      {(kind === "lose" || kind === "gain") && errorOf("goalAmountKg")}
      {(kind === "lose" || kind === "gain") && (
        <NumberInputRow
          label={GOAL_WEEKS_LABEL}
          value={draft.goalWeeks}
          onChangeText={(value) => onChange({ goalWeeks: limitInteger(value) })}
          unit="주"
          invalid={invalid("goalWeeks")}
          editable={!disabled}
          testID="body-goal-weeks"
        />
      )}
      {(kind === "lose" || kind === "gain") && errorOf("goalWeeks")}
    </FormGroup>
  );
}
