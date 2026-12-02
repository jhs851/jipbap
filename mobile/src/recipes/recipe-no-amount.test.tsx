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

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-20 3번 레시피 폼 새 재료 줄의 분량 없음 (design-v3 40.3)", () => {
  it("분량 없음을 고르면 분량 칸은 보기 전용, 영양 칸이 없고 안내가 보인다. 저장하면 분량·영양 없이 unit none", async () => {
    useServer();
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });

    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "참깨",
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "5");
    pickNext("분량 없음");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
    expect(screen.queryByLabelText("재료 1 분량")).toBeNull();
    expect(form().getByText("분량 없음 · 상시 재고")).toBeOnTheScreen();
    expect(
      form().getByText(
        "분량 없는 재료는 상시 재고로 만들어집니다. 장보기에는 '재고 확인'으로 나오고, 영양 계산에는 들어가지 않습니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(/당$/)).toBeNull();

    await fireEvent.changeText(form().getByLabelText("이름"), "깨 무침");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "new",
          name: "참깨",
          unit: "none",
          amount: null,
          nutrition: null,
        },
      ],
    });
  });
});

describe("상시 재고에서 뺀 분량 없는 재료 (api-v3 6.4 isStaple)", () => {
  it("기존 재료로 고르면 분량 칸은 분량 없음만, 상시 재고인 김치는 분량 없음 · 상시 재고", async () => {
    useServer();
    server.ingredients = [
      ...exampleIngredients().map((row) =>
        row.noAmount ? { ...row, isStaple: true } : row,
      ),
      {
        id: 90,
        name: "맛술",
        category: "veg_seasoning",
        unit: null,
        noAmount: true,
        isStaple: false,
        coupangQuery: "맛술",
        nutrition: null,
        nutritionSource: null,
      },
    ];
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });

    pickNext("맛술");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    expect(form().getByText("분량 없음")).toBeOnTheScreen();
    expect(form().queryByText("분량 없음 · 상시 재고")).toBeNull();

    pickNext("김치");
    await fireEvent.press(
      screen.getByRole("button", { name: /^재료 1 재료, 맛술/ }),
    );
    expect(form().getByText("분량 없음 · 상시 재고")).toBeOnTheScreen();
  });
});
