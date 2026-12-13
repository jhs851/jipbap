import { Children, Fragment, type ReactNode, type Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SkeletonBlock } from "./skeleton-block";

type FormGroupProps = {
  /** 머리말 (footnote inkMuted, 묶음과 8, 좌우 32) */
  header?: string;
  /** 머리말 뒤 8에 붙는 표시 (만드는 법의 AI 초안 알약, 22.2) */
  headerAccessory?: ReactNode;
  /** 꼬리말 (footnote inkMuted, 묶음과 8) */
  footer?: string;
  /** 묶음 바로 아래 8, 꼬리말 위의 알림 줄 (v2 14.5 말로 시키기 기록 묶음 "알림 줄 자리") */
  notice?: ReactNode;
  children?: ReactNode;
  /** 불러오는 동안: 칸 대신 이 높이의 로딩 뼈대(radius.group). 머리말·꼬리말은 그대로 보인다 (1.11) */
  skeletonHeight?: number;
  testID?: string;
  /** 머리말 글 (완료 알림 줄과 함께 돌아올 때 이 머리말을 막대 아래로 올린다, design-v3 48.2) */
  headerRef?: Ref<HostInstance>;
};

/**
 * 묶음 목록 (docs/design-v2.md 1.7, iOS inset grouped): 화면 좌우 16 안쪽 surface 바탕 둥근 사각형, 칸 사이 가장 얇은 구분선.
 * 묶음과 묶음 사이 24 (머리말이 있으면 앞 묶음 → 24 → 머리말 → 8 → 묶음).
 */
export function FormGroup({
  header,
  headerAccessory,
  footer,
  notice,
  children,
  skeletonHeight,
  testID,
  headerRef,
}: FormGroupProps) {
  const colors = useColors();
  const rows = Children.toArray(children);
  return (
    <View style={styles.section} testID={testID}>
      {header !== undefined && headerAccessory === undefined && (
        <Text
          ref={headerRef}
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.caption, styles.header, { color: colors.inkMuted }]}
        >
          {header}
        </Text>
      )}
      {header !== undefined && headerAccessory !== undefined && (
        <View style={[styles.headerRow, styles.header]}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            accessibilityRole="header"
            style={[styles.headerText, { color: colors.inkMuted }]}
          >
            {header}
          </Text>
          {headerAccessory}
        </View>
      )}
      {skeletonHeight !== undefined ? (
        <View style={styles.skeleton}>
          <SkeletonBlock
            width="100%"
            height={skeletonHeight}
            borderRadius={radius.group}
          />
        </View>
      ) : (
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {rows.map((row, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 칸 순서가 곧 자리다
            <Fragment key={index}>
              {index > 0 && (
                <View
                  style={[styles.separator, { backgroundColor: colors.line }]}
                />
              )}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {notice !== undefined && notice !== null && (
        <View style={styles.notice}>{notice}</View>
      )}
      {footer !== undefined && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.caption, styles.footer, { color: colors.inkMuted }]}
        >
          {footer}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.lg },
  caption: { ...font.footnote, paddingHorizontal: space.md * 2 },
  header: { marginBottom: space.xs },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
    paddingHorizontal: space.md * 2,
  },
  headerText: { ...font.footnote },
  footer: { marginTop: space.xs },
  notice: { marginTop: space.xs, paddingHorizontal: space.md * 2 },
  group: {
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  skeleton: { marginHorizontal: space.md },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
