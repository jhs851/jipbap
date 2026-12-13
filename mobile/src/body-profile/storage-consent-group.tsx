import { StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import {
  AGREE_AGAIN,
  STORAGE_GROUP,
  STORAGE_WITHDRAWING,
  WITHDRAW,
} from "./body-consent-messages";

type StorageConsentGroupProps = {
  status: "agreed" | "outdated";
  /** 말로 시키기 기록이 남아 있는 사람 (기록 동의 agreed·outdated): agreed 꼬리말 둘째 문장이 다르다 (47.4) */
  logKept: boolean;
  /** 이 묶음의 거두기가 처리 중 */
  withdrawing: boolean;
  /** 다른 동의를 거두는 중 (단추를 누를 수 없다) */
  disabled: boolean;
  failure: string | null;
  onAgreeAgain: () => void;
  onWithdraw: () => void;
};

/**
 * 몸 정보 화면의 ① 묶음 (design-v3 47.4). 화면은 ①이 agreed·outdated일 때만 묶음으로 열리므로 none 모양은 없다.
 * 상태는 값 글자로 가른다 (색으로 가르지 않는다).
 */
export function StorageConsentGroup({
  status,
  logKept,
  withdrawing,
  disabled,
  failure,
  onAgreeAgain,
  onWithdraw,
}: StorageConsentGroupProps) {
  return (
    <FormGroup
      header={STORAGE_GROUP.header}
      footer={
        status === "agreed" && logKept
          ? STORAGE_GROUP.footer.agreedLogKept
          : STORAGE_GROUP.footer[status]
      }
      testID="body-storage-group"
    >
      <ValueRow
        label={STORAGE_GROUP.label}
        value={STORAGE_GROUP.value[status]}
        valueTone={status === "agreed" ? "ink" : "inkMuted"}
      />
      {status === "outdated" && (
        <TextButtonRow
          label={AGREE_AGAIN}
          disabled={disabled || withdrawing}
          onPress={onAgreeAgain}
          testID="body-storage-agree-again"
        />
      )}
      <TextButtonRow
        label={WITHDRAW}
        tone="danger"
        busy={withdrawing}
        busyLabel={STORAGE_WITHDRAWING}
        disabled={disabled}
        onPress={onWithdraw}
        testID="body-storage-withdraw"
      />
      {failure !== null && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={failure} />
        </View>
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
