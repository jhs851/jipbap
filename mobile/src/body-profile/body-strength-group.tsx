import type { ReactNode, Ref } from "react";
import type { HostInstance } from "react-native";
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
  /** 칸 이름 줄(머리말 **근력 운동**)을 잴 뷰 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  fieldRef: Ref<HostInstance>;
  disabled: boolean;
};

/** 근력 운동 (design-v3 48.3): 분할 단추 **함 | 안 함**, 처음에는 안 고름. 배율 1.5 이상이면 고르기 칸 둘 (48.6) */
export function BodyStrengthGroup({
  value,
  onChange,
  error,
  fieldRef,
  disabled,
}: BodyStrengthGroupProps) {
  return (
    <FormGroup
      header={LABEL.strength}
      footer={STRENGTH_FOOTER}
      headerRef={fieldRef}
    >
      <LabeledSegmentedRow
        label={LABEL.strength}
        options={[
          { label: STRENGTH_LABELS.yes, value: "yes" },
          { label: STRENGTH_LABELS.no, value: "no" },
        ]}
        value={value === null ? null : value ? "yes" : "no"}
        width={STRENGTH_CHOICE_WIDTH}
        disabled={disabled}
        // 배율 1.5 이상에서는 머리말 **근력 운동**과 겹치는 라벨 칸 없이 첫 칸부터 **함**·**안 함** (48.6)
        stackedLabel={false}
        onChange={(next) => onChange(next === "yes")}
      />
      {error}
    </FormGroup>
  );
}
