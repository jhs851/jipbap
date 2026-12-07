import type { BodyProfileReadView } from "../../../domain/body-profile.ts";
import { FormGroup } from "../ui/form-group";
import { ValueRow } from "../ui/value-row";
import { currentWeightOf } from "./body-profile-format";
import {
  CURRENT_WEIGHT_HEADER,
  NO_WEIGHT_RECORD,
} from "./body-profile-messages";

type CurrentWeightGroupProps = {
  read: BodyProfileReadView;
  today: string;
};

/**
 * 몸 정보 화면 3번 지금 몸무게 (design-v3 48.2, 51.6): 칸 `73.4 kg` / 값 `12.5(토) · 건강 앱`. 기록이 없으면 **기록 없음**.
 * 오래된 몸무게 설명 줄과 **오늘 몸무게 넣기** 칸(49.1)은 F3-30이 더한다.
 */
export function CurrentWeightGroup({ read, today }: CurrentWeightGroupProps) {
  const current = currentWeightOf(read, today);
  return (
    <FormGroup header={CURRENT_WEIGHT_HEADER}>
      {current === null ? (
        <ValueRow label={NO_WEIGHT_RECORD} value="" testID="body-weight-none" />
      ) : (
        <ValueRow
          label={current.weight}
          value={current.detail}
          testID="body-current-weight"
        />
      )}
    </FormGroup>
  );
}
