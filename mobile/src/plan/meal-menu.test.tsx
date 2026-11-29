import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { MealMenu } from "./meal-menu";

/**
 * 시스템 메뉴(@expo/ui SwiftUI Menu)로 그릴 때의 "먹은 뒤 평가" 구획 (docs/design-v2.md 12.2).
 * 테스트에서는 네이티브 메뉴가 그려지지 않으므로, 넘긴 구획 제목과 항목의 켜짐 값(Toggle의 isOn)을 본다.
 */
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: true },
}));

type Captured = { type: string; props: Record<string, unknown> };
const mockCaptured: Captured[] = [];

jest.mock("@expo/ui/swift-ui", () => {
  const capture =
    (type: string) =>
    ({ children, ...props }: { children?: ReactNode }) => {
      mockCaptured.push({ type, props });
      return <>{children}</>;
    };
  return {
    Host: capture("Host"),
    Menu: capture("Menu"),
    Section: capture("Section"),
    Button: capture("Button"),
    Toggle: capture("Toggle"),
    Image: capture("Image"),
  };
});

beforeEach(() => {
  mockCaptured.length = 0;
});

it("평가 구획은 제목 '먹은 뒤 평가' 아래 또 먹을래·별로를 켜짐 상태가 있는 항목으로, 지우기는 보통 항목으로 그린다", async () => {
  const onAgain = jest.fn();
  await render(
    <MealMenu
      label="저녁 바꾸기"
      disabled={false}
      sections={[
        {
          items: [
            {
              label: "교체",
              icon: "arrow.triangle.2.circlepath",
              onPress: jest.fn(),
            },
          ],
        },
        {
          title: "먹은 뒤 평가",
          items: [
            {
              label: "또 먹을래",
              icon: "hand.thumbsup",
              checked: true,
              onPress: onAgain,
            },
            {
              label: "별로",
              icon: "hand.thumbsdown",
              checked: false,
              onPress: jest.fn(),
            },
            { label: "평가 지우기", icon: "xmark.circle", onPress: jest.fn() },
          ],
        },
      ]}
    />,
  );

  const sections = mockCaptured.filter((node) => node.type === "Section");
  expect(sections.map((node) => node.props.title)).toEqual([
    undefined,
    "먹은 뒤 평가",
  ]);
  const toggles = mockCaptured.filter((node) => node.type === "Toggle");
  expect(
    toggles.map(({ props }) => [props.label, props.systemImage, props.isOn]),
  ).toEqual([
    ["또 먹을래", "hand.thumbsup", true],
    ["별로", "hand.thumbsdown", false],
  ]);
  const buttons = mockCaptured.filter((node) => node.type === "Button");
  expect(buttons.map(({ props }) => [props.label, props.systemImage])).toEqual([
    ["교체", "arrow.triangle.2.circlepath"],
    ["평가 지우기", "xmark.circle"],
  ]);

  // 시스템 메뉴의 켜짐 항목을 누르면 onPress로 이어진다 (다시 고른 값을 무시하는 판단은 meal-row가 한다)
  const pressAgain = toggles[0]?.props.onIsOnChange as
    | ((isOn: boolean) => void)
    | undefined;
  pressAgain?.(false);
  expect(onAgain).toHaveBeenCalledTimes(1);
});
