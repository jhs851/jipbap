import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { MealRatingMark } from "./meal-rating-mark";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

function layout(x: number, width = 0) {
  return { nativeEvent: { layout: { x, y: 0, width, height: 20 } } };
}

const separatorOpacity = () =>
  StyleSheet.flatten(screen.getByText(" · ").props.style).opacity;

describe("design-v2 12.3 평가 표시가 다음 줄로 내려가면 앞의 가운뎃점을 그리지 않는다", () => {
  it("셋째 줄 글자 뒤에 놓이면(x > 0) 가운뎃점이 보인다", async () => {
    await render(<MealRatingMark rating="again" />);
    await fireEvent(
      screen.getByTestId("meal-rating-mark"),
      "layout",
      layout(180),
    );

    expect(separatorOpacity()).toBeUndefined();
    expect(screen.getByText("또 먹을래")).toBeOnTheScreen();
  });

  it("줄 맨 앞(x 0)에 놓이면 가운뎃점은 자리를 지닌 채 투명하고, 아이콘·글자는 그 폭만큼 왼쪽으로 옮겨 그린다", async () => {
    await render(<MealRatingMark rating="meh" />);
    await fireEvent(screen.getByText(" · "), "layout", layout(0, 10));
    await fireEvent(
      screen.getByTestId("meal-rating-mark"),
      "layout",
      layout(0),
    );

    expect(separatorOpacity()).toBe(0);
    const value = screen.getByTestId("meal-rating-value");
    expect(StyleSheet.flatten(value.props.style).transform).toEqual([
      { translateX: -10 },
    ]);
  });
});
