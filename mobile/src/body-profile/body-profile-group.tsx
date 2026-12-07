import type { BodyProfileView } from "../../../domain/body-profile.ts";
import { FormGroup } from "../ui/form-group";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { profileRowsOf } from "./body-profile-format";
import {
  ADD_PROFILE,
  EDIT_PROFILE,
  GOAL_FINISHED_NOTE,
  LABEL,
  PROFILE_EMPTY_FOOTER,
  PROFILE_HEADER,
} from "./body-profile-messages";

type BodyProfileGroupProps = {
  profile: BodyProfileView | null;
  /** 저장된 목표가 끝났는가 (목표 값 다음 줄 문구) */
  goalFinished: boolean;
  today: string;
  onEdit: () => void;
};

/**
 * 몸 정보 화면 2번 몸 정보 (design-v3 48.2): 보기 전용 칸(라벨 + 값 `inkMuted`) → **몸 정보 고치기**.
 * 몸 정보가 없으면 **몸 정보 넣기** 칸 하나와 꼬리말. 목표가 끝났으면 목표 값 다음 줄에 문구(색으로 가르지 않음).
 * 감량·증량 목표 칸은 배율과 상관없이 라벨 아래로 쌓고 값 줄 셋 (정한 날이 제 줄이라 날짜와 동사가 갈리지 않는다).
 */
export function BodyProfileGroup({
  profile,
  goalFinished,
  today,
  onEdit,
}: BodyProfileGroupProps) {
  if (profile === null) {
    return (
      <FormGroup header={PROFILE_HEADER} footer={PROFILE_EMPTY_FOOTER}>
        <TextButtonRow
          label={ADD_PROFILE}
          onPress={onEdit}
          testID="body-profile-add"
        />
      </FormGroup>
    );
  }
  return (
    <FormGroup header={PROFILE_HEADER} testID="body-profile-rows">
      {profileRowsOf(profile, today).map((row) => (
        <ValueRow
          key={row.label}
          label={row.label}
          alwaysStacked={row.stacked}
          value={
            row.label === LABEL.goal && goalFinished
              ? `${row.value}\n${GOAL_FINISHED_NOTE}`
              : row.value
          }
        />
      ))}
      <TextButtonRow
        label={EDIT_PROFILE}
        onPress={onEdit}
        testID="body-profile-edit"
      />
    </FormGroup>
  );
}
