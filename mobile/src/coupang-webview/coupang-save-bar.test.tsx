import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { CoupangSaveBar } from "./coupang-save-bar";
import type { SaveBar } from "./coupang-save-model";

const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));
// 화면 틀(SafeAreaProvider) 없이 막대만 그린다 — 안전 영역은 0 (아래 안전 영역 시험만 바꾼다)
const insets = { top: 0, right: 0, bottom: 0, left: 0 };
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => insets,
}));
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));

// 55.4 막대 상태: 여는 중(진행 한 줄) · 이유 문장 · 상품(라벨 + 이름 두 줄) + 단추 · 지우기 실패 + "…"
const BARS: Record<string, SaveBar> = {
  opening: {
    content: { kind: "progress", text: "쿠팡 확인 중…" },
    action: null,
  },
  statement: {
    content: { kind: "statement", text: "상품 화면에서 저장할 수 있습니다." },
    action: null,
  },
  product: {
    content: {
      kind: "product",
      label: "저장한 상품 · 1개 500 g",
      name: "곰곰 국내산 돼지 목살 구이용 500g",
      spoken: "저장한 상품, 1개 500 g, 곰곰 국내산 돼지 목살 구이용 500g",
    },
    action: { kind: "menu", fix: true },
  },
  save: {
    content: {
      kind: "product",
      label: "이 상품 저장",
      name: "곰곰 국내산 돼지 목살 구이용 500g",
      spoken: "이 상품 저장, 곰곰 국내산 돼지 목살 구이용 500g",
    },
    action: { kind: "save" },
  },
  failure: {
    content: { kind: "failure", text: "저장한 상품을 지우지 못했습니다." },
    action: { kind: "menu", fix: false },
  },
};

async function rowMinHeightOf(bar: SaveBar): Promise<unknown> {
  const view = await render(<CoupangSaveBar bar={bar} />);
  const style = StyleSheet.flatten(
    screen.getByTestId("coupang-save-bar-row").props.style,
  );
  await view.unmount();
  return style.minHeight;
}

describe("qa BUG-RA-4 · design-v3 55.3: 배율 1.5 미만에서 막대 높이는 모든 상태에서 같다", () => {
  afterEach(() => {
    windowSize.fontScale = 1;
  });

  it.each([
    [1, 44],
    [1.24, (18 + 20) * 1.24],
    [1.35, (18 + 20) * 1.35],
  ])(
    "배율 %s: 최소 높이 %s (max(44, 라벨 + 이름 줄 높이 × 배율))",
    async (scale, expected) => {
      windowSize.fontScale = scale;
      const heights: unknown[] = [];
      for (const bar of Object.values(BARS)) {
        heights.push(await rowMinHeightOf(bar));
      }
      expect(new Set(heights).size).toBe(1);
      expect(heights[0]).toBeCloseTo(expected);
    },
  );
});

describe("design-v3 55.3: 키보드가 올라와 막대가 그 위에 붙으면 아래 안전 영역을 비우지 않는다", () => {
  beforeEach(() => {
    insets.bottom = 34;
  });
  afterEach(() => {
    insets.bottom = 0;
  });

  async function paddingBottomOf(keyboardShown?: boolean): Promise<unknown> {
    const view = await render(
      <CoupangSaveBar bar={BARS.product} keyboardShown={keyboardShown} />,
    );
    const style = StyleSheet.flatten(
      screen.getByTestId("cart-run-bottom-panel").props.style,
    );
    await view.unmount();
    return style.paddingBottom;
  }

  it("키보드가 내려가 있으면 8 + 아래 안전 영역 (기본값도 같다)", async () => {
    expect(await paddingBottomOf(false)).toBe(8 + 34);
    expect(await paddingBottomOf()).toBe(8 + 34);
  });

  it("키보드가 올라와 있으면 8만", async () => {
    expect(await paddingBottomOf(true)).toBe(8);
  });
});
