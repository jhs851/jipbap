import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";

type RecipeViewStepsProps = {
  steps: string | null | undefined;
  /** 휴지통 레시피면 "수정에서 넣을 수 있습니다."를 두지 않는다 (수정이 없다, 42.3) */
  inTrash: boolean;
};

/**
 * 레시피 보기의 만드는 법 (design-v3 42.2 6번, 42.4): 글 그대로(줄 바꿈 보존, 자르지 않음), 길게 눌러 복사할 수 있다.
 * 비었으면 "만드는 법이 없습니다." (+ 수정에서 넣을 수 있다는 안내).
 */
export function RecipeViewSteps({ steps, inTrash }: RecipeViewStepsProps) {
  const colors = useColors();
  const text = steps?.trim() ?? "";
  return (
    <FormGroup header="만드는 법">
      <View style={styles.box}>
        {text === "" ? (
          <>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.body, { color: colors.inkMuted }]}
            >
              만드는 법이 없습니다.
            </Text>
            {!inTrash && (
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.hint, { color: colors.inkMuted }]}
              >
                수정에서 넣을 수 있습니다.
              </Text>
            )}
          </>
        ) : (
          <Text
            lineBreakStrategyIOS="hangul-word"
            selectable
            style={[styles.body, { color: colors.ink }]}
          >
            {steps}
          </Text>
        )}
      </View>
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  // 안쪽 위아래 11·좌우 16 (42.2 6번, v2 4.4 여러 줄 칸과 같다)
  box: { paddingVertical: size.valueRowInset, paddingHorizontal: space.md },
  body: { ...font.body },
  hint: { ...font.footnote, marginTop: space.xxs },
});
