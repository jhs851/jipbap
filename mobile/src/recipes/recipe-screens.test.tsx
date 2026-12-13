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
import { AccessibilityInfo, Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { shownMacros } from "../testing/shown-macros";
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

// 목록에서 고르기 칸의 대신 그리기(동작 시트). 테스트가 고를 항목을 정한다.
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

// 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다. 같은 동작을 보통 버튼으로 그린다.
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

/** 폼의 입력 칸 (테스트에서는 탭 화면이 모두 그려져 설정 화면의 같은 이름 칸과 구분한다) */
const form = () => within(screen.getByTestId("recipe-form-screen"));
const formField = (label: string) => form().getByLabelText(label);

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

async function openList() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
}

async function openEdit(id: number) {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-10 1번 (v1 F-08) 레시피 목록과 비활성화", () => {
  it("1번 (design-v3 37.3): 묶음 점심·저녁·간식 둘, 활성/전체 수, 칸마다 이름·끼니·주 단백질·칼로리·단백질", async () => {
    useServer();
    await openList();

    expect(screen.getByText("활성 2 / 전체 3")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "저녁" })).toBeNull();
    expect(screen.getByRole("header", { name: "간식" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "소고기 안심 + 밥, 점심만, 소, 650 kcal, 탄수 값 없음, 단백질 53 g, 지방 값 없음",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "셰이크 2스쿱 + 바나나, 340 kcal, 탄수 값 없음, 단백질 50 g, 지방 값 없음",
      }),
    ).toBeOnTheScreen();
  });

  it("2번: 비활성 레시피는 비활성 알약과 이름으로 구분된다. 폼에서 비활성화하면 목록으로 돌아와 비활성으로 보인다", async () => {
    useServer();
    await openList();
    expect(
      screen.getByRole("button", {
        name: "제육볶음 + 밥, 비활성, 점심만, 돼지, 700 kcal, 탄수 값 없음, 단백질 45 g, 지방 값 없음",
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /^소고기 안심 \+ 밥,/ }),
    );
    await screen.findByText(/지금은 활성입니다/);
    await fireEvent.press(screen.getByRole("button", { name: "비활성화" }));

    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 비활성, 점심만, 소, 650 kcal, 탄수 값 없음, 단백질 53 g, 지방 값 없음",
    });
    expect(server.calls).toContain("PUT /api/recipes/11/active");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("3번: 비활성 레시피를 다시 활성화하면 일반 상태로 돌아온다", async () => {
    useServer();
    await openEdit(12);
    expect(screen.getByText(/지금은 비활성입니다/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "다시 활성화" }));

    await screen.findByRole("button", {
      name: "제육볶음 + 밥, 점심만, 돼지, 700 kcal, 탄수 값 없음, 단백질 45 g, 지방 값 없음",
    });
  });
});

describe("F2-10 2번 빈 목록과 오류 화면", () => {
  it("레시피가 0개면 빈 화면과 레시피 추가 버튼", async () => {
    useServer();
    server.recipes = [];
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });

    await screen.findByText("레시피가 없습니다");
    expect(
      screen.getByText("레시피를 추가해야 식단을 짤 수 있습니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "레시피 추가" }));
    await screen.findByRole("button", { name: "막대 저장" });
  });

  it("목록 읽기에 실패하면 오류 화면", async () => {
    useServer();
    server.failRecipes = true;
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });

    await screen.findByText("화면을 불러오지 못했습니다");
  });
});

describe("F2-11 1번 (v1 F-09) 추가와 수정", () => {
  it("1·4·7·8번(추가): 슬롯을 고르고 값과 재료를 넣어 저장하면 목록 저녁 묶음에 나온다. 탄수화물·지방은 비워도 저장된다", async () => {
    useServer();
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });

    // 8번: 추가 폼은 끼니를 고른다 (design-v3 37.1)
    await fireEvent.press(form().getByRole("button", { name: "저녁만" }));
    await fireEvent.changeText(screen.getByLabelText("이름"), "테스트 닭다리");
    pickNext("닭");
    await fireEvent.press(
      screen.getByRole("button", { name: "주 단백질, 고르기" }),
    );
    await fireEvent.changeText(formField("칼로리"), "700");
    await fireEvent.changeText(formField("단백질"), "60");
    pickNext("현미밥");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "1");
    // 탄수화물·지방 칸은 비어 있고 값 없음 안내 (F2-20, 13.4) / 7번: 싫어하는 재료 안내
    expect(formField("탄수화물").props.value).toBe("");
    expect(formField("탄수화물").props.placeholder).toBe("값 없음");
    expect(screen.queryByText(/싫어하는 재료입니다/)).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "테스트 닭다리, 저녁만, 닭, 700 kcal, 탄수 값 없음, 단백질 60 g, 지방 값 없음",
    });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      meals: ["dinner"],
      name: "테스트 닭다리",
      mainProtein: "chicken",
      kcal: "700",
      proteinG: "60",
      ingredients: [{ kind: "existing", ingredientId: "5", amount: "1" }],
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("2·8번(수정): 점심·저녁 레시피는 끼니 셋(간식 없음)과 안내. 칼로리를 680으로 고쳐 저장하면 목록에 680", async () => {
    useServer();
    await openEdit(11);
    expect(
      screen.getByText(
        "끼니를 바꿔도 이미 식단에 들어간 끼니는 그대로입니다. 다음 새로 짜기와 교체부터 바뀐 끼니로 고릅니다. 간식으로는 바꿀 수 없습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().getByRole("button", { name: "점심만", selected: true }),
    ).toBeOnTheScreen();
    expect(form().queryByRole("button", { name: "간식" })).toBeNull();

    await fireEvent.changeText(formField("칼로리"), "680");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 점심만, 소, 680 kcal, 탄수 값 없음, 단백질 53 g, 지방 값 없음",
    });
    // 끼니는 meals로 보낸다 (api-v3 5.2). 옛 slot은 보내지 않는다
    expect(server.savedRecipeBodies[0]).toMatchObject({ meals: ["lunch"] });
    expect(server.savedRecipeBodies[0]).not.toHaveProperty("slot");
  });

  it("3번: 칼로리를 비우고 저장하면 저장되지 않고 칼로리 칸 아래 문구와 폼 맨 위 알림, 진동 error", async () => {
    useServer();
    server.recipeRefusal = {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "kcal", code: "required" }],
      lineErrors: [],
      carbFatErrors: [],
      lineNutritionErrors: [],
    };
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "");

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("칼로리를 입력해 주세요.");
    expect(
      screen.getByText("입력을 확인해 주세요. 고칠 곳이 1곳 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("recipe-form-screen")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("5번: 새 재료 만들기를 고르면 이름·카테고리·단위·쿠팡 검색어·분량 칸이 나오고 새 재료로 보낸다", async () => {
    useServer();
    await openEdit(21);
    pickNext("새 재료 만들기");

    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 목살" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "닭다리살",
    );
    pickNext("단백질");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 카테고리, 고르기" }),
    );
    pickNext("g");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 쿠팡 검색어"),
      "닭다리살 정육",
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "250");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "new",
          name: "닭다리살",
          category: "protein",
          unit: "g",
          coupangQuery: "닭다리살 정육",
          amount: "250",
        },
      ],
    });
  });

  it("6번: 기존 재료의 쿠팡 검색어를 고치기로 바꾸면 그 검색어를 함께 보낸다. 분량 없는 재료는 분량 없음", async () => {
    useServer();
    await openEdit(12);
    expect(screen.getByText("분량 없음 · 상시 재고")).toBeOnTheScreen();

    await fireEvent.press(
      within(screen.getByTestId("ingredient-line-line-0")).getByRole("button", {
        name: "고치기",
      }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 쿠팡 검색어"),
      "돼지 앞다리 제육용",
    );
    expect(
      screen.getByText(
        "이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다. 비우면 재료 이름으로 검색합니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "existing",
          ingredientId: "3",
          amount: "180",
          coupangQuery: "돼지 앞다리 제육용",
        },
        { kind: "existing", ingredientId: "1", amount: null },
      ],
    });
  });

  it("재료 빼기와 재료 추가", async () => {
    useServer();
    await openEdit(11);

    await fireEvent.press(screen.getByRole("button", { name: "안심 빼기" }));
    expect(screen.queryByRole("button", { name: "안심 빼기" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "재료 추가" }));
    expect(
      screen.getByRole("button", { name: "재료 2 재료, 고르기" }),
    ).toBeOnTheScreen();
  });

  it("저장이 예상 못 한 오류로 실패하면 입력값이 남고 폼 맨 위에 저장 실패 문구", async () => {
    useServer();
    server.failWrites = true;
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "681");

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(formField("칼로리").props.value).toBe("681");
  });
});

describe("F2-11 공통 조건: 빠르게 두 번 누름", () => {
  it("저장을 빠르게 두 번 누르면 한 번만 저장한다", async () => {
    useServer();
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "682");
    const save = screen.getByRole("button", { name: "막대 저장" });

    await fireEvent.press(save);
    await fireEvent.press(save);

    await screen.findByRole("header", { name: "점심·저녁" });
    expect(
      server.calls.filter((call) => call === "PUT /api/recipes/11"),
    ).toHaveLength(1);
  });
});

describe("F2-11 3번 / 4.6 떠나기", () => {
  it("입력하던 중 설정 탭에 다녀와도 값이 남는다", async () => {
    useServer();
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "690");

    await act(async () => router.navigate("/settings"));
    await act(async () => router.navigate("/recipes/11"));

    expect(formField("칼로리").props.value).toBe("690");
  });

  it("고친 것이 있는데 돌아가려 하면 경고창, 버리기를 눌러야 목록으로 간다", async () => {
    useServer();
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        // 사람이 경고창의 버튼을 누르는 것처럼 다음 차례에 누른다
        queueMicrotask(() => buttons?.[1]?.onPress?.());
      });
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "690");

    await act(async () => router.back());

    expect(alert).toHaveBeenCalledWith(
      "입력한 내용을 버릴까요?",
      "저장하지 않은 내용이 사라집니다.",
      [
        { text: "계속 입력", style: "cancel" },
        expect.objectContaining({ text: "버리기", style: "destructive" }),
      ],
    );
    await screen.findByRole("header", { name: "점심·저녁" });
  });

  it("고친 것이 없으면 경고창 없이 돌아간다", async () => {
    useServer();
    const alert = jest.spyOn(Alert, "alert");
    await openEdit(11);

    await act(async () => router.back());

    expect(alert).not.toHaveBeenCalled();
    await screen.findByRole("header", { name: "점심·저녁" });
  });

  it("없는 레시피는 레시피를 찾을 수 없습니다", async () => {
    useServer();
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/999"));

    await screen.findByText("레시피를 찾을 수 없습니다");
    expect(
      screen.getByRole("button", { name: "레시피 목록으로" }),
    ).toBeOnTheScreen();
  });
});

describe("F2-20 3·5·6·7번 레시피의 탄수·지방 (design-v2 13.3, 13.4)", () => {
  function estimatedAnsim() {
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11
        ? { ...recipe, carbG: 39, fatG: 33, carbFatEstimated: true }
        : recipe,
    );
  }

  it("5번: 목록 셋째 줄에 탄수·지방과 추정 알약, 폼의 두 라벨 뒤 추정 알약과 꼬리말", async () => {
    useServer();
    estimatedAnsim();
    await openList();

    const row = screen.getByTestId("recipe-11");
    // 22.1 C-1: 셋째 줄은 탄수 · 단백질 · 지방, 알약은 탄수·지방 추정
    expect(
      within(row).getByText(shownMacros("탄수 39 g · 단백질 53 g · 지방 33 g")),
    ).toBeOnTheScreen();
    expect(within(row).getByText("탄수·지방 추정")).toBeOnTheScreen();
    expect(within(row).getByText("점심만 · 소 · 650 kcal")).toBeOnTheScreen();
    expect(row.props.accessibilityLabel).toBe(
      "소고기 안심 + 밥, 점심만, 소, 650 kcal, 탄수 39 g, 단백질 53 g, 지방 33 g, 탄수와 지방은 추정값",
    );

    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(form().getAllByText("추정")).toHaveLength(2);
    expect(
      form().getByText(
        "탄수화물·지방은 추정값입니다. 값을 고쳐 저장하면 추정 표시가 빠집니다.",
      ),
    ).toBeOnTheScreen();
    expect(formField("탄수화물, 추정값").props.value).toBe("39");

    // 하나라도 불러온 값과 달라지면 바로 사라지고, 되돌리면 다시 보인다
    await fireEvent.changeText(formField("탄수화물, 추정값"), "45");
    expect(form().queryByText("추정")).toBeNull();
    await fireEvent.changeText(formField("탄수화물"), "39");
    expect(form().getAllByText("추정")).toHaveLength(2);
  });

  it("6번: 탄수 45·지방 30으로 고쳐 저장하면 추정 표시가 없어진다. 칼로리만 고치면 남는다", async () => {
    useServer();
    estimatedAnsim();
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "660");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 점심만, 소, 660 kcal, 탄수 39 g, 단백질 53 g, 지방 33 g, 탄수와 지방은 추정값",
    });

    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    await fireEvent.changeText(formField("탄수화물, 추정값"), "45");
    await fireEvent.changeText(formField("지방"), "30");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 점심만, 소, 660 kcal, 탄수 45 g, 단백질 53 g, 지방 30 g",
    });
    expect(server.savedRecipeBodies[1]).toMatchObject({
      carbG: "45",
      fatG: "30",
    });
  });

  it("3·7번: 탄수 40·지방 20이면 목록에 40·20, 탄수 0은 0 g(값 없음이 아니다), 비우면 값 없음", async () => {
    useServer();
    await openEdit(21);
    await fireEvent.changeText(formField("탄수화물"), "0");
    await fireEvent.changeText(formField("지방"), "20");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "돼지 목살 구이 + 밥, 저녁만, 돼지, 695 kcal, 탄수 0 g, 단백질 58 g, 지방 20 g",
    });

    await act(async () => router.push("/recipes/21"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(formField("탄수화물").props.value).toBe("0");
    await fireEvent.changeText(formField("탄수화물"), "");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "돼지 목살 구이 + 밥, 저녁만, 돼지, 695 kcal, 탄수 값 없음, 단백질 58 g, 지방 20 g",
    });
  });

  it("7번: 음수·소수는 칸 아래 13.4 문구, 고칠 곳 수에 들어가고 저장되지 않는다", async () => {
    useServer();
    await openEdit(21);
    await fireEvent.changeText(formField("탄수화물"), "-1");
    await fireEvent.changeText(formField("지방"), "20.5");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("탄수화물은 0 이상으로 입력해 주세요.");
    expect(
      screen.getByText("지방은 소수 없이 숫자로 입력해 주세요."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("입력을 확인해 주세요. 고칠 곳이 2곳 있습니다."),
    ).toBeOnTheScreen();
    expect(server.recipes.find((recipe) => recipe.id === 21)?.carbG).toBeNull();
  });
});

describe("F2-21 2·4번 레시피 폼의 싫어하는 재료 안내 (design-v2 13.8)", () => {
  it("설정의 문장이 재료 추가 칸 꼬리말에 그대로 보이고, 오이를 넣어도 저장은 막히지 않는다", async () => {
    useServer();
    server.settings = { ...server.settings, dislikedIngredients: "오이, 가지" };
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });

    expect(
      await screen.findByText(
        "싫어하는 재료: 오이, 가지\n넣어도 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("문장이 비어 있거나 읽지 못하면 꼬리말이 없다", async () => {
    useServer();
    server.settings = { ...server.settings, dislikedIngredients: "" };
    await openEdit(11);
    expect(screen.queryByText(/^싫어하는 재료:/)).toBeNull();
    expect(screen.queryByText(/넣어도 저장은 됩니다/)).toBeNull();
  });
});

describe("F2-33 재료 영양 칸 (design-v2 15.5, 15.6)", () => {
  async function makeNewIngredient(category: string, unit: string) {
    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 목살" }),
    );
    pickNext(category);
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 카테고리, 고르기" }),
    );
    pickNext(unit);
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
  }

  it("1번: 새 재료에 100 g당 영양과 출처를 넣어 저장하면, 다른 폼에서 그 재료가 보기 전용으로 보인다", async () => {
    useServer();
    await openEdit(21);
    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 목살" }),
    );
    expect(screen.getByText("단위를 고르면 정해집니다")).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "테스트 닭다리",
    );
    pickNext("단백질");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 카테고리, 고르기" }),
    );
    pickNext("g");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );

    expect(screen.getByText("100 g당")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "150");
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 칼로리"),
      "180",
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 단백질"),
      "18",
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 탄수화물"),
      "0",
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 지방"),
      "12",
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 영양 출처"),
      "직접 입력",
    );
    expect(
      screen.getByText(
        "네 칸은 모두 넣거나 모두 비워 주세요. 저장한 뒤에는 이 재료의 영양 값을 고칠 수 없습니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "new",
          nutrition: { kcal: "180", proteinG: "18", carbG: "0", fatG: "12" },
          nutritionSource: "직접 입력",
        },
      ],
    });

    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    pickNext("테스트 닭다리");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 안심" }),
    );
    const view = screen.getByLabelText(
      "재료 1 영양, 100 g당, 180 kcal, 단백질 18 g, 탄수 0 g, 지방 12 g, 출처: 직접 입력",
    );
    expect(within(view).getByText("영양 (100 g당)")).toBeOnTheScreen();
    expect(screen.queryByLabelText(/100 g당 칼로리/)).toBeNull();
  });

  it("2번: 개 단위 새 재료는 1개당, 영양 칸을 비워도 저장된다(값 없음으로 보냄)", async () => {
    useServer();
    await openEdit(21);
    await makeNewIngredient("탄수화물", "개");
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "테스트 만두",
    );
    expect(screen.getByText("1개당")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "3");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [{ kind: "new", name: "테스트 만두", nutrition: null }],
    });
  });

  it("3·4번: 기존 등심은 보기 전용 영양 칸(고칠 칸 없음, 검색어 고치기에도 없음), 김치는 영양 칸이 없다", async () => {
    useServer();
    await openEdit(21);
    pickNext("등심");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 목살" }),
    );
    expect(screen.getByText("영양 (100 g당)")).toBeOnTheScreen();
    expect(screen.getByText("185 kcal · 단백질 21.3 g")).toBeOnTheScreen();
    expect(screen.getByText("탄수 0 g · 지방 10.6 g")).toBeOnTheScreen();
    expect(
      screen.getByText("출처: 테스트 출처 (식약처 표준데이터)"),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "고치기" }));
    expect(screen.queryByLabelText(/100 g당 칼로리/)).toBeNull();
    expect(screen.getByText("영양 (100 g당)")).toBeOnTheScreen();

    pickNext("김치");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 등심" }),
    );
    expect(screen.queryByText(/^영양 \(/)).toBeNull();
    expect(screen.queryByLabelText(/^재료 1 영양/)).toBeNull();
  });

  it("영양 값이 없는 기존 재료는 값 없음과 재료로 계산에서 빠진다는 안내", async () => {
    useServer();
    await openEdit(21);
    expect(screen.getByText("값 없음")).toBeOnTheScreen();
    expect(screen.getByText("재료로 계산에서 빠집니다.")).toBeOnTheScreen();
  });

  it("5번: 음수는 15.6 문구, 일부만 넣으면 빈 칸마다 문구, 저장되지 않는다", async () => {
    useServer();
    await openEdit(21);
    await makeNewIngredient("단백질", "g");
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "테스트 닭다리",
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "150");
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 칼로리"),
      "-5",
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 100 g당 단백질"),
      "18",
    );
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("칼로리는 0~10,000 사이로 입력해 주세요.");
    expect(
      screen.getAllByText("네 칸을 모두 넣거나 모두 비워 주세요."),
    ).toHaveLength(2);
    expect(
      screen.getByText("입력을 확인해 주세요. 고칠 곳이 3곳 있습니다."),
    ).toBeOnTheScreen();
    expect(
      server.ingredients.some((item) => item.name === "테스트 닭다리"),
    ).toBe(false);
  });
});

describe("F2-34 재료로 계산 (design-v2 15.2~15.4)", () => {
  // 안심 150 g, 현미밥 1개 (exampleRecipes 11). 픽스처에 안심·현미밥 영양 값을 넣는다
  function withNutrition() {
    server.ingredients = server.ingredients.map((item) =>
      item.name === "안심"
        ? {
            ...item,
            nutrition: {
              kcal: 200,
              proteinG: 20,
              carbG: 0,
              fatG: 13,
              basis: { amount: 100, unit: "g" as const },
            },
          }
        : item.name === "현미밥"
          ? {
              ...item,
              nutrition: {
                kcal: 175,
                proteinG: 3,
                carbG: 39,
                fatG: 1,
                basis: { amount: 1, unit: "개" as const },
              },
            }
          : item,
    );
  }
  const calcButton = () => screen.getByRole("button", { name: "재료로 계산" });

  it("1·2번: 누르면 네 칸이 결과로 바로 바뀌고 완료 줄과 되돌리기. 저장하지 않으면 목록 그대로, 저장하면 계산된 값과 추정 풀림", async () => {
    useServer();
    withNutrition();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11
        ? {
            ...recipe,
            carbG: 39,
            fatG: 33,
            carbFatEstimated: true,
            lines: [...recipe.lines, { ingredientId: 1, amount: null }],
          }
        : recipe,
    );
    await openEdit(11);

    await fireEvent.press(calcButton());

    await screen.findByText(
      "재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다.",
    );
    // 안심 200 × 1.5 + 현미밥 175 = 475, 단백질 30 + 3 = 33, 탄수 39, 지방 19.5 + 1 = 20.5 → 21
    expect(formField("칼로리").props.value).toBe("475");
    expect(formField("단백질").props.value).toBe("33");
    expect(formField("탄수화물").props.value).toBe("39");
    expect(formField("지방").props.value).toBe("21");
    expect(
      screen.getByText(
        "양념·기름 빠짐: 김치. 분량이 없는 재료는 계산에 넣지 않았습니다.",
      ),
    ).toBeOnTheScreen();
    // 지방이 바뀌어 추정 표시가 사라진다
    expect(form().queryByText("추정")).toBeNull();
    expect(server.recipes.find((recipe) => recipe.id === 11)?.kcal).toBe(650);

    // 칼로리를 손으로 고치면 완료 줄은 사라지고 빠짐 줄은 남는다
    await fireEvent.changeText(formField("칼로리"), "500");
    expect(screen.queryByText(/재료로 계산해 칸을 채웠습니다/)).toBeNull();
    expect(screen.getByText(/양념·기름 빠짐: 김치/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 점심만, 소, 500 kcal, 탄수 39 g, 단백질 33 g, 지방 21 g",
    });

    // 다시 열면 빠짐 표시는 없다 (Q59 A)
    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(screen.queryByText(/양념·기름 빠짐/)).toBeNull();
  });

  it("되돌리기를 누르면 네 칸이 계산 직전 값으로 돌아간다", async () => {
    useServer();
    withNutrition();
    await openEdit(11);
    await fireEvent.press(calcButton());
    await screen.findByText(/재료로 계산해 칸을 채웠습니다/);

    await fireEvent.press(screen.getByRole("button", { name: "되돌리기" }));

    expect(formField("칼로리").props.value).toBe("650");
    expect(formField("탄수화물").props.value).toBe("");
    expect(screen.queryByText(/재료로 계산해 칸을 채웠습니다/)).toBeNull();
  });

  it("3·4번: 영양 값이 없는 재료는 빠짐 줄에 이름, 저장하지 않은 새 재료의 값은 합계에 들어간다", async () => {
    useServer();
    withNutrition();
    await openEdit(21);
    // 목살(영양 값 없음) + 새 재료 테스트 닭다리 150 g, 100 g당 180·18·0·12
    await act(async () => {});
    await fireEvent.press(screen.getByRole("button", { name: "재료 추가" }));
    pickNext("새 재료 만들기");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 2 재료, 고르기" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 2 새 재료 이름"),
      "테스트 닭다리",
    );
    pickNext("g");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 2 단위, 고르기" }),
    );
    await fireEvent.changeText(screen.getByLabelText("재료 2 분량"), "150");
    for (const [label, value] of [
      ["칼로리", "180"],
      ["단백질", "18"],
      ["탄수화물", "0"],
      ["지방", "12"],
    ]) {
      await fireEvent.changeText(
        screen.getByLabelText(`재료 2 100 g당 ${label}`),
        value,
      );
    }

    await fireEvent.press(calcButton());

    await screen.findByText(
      "영양 값이 없는 재료 빠짐: 목살. 그만큼 직접 더해 주세요.",
    );
    expect(formField("칼로리").props.value).toBe("270");
    expect(formField("단백질").props.value).toBe("27");
  });

  it("5번: 분량을 바꾸면 결과 줄이 사라지고, 다시 누르면 바뀐 분량으로 계산한다. 누르지 않으면 칸은 그대로", async () => {
    useServer();
    withNutrition();
    await openEdit(11);
    await fireEvent.press(calcButton());
    await screen.findByText(/재료로 계산해 칸을 채웠습니다/);

    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "300");
    expect(screen.queryByText(/재료로 계산해 칸을 채웠습니다/)).toBeNull();
    expect(formField("칼로리").props.value).toBe("475");

    await fireEvent.press(calcButton());
    await waitFor(() => expect(formField("칼로리").props.value).toBe("775"));
  });

  it("6번: 계산이 실패하면 계산 실패 문구, 입력하던 값은 그대로, 진동 error", async () => {
    useServer();
    withNutrition();
    await openEdit(11);
    server.failEstimate = true;

    await fireEvent.press(calcButton());

    await screen.findByText("계산하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(formField("칼로리").props.value).toBe("650");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("7번: 재료를 고르지 않은 폼은 누를 수 없고 꼬리말 안내. 계산할 수 있는 재료가 없으면 칸을 바꾸지 않는다", async () => {
    useServer();
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(calcButton()).toBeDisabled();
    expect(
      screen.getByText("재료를 넣으면 계산할 수 있습니다."),
    ).toBeOnTheScreen();

    pickNext("김치");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    await fireEvent.press(calcButton());

    await screen.findByText("계산할 수 있는 재료가 없습니다.");
    expect(formField("칼로리").props.value).toBe("");
  });

  it("7번: 계산을 기다리는 동안 다시 누르면 한 번만 계산한다", async () => {
    useServer();
    withNutrition();
    await openEdit(11);
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(calcButton());
    await fireEvent.press(screen.getByRole("button", { name: "계산하는 중…" }));
    server.hold = null;
    await act(async () => release());

    await screen.findByText(/재료로 계산해 칸을 채웠습니다/);
    expect(server.estimateBodies).toHaveLength(1);
  });

  it("계산하는 동안 저장·비활성화·삭제는 막고 위 칸(이름)은 막지 않는다 (v2 15.2 막는 범위, design-v3 58.12 5차 2번)", async () => {
    useServer();
    withNutrition();
    await openEdit(11);
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(calcButton());
    await screen.findByRole("button", { name: "계산하는 중…" });
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "비활성화" })).toBeDisabled();
    expect(screen.getByTestId("recipe-delete")).toBeDisabled();
    expect(screen.getByLabelText("이름").props.editable).not.toBe(false);

    server.hold = null;
    await act(async () => release());
    await screen.findByText(/재료로 계산해 칸을 채웠습니다/);
    expect(screen.getByRole("button", { name: "비활성화" })).toBeEnabled();
    expect(screen.getByTestId("recipe-delete")).toBeEnabled();
  });
});

describe("레시피 추가의 Idempotency-Key (api-v2 5.3, design-v2 1.17)", () => {
  it("저장이 예상 못 한 오류로 끝난 뒤 다시 저장해도 같은 키를 보낸다", async () => {
    useServer();
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });
    await fireEvent.press(form().getByRole("button", { name: "점심만" }));
    await fireEvent.changeText(screen.getByLabelText("이름"), "키 확인");
    server.failWrites = true;

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    server.failWrites = false;
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.idempotencyKeys).toHaveLength(2));
    const [first, second] = server.idempotencyKeys;
    expect(first).toMatch(/^[A-Za-z0-9._:-]{8,200}$/);
    expect(second).toBe(first);
  });
});

describe("F2-45 레시피 폼 목표 범위 경고 (design-v2 22.4)", () => {
  const LUNCH_KCAL = "점심 목표 범위 620~780 kcal를 벗어납니다. 저장은 됩니다.";
  const warnings = () => form().queryAllByText(/목표 (범위|단백질)/);

  async function enter(label: string, value: string) {
    await fireEvent(formField(label), "focus");
    await fireEvent.changeText(formField(label), value);
    await fireEvent(formField(label), "blur");
  }

  it("1번: 점심 칼로리 800은 칸에서 나올 때 경고(입력 중에는 없음), 저장할 수 있다. 780으로 고치면 바로 사라진다", async () => {
    useServer();
    await openEdit(11);

    await fireEvent.changeText(formField("칼로리"), "800");
    expect(warnings()).toHaveLength(0);
    await fireEvent(formField("칼로리"), "blur");
    expect(form().getByText(LUNCH_KCAL)).toBeOnTheScreen();
    // 입력 오류(danger)와 다른 알림 줄이고 VoiceOver 이름은 문구 그대로
    expect(form().getByLabelText(LUNCH_KCAL)).toBeOnTheScreen();

    await fireEvent.changeText(formField("칼로리"), "780");
    expect(warnings()).toHaveLength(0);

    // 다시 벗어나도 칸에서 나오기 전에는 없다
    await fireEvent.changeText(formField("칼로리"), "800");
    expect(warnings()).toHaveLength(0);
    await fireEvent(formField("칼로리"), "blur");
    expect(form().getByText(LUNCH_KCAL)).toBeOnTheScreen();

    // 경고가 있어도 저장된다 (경고창 없음)
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 점심만, 소, 800 kcal, 탄수 값 없음, 단백질 53 g, 지방 값 없음",
    });
    expect(server.savedRecipeBodies[0]).toMatchObject({ kcal: "800" });
  });

  it.each([
    // [레시피, 끼니 이름, 칼로리 범위, 단백질 범위]
    [11, "점심", [620, 780], [45, 65]],
    [21, "저녁", [625, 755], [48, 65]],
    [31, "간식", [190, 340], [25, 50]],
  ] as const)(
    "2번: %s번 레시피(%s)의 양 끝은 경고가 없고 바로 바깥은 경고 (B2-40 2번 경계)",
    async (id, slotName, [kcalMin, kcalMax], [proteinMin, proteinMax]) => {
      useServer();
      await openEdit(id);
      const kcalWarning = `${slotName} 목표 범위 ${kcalMin}~${kcalMax} kcal를 벗어납니다. 저장은 됩니다.`;
      const proteinWarning = `${slotName} 목표 단백질 ${proteinMin}~${proteinMax} g을 벗어납니다. 저장은 됩니다.`;

      for (const value of [kcalMin, kcalMax]) {
        await enter("칼로리", String(value));
        expect(warnings()).toHaveLength(0);
      }
      for (const value of [kcalMin - 1, kcalMax + 1]) {
        await enter("칼로리", String(value));
        expect(form().getByText(kcalWarning)).toBeOnTheScreen();
      }
      await enter("칼로리", String(kcalMin));

      for (const value of [proteinMin, proteinMax]) {
        await enter("단백질", String(value));
        expect(warnings()).toHaveLength(0);
      }
      for (const value of [proteinMin - 1, proteinMax + 1]) {
        await enter("단백질", String(value));
        expect(form().getByText(proteinWarning)).toBeOnTheScreen();
      }
      // 비우면 판정하지 않는다
      await enter("단백질", "");
      expect(warnings()).toHaveLength(0);
    },
  );

  it("추가 폼 (design-v3 37.2): 처음 값 점심·저녁이면 두 범위를 따로 보고, 끼니를 바꾸면 그 끼니의 범위로 다시 검사", async () => {
    useServer();
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(
      form().getByRole("button", { name: "점심·저녁", selected: true }),
    ).toBeOnTheScreen();

    await enter("칼로리", "900");
    await enter("단백질", "40");
    expect(form().getByText(LUNCH_KCAL)).toBeOnTheScreen();
    expect(
      form().getByText(
        "저녁 목표 범위 625~755 kcal를 벗어납니다. 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(form().getByRole("button", { name: "점심만" }));
    expect(form().getByText(LUNCH_KCAL)).toBeOnTheScreen();
    expect(form().queryByText(/저녁 목표/)).toBeNull();
    expect(
      form().getByText("점심 목표 단백질 45~65 g을 벗어납니다. 저장은 됩니다."),
    ).toBeOnTheScreen();

    // 간식 범위 25~50 g 안: 단백질 경고는 사라지고 칼로리는 간식 범위로
    await fireEvent.press(form().getByRole("button", { name: "간식" }));
    expect(
      form().getByText(
        "간식 목표 범위 190~340 kcal를 벗어납니다. 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(/목표 단백질/)).toBeNull();
  });

  it("범위는 서버 값(GET /api/recipes의 targetRanges)을 쓴다", async () => {
    useServer();
    server.targetRanges = {
      ...server.targetRanges,
      lunch: { kcal: { min: 600, max: 640 }, proteinG: { min: 45, max: 65 } },
    };
    await openEdit(11);

    await enter("칼로리", "650");
    expect(
      form().getByText(
        "점심 목표 범위 600~640 kcal를 벗어납니다. 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();
  });

  /** 안심 200 kcal·20 g(100 g당), 현미밥 175 kcal·3 g(1개당): 레시피 11을 계산하면 점심 475 kcal, 단백질 33 g */
  function serveCalcIngredients() {
    server.ingredients = server.ingredients.map((item) =>
      item.name === "안심"
        ? {
            ...item,
            nutrition: {
              kcal: 200,
              proteinG: 20,
              carbG: 0,
              fatG: 13,
              basis: { amount: 100, unit: "g" as const },
            },
          }
        : item.name === "현미밥"
          ? {
              ...item,
              nutrition: {
                kcal: 175,
                proteinG: 3,
                carbG: 39,
                fatG: 1,
                basis: { amount: 1, unit: "개" as const },
              },
            }
          : item,
    );
  }

  it("3번: 재료로 계산으로 채운 값(점심 475 kcal, 단백질 33 g)으로 칸에서 나오지 않아도 다시 판정한다", async () => {
    useServer();
    serveCalcIngredients();
    await openEdit(11);
    expect(warnings()).toHaveLength(0);

    await fireEvent.press(screen.getByRole("button", { name: "재료로 계산" }));

    await screen.findByText(LUNCH_KCAL);
    expect(
      form().getByText("점심 목표 단백질 45~65 g을 벗어납니다. 저장은 됩니다."),
    ).toBeOnTheScreen();
  });

  it("15.3 계산 뒤 화면 자리 VoiceOver: 첫 결과 줄을 먼저 읽고 새 경고 줄은 줄을 세워 그 뒤에. 되돌리기 뒤 포커스는 재료로 계산 칸", async () => {
    useServer();
    serveCalcIngredients();
    await openEdit(11);
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const queued = jest.spyOn(
      AccessibilityInfo,
      "announceForAccessibilityWithOptions",
    );
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");

    await fireEvent.press(screen.getByRole("button", { name: "재료로 계산" }));
    await screen.findByText(LUNCH_KCAL);

    const FILLED = "재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다.";
    // 결과 줄은 첫 줄만, 한 번 (뒤 줄이 앞 줄을 끊지 않게). 다른 화면의 "불러오는 중"은 뺀다
    expect(
      announce.mock.calls.filter(([text]) => text !== "불러오는 중"),
    ).toEqual([[FILLED]]);
    // 경고 줄은 줄을 세운다(queue): 결과 줄 문장을 끊지 않는다
    expect(queued).toHaveBeenCalledWith(LUNCH_KCAL, { queue: true });
    expect(queued).toHaveBeenCalledWith(
      "점심 목표 단백질 45~65 g을 벗어납니다. 저장은 됩니다.",
      { queue: true },
    );
    expect(announce.mock.invocationCallOrder[0]).toBeLessThan(
      queued.mock.invocationCallOrder[0] ?? 0,
    );

    await fireEvent.press(form().getByRole("button", { name: "되돌리기" }));
    expect(form().queryByText(FILLED)).toBeNull();
    // jest의 ref는 렌더러의 컴포넌트 객체라 이름(props)으로 본다
    await waitFor(() =>
      expect(
        focus.mock.calls.map(([target, event]) => [
          (target as { props?: { accessibilityLabel?: string } }).props
            ?.accessibilityLabel,
          event,
        ]),
      ).toEqual([["재료로 계산", "focus"]]),
    );
  });
});

describe("F2-43 레시피 폼 만드는 법 (design-v2 22.2)", () => {
  const STEPS = "1. 안심을 굽는다\n2. 밥을 데운다\n3. 그릇에 담는다";
  const LIMIT = "만드는 법은 2,000자까지 넣을 수 있습니다.";

  it("1번: 세 줄을 넣어 저장하고 다시 열면 줄 바꿈까지 그대로. 비워 저장할 수 있다", async () => {
    useServer();
    await openEdit(11);
    expect(formField("만드는 법")).toHaveProp("value", "");
    expect(
      form().getByText(
        '식단 짜기에는 쓰지 않습니다. 말로 시키기에서 "만드는 법"을 물으면 이 글을 보여 줍니다.',
      ),
    ).toBeOnTheScreen();

    await fireEvent.changeText(formField("만드는 법"), STEPS);
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", { name: /^소고기 안심 \+ 밥,/ });
    expect(server.savedRecipeBodies[0]).toMatchObject({ steps: STEPS });

    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    expect(formField("만드는 법")).toHaveProp("value", STEPS);

    await fireEvent.changeText(formField("만드는 법"), "");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", { name: /^소고기 안심 \+ 밥,/ });
    expect(server.savedRecipeBodies[1]).toMatchObject({ steps: "" });
    expect(server.recipes.find((recipe) => recipe.id === 11)?.steps).toBeNull();
  });

  it("2번: 1,800자까지는 글자 수가 없고 넘으면 보인다. 2,000자는 저장, 2,001자는 거절 문구와 입력이 남는다", async () => {
    useServer();
    await openEdit(11);

    await fireEvent.changeText(formField("만드는 법"), "가".repeat(1800));
    expect(form().queryByText(/ \/ 2,000자$/)).toBeNull();
    await fireEvent.changeText(formField("만드는 법"), "가".repeat(2001));
    expect(form().getByText("2,001 / 2,000자")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    expect(await form().findByText(LIMIT)).toBeOnTheScreen();
    expect(
      form().getByText("입력을 확인해 주세요. 고칠 곳이 1곳 있습니다."),
    ).toBeOnTheScreen();
    expect(formField("만드는 법").props.value).toHaveLength(2001);

    await fireEvent.changeText(formField("만드는 법"), "가".repeat(2000));
    expect(form().getByText("2,000 / 2,000자")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("button", { name: /^소고기 안심 \+ 밥,/ });
    expect(
      server.recipes.find((recipe) => recipe.id === 11)?.steps,
    ).toHaveLength(2000);
  });

  it("목록에는 만드는 법을 보이지 않는다", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11 ? { ...recipe, steps: STEPS } : recipe,
    );
    await openList();
    expect(screen.queryByText(/안심을 굽는다/)).toBeNull();
  });
});
