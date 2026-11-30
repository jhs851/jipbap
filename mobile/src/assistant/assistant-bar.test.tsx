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
jest.mock("../ai-lock/ai-lock-context", () => ({
  useAiLock: () => ({
    unlockKey: null,
    relocked: false,
    requestCodeFocus: jest.fn(),
  }),
}));

const touch = (pageX: number, pageY: number) => ({
  nativeEvent: { pageX, pageY },
});

describe("대화 막대: 스크롤 몸짓을 누르기로 보지 않는다", () => {
  it("제자리에서 누르면 잠금 경고창", async () => {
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
