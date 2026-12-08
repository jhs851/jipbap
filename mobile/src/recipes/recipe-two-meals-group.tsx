import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";

const FOOTER_OFF =
  "한 번 만들어 두 끼 먹는 메뉴면 켜세요. 식단에는 한 끼로 들어가고, 남은 한 끼는 식단 화면에서 넣을 칸을 고릅니다.";
const FOOTER_ON =
  "재료·분량과 영양 값을 두 끼 몫으로 넣어 주세요. 식단의 한 칸에는 한 끼 몫(반)이 들어갑니다.";
const TURNED_ON =
  "지금 넣어 둔 재료 분량과 영양 값은 한 끼 몫입니다. 두 끼 몫으로 고쳐 저장해 주세요.";
const TURNED_OFF =
  "지금 넣어 둔 재료 분량과 영양 값은 두 끼 몫입니다. 한 끼 몫으로 고쳐 저장해 주세요.";

type RecipeTwoMealsGroupProps = {
  value: boolean;
  /** 수정 폼에서 불러온 값 (다르면 값의 뜻이 바뀐다는 알림 줄, 38.1). 추가 폼은 null */
  saved: boolean | null;
  disabled: boolean;
  onChange: (value: boolean) => void;
};

/**
 * 레시피 폼의 두 끼 분량 묶음 (design-v3 38.1): 끼니 묶음 다음, 머리말 없음. 칸 어디를 눌러도 스위치가 바뀐다.
 * 간식이면 부르는 쪽이 그리지 않는다. 끌 때 남은 끼니 칸 경고창은 부르는 쪽(onChange 앞)이 띄운다.
 */
export function RecipeTwoMealsGroup({
  value,
  saved,
  disabled,
  onChange,
}: RecipeTwoMealsGroupProps) {
  const colors = useColors();
  // 배율 1.5 이상이면 라벨 아래에 스위치 (v2 1.5 쌓기 규칙, 설정의 평가 요청 스위치와 같다)
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const changed = saved !== null && saved !== value;
  return (
    <FormGroup footer={value ? FOOTER_ON : FOOTER_OFF}>
      <Pressable
        accessible={false}
        disabled={disabled}
        onPress={() => onChange(!value)}
        style={[styles.row, stacked && styles.rowStacked]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          두 끼 분량
        </Text>
        <Switch
          accessibilityLabel="두 끼 분량"
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ true: colors.accent }}
          // RN의 iOS Switch는 기본 스타일의 alignSelf: "flex-start"로 줄의 가운데 정렬을 무시하고 위에 붙는다 (심바 실기기 빌드 5).
          // 나란한 줄에서는 가운데로 되돌린다. 쌓인 줄은 라벨 아래 왼쪽이라 기본 그대로 (rating-reminder-rows와 같다)
          style={stacked ? undefined : styles.switchCentered}
        />
      </Pressable>
      {changed ? (
        <View key="changed" style={styles.notice}>
          <NoticeLine kind="notice" text={value ? TURNED_ON : TURNED_OFF} />
        </View>
      ) : null}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  rowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
  switchCentered: { alignSelf: "center" },
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
