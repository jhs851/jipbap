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
import { Alert } from "react-native";
import type {
  IngredientDeletePreview,
  IngredientDetailView,
  IngredientManageItem,
  UnitChangePreview,
} from "../../../domain/ingredient-manage.ts";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import {
  createFakeIngredientApi,
  type FakeIngredientApi,
  impact,
  installFakeIngredientApi,
} from "./testing/fake-ingredient-api";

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
let api: FakeIngredientApi;

const SOY_ID = 7;

function manageItem(
  value: Pick<IngredientManageItem, "id" | "name" | "category" | "unit"> &
    Partial<IngredientManageItem>,
): IngredientManageItem {
  return {
    isStaple: false,
    isFixedStaple: false,
    recipeCount: 0,
    blankRecipeCount: 0,
    ...value,
  };
}

const SOY = manageItem({
  id: SOY_ID,
  name: "간장",
  category: "veg_seasoning",
  unit: "g",
  recipeCount: 3,
});

function soyDetail(
  patch: Partial<IngredientDetailView> = {},
): IngredientDetailView {
  return {
    ...SOY,
    nutrition: {
      kcal: 53,
      proteinG: 7.9,
      carbG: 4.9,
      fatG: 0,
      basis: { amount: 100, unit: "g" },
    },
    coupangProduct: { unitAmount: 500 },
    packSize: null,
    recipes: [
      {
        id: 11,
        name: "제육볶음 + 밥",
        meals: ["lunch"],
        mainProtein: "pork",
        twoMeals: false,
        isActive: true,
        inTrash: false,
        line: { kind: "amount", amount: 15, unit: "g" },
      },
      {
        id: 12,
        name: "닭가슴살 간장조림",
        meals: ["dinner"],
        mainProtein: "chicken",
        twoMeals: false,
        isActive: true,
        inTrash: false,
        line: { kind: "amount", amount: 30, unit: "g" },
      },
      {
        id: 13,
        name: "두부조림",
        meals: ["dinner"],
        mainProtein: "tofu",
        twoMeals: false,
        isActive: true,
        inTrash: true,
        line: { kind: "amount", amount: 10, unit: "g" },
      },
    ],
    ...patch,
  };
}

const HEADER = {
  id: SOY_ID,
  name: "간장",
  category: "veg_seasoning",
  unit: "g",
  isStaple: false,
  isFixedStaple: false,
} as const;

function deletePreview(
  patch: Partial<IngredientDeletePreview> = {},
): IngredientDeletePreview {
  return {
    ingredient: HEADER,
    blockedBy: [],
    recipes: [
      impact({
        id: 11,
        name: "제육볶음 + 밥",
        lineBefore: { kind: "amount", amount: 15, unit: "g" },
        lineAfter: null,
        kcal: [711, 703],
        protein: [45, 44],
      }),
      impact({
        id: 12,
        name: "닭가슴살 간장조림",
        lineBefore: { kind: "amount", amount: 30, unit: "g" },
        lineAfter: null,
        // 저장 값이 재료 합과 달라 다시 계산하면 칼로리가 오른다 (api-v3 13.1, 58.4 오름·내림)
        kcal: [675, 882],
        protein: [48, 48],
      }),
      impact({
        id: 13,
        name: "두부조림",
        inTrash: true,
        lineBefore: { kind: "amount", amount: 10, unit: "g" },
        lineAfter: null,
        kcal: [400, 395],
        protein: [30, 29],
      }),
    ],
    keptRecipes: [],
    recipeCount: 3,
    trashRecipeCount: 1,
    alsoDeleted: { coupangProduct: true, staple: false, haveAtHome: false },
    ...patch,
  };
}

function unitPreview(
  patch: Partial<UnitChangePreview> = {},
): UnitChangePreview {
  return {
    ingredient: HEADER,
    from: "g",
    to: "ml",
    same: false,
    recipes: [
      impact({
        id: 11,
        name: "제육볶음 + 밥",
        lineBefore: { kind: "amount", amount: 15, unit: "g" },
        lineAfter: { kind: "blank", previous: { amount: 15, unit: "g" } },
        kcal: [711, 703],
        protein: [45, 44],
        zeroIngredients: ["간장"],
      }),
      impact({
        id: 12,
        name: "닭가슴살 간장조림",
        lineBefore: { kind: "amount", amount: 30, unit: "g" },
        lineAfter: { kind: "blank", previous: { amount: 30, unit: "g" } },
        kcal: [520, 504],
        protein: [48, 46],
        zeroIngredients: ["간장"],
      }),
    ],
    keptRecipes: [],
    cleared: {
      nutrition: {
        kcal: 53,
        proteinG: 7.9,
        carbG: 4.9,
        fatG: 0,
        basis: { amount: 100, unit: "g" },
      },
      coupangUnitAmount: 500,
      packSize: null,
    },
    hasCoupangProduct: true,
    leavesFixedStaple: false,
    ...patch,
  };
}

function useServers() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
  api = createFakeIngredientApi();
  api.list = [
    manageItem({ id: 1, name: "목살", category: "protein", unit: "g" }),
    SOY,
    manageItem({
      id: 8,
      name: "식초",
      category: "veg_seasoning",
      unit: "ml",
      recipeCount: 1,
      blankRecipeCount: 1,
    }),
  ];
  api.details = { [SOY_ID]: soyDetail() };
  installFakeIngredientApi(api);
}

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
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

async function openSoy() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/ingredients" });
  await fireEvent.press(await screen.findByTestId(`ingredient-${SOY_ID}`));
  return screen.findByRole("header", { name: "간장" });
}

const confirm = () => within(screen.getByTestId("ingredient-change-screen"));

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe("F3-61 재료 관리 목록·지우기 (design-v3 58.1·58.2·58.5)", () => {
  it("설정 입구에서 목록으로 들어가고, 카테고리 묶음과 분량 빔 알약이 보인다", async () => {
    useServers();
    await renderRouter(APP_DIR, { initialUrl: "/settings" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "재료 관리" }),
    );
    expect(await screen.findByText("단백질 · 1개")).toBeOnTheScreen();
    expect(screen.getByText("채소·양념 · 2개")).toBeOnTheScreen();
    // 안내 최종 문구 (a950b91, 58.2 2번)
    expect(
      screen.getByText(
        "재료를 누르면 쓰는 레시피를 보고, 단위를 바꾸거나 지울 수 있습니다. 새 재료는 설정의 상시 재고 묶음, 레시피 폼, 말로 시키기에서 만듭니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("ingredient-8")).getByText("분량 빔"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId(`ingredient-${SOY_ID}`)).queryByText("분량 빔"),
    ).toBeNull();
  });

  it("1번: 재료가 0개면 빈 화면", async () => {
    useServers();
    api.list = [];
    await renderRouter(APP_DIR, { initialUrl: "/settings/ingredients" });
    expect(await screen.findByText("재료가 없습니다")).toBeOnTheScreen();
    // 최종 문구 (a950b91, 58.2): 말로 시키기를 더함
    expect(
      screen.getByText(
        "레시피 폼, 설정의 상시 재고 묶음, 말로 시키기에서 새 재료를 만들 수 있습니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("2번: 지우기 전에 확인 화면에 레시피 수·휴지통·장보기·지금 값 → 바뀔 값·판정·되돌릴 수 없음이 보이고, 확인하면 목록으로 돌아가 알림", async () => {
    useServers();
    api.deletePreview = deletePreview();
    api.deleteReply = { ok: true, recalculatedCount: 3, keptCount: 0 };
    api.afterWrite = () => {
      api.list = api.list.filter((item) => item.id !== SOY_ID);
    };
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));

    await screen.findByTestId("ingredient-change-screen");
    expect(confirm().getByText("간장을 지울까요?")).toBeOnTheScreen();
    expect(
      confirm().getByText(
        "레시피 3개(휴지통 1개 포함)에서 간장 줄이 빠집니다.",
      ),
    ).toBeOnTheScreen();
    expect(confirm().getByText(/장보기에서 간장이 빠집니다/)).toBeOnTheScreen();
    expect(confirm().getByText(/하루 판정이 달라집니다/)).toBeOnTheScreen();
    // 다시 계산 알림 (58.4): "낮아질 수"가 아니라 재료 합으로 바뀌고 오르거나 내릴 수 있다
    expect(
      confirm().getByText(
        "다시 계산하면 레시피 영양 값이 남은 재료를 더한 값으로 바뀝니다. 지금 값이 재료를 더한 값과 달랐던 레시피는 오르거나 내릴 수 있습니다. 레시피마다 아래에 오름·내림을 적었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(confirm().queryByText(/낮아질 수/)).toBeNull();
    expect(
      confirm().getByText("함께 지워지는 것: 저장한 쿠팡 상품"),
    ).toBeOnTheScreen();
    const first = within(screen.getByTestId("impact-11"));
    expect(first.getByText("칼로리 711 → 703 kcal (내림)")).toBeOnTheScreen();
    expect(first.getByText("단백질 45 → 44 g (내림)")).toBeOnTheScreen();
    expect(first.getAllByText("(내림)")).toHaveLength(2);
    const second = within(screen.getByTestId("impact-12"));
    expect(second.getByText("칼로리 675 → 882 kcal (오름)")).toBeOnTheScreen();
    expect(second.getByText("단백질 48 g 그대로")).toBeOnTheScreen();
    // 방향 표시만 600 ink, 나머지는 inkMuted (색으로 가르지 않는다)
    expect(second.getByText("(오름)")).toHaveStyle({ fontWeight: "600" });
    expect(screen.getByTestId("impact-12")).toHaveProp(
      "accessibilityLabel",
      "닭가슴살 간장조림, 칼로리 675에서 882 kcal로 오름, 단백질 48 g 그대로",
    );
    // '0으로 계산' 줄이 없으면 꼬리말은 추정 표시 문장만 (58.4 4번)
    expect(
      confirm().getByText("다시 계산하면 탄수·지방 추정 표시는 없어집니다."),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("impact-13")).getByText("휴지통"),
    ).toBeOnTheScreen();
    expect(confirm().getByText("되돌릴 수 없습니다.")).toBeOnTheScreen();
    expect(api.calls).not.toContain(`DELETE /api/ingredients/${SOY_ID}`);

    await fireEvent.press(
      confirm().getByRole("button", { name: "간장 지우기" }),
    );
    expect(
      await screen.findByText(
        "간장을 지웠습니다. 레시피 3개의 영양 값을 다시 계산했습니다.",
      ),
    ).toBeOnTheScreen();
    expect(api.calls).toContain(`DELETE /api/ingredients/${SOY_ID}`);
    expect(screen.queryByTestId(`ingredient-${SOY_ID}`)).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("2번 취소: 확인 화면에서 뒤로 가면 지우지 않는다", async () => {
    useServers();
    api.deletePreview = deletePreview();
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await screen.findByTestId("ingredient-change-screen");
    await act(async () => router.back());
    await screen.findByRole("header", { name: "간장" });
    expect(api.calls).not.toContain(`DELETE /api/ingredients/${SOY_ID}`);
  });

  it("2-1번: 다시 계산할 수 없는 레시피는 따로 묶여 그대로라고 보인다", async () => {
    useServers();
    const [first, second, third] = deletePreview().recipes;
    if (first === undefined || second === undefined || third === undefined) {
      throw new Error("예시 미리 보기가 셋이어야 한다");
    }
    api.deletePreview = deletePreview({
      recipes: [first, third],
      keptRecipes: [
        {
          ...second,
          recalculated: false,
          after: second.before,
          afterPerMeal: second.beforePerMeal,
        },
      ],
    });
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await screen.findByTestId("ingredient-change-screen");
    const kept = within(screen.getByTestId("kept-group"));
    expect(kept.getByText("영양 값을 그대로 두는 레시피 1")).toBeOnTheScreen();
    expect(
      kept.getByText(
        "남은 재료로 계산할 수 있는 것이 없어 영양 값을 그대로 두고 간장 줄만 뺍니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("3번: 쓰는 레시피가 없으면 짧은 경고창으로 지운다", async () => {
    useServers();
    api.deletePreview = deletePreview({
      recipes: [],
      recipeCount: 0,
      trashRecipeCount: 0,
      alsoDeleted: { coupangProduct: false, staple: false, haveAtHome: false },
    });
    api.deleteReply = { ok: true, recalculatedCount: 0, keptCount: 0 };
    const alert = answerAlert("지우기");
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "간장을 지울까요?",
        "쓰는 레시피가 없습니다. 되돌릴 수 없습니다.",
        expect.any(Array),
      ),
    );
    expect(await screen.findByText("간장을 지웠습니다.")).toBeOnTheScreen();
    expect(screen.queryByTestId("ingredient-change-screen")).toBeNull();
  });

  it("4번: 이 재료만 든 레시피가 있으면 지울 수 없음 경고창이고 지우지 않는다", async () => {
    useServers();
    api.deletePreview = deletePreview({
      blockedBy: [{ id: 13, name: "두부조림", inTrash: true }],
    });
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "간장은 지울 수 없습니다",
        expect.stringContaining("간장만 든 레시피가 있습니다: 두부조림."),
        [{ text: "확인", style: "cancel" }],
      ),
    );
    expect(api.calls).not.toContain(`DELETE /api/ingredients/${SOY_ID}`);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("4번 (그사이 생김): 지우기가 only_ingredient로 거절되면 확인 화면에 실패 줄", async () => {
    useServers();
    api.deletePreview = deletePreview();
    api.deleteReply = {
      ok: false,
      reason: "only_ingredient",
      recipes: [{ id: 13, name: "두부조림", inTrash: true }],
    };
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await screen.findByTestId("ingredient-change-screen");
    await fireEvent.press(
      confirm().getByRole("button", { name: "간장 지우기" }),
    );
    expect(
      await screen.findByText(
        "간장만 든 레시피가 있어 지우지 못했습니다: 두부조림. 그 레시피에 다른 재료를 넣거나 삭제한 뒤 다시 지워 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("5번: 지우기 네트워크 실패면 확인 화면에 남아 실패 줄, 다시 누를 수 있다", async () => {
    useServers();
    api.deletePreview = deletePreview();
    api.deleteReply = "network";
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    await screen.findByTestId("ingredient-change-screen");
    await fireEvent.press(
      confirm().getByRole("button", { name: "간장 지우기" }),
    );
    expect(
      await screen.findByTestId("ingredient-change-failure"),
    ).toBeOnTheScreen();
    expect(
      confirm().getByRole("button", { name: "간장 지우기" }),
    ).not.toBeDisabled();
  });

  it("미리 보기 실패는 재료 지우기 묶음 안 알림이고 진동이 없다", async () => {
    useServers();
    api.deletePreview = null;
    await openSoy();
    await fireEvent.press(screen.getByTestId("ingredient-delete"));
    expect(
      await screen.findByText(
        "바뀌는 것을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("다른 기기에서 지운 재료(not_found)는 재료를 찾을 수 없음", async () => {
    useServers();
    api.details = {};
    await renderRouter(APP_DIR, {
      initialUrl: `/settings/ingredients/${SOY_ID}`,
    });
    expect(
      await screen.findByText("재료를 찾을 수 없습니다"),
    ).toBeOnTheScreen();
  });
});

describe("F3-63 단위 바꾸기 (design-v3 58.6)", () => {
  it("1·2번: ml을 고르면 확인 화면에 바뀌는 것이 보이고, 바꾸면 재료 화면에 알림과 채울 레시피 목록", async () => {
    useServers();
    api.unitPreviews = { ml: unitPreview() };
    api.unitReply = {
      ok: true,
      changed: true,
      unit: "ml",
      recipeCount: 2,
      recalculatedCount: 2,
      keptCount: 0,
    };
    api.details = {
      [SOY_ID]: soyDetail({
        recipes: soyDetail().recipes.slice(0, 2),
        recipeCount: 2,
      }),
    };
    api.afterWrite = () => {
      const before = api.details[SOY_ID];
      if (before === undefined) return;
      api.details = {
        [SOY_ID]: {
          ...before,
          unit: "ml",
          nutrition: null,
          blankRecipeCount: 2,
          recipes: before.recipes.map((use) => ({
            ...use,
            line: {
              kind: "blank",
              previous:
                use.line.kind === "amount"
                  ? { amount: use.line.amount, unit: use.line.unit }
                  : null,
            },
          })),
        },
      };
    };
    await openSoy();
    pickNext("ml");
    await fireEvent.press(screen.getByTestId("ingredient-unit"));

    await screen.findByTestId("ingredient-change-screen");
    expect(
      confirm().getByText("간장의 단위를 g에서 ml로 바꿀까요?"),
    ).toBeOnTheScreen();
    expect(
      confirm().getByText(/레시피 2개에서 간장의 분량이 비워집니다/),
    ).toBeOnTheScreen();
    expect(
      confirm().getByText(/장보기 합계에 들어가지 않습니다/),
    ).toBeOnTheScreen();
    expect(
      confirm().getByText(/분량을 채우면 레시피 폼이 한 번 더 계산합니다/),
    ).toBeOnTheScreen();
    expect(
      confirm().getByText(/간장에서 비워지는 값: 영양 값\(/),
    ).toBeOnTheScreen();
    expect(confirm().getByText(/1개의 양 고치기/)).toBeOnTheScreen();
    const first = within(screen.getByTestId("impact-11"));
    expect(first.getByText("간장 15 g → 분량 빔")).toBeOnTheScreen();
    expect(first.getByText("칼로리 711 → 703 kcal (내림)")).toBeOnTheScreen();
    expect(screen.getByTestId("impact-11")).toHaveProp(
      "accessibilityLabel",
      "제육볶음 + 밥, 간장 15 g에서 분량 빔으로, 칼로리 711에서 703 kcal로 내림, 단백질 45에서 44 g으로 내림, 0으로 계산, 간장",
    );
    // 다시 계산 알림의 단위 바꾸기 1 문구, '0으로 계산'이 있으면 꼬리말 첫 문장까지 (58.4, 58.6-3)
    expect(
      confirm().getByText(
        "다시 계산하면 레시피 영양 값이 재료를 더한 값으로 바뀝니다. 간장은 분량을 채울 때까지 0으로 더합니다. 지금 값이 재료를 더한 값과 달랐던 레시피는 오르거나 내릴 수 있습니다. 레시피마다 아래에 오름·내림을 적었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      confirm().getByText(
        "'0으로 계산'에 적힌 재료는 영양 값이 없거나 분량이 없거나 비어 있어 0으로 더하므로, 그만큼 실제보다 낮게 계산됩니다. 다시 계산하면 탄수·지방 추정 표시는 없어집니다.",
      ),
    ).toBeOnTheScreen();
    expect(api.unitBodies).toEqual([]);

    await fireEvent.press(
      confirm().getByRole("button", { name: "ml로 바꾸기" }),
    );
    expect(
      await screen.findByText(
        "단위를 ml로 바꿨습니다. 아래 레시피 2개의 분량을 채워 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(api.unitBodies).toEqual([{ unit: "ml" }]);
    expect(
      within(screen.getByTestId("ingredient-recipe-11")).getByText("분량 빔"),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("ingredient-recipe-12")).getByText("분량 빔"),
    ).toBeOnTheScreen();
  });

  it("5번: 바꾸기 네트워크 실패면 확인 화면에 남아 실패 줄", async () => {
    useServers();
    api.unitPreviews = { ml: unitPreview() };
    api.unitReply = "network";
    await openSoy();
    pickNext("ml");
    await fireEvent.press(screen.getByTestId("ingredient-unit"));
    await screen.findByTestId("ingredient-change-screen");
    await fireEvent.press(
      confirm().getByRole("button", { name: "ml로 바꾸기" }),
    );
    expect(
      await screen.findByTestId("ingredient-change-failure"),
    ).toBeOnTheScreen();
  });

  it("4번: 같은 단위(지금 단위)는 메뉴에서 고를 수 없고 고르게 되어도 아무 일이 없다", async () => {
    useServers();
    await openSoy();
    pickNext("g");
    await fireEvent.press(screen.getByTestId("ingredient-unit"));
    expect(api.calls.some((call) => call.includes("unit-preview"))).toBe(false);
  });

  it("쓰는 레시피가 없으면 경고창으로 바꾼다", async () => {
    useServers();
    api.details = { [SOY_ID]: soyDetail({ recipes: [], recipeCount: 0 }) };
    api.unitPreviews = {
      ml: unitPreview({
        recipes: [],
        hasCoupangProduct: false,
        cleared: { nutrition: null, coupangUnitAmount: null, packSize: null },
      }),
    };
    api.unitReply = {
      ok: true,
      changed: true,
      unit: "ml",
      recipeCount: 0,
      recalculatedCount: 0,
      keptCount: 0,
    };
    const alert = answerAlert("바꾸기");
    await openSoy();
    pickNext("ml");
    await fireEvent.press(screen.getByTestId("ingredient-unit"));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "간장의 단위를 g에서 ml로 바꿀까요?",
        "쓰는 레시피가 없습니다.",
        expect.any(Array),
      ),
    );
    expect(
      await screen.findByText("단위를 ml로 바꿨습니다."),
    ).toBeOnTheScreen();
  });
});
