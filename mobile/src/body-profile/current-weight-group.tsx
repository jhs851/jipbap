import { router } from "expo-router";
import type { Ref } from "react";
import { type HostInstance, View } from "react-native";
import type { BodyProfileReadView } from "../../../domain/body-profile.ts";
import { FormGroup } from "../ui/form-group";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { currentWeightRowOf } from "../weight-records/weight-record-format";
import {
  ADD_TODAY_WEIGHT,
  NO_WEIGHT_NOTE,
  staleNoteText,
} from "../weight-records/weight-record-messages";
import { addWeightHref } from "../weight-records/weight-record-paths";
import { formatBodyDate } from "./body-profile-format";
import {
  CURRENT_WEIGHT_HEADER,
  NO_WEIGHT_RECORD,
} from "./body-profile-messages";
import { FieldNote } from "./field-note";

type CurrentWeightGroupProps = {
  read: BodyProfileReadView;
  today: string;
  /** 머리말 (완료 알림 줄과 함께 돌아올 때 위로 올린다, 48.2) */
  headerRef?: Ref<HostInstance>;
};

/**
 * 몸 정보 화면 3번 지금 몸무게 (design-v3 49.1 3번, 51.6): 칸 `73.4 kg` / 값 `12.5(토) · 건강 앱`(오늘이면 `오늘 · 직접`), 누를 수 없다.
 * 오래된 몸무게면 칸 안 아래에 권함 설명 줄(막지 않음), 기록이 없으면 **기록 없음**과 설명 줄. 마지막 칸은 늘 **오늘 몸무게 넣기**.
 * VoiceOver는 칸과 설명 줄을 이어 읽는다.
 */
export function CurrentWeightGroup({
  read,
  today,
  headerRef,
}: CurrentWeightGroupProps) {
  const current = currentWeightRowOf(read, today);
  const note =
    current === null
      ? NO_WEIGHT_NOTE
      : read.staleWeight === null
        ? null
        : staleNoteText(formatBodyDate(read.staleWeight.since, today));
  const reader = [
    CURRENT_WEIGHT_HEADER,
    current === null ? NO_WEIGHT_RECORD : current.reader,
    note,
  ]
    .filter((part) => part !== null)
    .join(", ");
  return (
    <FormGroup header={CURRENT_WEIGHT_HEADER} headerRef={headerRef}>
      <View accessible accessibilityLabel={reader}>
        {current === null ? (
          <ValueRow
            label={NO_WEIGHT_RECORD}
            value=""
            labelTone="inkMuted"
            testID="body-weight-none"
          />
        ) : (
          <ValueRow
            label={current.label}
            value={current.value}
            testID="body-current-weight"
          />
        )}
        {note !== null && <FieldNote text={note} testID="body-weight-note" />}
      </View>
      <TextButtonRow
        label={ADD_TODAY_WEIGHT}
        onPress={() => router.push(addWeightHref())}
        testID="body-add-today-weight"
      />
    </FormGroup>
  );
}
