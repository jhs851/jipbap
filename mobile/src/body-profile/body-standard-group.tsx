import type { Ref } from "react";
import { type HostInstance, StyleSheet, View } from "react-native";
import { size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { PushRow } from "../ui/push-row";
import { ValueRow } from "../ui/value-row";
import { RECALC_STANDARD } from "../weight-records/weight-record-messages";
import { formatStandard } from "./body-profile-format";
import {
  CURRENT_STANDARD,
  STANDARD_FOOTER,
  STANDARD_HEADER,
} from "./body-profile-messages";

type BodyStandardGroupProps = {
  /** 설정의 지금 값. 아직 읽지 못했으면 null (칸 자리 뼈대) */
  standard: { dailyKcal: number; dailyProteinG: number } | null;
  /** 몸 정보가 있는가 (없으면 지금 기준 칸만, 48.2 상태 표) */
  hasProfile: boolean;
  /** 추천 저장 뒤 완료 문구 (48.4) */
  notice: string | null;
  /** **하루 기준 다시 계산** (49.4). 몸 정보가 없으면 칸이 없다 */
  onRecalc?: () => void;
  /** 알림 줄 (완료 알림 줄과 함께 돌아올 때 보이게 스크롤한다, 48.2) */
  noticeRef?: Ref<HostInstance>;
};

/**
 * 몸 정보 화면 1번 하루 기준 (design-v3 48.2, 49.1): 지금 기준 칸(누를 수 없음) → 몸 정보가 있으면 **하루 기준 다시 계산** 칸
 * (`accent` 글자, 칸 전체가 단추, 오른쪽 `chevron.right`) → 꼬리말 → 8 → 알림 줄 자리.
 */
export function BodyStandardGroup({
  standard,
  hasProfile,
  notice,
  onRecalc,
  noticeRef,
}: BodyStandardGroupProps) {
  return (
    <>
      <FormGroup
        header={STANDARD_HEADER}
        footer={hasProfile ? STANDARD_FOOTER : undefined}
        // 뼈대는 2칸 (지금 기준·다시 계산, 48.2 로딩)
        skeletonHeight={standard === null ? size.row * 2 : undefined}
      >
        {standard !== null && (
          <ValueRow
            label={CURRENT_STANDARD}
            value={formatStandard(standard.dailyKcal, standard.dailyProteinG)}
            testID="body-current-standard"
          />
        )}
        {standard !== null && hasProfile && onRecalc !== undefined && (
          <PushRow
            label={RECALC_STANDARD}
            labelTone="accent"
            value=""
            accessibilityLabel={RECALC_STANDARD}
            onPress={onRecalc}
            testID="body-recalc"
          />
        )}
      </FormGroup>
      {notice !== null && (
        <View
          ref={noticeRef}
          style={styles.notice}
          testID="body-standard-notice"
        >
          <NoticeLine kind="done" text={notice} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  notice: { marginTop: space.xs, paddingHorizontal: space.md },
});
