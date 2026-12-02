/**
 * "오늘 식단" 위젯 하나, 크기 4가지 (docs/design-v2.md 10장, 구성은 10.11. 시안 v2-widgets-d207.png의 상태 표시와 "다음 끼니"는 10.11로 바뀌었다).
 *
 * 'widget' 표시가 붙은 함수는 앱과 따로 위젯 확장 안에서 돈다 (expo-widgets 문서 "The 'widget' directive"):
 * React 훅·앱 상태·비동기 작업을 쓸 수 없고, 이 파일의 다른 상수·함수도 볼 수 없다(함수 몸통만 글자로 옮겨진다).
 * 그래서 글자·색은 모두 props로 받고(build-today-timeline.ts), 여기서는 크기마다 자리에 놓기만 한다.
 * 그리는 부품은 `@expo/ui/swift-ui`(SwiftUI)뿐이다.
 *
 * 이 파일을 불러오면 위젯이 네이티브에 등록된다. 위젯 네이티브 부분이 없는 빌드에서는 불러오지 않는다 (push-today-timeline.ts).
 */
import { HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  containerBackground,
  containerRelativeFrame,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  renderingMode,
  resizable,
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

  const lockLine = (meal: { label: string; name: string }) => (
    <HStack spacing={4}>
      <Text modifiers={[foregroundStyle(secondary)]}>{meal.label}</Text>
      <Text modifiers={[foregroundStyle(primary), lineLimit(1)]}>
        {meal.name}
      </Text>
    </HStack>
  );
  const smallLine = (meal: { label: string; name: string; fixed: boolean }) => (
    <HStack spacing={4}>
      <Text
        modifiers={[
          font({ textStyle: "caption", weight: "semibold" }),
          foregroundStyle(inkMuted),
        ]}
      >
        {meal.label}
      </Text>
      <Text
        modifiers={[
          font({
            textStyle: "footnote",
            weight: meal.fixed ? "regular" : undefined,
          }),
          foregroundStyle(meal.fixed ? inkMuted : ink),
          lineLimit(1),
        ]}
      >
        {meal.name}
      </Text>
    </HStack>
  );
  const nameStyle = (fixed: boolean) => [
    font({ textStyle: "subheadline", weight: fixed ? "regular" : "semibold" }),
    foregroundStyle(fixed ? inkMuted : ink),
    lineLimit(1),
  ];
  // 홈 중간 (10.11, design-v3 38.6·39.5): 끼니 이름 줄(남은 끼니면 `저녁 · 남은 끼니`), 메뉴 이름 앞 그림 16 + 4.
  // 그림은 위젯 에셋 카탈로그의 한 색 템플릿이라 글자 inkMuted와 같은 색이고, 색 입힘 모드에서는 시스템이 칠한다.
  // 외식·스킵·치팅은 같은 폭의 빈 자리. 그림 값이 없는 옛 값(icon 없음)은 그림 자리 없이 그린다
  const mealBlock = (meal: {
    label: string;
    name: string;
    fixed: boolean;
    mediumLabel?: string;
    icon?: string;
  }) => (
    <VStack alignment="leading" spacing={0}>
      <Text
        modifiers={[font({ textStyle: "caption" }), foregroundStyle(inkMuted)]}
      >
        {meal.mediumLabel ?? meal.label}
      </Text>
      {meal.icon === undefined ? (
        <Text modifiers={nameStyle(meal.fixed)}>{meal.name}</Text>
      ) : (
        <HStack spacing={4} alignment="center">
          {meal.icon === "" ? (
            <Spacer modifiers={[frame({ width: 16, height: 16 })]} />
          ) : (
            <Image
              assetName={meal.icon}
              modifiers={[
                resizable(),
                renderingMode("template"),
                frame({ width: 16, height: 16 }),
                foregroundStyle(inkMuted),
                accessibilityHidden(true),
              ]}
            />
          )}
          <Text modifiers={nameStyle(meal.fixed)}>{meal.name}</Text>
        </HStack>
      )}
    </VStack>
  );

  // 잠금 직사각형 (10.11): 점심·간식·저녁 세 줄. 끼니 글자는 보조 단계, 이름은 기본 단계, 줄마다 넘치면 자름
  if (family === "accessoryRectangular") {
    return (
      <VStack alignment="leading" spacing={0} modifiers={root}>
        {lockLine(content.meals[0])}
        {lockLine(content.meals[1])}
        {lockLine(content.meals[2])}
      </VStack>
    );
  }

  // 홈 작게 (10.11): 첫 줄 날짜 + 하루 kcal, 8 아래 세 끼 세 줄 (줄 사이 6, 이름 한 줄, 넘치면 끝을 자름)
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
              monospacedDigit(),
              foregroundStyle(ink),
              lineLimit(1),
            ]}
          >
            {`${content.kcal} kcal`}
          </Text>
        </HStack>
        <VStack
          alignment="leading"
          spacing={6}
          modifiers={[padding({ top: 8 })]}
        >
          {smallLine(content.meals[0])}
          {smallLine(content.meals[1])}
          {smallLine(content.meals[2])}
        </VStack>
        <Spacer minLength={0} />
      </VStack>
    );
  }

  // 홈 중간 (10.11): 두 열, 사이 16, 왼쪽 열은 안쪽 폭의 40%. 왼쪽 날짜·kcal·단백질(상태 줄 없음), 오른쪽 세 끼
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
        <Spacer />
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
