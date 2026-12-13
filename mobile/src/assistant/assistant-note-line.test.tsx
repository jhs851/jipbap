import { render, screen } from "@testing-library/react-native";
import { AssistantNoteLine } from "./assistant-note-line";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

// design-v3 57.8 fe 1번: 할 수 없는 것 사유 칸도 붙은 한글이 앞 숫자·라틴 글자와 갈리지 않는다 (F3-31 already-set)
describe("할 수 없는 것 한 칸: 붙은 한글 줄 바꿈 금지", () => {
  const TEXT = "하루 단백질 기준은 이미 150 g입니다.";

  it("보이는 글자에만 U+2060을 넣고 읽히는 글자는 원래 문자열", async () => {
    await render(<AssistantNoteLine text={TEXT} action={null} />);
    const shown = screen.getByText(TEXT);
    expect(shown.props.children).toBe("하루 단백질 기준은 이미 150 g⁠입니다.");
    expect(shown.props.accessibilityLabel).toBe(TEXT);
  });

  it("숫자 바로 뒤 한글도 같다 (58.12 3차 규칙을 이 칸에도)", async () => {
    await render(
      <AssistantNoteLine text="레시피 3개를 찾았습니다." action={null} />,
    );
    expect(screen.getByText("레시피 3개를 찾았습니다.").props.children).toBe(
      "레시피 3⁠개를 찾았습니다.",
    );
  });
});
