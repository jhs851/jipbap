import { StyleSheet, View } from "react-native";
import type { BodyConsentStatus } from "../../../domain/body-consent.ts";
import { AGREE_AND_ENABLE } from "../ai/ai-messages";
import { space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import {
  AGREE_AGAIN,
  AI_GROUP,
  AI_WITHDRAWING,
  WITHDRAW,
} from "./body-consent-messages";

type BodyAiConsentGroupProps = {
  status: BodyConsentStatus;
  /** AI 켜짐 + AI 사용 동의 있음 (지금 보낼 수 있는 사람) */
  aiReady: boolean;
  withdrawing: boolean;
  disabled: boolean;
  notice: { kind: NoticeKind; text: string } | null;
  onAgree: () => void;
  onWithdraw: () => void;
};

/**
 * 몸 정보 화면의 ② 묶음 (design-v3 47.4 ② 표 다섯 줄). 보이는 때(ai.version이 있고 AI 켜짐이거나 ②가 none이 아님)는 화면이 정한다.
 * AI 켜짐인데 AI 동의 전이면 none이어도 단추가 없다. agreed인데 AI 꺼짐·AI 동의 없음이면 "지금은 보내지 않음".
 */
export function BodyAiConsentGroup({
  status,
  aiReady,
  withdrawing,
  disabled,
  notice,
  onAgree,
  onWithdraw,
}: BodyAiConsentGroupProps) {
  const value =
    status === "agreed" && !aiReady
      ? AI_GROUP.value.agreedIdle
      : AI_GROUP.value[status];
  const footer =
    status === "none"
      ? aiReady
        ? AI_GROUP.footer.none
        : AI_GROUP.footer.noneNoAiConsent
      : status === "agreed"
        ? aiReady
          ? AI_GROUP.footer.agreed
          : AI_GROUP.footer.agreedIdle
        : AI_GROUP.footer.outdated;
  return (
    <FormGroup header={AI_GROUP.header} footer={footer} testID="body-ai-group">
      <ValueRow
        label={AI_GROUP.label}
        value={value}
        valueTone={status === "agreed" && aiReady ? "ink" : "inkMuted"}
      />
      {status !== "agreed" && aiReady && (
        <TextButtonRow
          label={status === "none" ? AGREE_AND_ENABLE : AGREE_AGAIN}
          disabled={disabled || withdrawing}
          onPress={onAgree}
          testID="body-ai-agree"
        />
      )}
      {status !== "none" && (
        <TextButtonRow
          label={WITHDRAW}
          tone="danger"
          busy={withdrawing}
          busyLabel={AI_WITHDRAWING}
          disabled={disabled}
          onPress={onWithdraw}
          testID="body-ai-withdraw"
        />
      )}
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
