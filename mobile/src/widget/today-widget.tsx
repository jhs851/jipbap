/**
 * "오늘 식단" 위젯 하나, 크기 4가지 (docs/design-v2.md 10장, 시안 docs/stitch-export/v2-widgets-d207.png).
 *
 * 'widget' 표시가 붙은 함수는 앱과 따로 위젯 확장 안에서 돈다 (expo-widgets 문서 "The 'widget' directive"):
 * React 훅·앱 상태·비동기 작업을 쓸 수 없고, 이 파일의 다른 상수·함수도 볼 수 없다(함수 몸통만 글자로 옮겨진다).
 * 그래서 글자·색은 모두 props로 받고(build-today-timeline.ts), 여기서는 크기마다 자리에 놓기만 한다.
 * 그리는 부품은 `@expo/ui/swift-ui`(SwiftUI)뿐이다.
 *
 * 이 파일을 불러오면 위젯이 네이티브에 등록된다. 위젯 네이티브 부분이 없는 빌드에서는 불러오지 않는다 (push-today-timeline.ts).
 */
import { HStack, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel,
  containerBackground,
  containerRelativeFrame,
  font,
  foregroundStyle,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { TodayWidgetProps } from "./today-widget-props";

/** app.json의 expo-widgets 설정 widgets[].name과 같아야 한다 */
export const TODAY_WIDGET_NAME = "TodayMeals";

const TodayMealsWidget = (
  props: TodayWidgetProps,
  environment: WidgetEnvironment,
) => {
  "widget";
  const family = environment.widgetFamily ?? "systemMedium";
  const lockScreen =
    family === "accessoryRectangular" || family === "accessoryInline";
  // 잠금 화면, 색 입힘·투명 모양은 시스템이 한 색으로 칠한다: 주 글자 / 보조 글자 두 단계만 쓴다 (10.3, 10.6)
  const systemTinted =
    lockScreen ||
    (environment.widgetRenderingMode !== undefined &&
      environment.widgetRenderingMode !== "fullColor");
  const palette =
    environment.colorScheme === "dark"
      ? props.palette.dark
      : props.palette.light;
  const primary = { type: "hierarchical", style: "primary" } as const;
  const secondary = { type: "hierarchical", style: "secondary" } as const;
  const ink = systemTinted ? primary : palette.ink;
  const inkMuted = systemTinted ? secondary : palette.inkMuted;
  const toneColor = (tone: "ok" | "warn" | "muted") => {
    if (systemTinted || tone === "muted") return inkMuted;
    return tone === "ok" ? palette.ok : palette.warn;
  };
  const reader =
    family === "systemSmall"
      ? props.reader.small
      : family === "accessoryRectangular"
        ? props.reader.rectangular
        : family === "accessoryInline"
          ? props.inline
          : props.reader.medium;
  // 위젯 전체가 누르는 곳 하나이고(10.5), VoiceOver는 한 덩어리로 읽는다 (10.7)
  const root = [
    containerBackground(palette.surface, "widget"),
    widgetURL(props.link),
    accessibilityElement("ignore"),
    accessibilityLabel(reader),
  ];

  if (family === "accessoryInline") {
    return <Text modifiers={root}>{props.inline}</Text>;
  }

  const content = props.content;

  if (content.kind !== "plan") {
    const lines = lockScreen ? content.rectangular : content.home;
    return (
      <VStack
        alignment={lockScreen ? "leading" : "center"}
        spacing={lockScreen ? 0 : 4}
        modifiers={root}
      >
        <Text
          modifiers={[
            font({
              textStyle: lockScreen ? "headline" : "subheadline",
              weight: "semibold",
            }),
            foregroundStyle(ink),
            multilineTextAlignment(lockScreen ? "leading" : "center"),
          ]}
        >
          {lines.title}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "footnote" }),
            foregroundStyle(inkMuted),
            multilineTextAlignment(lockScreen ? "leading" : "center"),
          ]}
        >
          {lines.detail}
        </Text>
      </VStack>
    );
  }

  const nameStyle = (fixed: boolean) => [
    font({ textStyle: "subheadline", weight: fixed ? "regular" : "semibold" }),
    foregroundStyle(fixed ? inkMuted : ink),
    lineLimit(1),
  ];
  const mealBlock = (meal: { label: string; name: string; fixed: boolean }) => (
    <VStack alignment="leading" spacing={0}>
      <Text
        modifiers={[font({ textStyle: "caption" }), foregroundStyle(inkMuted)]}
      >
        {meal.label}
      </Text>
      <Text modifiers={nameStyle(meal.fixed)}>{meal.name}</Text>
    </VStack>
  );

  if (family === "accessoryRectangular") {
    const lunch = content.meals[0];
    const dinner = content.meals[2];
    return (
      <VStack alignment="leading" spacing={0} modifiers={root}>
        <Text
          modifiers={[
            font({ textStyle: "headline" }),
            foregroundStyle(primary),
            lineLimit(1),
          ]}
        >
          {content.status}
        </Text>
        <HStack spacing={4}>
          <Text modifiers={[foregroundStyle(secondary)]}>{lunch.label}</Text>
          <Text modifiers={[foregroundStyle(primary), lineLimit(1)]}>
            {lunch.name}
          </Text>
        </HStack>
        <HStack spacing={4}>
          <Text modifiers={[foregroundStyle(secondary)]}>{dinner.label}</Text>
          <Text modifiers={[foregroundStyle(primary), lineLimit(1)]}>
            {dinner.name}
          </Text>
        </HStack>
      </VStack>
    );
  }

  const total = (
    <VStack alignment="leading" spacing={0}>
      <HStack
        spacing={4}
        alignment="firstTextBaseline"
        modifiers={[padding({ top: 4 })]}
      >
        <Text
          modifiers={[
            font({ textStyle: "title3", weight: "semibold" }),
            monospacedDigit(),
            foregroundStyle(ink),
          ]}
        >
          {content.kcal}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "footnote" }),
            foregroundStyle(inkMuted),
          ]}
        >
          kcal
        </Text>
      </HStack>
      <Text
        modifiers={[
          font({ textStyle: "subheadline" }),
          monospacedDigit(),
          foregroundStyle(inkMuted),
        ]}
      >
        {content.protein}
      </Text>
    </VStack>
  );

  if (family === "systemSmall") {
    return (
      <VStack alignment="leading" spacing={0} modifiers={root}>
        <HStack spacing={4}>
          <Text
            modifiers={[
              font({ textStyle: "footnote", weight: "semibold" }),
              foregroundStyle(ink),
            ]}
          >
            {content.date}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ textStyle: "footnote", weight: "semibold" }),
              foregroundStyle(toneColor(content.tone)),
            ]}
          >
            {content.statusShort}
          </Text>
        </HStack>
        {total}
        <Spacer minLength={4} />
        <Text
          modifiers={[
            font({ textStyle: "caption" }),
            foregroundStyle(inkMuted),
            lineLimit(1),
          ]}
        >
          {content.next.top}
        </Text>
        {content.next.name !== undefined && (
          <Text
            modifiers={[
              font({
                textStyle: "footnote",
                weight: content.next.fixed ? "regular" : "semibold",
              }),
              foregroundStyle(content.next.fixed ? inkMuted : ink),
              lineLimit(2),
            ]}
          >
            {content.next.name}
          </Text>
        )}
      </VStack>
    );
  }

  // 홈 중간: 두 열, 사이 16, 왼쪽 열은 안쪽 폭의 40% (10.3)
  return (
    <HStack spacing={16} alignment="top" modifiers={root}>
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[
          containerRelativeFrame({
            axes: "horizontal",
            count: 5,
            span: 2,
            spacing: 16,
            alignment: "leading",
          }),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: "footnote", weight: "semibold" }),
            foregroundStyle(inkMuted),
          ]}
        >
          {content.date}
        </Text>
        {total}
        <Spacer />
        <Text
          modifiers={[
            font({ textStyle: "footnote", weight: "semibold" }),
            foregroundStyle(toneColor(content.tone)),
            lineLimit(2),
          ]}
        >
          {content.status}
        </Text>
      </VStack>
      {/* 끼니 세 줄을 위아래 고르게 둔다 */}
      <VStack alignment="leading" spacing={0}>
        {mealBlock(content.meals[0])}
        <Spacer />
        {mealBlock(content.meals[1])}
        <Spacer />
        {mealBlock(content.meals[2])}
      </VStack>
      <Spacer minLength={0} />
    </HStack>
  );
};

export const todayWidget = createWidget<TodayWidgetProps>(
  TODAY_WIDGET_NAME,
  TodayMealsWidget,
);
