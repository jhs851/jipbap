import { StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { NEW_CONVERSATION } from "./conversation-messages";

type TalkEndedPanelProps = {
  /** 끝난 까닭 (다른 기기에서 끝남·지움 45.5, 10번을 다 씀 45.7 (가)) */
  text: string;
  onNewConversation: () => void;
};

/** 아래 막대 ② 자리의 끝남 판 (design-v3 45.5·45.7): 알림 줄(알림 종류) → 8 → 주 버튼 **새 대화로**(폭 전체). */
export function TalkEndedPanel({
  text,
  onNewConversation,
}: TalkEndedPanelProps) {
  return (
    <View style={styles.panel} testID="talk-ended">
      <NoticeLine kind="notice" text={text} />
      <PrimaryButton label={NEW_CONVERSATION} onPress={onNewConversation} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.xs },
});
