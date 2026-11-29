import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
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
function pickFromActionSheet(index: number) {
  showOptionsSheetMock.mockImplementationOnce((_labels, onPick) =>
    onPick(index),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

/** 끼니 칸의 … 메뉴를 열고 index번 항목을 고른다 */
async function openMenuAndPick(slotLabel: string, index: number) {
  pickFromActionSheet(index);
  await fireEvent.press(
    screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
  );
}

describe("F2-06 3번 (구현 뒤 추가된 조건) 외식 칸과 장보기 반영", () => {
  it("스킵 칸의 … 메뉴에는 스킵 해제만 있다. 해제 뒤 레시피 칸이 되면 외식·스킵 표시가 다시 생긴다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 2: { dinner: "skip" } },
    };
    server.releaseWith = { name: "대구 구이 + 밥", kcal: 625, proteinG: 58 };
    await openApp();

    await openMenuAndPick("저녁", 0);
    expect(showOptionsSheetMock).toHaveBeenLastCalledWith(
      ["스킵 해제"],
      expect.any(Function),
    );
    await screen.findByText("메뉴를 다시 넣었습니다: 대구 구이 + 밥");

    // 해제한 칸은 레시피 칸이라 이제 외식으로 표시할 수 있다 (스킵 → 외식으로 바꾸는 길)
    pickFromActionSheet(-1);
    await fireEvent.press(screen.getByRole("button", { name: "저녁 바꾸기" }));
    expect(showOptionsSheetMock.mock.lastCall?.[0]).toEqual(
      expect.arrayContaining(["외식으로 표시", "스킵으로 표시"]),
    );
  });

  it("확정된 주에서 외식을 표시하면 장보기를 다시 읽는다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    const shoppingReads = () =>
      server.calls.filter((call) => call.includes("/shopping-list")).length;
    const before = shoppingReads();

    await openMenuAndPick("저녁", 1);
    await within(screen.getByTestId("meal-dinner")).findByText("외식");

    await waitFor(() => expect(shoppingReads()).toBeGreaterThan(before));
  });
});
