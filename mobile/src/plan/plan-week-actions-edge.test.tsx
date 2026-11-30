import * as Haptics from "expo-haptics";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import type { PlanHeaderToolbar } from "./plan-header-toolbar";

// 기기에 기억하는 파일 (expo-file-system). 이 테스트는 기억을 보지 않으므로 비어 있게 둔다.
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

// "…" 메뉴의 대신 그리기(동작 시트). 테스트가 고를 항목을 정한다.
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

// 진동 (expo-haptics). 어느 진동을 냈는지 본다 (design-v2 1.10).
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

// 네이티브 부품(SF Symbols, @expo/ui 메뉴)이 없는 빌드처럼 그린다. "…" 메뉴는 동작 시트로 보인다.
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

// 내비게이션 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다.
// 같은 조건과 같은 동작을 보통 버튼으로 그려 화면 쪽 동작을 확인한다. 막대 단추 자체는 Maestro로 본다.
jest.mock("./plan-header-toolbar", () => {
  const { Pressable: Button, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const actualRouter =
    jest.requireActual<typeof import("expo-router")>("expo-router").router;
  return {
    PlanHeaderToolbar: ({
      view,
      busy,
      confirming,
      onRegenerate,
      onConfirm,
    }: Parameters<typeof PlanHeaderToolbar>[0]) => {
      if (view === undefined || view.plan === null || view.period === "past") {
        return null;
      }
      const draft = view.plan.status === "draft";
      return (
        <>
          <Button
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !draft }}
            disabled={busy || !draft}
            onPress={onRegenerate}
          >
            <Text>막대 새로 짜기</Text>
          </Button>
          {draft ? (
            <Button
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy: confirming }}
              disabled={busy}
              onPress={onConfirm}
            >
              <Text>막대 확정</Text>
            </Button>
          ) : (
            <Button
              accessibilityRole="button"
              onPress={() => actualRouter.navigate("/shopping")}
            >
              <Text>막대 장보기</Text>
            </Button>
          )}
        </>
      );
    },
  };
});

const APP_DIR = "./src/app";
let server: FakeServer;

function useServer(today: string) {
  server = createFakeServer(today);
  installFakeServer(server);
}

async function openApp() {
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

/** 동작 시트에서 index번 항목을 고른다 */
function _pickFromActionSheet(index: number) {
  showOptionsSheetMock.mockImplementationOnce((_labels, onPick) =>
    onPick(index),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-04 4번 (구현 뒤 추가된 조건) 레시피 부족으로 거절", () => {
  it.each([
    [
      "lunch_recipes_too_few",
      "점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
    ],
    [
      "dinner_recipes_too_few",
      "저녁 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
    ],
    [
      "not_enough_recipes",
      "레시피가 모자라 식단을 짤 수 없습니다. 레시피 화면에서 활성 레시피를 확인해 주세요.",
    ],
  ])(
    "%s: 2.9 문구가 알림 줄 자리에 보이고 식단은 그대로, 진동 error",
    async (reason, message) => {
      useServer("2026-12-02");
      await openApp();
      server.refuseWith = reason;

      await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

      await screen.findByText(message);
      expect(screen.getByText("이번 주 · 식단 없음")).toBeOnTheScreen();
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Error,
      );
    },
  );

  it("2.9: 알림 줄의 문구 아래 레시피 화면으로 가기, 누르면 레시피 탭", async () => {
    useServer("2026-12-02");
    await openApp();
    server.refuseWith = "lunch_recipes_too_few";

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));
    const link = await screen.findByRole("button", {
      name: "레시피 화면으로 가기",
    });
    await fireEvent.press(link);

    expect(screen).toHavePathname("/recipes");
  });

  it("레시피 부족이 아닌 거절에는 레시피 화면으로 가기가 없다", async () => {
    useServer("2026-12-02");
    await openApp();
    server.refuseWith = "confirmed_week";

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText("확정한 주는 새로 짤 수 없습니다.");
    expect(
      screen.queryByRole("button", { name: "레시피 화면으로 가기" }),
    ).toBeNull();
  });

  it("초안이 있던 주는 그 초안이 그대로다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) =>
        buttons?.find((button) => button.text === "새로 짜기")?.onPress?.(),
      );
    await openApp();
    server.refuseWith = "lunch_recipes_too_few";

    await fireEvent.press(
      screen.getByRole("button", { name: "막대 새로 짜기" }),
    );

    await screen.findByText(
      "점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
    );
    expect(screen.getByText("이번 주 · 초안")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("meal-lunch")).getByText("소고기 안심 + 밥"),
    ).toBeOnTheScreen();
  });
});

describe("F2-04 5번 (구현 뒤 추가된 조건) 빠르게 두 번 누름", () => {
  it("확정을 빠르게 두 번 누르면 한 번만 확정되고 오류 문구가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();
    const confirm = screen.getByRole("button", { name: "막대 확정" });

    await fireEvent.press(confirm);
    await fireEvent.press(confirm);

    await screen.findByText("이번 주 · 확정됨");
    expect(
      server.calls.filter((call) => call.endsWith("/plan/confirm")),
    ).toHaveLength(1);
    expect(
      screen.queryByText(/할 수 없는 동작|저장하지 못했습니다/),
    ).toBeNull();
  });

  it("식단 없는 주의 새로 짜기를 빠르게 두 번 누르면 한 번만 짠다", async () => {
    useServer("2026-12-02");
    await openApp();
    const regenerate = screen.getByRole("button", { name: "새로 짜기" });

    await fireEvent.press(regenerate);
    await fireEvent.press(regenerate);

    await screen.findByText("이번 주 · 초안");
    expect(
      server.calls.filter((call) => call.endsWith("/plan/regenerate")),
    ).toHaveLength(1);
  });

  it("초안의 새로 짜기 경고창에서 새로 짜기를 두 번 골라도 한 번만 짠다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    // 경고창의 새로 짜기 단추가 두 번 눌린 경우 (시스템 경고창은 한 번 누르면 닫히지만 겹침에 대비)
    jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        const regenerate = buttons?.find(
          (button) => button.text === "새로 짜기",
        );
        regenerate?.onPress?.();
        regenerate?.onPress?.();
      });
    await openApp();

    await fireEvent.press(
      screen.getByRole("button", { name: "막대 새로 짜기" }),
    );

    await waitFor(() =>
      expect(
        server.calls.filter((call) => call.endsWith("/plan/regenerate")),
      ).toHaveLength(1),
    );
  });
});

describe("design-v2 1.17 쓰기가 예상 못 한 오류(시간 초과 등)로 끝나면 조용히 다시 읽는다", () => {
  it("확정이 실패하면 저장 실패 문구가 남고, 그 주 식단을 다시 읽는다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();
    const reads = () =>
      server.calls.filter((call) => call === "GET /api/weeks/2026-11-30/plan")
        .length;
    const before = reads();
    server.failWrites = true;

    await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    expect(
      screen.getByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요."),
    ).toBeOnTheScreen();
  });
});
