import { router } from "expo-router";
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import { formatBodyDate } from "../body-profile/body-profile-format";
import { NO_WEIGHT_RECORD } from "../body-profile/body-profile-messages";
import { FormGroup } from "../ui/form-group";
import { PushRow } from "../ui/push-row";
import { ValueRow } from "../ui/value-row";
import {
  RECORDS_HEADER,
  SAME_DAY_FOOTER,
  showAllText,
} from "./weight-record-messages";
import { editWeightHref, WEIGHT_RECORDS_PATH } from "./weight-record-paths";
import { WeightRecordRow } from "./weight-record-row";

/** 몸 정보 화면에 보이는 줄 수 (49.1 5번) */
export const PROFILE_RECORD_ROWS = 5;

type WeightRecordGroupProps = {
  /** 최신순 전체 기록 */
  records: readonly WeightRecordView[];
  today: string;
};

/**
 * 몸 정보 화면 5번 몸무게 기록 묶음 (design-v3 49.1): 최근 5줄(누르면 고치기), 6줄 이상이면 **모두 보기 ({n})** → 49.2.
 * 밀어서 지우기는 없다. 기록이 없으면 누를 수 없는 **기록 없음** 칸 하나 (넣는 길은 지금 몸무게 묶음의 **오늘 몸무게 넣기**).
 */
export function WeightRecordGroup({ records, today }: WeightRecordGroupProps) {
  return (
    <FormGroup
      header={RECORDS_HEADER}
      footer={SAME_DAY_FOOTER}
      testID="body-weight-records"
    >
      {records.length === 0 ? (
        <ValueRow label={NO_WEIGHT_RECORD} value="" labelTone="inkMuted" />
      ) : (
        records
          .slice(0, PROFILE_RECORD_ROWS)
          .map((record) => (
            <WeightRecordRow
              key={record.date}
              record={record}
              dateText={formatBodyDate(record.date, today)}
              onPress={() => router.push(editWeightHref(record.date))}
            />
          ))
      )}
      {records.length > PROFILE_RECORD_ROWS && (
        <PushRow
          label={showAllText(records.length)}
          labelTone="accent"
          value=""
          accessibilityLabel={showAllText(records.length)}
          onPress={() => router.push(WEIGHT_RECORDS_PATH)}
          testID="weight-records-all"
        />
      )}
    </FormGroup>
  );
}
