import * as Haptics from "expo-haptics";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { exampleStapleRows } from "./testing/settings-fixtures";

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
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

const APP_DIR = "./src/app";
let server: FakeServer;

function useServer() {
  server = createFakeServer("2026-12-02");
  server.stapleRows = exampleStapleRows();
  installFakeServer(server);
}

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

async function openSettings() {
  await renderRouter(APP_DIR, { initialUrl: "/settings" });
  await screen.findByLabelText("칼로리");
}

/** 다음에 뜨는 경고창에서 이 단추를 누른다 */
function answerAlert(label: string) {
  return jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      queueMicrotask(() =>
        buttons?.find((button) => button.text === label)?.onPress?.(),
      );
    });
}

/** 사용자가 만든 분량 없는 재료 "맛술"(상시 재고)을 더한다 */
function withMatsul() {
  server.stapleRows = [
    ...server.stapleRows,
    { id: 20, name: "맛술", unit: null, isStaple: true, isFixedStaple: false },
  ];
}

async function openNewStaple() {
  await fireEvent.press(screen.getByRole("button", { name: "새 재료 만들기" }));
  return screen.findByLabelText("새 재료 이름");
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-20 설정의 새 재료와 분량 없는 재료 해제 (design-v3 40.1·40.2)", () => {
  it("1번: 새 재료 맛술(채소·양념)을 만들면 상시 재고 목록에 해제 단추와 함께 나온다", async () => {
    useServer();
    await openSettings();
    await openNewStaple();
    expect(
      screen.getByText(
        "분량 없이 상시 재고로 만들어집니다. 장보기에는 '재고 확인'으로 나오고, 레시피에서 고를 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    // 이름·카테고리 전에는 만들기를 누를 수 없다
    expect(screen.getByRole("button", { name: "만들기" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("새 재료 이름"), " 맛술 ");
    pickNext("채소·양념");
    await fireEvent.press(
      screen.getByRole("button", { name: "새 재료 카테고리, 고르기" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "만들기" }));
    expect(
      await screen.findByRole("button", { name: "맛술 상시 재고 해제" }),
    ).toBeOnTheScreen();
    expect(server.createdStapleBodies).toEqual([
      { name: " 맛술 ", category: "veg_seasoning" },
    ]);
    expect(screen.queryByLabelText("새 재료 이름")).toBeNull();
    expect(Haptics.impactAsync).toHaveBeenCalled();
  });

  it("2번: 같은 이름이면 문구가 이름 칸 아래에, 입력이 남는다 (상시 재고 / 추가할 품목을 가른다)", async () => {
    useServer();
    await openSettings();
    await openNewStaple();
    pickNext("채소·양념");
    await fireEvent.press(
      screen.getByRole("button", { name: "새 재료 카테고리, 고르기" }),
    );
    await fireEvent.changeText(screen.getByLabelText("새 재료 이름"), "양파");
    await fireEvent.press(screen.getByRole("button", { name: "만들기" }));
    expect(
      await screen.findByText(
        "이미 있는 재료입니다. 위의 '추가할 품목'에서 골라 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("새 재료 이름").props.value).toBe("양파");
    await fireEvent.changeText(screen.getByLabelText("새 재료 이름"), "김치");
    await fireEvent.press(screen.getByRole("button", { name: "만들기" }));
    expect(
      await screen.findByText("이미 상시 재고에 있습니다."),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("4번: 비행기 모드에서 만들기는 단추 칸 아래 실패 문구, 입력이 남는다. 취소하면 닫힌다", async () => {
    useServer();
    await openSettings();
    await openNewStaple();
    await fireEvent.changeText(screen.getByLabelText("새 재료 이름"), "맛술");
    pickNext("채소·양념");
    await fireEvent.press(
      screen.getByRole("button", { name: "새 재료 카테고리, 고르기" }),
    );
    server.failWrites = true;
    await fireEvent.press(screen.getByRole("button", { name: "만들기" }));
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("새 재료 이름").props.value).toBe("맛술");
    await fireEvent.press(
      screen.getByRole("button", { name: "새 재료 만들기 취소" }),
    );
    expect(screen.queryByLabelText("새 재료 이름")).toBeNull();
    expect(
      screen.getByRole("button", { name: "새 재료 만들기" }),
    ).toBeOnTheScreen();
  });

  it("6번: 맛술에는 해제 단추, 기본 품목 5개에는 없다. 해제 → 확인 창 → 빼기면 목록에서 빠진다", async () => {
    useServer();
    withMatsul();
    const alert = answerAlert("빼기");
    await openSettings();
    for (const name of [
      "김치",
      "다진마늘",
      "고추장",
      "올리브유",
      "소금·후추",
    ]) {
      expect(
        screen.queryByRole("button", { name: `${name} 상시 재고 해제` }),
      ).toBeNull();
    }
    await fireEvent.press(
      await screen.findByRole("button", { name: "맛술 상시 재고 해제" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "맛술 상시 재고 해제" }),
      ).toBeNull(),
    );
    expect(alert).toHaveBeenCalledWith(
      "맛술을 상시 재고에서 뺄까요?",
      "빼면 맛술이 든 레시피가 식단에 있는 주의 장보기에 분량 없이 이름만 나옵니다. 다시 넣으려면 아래 '추가할 품목'에서 고르세요.",
      expect.any(Array),
    );
    expect(server.stapleRows.find((row) => row.id === 20)?.isStaple).toBe(
      false,
    );
  });

  it("7번: 뺀 맛술은 추가할 품목에 부제 분량 없음으로 나오고, 고르고 추가하면 돌아온다", async () => {
    useServer();
    withMatsul();
    server.stapleRows = server.stapleRows.map((row) =>
      row.id === 20 ? { ...row, isStaple: false } : row,
    );
    await openSettings();
    pickNext("맛술 · 분량 없음");
    await fireEvent.press(
      await screen.findByRole("button", { name: /^추가할 품목, / }),
    );
    expect(showOptionsSheetMock.mock.calls[0]?.[0]).toContain(
      "맛술 · 분량 없음",
    );
    await fireEvent.press(screen.getByRole("button", { name: "추가" }));
    expect(
      await screen.findByRole("button", { name: "맛술 상시 재고 해제" }),
    ).toBeOnTheScreen();
  });

  it("8번: 비행기 모드에서 맛술 해제는 실패 문구, 맛술은 목록에 남는다", async () => {
    useServer();
    withMatsul();
    answerAlert("빼기");
    await openSettings();
    server.failWrites = true;
    await fireEvent.press(
      await screen.findByRole("button", { name: "맛술 상시 재고 해제" }),
    );
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "맛술 상시 재고 해제" }),
    ).toBeOnTheScreen();
  });
});
