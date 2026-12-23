import {
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react-native";
import type { RefObject } from "react";
import { type ScrollViewInstance, StyleSheet } from "react-native";
import { useFlashOnOverflow } from "../ui/use-flash-on-overflow";
import { CoupangSaveAmount } from "./coupang-save-amount";
import type { SaveTarget } from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import type { AmountEntry } from "./use-coupang-save";
import { revealDeltaOf } from "./use-reveal-amount-row";

// BUG-RA-5 (design-v3 55.3 표 입력 판 줄, 55.5 6번, 55.8, 55.11-2): 입력 판 = 스크롤 영역 + 고정 단추 영역
const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

const PORK: SaveTarget = {
  ingredientId: 1,
  name: "목살",
  searchUrl: "https://www.coupang.com/np/search?q=a",
  saved: null,
  amount: { kind: "unit", unit: "g" },
};
const GARLIC: SaveTarget = {
  ...PORK,
  name: "다진마늘",
  amount: { kind: "no_amount" },
};
const ENTRY: AmountEntry = {
  mode: "save",
  page: {
    href: "https://www.coupang.com/vp/products/7001",
    productName: "곰곰 목살 500g",
  },
  openedAt: "https://www.coupang.com/vp/products/7001",
  text: "",
  error: null,
};

async function renderPanel({
  target = PORK,
  /** 키보드가 올라온 판은 null (한도 없음) */
  maxHeight = 333.5 as number | null,
  notice = null as string | null,
} = {}) {
  await render(
    <CoupangSaveAmount
      target={target}
      entry={ENTRY}
      saving={false}
      notice={notice}
      maxHeight={maxHeight ?? undefined}
      onType={() => {}}
      onCancel={() => {}}
      onSave={async () => true}
    />,
  );
  return {
    scroll: within(screen.getByTestId("coupang-save-panel-scroll")),
    buttons: within(screen.getByTestId("coupang-save-panel-buttons")),
    panelStyle: StyleSheet.flatten(
      screen.getByTestId("coupang-save-panel").props.style,
    ),
    buttonsStyle: StyleSheet.flatten(
      screen.getByTestId("coupang-save-panel-buttons").props.style,
    ),
  };
}

const button = (name: string) => ({ name });

describe("BUG-RA-5: 입력 판은 스크롤 영역 + 고정 단추 영역", () => {
  afterEach(() => {
    windowSize.fontScale = 1;
  });

  it.each([1, 1.35])(
    "배율 %s (1.5 미만): 취소 · 저장 둘 다 고정 단추 영역에 나란히, 스크롤 영역 아래 16 (지금 모양 그대로)",
    async (scale) => {
      windowSize.fontScale = scale;
      const { scroll, buttons, buttonsStyle } = await renderPanel();
      expect(
        buttons.getByRole("button", button(COUPANG_SAVE_TEXT.cancel)),
      ).toBeTruthy();
      expect(
        buttons.getByRole("button", button(COUPANG_SAVE_TEXT.save)),
      ).toBeTruthy();
      expect(
        scroll.queryByRole("button", button(COUPANG_SAVE_TEXT.cancel)),
      ).toBeNull();
      expect(buttonsStyle.flexDirection).toBe("row");
      expect(buttonsStyle.marginTop).toBe(16);
    },
  );

  it("저장 실패 알림 줄이 있으면 단추 위 8 (55.5 표)", async () => {
    const { buttonsStyle } = await renderPanel({
      notice: "저장하지 못했습니다.",
    });
    expect(buttonsStyle.marginTop).toBe(8);
  });

  it.each([1.5, 3.571])(
    "배율 %s (1.5 이상): 저장 하나만 고정, 취소는 스크롤 영역 끝, 사이 8",
    async (scale) => {
      windowSize.fontScale = scale;
      const { scroll, buttons, buttonsStyle } = await renderPanel();
      expect(
        buttons.getByRole("button", button(COUPANG_SAVE_TEXT.save)),
      ).toBeTruthy();
      expect(
        buttons.queryByRole("button", button(COUPANG_SAVE_TEXT.cancel)),
      ).toBeNull();
      expect(
        scroll.getByRole("button", button(COUPANG_SAVE_TEXT.cancel)),
      ).toBeTruthy();
      expect(
        scroll.queryByRole("button", button(COUPANG_SAVE_TEXT.save)),
      ).toBeNull();
      expect(buttonsStyle.marginTop).toBe(8);
      expect(buttonsStyle.flexDirection).not.toBe("row");
    },
  );

  it("분량 없는 살 것 판(SE AX5에서 저장이 잘렸던 판)도 저장은 고정 단추 영역", async () => {
    windowSize.fontScale = 3.571;
    const { scroll, buttons } = await renderPanel({ target: GARLIC });
    expect(scroll.getByText(COUPANG_SAVE_TEXT.amountNotUsed)).toBeTruthy();
    expect(
      buttons.getByRole("button", button(COUPANG_SAVE_TEXT.save)),
    ).toBeTruthy();
  });

  it("한도는 판 내용(스크롤 영역 + 사이 + 단추 영역)에 걸고, 줄어드는 것은 스크롤 영역뿐", async () => {
    const { panelStyle } = await renderPanel({ maxHeight: 333.5 });
    expect(panelStyle.maxHeight).toBe(333.5);
    const scrollStyle = StyleSheet.flatten(
      screen.getByTestId("coupang-save-panel-scroll").props.style,
    );
    expect(scrollStyle.flexShrink).toBe(1);
    expect(scrollStyle.flexGrow).toBe(0);
    const buttonsStyle = StyleSheet.flatten(
      screen.getByTestId("coupang-save-panel-buttons").props.style,
    );
    expect(buttonsStyle.flexShrink ?? 0).toBe(0);
  });

  it("키보드가 올라오면 한도 없음 (머리 아래부터 키보드 위까지)", async () => {
    const { panelStyle } = await renderPanel({ maxHeight: null });
    expect(panelStyle.maxHeight).toBeUndefined();
  });
});

describe("BUG-RA-5: 입력 줄 아래 끝 맞추기 (55.8)", () => {
  it("이미 보이면 움직이지 않고, 아래로 넘친 만큼만 내린다", () => {
    expect(revealDeltaOf(400, 500)).toBe(0);
    expect(revealDeltaOf(500, 500)).toBe(0);
    expect(revealDeltaOf(568, 500)).toBe(68);
  });
});

describe("넘칠 때 스크롤 막대를 한 번 비춘다 (55.8 저장 입력 판·54.12 ③ 진행 판)", () => {
  async function setup() {
    const flashScrollIndicators = jest.fn();
    const ref = {
      current: { flashScrollIndicators },
    } as unknown as RefObject<ScrollViewInstance | null>;
    const { result } = await renderHook(() => useFlashOnOverflow(ref));
    const layout = (height: number) =>
      result.current.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 343, height } },
      } as Parameters<typeof result.current.onLayout>[0]);
    return { flashScrollIndicators, result, layout };
  }

  it("내용이 틀보다 크면 틀·내용 높이를 둘 다 안 때 한 번", async () => {
    const { flashScrollIndicators, result, layout } = await setup();
    layout(247);
    expect(flashScrollIndicators).not.toHaveBeenCalled();
    result.current.onContentSizeChange(343, 520);
    expect(flashScrollIndicators).toHaveBeenCalledTimes(1);
    // 그 뒤 키보드·품목이 바뀌어도 다시 비추지 않는다
    layout(196);
    result.current.onContentSizeChange(343, 600);
    expect(flashScrollIndicators).toHaveBeenCalledTimes(1);
  });

  it("다 들어가면 비추지 않는다 (기본 글자 크기)", async () => {
    const { flashScrollIndicators, result, layout } = await setup();
    result.current.onContentSizeChange(343, 213);
    layout(213);
    expect(flashScrollIndicators).not.toHaveBeenCalled();
  });
});

describe("BUG-RA-9: 오류 줄 아이콘은 글의 첫 줄 세로 가운데 (55.5 5번, 54.5와 같음)", () => {
  afterEach(() => {
    windowSize.fontScale = 1;
  });

  async function renderError() {
    await render(
      <CoupangSaveAmount
        target={PORK}
        entry={{
          ...ENTRY,
          text: "0",
          error: "1개에 든 양은 0보다 커야 합니다.",
        }}
        saving={false}
        notice={null}
        maxHeight={333.5}
        onType={() => {}}
        onCancel={() => {}}
        onSave={async () => true}
      />,
    );
    const icon = screen.getByTestId("coupang-save-amount-error-icon");
    return {
      iconStyle: StyleSheet.flatten(icon.props.style),
      rowStyle: StyleSheet.flatten(icon.parent?.props.style),
    };
  }

  it("기본 글자 크기: 아이콘 칸 = footnote 한 줄 높이 18, 그 안 가운데 → 한 줄 오류는 전과 같은 자리", async () => {
    const { iconStyle, rowStyle } = await renderError();
    expect(iconStyle.height).toBe(18);
    expect(iconStyle.justifyContent).toBe("center");
    expect(rowStyle.flexDirection).toBe("row");
    expect(rowStyle.alignItems).toBe("flex-start");
    expect(rowStyle.gap).toBe(4);
    expect(rowStyle.marginTop).toBe(4);
  });

  it.each([
    [1.35, 25],
    [3.571, 65],
  ])(
    "배율 %s: 아이콘 칸 높이는 첫 줄 높이 %s (두 줄이어도 글 위에 붙음)",
    async (scale, height) => {
      windowSize.fontScale = scale;
      const { iconStyle, rowStyle } = await renderError();
      expect(iconStyle.height).toBe(height);
      expect(rowStyle.alignItems).toBe("flex-start");
    },
  );
});
