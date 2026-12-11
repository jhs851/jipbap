import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { space } from "../theme/tokens";
import { joinDigitHangul, NoticeLine } from "./notice-line";

jest.mock("./native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

// 창 크기. 큰 글자 테스트만 fontScale을 바꾼다
const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));

const LARGE =
  "한 끼 분량보다 많을 수 있음: 1,102 kcal. 여러 인분의 분량이 그대로 들어왔을 수 있습니다. 재료 분량이 1인분인지 확인해 주세요.";

afterEach(() => {
  windowSize.fontScale = 1;
});

describe("58.12 3차 fe 1번: 숫자와 붙은 한글 사이 줄 바꿈 금지", () => {
  it("숫자 바로 뒤 한글 음절 앞에만 U+2060을 넣는다", () => {
    expect(joinDigitHangul("재료 분량이 1인분인지")).toBe(
      "재료 분량이 1\u2060인분인지",
    );
    expect(joinDigitHangul("아래 레시피 3개의 분량을")).toBe(
      "아래 레시피 3\u2060개의 분량을",
    );
    expect(joinDigitHangul("12인분, 2,000자")).toBe(
      "12\u2060인분, 2,000\u2060자",
    );
    // 띄어쓰기 뒤 단위, 숫자 뒤 라틴 글자·기호, 한글 뒤 숫자는 그대로
    expect(joinDigitHangul("1,102 kcal, 15g, 간장2 (3)")).toBe(
      "1,102 kcal, 15g, 간장2 (3)",
    );
  });

  it("보이는 글자에만 넣고 접근성 라벨·VoiceOver 글자는 원래 문자열", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await render(<NoticeLine kind="notice" text={LARGE} />);

    const shown = screen.getByText(LARGE);
    expect(shown.props.children).toBe(joinDigitHangul(LARGE));
    expect(shown.props.children).toContain("1\u2060인분인지");
    expect(screen.getByLabelText(LARGE).props.accessibilityLabel).toBe(LARGE);
    expect(announce).toHaveBeenCalledWith(LARGE);
    announce.mockRestore();
  });
});

describe("58.12 3차 fe 2번: 글자 버튼이 있는 알림 줄은 큰 글자에서 문구 아래", () => {
  const DONE = "재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다.";
  // 줄 = 문구(접근성 묶음)와 버튼을 담은 뷰
  const rowOf = () =>
    StyleSheet.flatten(screen.getByLabelText(DONE).parent?.props.style);
  const line = (actionBelow?: boolean) => (
    <NoticeLine
      kind="done"
      text={DONE}
      action={{ label: "되돌리기", onPress: () => {} }}
      actionBelow={actionBelow}
      announce={false}
    />
  );

  it("배율 1.5 미만은 오른쪽 끝 (가로 줄)", async () => {
    windowSize.fontScale = 1.4;
    await render(line());
    expect(rowOf().flexDirection).toBe("row");
  });

  it("배율 1.5 이상이면 actionBelow 없이도 문구 아래 4, 왼쪽 끝, 누르는 영역 44", async () => {
    windowSize.fontScale = 1.5;
    await render(line());
    const row = rowOf();
    expect(row.flexDirection).toBe("column");
    expect(row.alignItems).toBe("flex-start");
    expect(row.gap).toBe(space.xxs);
    // 보이는 부분(누르는 영역 안 첫 뷰)의 최소 높이
    const face = screen.getByRole("button", { name: "되돌리기" }).children[0];
    expect(
      typeof face === "string" ? null : StyleSheet.flatten(face.props.style),
    ).toMatchObject({ minHeight: 44 });
  });

  it("버튼이 없는 줄은 큰 글자에서도 모양이 그대로", async () => {
    windowSize.fontScale = 3;
    await render(<NoticeLine kind="notice" text={LARGE} announce={false} />);
    expect(
      StyleSheet.flatten(screen.getByLabelText(LARGE).parent?.props.style)
        .flexDirection,
    ).toBe("row");
  });

  it("actionBelow를 주면 배율과 상관없이 아래 (2.9, 45.4 (나))", async () => {
    await render(line(true));
    expect(rowOf().flexDirection).toBe("column");
  });
});
