import {
  fireEvent,
  renderRouter,
  screen,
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

describe("F2-05 3번 (구현 뒤 추가된 조건) 후보가 많을 때와 저장 실패", () => {
  it("후보 8개면 시트에 8개가 모두 있고, 고른 뒤 저장이 실패하면 칸은 원래 메뉴", async () => {
    useServer("2026-12-02");
    const candidates = Array.from({ length: 8 }, (_, index) => ({
      name: `후보 메뉴 ${index + 1} + 밥`,
      kcal: 600 + index * 10,
      proteinG: 45,
    }));
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: {
          lunch: { name: "오징어볶음 + 밥", kcal: 600, proteinG: 45 },
          candidates: { lunch: candidates },
        },
      },
    };
    await openApp();

    await openMenuAndPick("점심", 0);
    const sheet = await screen.findByTestId("swap-sheet");
    for (const candidate of candidates) {
      expect(within(sheet).getByText(candidate.name)).toBeOnTheScreen();
    }

    server.failWrites = true;
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^후보 메뉴 8 \+ 밥/ }),
    );

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    server.failWrites = false;
  });
});

describe("F2-05 4번 (구현 뒤 추가된 조건) 교체가 없는 칸", () => {
  it("과거 주의 칸에는 … 메뉴가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-23"] = { status: "confirmed" };
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 확정됨 · 보기 전용");

    expect(screen.queryByRole("button", { name: /바꾸기$/ })).toBeNull();
  });

  it("외식 칸의 … 메뉴에는 교체가 없고 외식 해제만 있다 (2.6 표)", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 2: { dinner: "eat_out" } },
    };
    await openApp();

    pickFromActionSheet(-1);
    await fireEvent.press(screen.getByRole("button", { name: "저녁 바꾸기" }));

    expect(showOptionsSheetMock).toHaveBeenLastCalledWith(
      ["외식 해제"],
      expect.any(Function),
    );
  });
});
