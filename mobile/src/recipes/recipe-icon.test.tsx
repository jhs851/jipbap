import { render, screen } from "@testing-library/react-native";
import { RecipeIcon } from "./recipe-icon";

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 3 }),
}));

describe("레시피 그림 (design-v3 39장)", () => {
  it("주 단백질마다 세트의 그림, 해산물은 세트의 물고기, 간식(null)은 셰이커", async () => {
    await render(
      <>
        <RecipeIcon protein="beef" size="list" />
        <RecipeIcon protein="seafood" size="meal" />
        <RecipeIcon protein={null} size="inline" />
      </>,
    );
    expect(
      screen.getByTestId("recipe-icon-beef", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId("recipe-icon-seafood", {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId("recipe-icon-snack", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it("값이 없거나 모르는 값이면 같은 폭의 빈 자리", async () => {
    await render(
      <>
        <RecipeIcon protein={undefined} size="meal" />
        <RecipeIcon protein="lamb" size="meal" />
      </>,
    );
    expect(
      screen.getAllByTestId("recipe-icon-none", {
        includeHiddenElements: true,
      }),
    ).toHaveLength(2);
  });

  it("크기는 표의 크기 × min(글자 배율, 1.5): AX5에서 28 → 42", async () => {
    await render(<RecipeIcon protein="pork" size="list" />);
    expect(
      screen.getByTestId("recipe-icon-pork", { includeHiddenElements: true }),
    ).toHaveStyle({
      width: 42,
      height: 42,
    });
  });
});
