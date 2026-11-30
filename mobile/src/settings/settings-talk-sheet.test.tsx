/**
 * 설정 탭 위에 말로 시키기 시트가 뜨면 설정의 입력을 버리지 않는다 (docs/design-v2.md 5.3: 버리는 것은 다른 탭으로 떠날 때).
 * 버리면 시트 뒤에서 안쪽을 새로 그리며 숫자 칸이 빈 회색으로 보였다 (F2-35 fe 발견).
 */
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { createFakeServer, installFakeServer } from "../testing/fake-server";

jest.mock("expo-file-system", () => ({
  File: class {
    get exists() {
      return false;
    }
    create() {}
    textSync() {
      return "";
    }
    writeSync() {}
  },
  Paths: { document: "doc" },
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false, secureStore: true },
}));
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);

const kcal = () => screen.getByLabelText("칼로리");

beforeEach(() => {
  installFakeServer(createFakeServer("2026-12-02"));
});

describe("설정 위에 말로 시키기 시트", () => {
  it("시트를 열었다 닫아도 저장하지 않은 입력이 그대로다", async () => {
    await renderRouter("./src/app", { initialUrl: "/settings" });
    await screen.findByLabelText("칼로리");
    await fireEvent.changeText(kcal(), "2000");

    await act(async () => router.push("/settings/talk"));
    await screen.findByTestId("assistant-sheet");
    await act(async () => router.back());

    expect(kcal().props.value).toBe("2000");
  });

  it("다른 탭으로 떠났다 오면 입력을 버린다 (5.3 그대로)", async () => {
    await renderRouter("./src/app", { initialUrl: "/settings" });
    await screen.findByLabelText("칼로리");
    await fireEvent.changeText(kcal(), "2000");

    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));

    expect((await screen.findByLabelText("칼로리")).props.value).toBe("1800");
  });
});
