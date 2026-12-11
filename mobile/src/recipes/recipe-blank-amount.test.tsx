import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Keyboard } from "react-native";
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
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
const SOY_ID = 7;

/** 간장(ml): 영양 값을 주면 1 ml당 값 */
function soy(
  nutrition: RecipeFormIngredient["nutrition"] = null,
): RecipeFormIngredient {
  return {
    id: SOY_ID,
    name: "간장",
    category: "veg_seasoning",
    unit: "ml",
    noAmount: false,
    coupangQuery: "간장",
    nutrition,
    nutritionSource: null,
  };
}

/** 레시피 A(제육볶음 + 밥, id 12): 간장을 g에서 ml로 바꿔 간장 줄이 분량 빔 (바꾸기 전 15 g) */
function blankRecipes(): RecipeDetail[] {
  return exampleRecipes().map((recipe) =>
    recipe.id === 12
      ? {
          ...recipe,
          isActive: true,
          hasBlankAmount: true,
          kcal: 711,
          lines: [
            ...recipe.lines,
            {
              ingredientId: SOY_ID,
              amount: null,
              amountBlank: true,
              previousAmount: { amount: 15, unit: "g" },
            },
          ],
        }
      : recipe,
  );
}

function useServer(soyIngredient = soy()) {
  server = createFakeServer("2026-12-02");
  server.recipes = blankRecipes();
  server.ingredients = [...exampleIngredients(), soyIngredient];
  installFakeServer(server);
}

async function openList() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
}

async function openEdit(id: number) {
  await openList();
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

const soyAmount = () => screen.getByLabelText("재료 3 분량");
const kcalField = () =>
  within(screen.getByTestId("recipe-form-screen")).getByLabelText("칼로리");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-69 분량 빈 줄 채우기 (design-v3 58.7)", () => {
  it("1번: 레시피 목록에 분량 빔 알약과 맨 위 알림 줄", async () => {
    useServer();
    await openList();
    expect(
      within(screen.getByTestId("recipes-blank-notice")).getByText(
        "분량이 빈 레시피가 1개 있습니다. 채우기 전까지 영양 값이 낮을 수 있습니다. 분량 빔 표시가 있는 레시피를 눌러 채워 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: /^제육볶음 \+ 밥, .*분량 빔/ }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: /^돼지 목살 구이 \+ 밥, / }),
    ).not.toHaveAccessibleName(/분량 빔/);
  });

  it("1번: 레시피 보기에 분량 빔 알약과 비어 있는 재료 알림 줄", async () => {
    useServer();
    await renderRouter(APP_DIR, { initialUrl: "/recipe/12" });
    const notice = await screen.findByTestId("recipe-view-blank-notice");
    expect(
      within(notice).getByText(
        "간장의 분량이 비어 있습니다. 채우기 전까지 영양 값이 그만큼 낮을 수 있습니다. 오른쪽 위 '수정'에서 채워 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("recipe-view-screen")).getAllByText("분량 빔")
        .length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("1번: 수정 폼에서 간장 분량 칸이 비어 '채워 주세요', 바꾸기 전 분량과 폼 맨 위 알림 줄", async () => {
    useServer();
    await openEdit(12);
    expect(soyAmount()).toHaveDisplayValue("");
    expect(soyAmount().props.placeholder).toBe("채워 주세요");
    expect(screen.getByText("단위를 바꾸기 전 분량: 15 g")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("recipe-form-blank-notice")).getByText(
        "분량이 빈 재료가 있습니다: 간장. 채워야 저장할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("1-1번: 분량을 넣고 칸을 나오면 영양 칸을 다시 계산하고, 그 자리에 칼로리 전 → 후와 영양 값 없음 안내", async () => {
    useServer();
    await openEdit(12);
    await fireEvent.changeText(soyAmount(), "20");
    // 다시 계산은 입력이 끝났을 때만
    expect(server.estimateBodies).toHaveLength(0);
    await fireEvent(soyAmount(), "blur");

    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(server.estimateBodies[0]).toContainEqual(
      expect.objectContaining({
        ingredientId: String(SOY_ID),
        amount: "20",
        amountBlank: true,
      }),
    );
    const notice = within(await screen.findByTestId("refill-notice"));
    // 목살은 영양 값이 없고 간장도 없어 계산할 재료가 없다
    expect(
      notice.getByText("계산할 수 있는 재료가 없어 영양 칸은 그대로입니다."),
    ).toBeOnTheScreen();
    expect(
      notice.getByText("간장은 영양 값이 없어 계산에 들어가지 않았습니다."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("recipe-form-blank-notice")).toBeNull();

    // 같은 값으로 다시 나오면 다시 돌지 않는다
    await fireEvent(soyAmount(), "blur");
    expect(server.estimateBodies).toHaveLength(1);
  });

  it("1-1번: 영양 값이 있으면 칸이 바뀌고 '분량을 채워 영양 칸을 다시 계산했습니다', 되돌리기로 돌아간다", async () => {
    useServer(
      soy({
        kcal: 0.6,
        proteinG: 0.08,
        carbG: 0.05,
        fatG: 0,
        basis: { amount: 1, unit: "ml" },
      }),
    );
    await openEdit(12);
    await fireEvent.changeText(soyAmount(), "20");
    await fireEvent(soyAmount(), "blur");

    const notice = within(await screen.findByTestId("refill-notice"));
    expect(
      notice.getByText("영양 칸을 다시 계산했습니다: 칼로리 711 → 12 kcal"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "분량을 채워 영양 칸을 다시 계산했습니다. 저장해야 반영됩니다.",
      ),
    ).toBeOnTheScreen();
    expect(kcalField()).toHaveDisplayValue("12");
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: /^되돌리기/ }));
    expect(kcalField()).toHaveDisplayValue("711");
    expect(screen.queryByTestId("refill-notice")).toBeNull();
  });

  it("다시 계산 실패: 그 자리에 실패 줄, 진동 error", async () => {
    useServer();
    server.failEstimate = true;
    await openEdit(12);
    await fireEvent.changeText(soyAmount(), "20");
    await fireEvent(soyAmount(), "blur");
    expect(
      await screen.findByText(
        "영양 칸을 다시 계산하지 못했습니다. 위 영양 묶음의 '재료로 계산'을 눌러 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("5번: 비운 채 재료로 계산을 누르면 간장은 빠진 재료로 나온다 (amountBlank로 보냄)", async () => {
    useServer();
    await openEdit(12);
    await fireEvent.press(screen.getByRole("button", { name: "재료로 계산" }));
    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(server.estimateBodies[0]).toContainEqual(
      expect.objectContaining({
        ingredientId: String(SOY_ID),
        amountBlank: true,
      }),
    );
    // 7-5 (58.7-5 6번): 분량 빔 간장은 2'번 줄, 분량 없는 김치만 2번 줄
    expect(
      await screen.findByText(
        "분량이 빈 재료 빠짐: 간장. 분량을 채우기 전까지 이 재료는 계산에 들어가지 않습니다. 채우면 영양 칸을 다시 계산합니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "양념·기름 빠짐: 김치. 분량이 없는 재료는 계산에 넣지 않았습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/양념·기름 빠짐: .*간장/)).toBeNull();
    expect(screen.queryByTestId("refill-notice")).toBeNull();
  });

  it("7-6 (58.7-7 9번): 재료로 계산 응답에 blankAmountIngredients가 없으면(B3-73 전 서버) 지금처럼 모두 양념·기름 줄", async () => {
    useServer();
    server.estimateWithoutBlank = true;
    await openEdit(12);
    await fireEvent.press(screen.getByRole("button", { name: "재료로 계산" }));
    expect(
      await screen.findByText(/양념·기름 빠짐: (김치, 간장|간장, 김치)\./),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/분량이 빈 재료 빠짐/)).toBeNull();
  });

  it("3번: 비운 채 저장하면 그 줄 분량 오류이고 저장 본문에는 amountBlank가 없다", async () => {
    useServer();
    server.recipeRefusal = {
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [{ line: 2, field: "amount", code: "required" }],
      carbFatErrors: [],
      lineNutritionErrors: [],
    };
    await openEdit(12);
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    expect(
      await screen.findByText("분량은 0보다 큰 숫자로 입력해 주세요."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "분량이 빈 재료가 있습니다: 간장. 채워야 저장할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(JSON.stringify(server.savedRecipeBodies[0])).not.toContain(
      "amountBlank",
    );
  });

  it("7번: 분량 빔 줄을 빼면 폼 맨 위 알림 줄이 사라진다", async () => {
    useServer();
    await openEdit(12);
    await fireEvent.press(screen.getByRole("button", { name: "간장 빼기" }));
    expect(screen.queryByTestId("recipe-form-blank-notice")).toBeNull();
  });
});

describe("F3-69 다시 계산 결과 줄 문구와 칸 밖 숟가락 단추 (design-v3 58.7-5 4번, 58.12 3·4·5번)", () => {
  const SOY_NUTRITION = {
    kcal: 0.6,
    proteinG: 0.08,
    carbG: 0.05,
    fatG: 0,
    basis: { amount: 1, unit: "ml" as const },
  };

  it("결과가 칼로리 칸과 같으면 '칼로리 12 kcal 그대로'", async () => {
    useServer(soy(SOY_NUTRITION));
    await openEdit(12);
    await fireEvent.changeText(kcalField(), "12");
    await fireEvent.changeText(soyAmount(), "20");
    await fireEvent(soyAmount(), "blur");
    expect(
      await within(await screen.findByTestId("refill-notice")).findByText(
        "영양 칸을 다시 계산했습니다: 칼로리 12 kcal 그대로",
      ),
    ).toBeOnTheScreen();
  });

  it("직전 칼로리 칸이 비었으면 화살표 없이 '칼로리 12 kcal'", async () => {
    useServer(soy(SOY_NUTRITION));
    await openEdit(12);
    await fireEvent.changeText(kcalField(), "");
    await fireEvent.changeText(soyAmount(), "20");
    await fireEvent(soyAmount(), "blur");
    expect(
      await within(await screen.findByTestId("refill-notice")).findByText(
        "영양 칸을 다시 계산했습니다: 칼로리 12 kcal",
      ),
    ).toBeOnTheScreen();
  });

  it("천 단위 쉼표: 칼로리 1,200 → 1,212 kcal", async () => {
    useServer(soy(SOY_NUTRITION));
    await openEdit(12);
    await fireEvent.changeText(kcalField(), "1200");
    await fireEvent.changeText(soyAmount(), "2020");
    await fireEvent(soyAmount(), "blur");
    expect(
      await within(await screen.findByTestId("refill-notice")).findByText(
        "영양 칸을 다시 계산했습니다: 칼로리 1,200 → 1,212 kcal",
      ),
    ).toBeOnTheScreen();
  });

  describe("칸 밖 +1큰술·+1작은술 (나): 마지막 누름 뒤 timeout.amountSettle 1초", () => {
    const spoon = () =>
      screen.getByRole("button", { name: "재료 3 1큰술 더하기" });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("두 번 누르면 1초 뒤 계산 한 번, 그 값(30 ml)으로", async () => {
      useServer(soy(SOY_NUTRITION));
      await openEdit(12);
      jest.useFakeTimers();
      await fireEvent.press(spoon());
      await act(async () => jest.advanceTimersByTime(600));
      await fireEvent.press(spoon());
      await act(async () => jest.advanceTimersByTime(999));
      expect(server.estimateBodies).toHaveLength(0);
      await act(async () => jest.advanceTimersByTime(1));
      jest.useRealTimers();
      await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
      expect(server.estimateBodies[0]).toContainEqual(
        expect.objectContaining({
          ingredientId: String(SOY_ID),
          amount: "30",
          amountBlank: true,
        }),
      );
      expect(
        await screen.findByText(
          "영양 칸을 다시 계산했습니다: 칼로리 711 → 18 kcal",
        ),
      ).toBeOnTheScreen();
    });

    it("기다리는 동안 그 분량 칸을 누르면 기다림을 버리고 칸에서 나올 때 계산한다", async () => {
      useServer(soy(SOY_NUTRITION));
      await openEdit(12);
      jest.useFakeTimers();
      await fireEvent.press(spoon());
      await fireEvent(soyAmount(), "pressIn");
      await act(async () => jest.advanceTimersByTime(2000));
      expect(server.estimateBodies).toHaveLength(0);
      jest.useRealTimers();
      await fireEvent(soyAmount(), "blur");
      await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    });

    it("기다리는 동안 재료로 계산을 누르면 기다림을 버린다 (계산은 그 한 번)", async () => {
      useServer(soy(SOY_NUTRITION));
      await openEdit(12);
      jest.useFakeTimers();
      await fireEvent.press(spoon());
      await fireEvent.press(
        screen.getByRole("button", { name: "재료로 계산" }),
      );
      await act(async () => jest.advanceTimersByTime(2000));
      jest.useRealTimers();
      await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
      expect(screen.queryByTestId("refill-notice")).toBeNull();
    });

    it("기다리는 동안 다른 칸에 커서가 가면(키보드가 올라옴) 바로 계산한다", async () => {
      const listeners: (() => void)[] = [];
      const addListener = jest
        .spyOn(Keyboard, "addListener")
        .mockImplementation((event, listener) => {
          if (event === "keyboardWillShow") {
            listeners.push(listener as () => void);
          }
          return { remove: () => {} } as ReturnType<
            typeof Keyboard.addListener
          >;
        });
      useServer(soy(SOY_NUTRITION));
      await openEdit(12);
      await fireEvent.press(spoon());
      expect(server.estimateBodies).toHaveLength(0);
      await act(async () => listeners.at(-1)?.());
      await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
      addListener.mockRestore();
    });
  });
});
