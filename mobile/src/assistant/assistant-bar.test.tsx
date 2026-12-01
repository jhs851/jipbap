import { fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import { AssistantBar } from "./assistant-bar";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  usePathname: () => "/",
}));
const mockAi = { state: "disabled" as string };
jest.mock("../ai/use-ai-state", () => ({
  useAiState: () => mockAi.state,
}));

const touch = (pageX: number, pageY: number) => ({
  nativeEvent: { pageX, pageY },
});

describe("대화 막대: 스크롤 몸짓을 누르기로 보지 않는다", () => {
  it("제자리에서 누르면 (꺼짐이면) 꺼짐 경고창", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await render(<AssistantBar compact={false} />);
    const bar = screen.getByTestId("assistant-bar");

    await fireEvent(bar, "pressIn", touch(100, 600));
    await fireEvent.press(bar, touch(102, 603));

    expect(alert).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it("손가락이 움직였으면(막대에서 시작한 스크롤) 아무 일도 없다", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await render(<AssistantBar compact={false} />);
    const bar = screen.getByTestId("assistant-bar");

    await fireEvent(bar, "pressIn", touch(100, 600));
    await fireEvent.press(bar, touch(100, 300));

    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe("F3-08 막대를 누르면 AI 상태대로 (v2 14.2, design-v3 33.1)", () => {
  const { router } = jest.requireMock<{
    router: { push: jest.Mock };
  }>("expo-router");

  beforeEach(() => router.push.mockClear());

  async function press() {
    await render(<AssistantBar compact={false} />);
    await fireEvent.press(screen.getByTestId("assistant-bar"));
  }

  it("꺼짐: 꺼진 모양(글자 '꺼짐')과 경고창, 시트는 열리지 않는다", async () => {
    mockAi.state = "disabled";
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await press();
    expect(screen.getByText("말로 시키기 · 꺼짐")).toBeOnTheScreen();
    expect(alert.mock.calls[0]?.[0]).toBe("말로 시키기가 꺼져 있습니다");
    expect(router.push).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("동의 전: 보통 모양, 동의 시트", async () => {
    mockAi.state = "required";
    await press();
    expect(screen.queryByText("말로 시키기 · 꺼짐")).toBeNull();
    expect(router.push).toHaveBeenCalledWith("/ai-consent?from=bar");
  });

  it("앱의 동의 문구가 옛것: 업데이트 경고창", async () => {
    mockAi.state = "outdated";
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await press();
    expect(alert.mock.calls[0]?.[0]).toBe("앱을 업데이트해 주세요");
    expect(router.push).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("켜짐: 대화 시트", async () => {
    mockAi.state = "enabled";
    await press();
    expect(router.push).toHaveBeenCalledWith("/talk");
  });
});
