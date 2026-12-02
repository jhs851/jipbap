import { router } from "expo-router";
import {
  act,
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
import type { RecipeFormToolbar } from "./recipe-form-toolbar";
import { exampleIngredients, exampleRecipes } from "./testing/recipe-fixtures";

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

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

jest.mock("./recipe-form-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    RecipeFormToolbar: ({
      saving,
      disabled,
      onSave,
    }: Parameters<typeof RecipeFormToolbar>[0]) => (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || saving, busy: saving }}
        disabled={disabled || saving}
        onPress={onSave}
      >
        <Text>막대 저장</Text>
      </Pressable>
    ),
  };
});

const APP_DIR = "./src/app";
let server: FakeServer;

function useServer() {
  server = createFakeServer("2026-12-02");
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
}

const form = () => within(screen.getByTestId("recipe-form-screen"));

async function openNewWithLine() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
  await act(async () => router.push("/recipes/new"));
  await screen.findByRole("button", { name: "막대 저장" });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-21 ml 표시와 숟가락 도움 (design-v3 41장)", () => {
  it("1·2번: 새 재료 단위 ml, 빈 칸 → +1큰술 → +1작은술 → +1큰술 = 15 → 20 → 35, 7.5 → +1작은술 = 12.5", async () => {
    useServer();
    await openNewWithLine();
    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    // 단위를 고르기 전에도 단위 안내가 보이고, 숟가락 도움은 없다
    expect(
      form().getByText(
        "액체(간장·식초·기름·물엿)는 ml, 가루·장(설탕·소금·고춧가루·고추장)은 g로 넣어 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().queryByRole("button", { name: "재료 1 1큰술 더하기" }),
    ).toBeNull();
    pickNext("ml");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
    expect(
      form().getByText("1큰술 = 15 ml · 1작은술 = 5 ml"),
    ).toBeOnTheScreen();
    expect(form().getByText("100 ml당")).toBeOnTheScreen();
    const amount = () => form().getByLabelText("재료 1 분량");
    const big = () =>
      form().getByRole("button", { name: "재료 1 1큰술 더하기" });
    const small = () =>
      form().getByRole("button", { name: "재료 1 1작은술 더하기" });
    await fireEvent.press(big());
    expect(amount().props.value).toBe("15");
    await fireEvent.press(small());
    expect(amount().props.value).toBe("20");
    await fireEvent.press(big());
    expect(amount().props.value).toBe("35");
    await fireEvent.changeText(amount(), "7.5");
    await fireEvent.press(small());
    expect(amount().props.value).toBe("12.5");
  });

  it("3번: 상한을 넘기면 값을 바꾸지 않고 문구. 분량을 고치면 문구가 사라진다", async () => {
    useServer();
    await openNewWithLine();
    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    pickNext("ml");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
    const amount = () => form().getByLabelText("재료 1 분량");
    await fireEvent.changeText(amount(), "999990");
    await fireEvent.press(
      form().getByRole("button", { name: "재료 1 1큰술 더하기" }),
    );
    expect(amount().props.value).toBe("999990");
    expect(
      form().getByText("분량은 999,999.99 ml까지 넣을 수 있습니다."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(amount(), "10");
    expect(form().queryByText(/ml까지 넣을 수 있습니다/)).toBeNull();
  });

  it("4번: g 단위 줄과 ml가 아닌 기존 재료 줄에는 숟가락 도움이 없다. 기존 ml 재료 줄에는 있다", async () => {
    useServer();
    server.ingredients = [
      ...server.ingredients,
      {
        id: 50,
        name: "간장",
        category: "veg_seasoning",
        unit: "ml",
        noAmount: false,
        coupangQuery: "간장",
        nutrition: {
          kcal: 57,
          proteinG: 8.8,
          carbG: 6,
          fatG: 0,
          basis: { amount: 100, unit: "ml" },
        },
        nutritionSource: null,
      },
    ];
    await openNewWithLine();
    pickNext("등심");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    expect(form().queryByText("1큰술 = 15 ml · 1작은술 = 5 ml")).toBeNull();
    pickNext("간장");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 등심" }),
    );
    expect(
      form().getByText("1큰술 = 15 ml · 1작은술 = 5 ml"),
    ).toBeOnTheScreen();
    expect(form().getByText("영양 (100 ml당)")).toBeOnTheScreen();
  });
});
