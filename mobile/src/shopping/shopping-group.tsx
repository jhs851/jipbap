import { Fragment, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { type ColorToken, font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type ShoppingGroupProps = {
  title: string;
  titleColor: ColorToken;
  rows: readonly { key: string | number; node: ReactNode }[];
};

/**
 * 장보기의 묶음 하나 (docs/design-v2.md 3.2): 제목(headline, 좌우 16) 8 아래 묶음 목록. 앞 덩어리와 24.
 * 칸 사이는 가장 얇은 구분선(왼쪽 16부터).
 */
export function ShoppingGroup({ title, titleColor, rows }: ShoppingGroupProps) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors[titleColor] }]}
      >
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {rows.map((row, index) => (
          <Fragment key={row.key}>
            {index > 0 && (
              <View
                style={[styles.separator, { backgroundColor: colors.line }]}
              />
            )}
            {row.node}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.lg },
  title: { ...font.headline, paddingHorizontal: space.md },
  group: {
    marginTop: space.xs,
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
