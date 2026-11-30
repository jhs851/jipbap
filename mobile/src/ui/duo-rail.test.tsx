/**
 * iPhone Duo의 옆 레일 (docs/design-v2.md 1.16): 접은 화면 466 × 678, 편 화면 951 × 669, 안전 영역 위 0 · 오른쪽 84 · 아래 34 · 왼쪽 0.
 * 오른쪽 84는 시스템 막대(레일)가 덮는 자리라, 탭 화면·밀려 들어오는 화면의 내용은 그 안쪽에서 끝나야 한다 (심바 실기기: 레시피 수정 화면이 레일에 가려졌다).
 * 반대로 아래에서 올라오는 시트와 키보드 위 완료 막대는 레일보다 **위에** 그려지므로 레일 여백을 두지 않고 꽉 채운다 (심바 실기기).
 *
 * Jest에는 배치 계산이 없어 위치를 재지 못한다. 그래서 화면마다 가장 바깥 그릇(스크롤·시트 바탕)이 안전 영역 오른쪽만큼
 * 안쪽 여백을 두는지 본다. 그 안의 부품은 좌우 16을 스스로 두므로 이것이 지켜지면 가장 오른쪽 요소가 레일 밖에 온다.
 * 새 화면을 더하면 여기에도 더한다.
 */

import { render } from "@testing-library/react-native";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { StyleSheet } from "react-native";
import {
  openSheet,
  openUnlockedApp,
} from "../assistant/testing/open-assistant";
import { exampleRecipes } from "../recipes/testing/recipe-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { KeyboardDoneAccessory } from "./keyboard-done-accessory";
import { showOptionsSheet } from "./show-options-sheet";

const RAIL = 84;

// 창 크기: 테스트마다 접은 화면 / 편 화면으로 바꾼다
const windowSize = { width: 466, height: 678, scale: 3, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));
// 실측 안전 영역 (1.16 표)
jest.mock("react-native-safe-area-context", () => {
  const actual = jest.requireActual<
    typeof import("react-native-safe-area-context")
  >("react-native-safe-area-context");
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 84, bottom: 34, left: 0 }),
  };
});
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
jest.mock("./native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: false,
    widgets: false,
    secureStore: true,
  },
}));
jest.mock("../navigation/app-tabs", () =>
  jest.requireActual("../assistant/testing/app-tabs-with-bar"),
);
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);
jest.mock("./show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

const FOLDED = { width: 466, height: 678 };
const UNFOLDED = { width: 951, height: 669 };

let server: FakeServer;

function useServer() {
  server = createFakeServer("2026-12-02");
  server.weeks["2026-11-30"] = {
    status: "draft",
    days: {
      2: {
        candidates: {
          lunch: [{ name: "연어 구이 + 밥", kcal: 700, proteinG: 50 }],
        },
      },
    },
  };
  server.recipes = exampleRecipes();
  installFakeServer(server);
}

/** 그 그릇이 오른쪽에 두는 안쪽 여백 (바깥 style과 스크롤 내용 style 둘 다) */
function rightPaddingOf(testID: string): number {
  const element = screen.getByTestId(testID);
  return [element.props.style, element.props.contentContainerStyle]
    .map((style) => StyleSheet.flatten(style) ?? {})
    .reduce(
      (sum, style) =>
        sum +
        Number(
          style.paddingRight ?? style.paddingHorizontal ?? style.padding ?? 0,
        ),
      0,
    );
}

function expectClearOfRail(testID: string) {
  expect(rightPaddingOf(testID)).toBeGreaterThanOrEqual(RAIL);
}

/** 시트: 레일보다 위에 그려지므로 레일 여백이 없다 (시트 자체 여백은 안쪽 부품이 둔다) */
function expectNoRailPadding(testID: string) {
  expect(rightPaddingOf(testID)).toBeLessThan(RAIL);
}

describe.each([
  ["접은 화면 (466 × 678, 좁은 배치)", FOLDED],
  ["편 화면 (951 × 669, 넓은 배치)", UNFOLDED],
])("Duo %s: 내용이 오른쪽 레일 84 안쪽에서 끝난다", (_name, size) => {
  beforeEach(() => {
    windowSize.width = size.width;
    windowSize.height = size.height;
    useServer();
  });

  it("식단 탭", async () => {
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 초안");
    expectClearOfRail("plan-screen");
  });

  it("식단 탭: 오류 화면", async () => {
    server.failWeekToShow = true;
    await renderRouter("./src/app");
    await screen.findAllByText("다시 시도");
    expectClearOfRail("plan-screen");
  });

  it("장보기 탭", async () => {
    await renderRouter("./src/app", { initialUrl: "/shopping" });
    await screen.findByTestId("shopping-screen");
    expectClearOfRail("shopping-screen");
  });

  it("레시피 탭과 추가·수정 폼", async () => {
    await renderRouter("./src/app", { initialUrl: "/recipes" });
    await screen.findByTestId(`recipe-${server.recipes[0].id}`);
    expectClearOfRail("recipes-screen");

    await act(async () => router.push("/recipes/new"));
    await screen.findByTestId("recipe-form-screen");
    expectClearOfRail("recipe-form-screen");

    await act(async () => router.back());
    await act(async () => router.push(`/recipes/${server.recipes[0].id}`));
    await screen.findByDisplayValue(server.recipes[0].name);
    expectClearOfRail("recipe-form-screen");
  });

  it("레시피 수정 폼: 불러오기 오류 화면", async () => {
    server.failRecipes = true;
    await renderRouter("./src/app", { initialUrl: "/recipes/999" });
    await screen.findByTestId("recipe-form-screen");
    expectClearOfRail("recipe-form-screen");
  });

  it("설정 탭", async () => {
    await renderRouter("./src/app", { initialUrl: "/settings" });
    await screen.findByText("하루 영양 기준");
    expectClearOfRail("settings-screen");
  });

  it("교체 시트: 레일 위에 그려지므로 레일 여백 없이 꽉 찬다", async () => {
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 초안");
    showOptionsSheetMock.mockImplementationOnce((_labels, onPick) => onPick(0));
    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));
    await screen.findByTestId("swap-sheet");
    expectNoRailPadding("swap-sheet");
  });

  it("말로 시키기 시트: 레일 위에 그려지므로 레일 여백 없이 꽉 찬다", async () => {
    await openUnlockedApp("2026-11-30", "2026-12-02");
    await openSheet();
    expectNoRailPadding("assistant-sheet");
  });
});

describe("키보드 위 완료 막대 (레일보다 위에 그려진다)", () => {
  it("막대 바탕을 InputAccessoryView 자체 색으로 칠해 레일 폭만큼 비어 보이지 않는다", async () => {
    await render(<KeyboardDoneAccessory nativeID="duo-test" />);
    // 그려진 트리에서 InputAccessoryView의 네이티브 그릇을 찾는다
    type Node = {
      type: string;
      props: Record<string, unknown>;
      children?: unknown[] | null;
    };
    const find = (node: unknown): Node | null => {
      if (typeof node !== "object" || node === null) return null;
      const current = node as Node;
      if (current.type.includes("InputAccessory")) return current;
      for (const child of current.children ?? []) {
        const found = find(child);
        if (found !== null) return found;
      }
      return null;
    };
    const accessory = find(screen.toJSON());
    expect(accessory?.props.backgroundColor).toBeDefined();
    expect(screen.getByRole("button", { name: "완료" })).toBeOnTheScreen();
  });
});
