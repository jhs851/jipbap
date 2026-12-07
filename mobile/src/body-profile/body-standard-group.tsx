import { StyleSheet, View } from "react-native";
import { size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { ValueRow } from "../ui/value-row";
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
};

/**
 * 몸 정보 화면 1번 하루 기준 (design-v3 48.2): 지금 기준 칸(누를 수 없음) → 꼬리말 → 8 → 알림 줄 자리.
 * **하루 기준 다시 계산** 칸(49.4)은 F3-32가 지금 기준 칸 아래에 더한다.
 */
export function BodyStandardGroup({
  standard,
  hasProfile,
  notice,
}: BodyStandardGroupProps) {
  return (
    <>
      <FormGroup
        header={STANDARD_HEADER}
        footer={hasProfile ? STANDARD_FOOTER : undefined}
        skeletonHeight={standard === null ? size.row : undefined}
      >
        {standard !== null && (
          <ValueRow
            label={CURRENT_STANDARD}
            value={formatStandard(standard.dailyKcal, standard.dailyProteinG)}
            testID="body-current-standard"
          />
        )}
      </FormGroup>
      {notice !== null && (
        <View style={styles.notice} testID="body-standard-notice">
          <NoticeLine kind="done" text={notice} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  notice: { marginTop: space.xs, paddingHorizontal: space.md },
});
