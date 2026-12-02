import { router } from "expo-router";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import type { RecipeDraft as AssistantRecipeDraft } from "../../../domain/recipe-draft.ts";
import { writeAssistantDraft } from "../assistant/assistant-draft";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
} from "../assistant/testing/assistant-fake";
import {
  openSheet,
  openUnlockedApp,
  sendText,
} from "../assistant/testing/open-assistant";
import { note, proposalOf } from "../assistant/testing/proposal-fixtures";
import { resetSecureStore } from "../assistant/testing/secure-store-mock";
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
  nativeAvailability: { symbols: false, expoUi: false, secureStore: true },
}));
jest.mock("../navigation/app-tabs", () =>
  jest.requireActual("../assistant/testing/app-tabs-with-bar"),
);
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));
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

const WEEK = "2026-12-07";
const AI_NOTICE =
  "AI가 만든 초안입니다. 주 단백질, 재료와 분량을 확인하고 고쳐서 저장해 주세요.";

/** api-v2 10.13의 "닭갈비 추가해 줘" 초안 (재료는 테스트 재료 목록에 맞춤) */
function chickenDraft(
  notes: Partial<AssistantRecipeDraft["notes"]> = {},
): AssistantRecipeDraft {
  return {
    input: {
      // 새 서버는 점심·저녁 초안의 끼니를 둘 다로 준다 (B3-23 9번). 옛 값 slot도 온다
      slot: "dinner",
      meals: ["lunch", "dinner"],
      name: "닭갈비 + 밥",
      mainProtein: "chicken",
      kcal: 403,
      proteinG: 49,
      carbG: 43,
      fatG: 3,
      ingredients: [
        {
          kind: "new",
          name: "닭다리살",
          category: "protein",
          unit: "g",
          coupangQuery: "닭다리살 정육",
          amount: 200,
          nutrition: { kcal: 160, proteinG: 18, carbG: 0, fatG: 9 },
          nutritionSource: "AI 추정",
        },
        { kind: "existing", ingredientId: 5, amount: 1 },
        { kind: "existing", ingredientId: 1, amount: null },
      ],
    },
    notes: {
      estimated: true,
      excludedIngredients: ["양배추", "고구마"],
      noAmountIngredients: ["김치"],
      noNutritionIngredients: [],
      newIngredientNames: ["닭다리살"],
      unitMismatchIngredients: [],
      sameNameRecipe: null,
      servings: { source: 1, dividedToOne: false },
      skippedOtherRequests: false,
      ...notes,
    },
  };
}

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
  fake = createAssistantFake();
  fake.proposal = { ok: true, recipeDraft: chickenDraft() };
  installAssistantFake(fake, server);
});

afterEach(() => alert.mockRestore());

const form = () => within(screen.getByTestId("recipe-form-screen"));

async function sendDraftFrom(initialUrl: string, text = "닭갈비 추가해 줘") {
  await openUnlockedApp(WEEK, "2026-12-09", initialUrl);
  await openSheet();
  await sendText(text);
}

async function waitForDraftForm() {
  await waitFor(() =>
    expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
  );
  return screen.findByTestId("recipe-draft-notices");
}

/** 경고창의 그 버튼을 누른다 */
async function pressAlertButton(text: string) {
  const buttons = (alert.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  const button = buttons.find((item) => item.text === text);
  await act(async () => button?.onPress?.());
}

describe("F2-26 1번 초안이 채워진 레시피 추가 폼과 표시 (19.2, 19.3)", () => {
  it("다른 탭에서 보내도 레시피 탭의 추가 폼이 초안으로 채워져 열리고, AI 추정·뺀 재료 안내가 보인다", async () => {
    await sendDraftFrom("/");
    await waitForDraftForm();

    expect(form().getByText(AI_NOTICE)).toBeOnTheScreen();
    expect(
      form().getByText("싫어하는 재료라 뺐습니다: 양배추, 고구마"),
    ).toBeOnTheScreen();
    expect(form().getByLabelText("이름")).toHaveProp("value", "닭갈비 + 밥");
    expect(form().getByLabelText("칼로리, AI 추정")).toHaveProp("value", "403");
    expect(form().getByLabelText("단백질, AI 추정")).toHaveProp("value", "49");
    expect(form().getByLabelText("탄수화물, AI 추정")).toHaveProp(
      "value",
      "43",
    );
    expect(form().getByLabelText("지방, AI 추정")).toHaveProp("value", "3");
    expect(
      form().getByRole("button", { name: "주 단백질, AI 추정, 닭" }),
    ).toBeOnTheScreen();
    expect(
      form().getByText(
        /재료와 분량은 AI가 골랐고, 네 칸은 그 재료로 계산했습니다./,
      ),
    ).toBeOnTheScreen();
    // 빠진 재료 줄은 처음부터, "칸을 채웠습니다"는 없다 (19.3, 15.3)
    expect(
      form().getByText(
        "양념·기름 빠짐: 김치. 분량이 없는 재료는 계산에 넣지 않았습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().queryByText("재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다."),
    ).toBeNull();
    // 새 재료: 새 재료 칸과 AI 추정 값, 출처 (15.6)
    expect(
      form().getByText("AI가 추정한 값입니다. 확인하고 고쳐 주세요."),
    ).toBeOnTheScreen();
    expect(form().getByLabelText("재료 1 100 g당 칼로리")).toHaveProp(
      "value",
      "160",
    );
    expect(form().getByLabelText("재료 1 영양 출처")).toHaveProp(
      "value",
      "AI 추정",
    );
    expect(
      form().getByRole("button", { name: "재료 2 재료, 현미밥" }),
    ).toBeOnTheScreen();
    expect(server.savedRecipeBodies).toHaveLength(0);
  });

  it("F2-45 3번: 초안이 목표 범위 밖이면 처음 열 때부터 경고가 보인다 (저녁 403 kcal, 단백질 49 g은 범위 안, 22.4)", async () => {
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(
      form().getByText(
        "저녁 목표 범위 625~755 kcal를 벗어납니다. 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(/목표 단백질/)).toBeNull();
  });

  it("F2-43 3번: 글·링크에 순서가 있던 초안은 만드는 법 칸이 채워지고 AI 초안 알약, 글을 고치면 사라진다 (22.2)", async () => {
    const draft = chickenDraft();
    fake.proposal = {
      ok: true,
      recipeDraft: {
        ...draft,
        input: {
          ...draft.input,
          steps: "1. 닭다리살을 양념에 재운다.\n2. 팬에 볶는다.",
        },
      },
    };
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(form().getByLabelText("만드는 법, AI 초안")).toHaveProp(
      "value",
      "1. 닭다리살을 양념에 재운다.\n2. 팬에 볶는다.",
    );
    expect(form().getByText("AI 초안")).toBeOnTheScreen();

    await fireEvent.changeText(
      form().getByLabelText("만드는 법, AI 초안"),
      "1. 닭다리살을 굽는다.",
    );
    expect(form().queryByText("AI 초안")).toBeNull();
    expect(form().getByLabelText("만드는 법")).toBeOnTheScreen();
  });

  it("22.5-1 3번: 만드는 법이 한도에서 잘렸으면 폼 맨 위에 알림 줄", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: chickenDraft({ stepsTruncated: true }),
    };
    await sendDraftFrom("/recipes");
    const notices = await waitForDraftForm();

    expect(
      within(notices).getByText(
        "만드는 법이 길어 2,000자에서 잘랐습니다. 끝부분을 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("메뉴 이름만 보낸 초안(만드는 법 없음)은 칸이 비어 있고 알약이 없다", async () => {
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(form().getByLabelText("만드는 법")).toHaveProp("value", "");
    expect(form().queryByText("AI 초안")).toBeNull();
  });

  it("칸을 고치면 그 칸의 AI 추정 알약만 사라진다", async () => {
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    await fireEvent.changeText(form().getByLabelText("칼로리, AI 추정"), "450");

    expect(form().getByLabelText("칼로리")).toHaveProp("value", "450");
    expect(form().getByLabelText("단백질, AI 추정")).toBeOnTheScreen();
  });

  it("인분을 나눈 초안, 인분을 모르는 초안, 다른 할 일을 하지 않은 초안의 안내", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: chickenDraft({
        servings: { source: 2, dividedToOne: true },
        skippedOtherRequests: true,
      }),
    };
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(
      form().getByText(
        "2인분 레시피를 1인분으로 나눴습니다. 분량을 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().getByText(
        "레시피 초안만 만들었습니다. 같은 글의 다른 할 일과 두 번째 뒤의 링크는 하지 않았습니다. 따로 보내 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("인분이 없는 글이면 그대로 두었다는 안내", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: chickenDraft({
        servings: { source: null, dividedToOne: false },
      }),
    };
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(
      form().getByText(
        "몇 인분인지 알 수 없어 분량을 그대로 두었습니다. 1인분이 맞는지 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("같은 이름의 레시피가 있으면 안내와 그 레시피 열기 (입력 버리기 경고창을 거친다)", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: chickenDraft({
        sameNameRecipe: { id: 11, name: "소고기 안심 + 밥", slot: "lunch" },
      }),
    };
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(
      form().getByText(
        "같은 이름의 레시피가 이미 있습니다: 소고기 안심 + 밥 (점심). 그대로 저장하면 하나 더 생깁니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      form().getByRole("button", { name: "그 레시피 열기" }),
    );
    expect(alert).toHaveBeenCalledWith(
      "입력한 내용을 버릴까요?",
      expect.any(String),
      expect.any(Array),
    );
    await pressAlertButton("버리기");

    await waitFor(() =>
      expect(screen.queryByTestId("recipe-draft-notices")).toBeNull(),
    );
    expect(
      await screen.findByRole("button", { name: "막대 저장" }),
    ).toBeOnTheScreen();
    expect(form().getByLabelText("이름")).toHaveProp(
      "value",
      "소고기 안심 + 밥",
    );
  });
});

describe("19.3 4' 단위가 맞지 않아 분량을 비운 재료", () => {
  it("맨 위 알림과 그 재료 분량 칸 아래 안내, 분량을 넣으면 안내가 사라진다", async () => {
    const draft = chickenDraft({ unitMismatchIngredients: ["현미밥"] });
    fake.proposal = {
      ok: true,
      recipeDraft: {
        ...draft,
        input: {
          ...draft.input,
          ingredients: draft.input.ingredients.map((line) =>
            line.kind === "existing" && line.ingredientId === 5
              ? { ...line, amount: null }
              : line,
          ),
        },
      },
    };
    await sendDraftFrom("/recipes");
    await waitForDraftForm();

    expect(
      form().getByText(
        "분량을 비운 재료가 있습니다: 현미밥. 글의 단위가 앱의 단위와 달라 넣지 못했습니다. 분량을 넣어 주세요.",
      ),
    ).toBeOnTheScreen();
    const hint = "분량을 넣어 주세요. 이 재료는 개 단위입니다.";
    expect(form().getByText(hint)).toBeOnTheScreen();
    await fireEvent.changeText(form().getByLabelText("재료 2 분량"), "1");

    expect(form().queryByText(hint)).toBeNull();
  });
});

describe("F2-26 2번 저장하면 목록에 고친 값, 저장하지 않으면 레시피가 생기지 않는다", () => {
  it("칼로리를 고쳐 저장하면 초안 값과 고친 칼로리가 서버로 가고 목록으로 돌아간다", async () => {
    await sendDraftFrom("/recipes");
    await waitForDraftForm();
    await fireEvent.changeText(form().getByLabelText("칼로리, AI 추정"), "450");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    const body = server.savedRecipeBodies[0] as Record<string, unknown>;
    // F3-15 5번: AI 초안으로 채운 폼은 끼니가 점심·저녁 (design-v3 37.7)
    expect(body).toMatchObject({
      meals: ["lunch", "dinner"],
      name: "닭갈비 + 밥",
      mainProtein: "chicken",
      kcal: "450",
      proteinG: "49",
    });
    expect(body.ingredients).toEqual([
      expect.objectContaining({
        kind: "new",
        name: "닭다리살",
        coupangQuery: "닭다리살 정육",
        nutritionSource: "AI 추정",
      }),
      expect.objectContaining({ kind: "existing", ingredientId: "5" }),
      expect.objectContaining({ kind: "existing", ingredientId: "1" }),
    ]);
    await waitFor(() =>
      expect(screen.queryByTestId("recipe-form-screen")).toBeNull(),
    );
    expect(await screen.findByText("닭갈비 + 밥")).toBeOnTheScreen();
    expect(screen.queryByText("AI 추정")).toBeNull();
  });

  it("저장하지 않고 뒤로 가면 입력 버리기 경고창, 버리면 레시피가 생기지 않는다", async () => {
    await sendDraftFrom("/recipes");
    await waitForDraftForm();
    await act(async () => router.back());

    expect(alert).toHaveBeenCalledWith(
      "입력한 내용을 버릴까요?",
      expect.any(String),
      expect.any(Array),
    );
    await pressAlertButton("버리기");
    await waitFor(() =>
      expect(screen.queryByTestId("recipe-form-screen")).toBeNull(),
    );
    expect(server.savedRecipeBodies).toHaveLength(0);
  });
});

describe("19.2 레시피 탭에 저장하지 않은 폼이 있으면 초안을 열지 않는다", () => {
  it("고친 추가 폼이 있으면 시트가 열린 채 실패 문구, 입력한 글은 남는다", async () => {
    await openUnlockedApp(WEEK, "2026-12-09", "/recipes");
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/new"));
    await fireEvent.changeText(
      await screen.findByLabelText("이름"),
      "쓰던 레시피",
    );
    await openSheet();
    await sendText("닭갈비 추가해 줘");

    expect(
      await screen.findByText(
        "레시피 탭에 저장하지 않은 입력이 있어 초안을 열지 않았습니다. 그 입력을 저장하거나 버린 뒤 다시 보내 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
      "defaultValue",
      "닭갈비 추가해 줘",
    );
    // 시트를 닫으면 쓰던 폼이 그대로다
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(form().getByLabelText("이름")).toHaveProp("value", "쓰던 레시피");
    expect(screen.queryByTestId("recipe-draft-notices")).toBeNull();
  });

  it("고친 것 없는 수정 폼이 열려 있으면 목록으로 돌아간 뒤 초안 폼을 연다 (뒤로 가면 목록)", async () => {
    await openUnlockedApp(WEEK, "2026-12-09", "/recipes");
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    await openSheet();
    await sendText("닭갈비 추가해 줘");
    await waitForDraftForm();

    expect(form().getByLabelText("이름")).toHaveProp("value", "닭갈비 + 밥");
    expect(router.canGoBack()).toBe(true);
    alert.mockImplementation((_title, _message, buttons) => {
      buttons?.find((item) => item.text === "버리기")?.onPress?.();
    });
    await act(async () => router.back());
    await waitFor(() =>
      expect(screen.queryByTestId("recipe-form-screen")).toBeNull(),
    );
  });
});

describe("F2-26 4·5번 글·링크 (19.1, 19.4)", () => {
  it("링크로 온 초안이면 확인 화면이 아니라 폼이 열리고 1인분으로 나눴다는 안내", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: chickenDraft({
        servings: { source: 2, dividedToOne: true },
      }),
    };
    await sendDraftFrom(
      "/recipes",
      "https://www.10000recipe.com/recipe/6835781",
    );
    await waitForDraftForm();

    expect(fake.proposalBodies[0]?.text).toBe(
      "https://www.10000recipe.com/recipe/6835781",
    );
    expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull();
    expect(
      form().getByText(
        "2인분 레시피를 1인분으로 나눴습니다. 분량을 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it.each([
    [
      "link_unreadable",
      "링크의 내용을 읽지 못했습니다. 레시피 글을 복사해 붙여 넣어 주세요.",
    ],
    [
      "timeout",
      "링크의 내용을 읽지 못했습니다. 레시피 글을 복사해 붙여 넣어 주세요.",
    ],
    [
      "unsupported_content",
      "링크의 내용을 읽지 못했습니다. 레시피 글을 복사해 붙여 넣어 주세요.",
    ],
    [
      "blocked_address",
      "이 주소는 열 수 없습니다. 레시피 글을 복사해 붙여 넣어 주세요.",
    ],
    [
      "invalid_url",
      "이 주소는 열 수 없습니다. 레시피 글을 복사해 붙여 넣어 주세요.",
    ],
    [
      "not_a_recipe",
      "이 글에서 재료와 분량을 찾지 못했습니다. 메뉴 이름으로 말하거나 재료가 적힌 글을 붙여 넣어 주세요.",
    ],
  ])(
    "사유 %s: 폼이 열리지 않고 명세 문구, 입력한 글은 남는다",
    async (reason, text) => {
      const link = "https://example.com/recipe";
      fake.proposal = proposalOf(
        [],
        [note(reason as Parameters<typeof note>[0], { quote: link })],
      );
      await sendDraftFrom("/recipes", link);

      const notes = await screen.findAllByTestId("assistant-note");
      expect(within(notes[0] as never).getByText(text)).toBeOnTheScreen();
      expect(screen.queryByTestId("recipe-form-screen")).toBeNull();
      expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
        "defaultValue",
        link,
      );
    },
  );
});
