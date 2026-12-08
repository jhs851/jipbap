import { StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { OPEN_BODY_PROFILE } from "./assistant-body-messages";
import { NOTES_HEADER } from "./assistant-messages";
import { AssistantNoteLine } from "./assistant-note-line";

type BodyNoticeResultProps = {
  text: string;
  onOpenBodyProfile: () => void;
};

/**
 * 한 문장 일에서 ②를 거절했거나 ①이 없을 때의 결과 영역 (design-v3 50.2, 47.5): **할 수 없는 것** 묶음에 안내 한 칸과
 * **몸 정보 화면 열기**. 묶음 모양은 결과 영역(assistant-result)과 같다.
 */
export function BodyNoticeResult({
  text,
  onOpenBodyProfile,
}: BodyNoticeResultProps) {
  const colors = useColors();
  const group = useSheetGroupColors().group;
  return (
    <View>
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.header, { color: colors.ink }]}
      >
        {NOTES_HEADER}
      </Text>
      <View style={[styles.group, { backgroundColor: group }]}>
        <AssistantNoteLine
          text={text}
          action={{ label: OPEN_BODY_PROFILE, onPress: onOpenBodyProfile }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { ...font.headline, marginBottom: space.xs },
  group: { borderRadius: radius.group, overflow: "hidden" },
});
