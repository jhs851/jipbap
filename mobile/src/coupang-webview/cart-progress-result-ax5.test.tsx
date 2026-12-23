import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { CartProgressPanel } from "./cart-progress-panel";
import { resultMarkWidthOf } from "./cart-result-mark-width";
import { CartResultRow } from "./cart-result-row";
import type { CartRunItem } from "./cart-run-model";

// BUG-RA-6 (③ 진행 판, design-v3 54.12) · BUG-RA-7 (④ 상태 글자 칸, 54.8·54.12·54.13): 배율 1.5 이상에서만 모양이 바뀐다
const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

const PORK: CartRunItem = {
  ingredientId: 1,
  name: "목살",
  count: 2,
  original: 2,
  stockCheck: false,
  cartUnit: "개",
  itemUnit: "g",
  unitAmount: 500,
  productUrl: "https://www.coupang.com/vp/products/7001",
  productId: "7001",
  savedName: "목살 시험 상품",
};

afterEach(() => {
  windowSize.fontScale = 1;
});

async function renderProgress() {
  await render(
    <CartProgressPanel
      ordinal={1}
      total={3}
      item={PORK}
      stopping={false}
      onStop={() => {}}
    />,
  );
}

describe("BUG-RA-6: ③ 진행 판", () => {
  it.each([1, 1.35])(
    "배율 %s (1.5 미만): 한 줄 `담는 중 1 / 3 · 목살 · 2개` 그대로",
    async (scale) => {
      windowSize.fontScale = scale;
      await renderProgress();
      expect(screen.getByText("담는 중 1 / 3")).toBeTruthy();
      expect(screen.getByText(/ · 목살 · 2개$/)).toBeTruthy();
      expect(screen.queryByText("목살 · 2개")).toBeNull();
    },
  );

  it.each([1.5, 3.571])(
    "배율 %s: `담는 중 1 / 3` 한 줄 → 4 → `목살 · 2개`(앞의 ` · ` 없음, 1줄 끝 줄임) → 멈추기",
    async (scale) => {
      windowSize.fontScale = scale;
      await renderProgress();
      const count = screen.getByText("담는 중 1 / 3");
      const item = screen.getByText("목살 · 2개");
      expect(count.props.numberOfLines).toBe(1);
      expect(item.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(item.props.style).marginTop).toBe(4);
      // VoiceOver는 지금처럼 한 번에 읽는다 (54.11)
      expect(screen.getByLabelText("담는 중 1 / 3 · 목살 · 2개")).toBeTruthy();
      expect(screen.getByRole("button", { name: "멈추기" })).toBeTruthy();
    },
  );

  it("판 안 스크롤 한도는 창 높이 × 0.5 (SE 667 → 333.5)", async () => {
    windowSize.fontScale = 3.571;
    await renderProgress();
    const scroll = screen.getByTestId("cart-progress-scroll");
    expect(StyleSheet.flatten(scroll.props.style).maxHeight).toBe(333.5);
    // 알림 줄은 스크롤 안에 있어 끝까지 내리면 보인다
    expect(
      within(scroll).getByText(/담는 동안 집밥 앱을 켜 두세요/),
    ).toBeTruthy();
  });
});

describe("BUG-RA-7: ④ 상태 글자 칸 폭 = max(20, ⌈15 × 배율⌉ + 4)", () => {
  it.each([
    [1, 20],
    [1.35, 25],
    [1.5, 27],
    [3.571, 58],
  ])("배율 %s → %s", (scale, width) => {
    expect(resultMarkWidthOf(scale)).toBe(width);
  });

  it.each([
    [1, 20],
    [3.571, 58],
  ])(
    "결과 줄: 배율 %s에서 칸 최소 폭 %s, 고정 폭·자르기 없음",
    async (scale, width) => {
      windowSize.fontScale = scale;
      await render(
        <CartResultRow
          item={PORK}
          row={{ mark: "added", line: "목살 · 2개", extras: [] }}
        />,
      );
      const style = StyleSheet.flatten(
        screen.getByTestId("cart-result-mark").props.style,
      );
      expect(style.minWidth).toBe(width);
      expect(style.width).toBeUndefined();
      expect(style.overflow).toBeUndefined();
    },
  );
});
