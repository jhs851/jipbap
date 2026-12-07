import type { ReactNode } from "react";
import { FormGroup } from "../ui/form-group";
import { LabeledSegmentedRow } from "../ui/labeled-segmented-row";
import {
  LABEL,
  STRENGTH_FOOTER,
  STRENGTH_LABELS,
} from "./body-profile-messages";

/** 근력 운동 분할 단추의 폭 (성별과 같은 160, design-v3 48.3) */
const STRENGTH_CHOICE_WIDTH = 160;

type BodyStrengthGroupProps = {
  value: boolean | null;
  onChange: (strengthTraining: boolean) => void;
  error: ReactNode;
  disabled: boolean;
};

/** 근력 운동 (design-v3 48.3): 분할 단추 **함 | 안 함**, 처음에는 안 고름 */
export function BodyStrengthGroup({
  value,
  onChange,
  error,
  disabled,
}: BodyStrengthGroupProps) {
  return (
    <FormGroup header={LABEL.strength} footer={STRENGTH_FOOTER}>
      <LabeledSegmentedRow
        label={LABEL.strength}
        options={[
          { label: STRENGTH_LABELS.yes, value: "yes" },
          { label: STRENGTH_LABELS.no, value: "no" },
        ]}
        value={value === null ? null : value ? "yes" : "no"}
        width={STRENGTH_CHOICE_WIDTH}
        disabled={disabled}
        onChange={(next) => onChange(next === "yes")}
      />
      {error}
    </FormGroup>
  );
}
