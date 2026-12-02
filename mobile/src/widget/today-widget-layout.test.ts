/**
 * 위젯 그림 함수를 위젯 확장 안에서처럼 돌려 본다 (docs/design-v2.md 10.11, 빈 상태 10.4).
 * 'widget' 표시가 붙은 함수는 빌드 도구가 글자로 바꿔 넘기고, 위젯 확장은 SwiftUI 부품·수식어 이름만 전역으로 주고 그 글자를 다시 함수로 만든다.
 * 그래서 함수 안에서 바깥 이름을 쓰면 실기기에서야 깨진다. 여기서 같은 조건(전역 이름만)으로 크기 4가지 × 상태를 돌려
 * 오류 없이 그려지는지와 크기마다 보이는 글자를 확인한다. 실제 모양은 실기기에서 본다.
 */
import { makeWeekPlanView } from "../plan/testing/plan-fixtures";
import { kstInstant } from "../time/kst-instant";
import { buildTodayTimeline } from "./build-today-timeline";
import "./today-widget";
import type { TodayWidgetProps } from "./today-widget-props";
import { widgetPalette } from "./widget-palette";

const { __state: widgets } = jest.requireMock<{ __state: { layout: unknown } }>(
  "expo-widgets",
);

/** 위젯 확장이 주는 이름 (expo-widgets bundle/ui-globals: @expo/ui swift-ui 부품과 수식어) */
const COMPONENTS = ["Text", "VStack", "HStack", "Spacer", "Image"];
const MODIFIERS = [
  "accessibilityElement",
  "accessibilityHidden",
  "accessibilityLabel",
  "containerBackground",
  "containerRelativeFrame",
  "font",
  "foregroundStyle",
  "frame",
  "lineLimit",
  "monospacedDigit",
  "multilineTextAlignment",
  "padding",
  "renderingMode",
  "resizable",
  "widgetURL",
];

type Element = { type: string; props: Record<string, unknown> };
type Layout = (props: TodayWidgetProps, environment: object) => Element;

function layoutFunction(): Layout {
  const code = widgets.layout;
  if (typeof code !== "string")
    throw new Error("위젯 함수가 글자로 바뀌지 않았다");
  const element = (type: string, props: Record<string, unknown>) => ({
    type,
    props,
  });
  const modifiers = MODIFIERS.map((name) => (...args: unknown[]) => ({
    [name]: args,
  }));
  // 위젯 확장처럼 전역 이름만 준다 (모듈의 import는 보이지 않는다)
  return new Function(
    "_jsx",
    "_jsxs",
    "_Fragment",
    ...COMPONENTS,
    ...MODIFIERS,
    `return (${code});`,
  )(element, element, "Fragment", ...COMPONENTS, ...modifiers) as Layout;
}

/** 그려진 트리에서 보이는 글자 (위에서 아래, 왼쪽에서 오른쪽) */
function texts(node: unknown): string[] {
  if (typeof node === "string" || typeof node === "number")
    return [String(node)];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === "object" && "props" in node) {
    return texts((node as Element).props.children);
  }
  return [];
}

/** 그려진 트리의 그림 이름 (Image의 assetName) */
function images(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(images);
  if (node && typeof node === "object" && "props" in node) {
    const { type, props } = node as Element;
    if (type === "Image") return [String(props.assetName)];
    return images(props.children);
  }
  return [];
}

const TODAY = "2026-11-30";

function propsAt(spec: Parameters<typeof makeWeekPlanView>[2], time = "19:00") {
  const now = kstInstant(TODAY, time);
  const [entry] = buildTodayTimeline({
    now,
    today: TODAY,
    weeks: [makeWeekPlanView(TODAY, TODAY, spec)],
    mealDoneTimes: { lunch: "14:00", dinner: "21:00" },
    palette: widgetPalette,
    link: "jipbap://today",
  });
  return entry.props;
}

function render(props: TodayWidgetProps, widgetFamily: string, dark = false) {
  return layoutFunction()(props, {
    widgetFamily,
    colorScheme: dark ? "dark" : "light",
    widgetRenderingMode: widgetFamily.startsWith("accessory")
      ? "vibrant"
      : "fullColor",
  });
}

function draw(props: TodayWidgetProps, widgetFamily: string, dark = false) {
  return texts(render(props, widgetFamily, dark));
}

describe("위젯 그림 (10.11)", () => {
  const plan = propsAt({
    status: "confirmed",
    days: { 0: { dinner: "eat_out" } },
  });

  it("홈 중간: 날짜·kcal·단백질과 세 끼 (상태 글자 없음)", () => {
    expect(draw(plan, "systemMedium")).toEqual([
      "월 11.30",
      "990",
      "kcal",
      "단백질 103 g",
      "점심",
      "소고기 안심 + 밥",
      "간식",
      "셰이크 2스쿱 + 바나나",
      "저녁",
      "외식",
    ]);
  });

  it("홈 작게: 날짜 + 하루 kcal, 세 끼 세 줄 (단백질·상태·다음 끼니 없음)", () => {
    expect(draw(plan, "systemSmall", true)).toEqual([
      "월 11.30",
      "990 kcal",
      "점심",
      "소고기 안심 + 밥",
      "간식",
      "셰이크 2스쿱 + 바나나",
      "저녁",
      "외식",
    ]);
  });

  it("잠금 직사각형: 점심·간식·저녁 세 줄", () => {
    expect(draw(plan, "accessoryRectangular")).toEqual([
      "점심",
      "소고기 안심 + 밥",
      "간식",
      "셰이크 2스쿱 + 바나나",
      "저녁",
      "외식",
    ]);
  });

  it("잠금 한 줄: 다음 끼니 하나 (그대로)", () => {
    expect(draw(plan, "accessoryInline")).toEqual(["저녁 · 외식"]);
  });

  it("빈 상태(식단 없음)는 4종 모두 오류 없이 그려진다", () => {
    const empty = propsAt(null);
    expect(draw(empty, "systemMedium")).toEqual([
      "오늘 식단이 없습니다",
      "눌러서 식단 짜기",
    ]);
    expect(draw(empty, "systemSmall")).toHaveLength(2);
    expect(draw(empty, "accessoryRectangular")).toHaveLength(2);
    expect(draw(empty, "accessoryInline")).toEqual(["오늘 식단 없음"]);
  });
});

describe("F3-19·F3-17 5번 위젯의 레시피 그림과 남은 끼니 (design-v3 39.5, 38.6)", () => {
  const plan = propsAt({
    status: "confirmed",
    days: {
      0: {
        lunch: {
          name: "두부 김치찌개 + 밥",
          kcal: 700,
          proteinG: 50,
          mainProtein: "tofu",
          twoMeals: true,
          leftover: { role: "first", at: { date: TODAY, slot: "dinner" } },
        },
        snack: {
          name: "셰이크 2스쿱 + 바나나",
          kcal: 340,
          proteinG: 50,
          mainProtein: null,
        },
        dinner: {
          name: "두부 김치찌개 + 밥",
          kcal: 700,
          proteinG: 50,
          mainProtein: "tofu",
          twoMeals: true,
          leftover: { role: "leftover", of: { date: TODAY, slot: "lunch" } },
        },
      },
    },
  });

  it("홈 중간: 메뉴 이름 앞 그림(두부·셰이크), 남은 끼니 칸의 끼니 줄은 저녁 · 남은 끼니", () => {
    const tree = render(plan, "systemMedium");
    expect(images(tree)).toEqual([
      "recipe-tofu",
      "recipe-snack",
      "recipe-tofu",
    ]);
    expect(texts(tree)).toContain("저녁 · 남은 끼니");
    expect(plan.reader.medium).toContain("저녁 남은 끼니 두부 김치찌개 + 밥");
  });

  it("홈 작게·잠금은 그림도 남은 끼니 표시도 없다", () => {
    for (const family of ["systemSmall", "accessoryRectangular"]) {
      const tree = render(plan, family);
      expect(images(tree)).toEqual([]);
      expect(texts(tree)).not.toContain("저녁 · 남은 끼니");
    }
  });

  it("외식 칸은 그림 없이 같은 폭의 빈 자리", () => {
    const out = propsAt({
      status: "confirmed",
      days: { 0: { dinner: "eat_out" } },
    });
    expect(images(render(out, "systemMedium"))).toEqual([]);
    expect(draw(out, "systemMedium")).toContain("외식");
  });
});
