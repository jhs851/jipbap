import * as Haptics from "expo-haptics";
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { RecipeDraft as AssistantRecipeDraft } from "../../../domain/recipe-draft.ts";
import { writeAssistantDraft } from "../assistant/assistant-draft";
import {
  createAssistantFake,
  installAssistantFake,
} from "../assistant/testing/assistant-fake";
import {
  openSheet,
  openUnlockedApp,
  sendText,
} from "../assistant/testing/open-assistant";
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
const BLANK_LINE =
  "분량이 빈 재료 빠짐: 등심. 분량을 채우기 전까지 이 재료는 계산에 들어가지 않습니다. 채우면 영양 칸을 다시 계산합니다.";
const SEASONING_LINE =
  "양념·기름 빠짐: 김치. 분량이 없는 재료는 계산에 넣지 않았습니다.";
const BLANK_NOTICE =
  "분량이 빈 재료가 있습니다: 등심. 채워야 저장할 수 있습니다.";
const G_HINT = "분량을 넣어 주세요. 이 재료는 g 단위입니다.";

/**
 * 가짜 AI 초안 "닭조림" (F3-69 7-1): 단위 있는 기존 재료의 분량 빔(테스트 재료 등심 g, 100 g당 185 kcal),
 * 분량 없는 김치, 분량 있는 현미밥 1개(영양 값 없음). 서버는 B3-73 칸 blankAmountIngredients를 준다.
 */
function stewDraft(
  notes: Partial<AssistantRecipeDraft["notes"]> = {},
): AssistantRecipeDraft {
  return {
    input: {
      slot: "dinner",
      meals: ["lunch", "dinner"],
      name: "닭조림 + 밥",
      mainProtein: "chicken",
      kcal: 403,
      proteinG: 6,
      carbG: 43,
      fatG: 3,
      ingredients: [
        { kind: "existing", ingredientId: 2, amount: null },
        { kind: "existing", ingredientId: 1, amount: null },
        { kind: "existing", ingredientId: 5, amount: 1 },
      ],
    },
    notes: {
      estimated: true,
      excludedIngredients: [],
      noAmountIngredients: ["등심", "김치"],
      blankAmountIngredients: ["등심"],
      noNutritionIngredients: ["현미밥"],
      newIngredientNames: [],
      unitMismatchIngredients: [],
      sameNameRecipe: null,
      servings: { source: 1, dividedToOne: false },
      skippedOtherRequests: false,
      ...notes,
    },
  };
}

let server: FakeServer;

function openWith(draft: AssistantRecipeDraft) {
  writeAssistantDraft("");
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
  const fake = createAssistantFake();
  fake.proposal = { ok: true, recipeDraft: draft };
  installAssistantFake(fake, server);
}

async function openDraftForm() {
  await openUnlockedApp(WEEK, "2026-12-09", "/recipes");
  await openSheet();
  await sendText("닭조림 추가해 줘");
  await waitFor(() =>
    expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
  );
  await screen.findByTestId("recipe-draft-notices");
}

const form = () => within(screen.getByTestId("recipe-form-screen"));
const sirloinAmount = () => form().getByLabelText("재료 1 분량");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-69 7번 초안 폼의 분량 빔과 분량 없음 가르기 (design-v3 58.7-7)", () => {
  it("7-1·7-2: 연 모양 — 분량이 빈 재료 줄이 양념·기름 줄 위, 맨 위 4b번 줄, 그 분량 칸 아래 칸 표시", async () => {
    openWith(stewDraft());
    await openDraftForm();

    const blank = form().getByText(BLANK_LINE);
    const seasoning = form().getByText(SEASONING_LINE);
    expect(blank).toBeOnTheScreen();
    expect(seasoning).toBeOnTheScreen();
    // 2'번 줄이 2번 줄 위 (그리는 순서)
    const texts = form()
      .getAllByText(/빠짐: /)
      .map((node) => node.props.children);
    expect(texts).toEqual([
      BLANK_LINE,
      SEASONING_LINE,
      "영양 값이 없는 재료 빠짐: 현미밥. 그만큼 직접 더해 주세요.",
    ]);
    expect(form().queryByText(/양념·기름 빠짐: .*등심/)).toBeNull();

    expect(
      within(screen.getByTestId("recipe-draft-notices")).getByText(
        BLANK_NOTICE,
      ),
    ).toBeOnTheScreen();
    expect(form().getByText(G_HINT)).toBeOnTheScreen();
    // 초안 줄은 "채워 주세요" 대신 칸 표시
    expect(sirloinAmount()).not.toHaveProp("placeholder", "채워 주세요");
  });

  it("7-2: 단위가 달라 비운 줄은 4b번 줄에 들지 않고 4'번 줄 그대로", async () => {
    const draft = stewDraft({
      unitMismatchIngredients: ["등심"],
    });
    openWith(draft);
    await openDraftForm();

    expect(form().queryByText(BLANK_NOTICE)).toBeNull();
    expect(
      form().getByText(
        "분량을 비운 재료가 있습니다: 등심. 글의 단위가 앱의 단위와 달라 넣지 못했습니다. 분량을 넣어 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(form().getByText(G_HINT)).toBeOnTheScreen();
    // 2'번 줄은 blankAmountIngredients 그대로 (단위가 달라 비운 줄 포함)
    expect(form().getByText(BLANK_LINE)).toBeOnTheScreen();
  });

  it("7-3: 150을 넣고 완료하면 다시 계산 — 결과 줄, 칸 아래 칼로리 전 → 후, AI 추정 알약·2'·4b·칸 표시가 사라진다", async () => {
    openWith(stewDraft());
    await openDraftForm();
    expect(form().getByLabelText("칼로리, AI 추정")).toHaveProp("value", "403");

    await fireEvent.changeText(sirloinAmount(), "150");
    // 칸 표시와 4b번 줄은 값을 넣으면 바로 사라진다
    expect(form().queryByText(G_HINT)).toBeNull();
    expect(form().queryByText(BLANK_NOTICE)).toBeNull();
    await fireEvent(sirloinAmount(), "blur");

    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(server.estimateBodies[0]).toContainEqual(
      expect.objectContaining({
        ingredientId: "2",
        amount: "150",
        amountBlank: true,
      }),
    );
    const notice = within(await screen.findByTestId("refill-notice"));
    // 등심 185 kcal/100 g × 1.5 = 277.5 → 278
    expect(
      notice.getByText("영양 칸을 다시 계산했습니다: 칼로리 403 → 278 kcal"),
    ).toBeOnTheScreen();
    expect(
      form().getByText(
        "분량을 채워 영양 칸을 다시 계산했습니다. 저장해야 반영됩니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().getByLabelText("칼로리")).toHaveProp("value", "278");
    expect(form().queryByLabelText("칼로리, AI 추정")).toBeNull();
    expect(form().queryByText(BLANK_LINE)).toBeNull();
    expect(form().getByText(SEASONING_LINE)).toBeOnTheScreen();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("7-5: 초안 폼의 재료로 계산도 분량 빈 줄을 amountBlank로 보내 2'번 줄에 보인다", async () => {
    openWith(stewDraft());
    await openDraftForm();
    await fireEvent.press(form().getByRole("button", { name: "재료로 계산" }));

    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(server.estimateBodies[0]).toContainEqual(
      expect.objectContaining({ ingredientId: "2", amountBlank: true }),
    );
    expect(await form().findByText(BLANK_LINE)).toBeOnTheScreen();
    expect(form().getByText(SEASONING_LINE)).toBeOnTheScreen();
    expect(screen.queryByTestId("refill-notice")).toBeNull();
  });

  it("7-6: 서버가 blankAmountIngredients를 주지 않으면 지금 모양 — 2'·4b·칸 표시·자동 계산 없음", async () => {
    const draft = stewDraft();
    delete draft.notes.blankAmountIngredients;
    openWith(draft);
    await openDraftForm();

    expect(
      form().getByText(
        "양념·기름 빠짐: 등심, 김치. 분량이 없는 재료는 계산에 넣지 않았습니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(/분량이 빈 재료/)).toBeNull();
    expect(form().queryByText(G_HINT)).toBeNull();

    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");
    expect(server.estimateBodies).toHaveLength(0);
  });

  it("7-6: 서버 칸이 없어도 단위가 달라 비운 줄은 칸 표시와 자동 계산", async () => {
    const draft = stewDraft({ unitMismatchIngredients: ["등심"] });
    delete draft.notes.blankAmountIngredients;
    openWith(draft);
    server.estimateWithoutBlank = true;
    await openDraftForm();

    expect(form().getByText(G_HINT)).toBeOnTheScreen();
    expect(form().queryByText(BLANK_NOTICE)).toBeNull();
    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");
    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(
      await screen.findByText(
        "영양 칸을 다시 계산했습니다: 칼로리 403 → 278 kcal",
      ),
    ).toBeOnTheScreen();
  });

  it("7-7: 다시 계산 실패면 칸 아래 실패 줄과 진동 error, 넣은 150은 남는다", async () => {
    openWith(stewDraft());
    await openDraftForm();
    server.failEstimate = true;
    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");

    expect(
      await within(await screen.findByTestId("refill-notice")).findByText(
        "영양 칸을 다시 계산하지 못했습니다. 위 영양 묶음의 '재료로 계산'을 눌러 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
    expect(sirloinAmount()).toHaveProp("value", "150");
  });

  it("새 재료(단위 있음)가 분량 없이 오면 칸 표시가 붙고 재료로 계산에 amountBlank로 간다 (api-v3 17.3 (가))", async () => {
    const draft = stewDraft({
      noAmountIngredients: ["올리고당", "김치"],
      blankAmountIngredients: ["올리고당"],
      newIngredientNames: ["올리고당"],
    });
    draft.input.ingredients = [
      {
        kind: "new",
        name: "올리고당",
        category: "veg_seasoning",
        unit: "ml",
        coupangQuery: "올리고당",
        amount: null,
        nutrition: { kcal: 3, proteinG: 0, carbG: 0.75, fatG: 0 },
        nutritionSource: "AI 추정",
      },
      { kind: "existing", ingredientId: 1, amount: null },
    ];
    openWith(draft);
    await openDraftForm();

    expect(
      form().getByText("분량을 넣어 주세요. 이 재료는 ml 단위입니다."),
    ).toBeOnTheScreen();
    expect(
      form().getByText(
        "분량이 빈 재료가 있습니다: 올리고당. 채워야 저장할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(form().getByRole("button", { name: "재료로 계산" }));
    await waitFor(() => expect(server.estimateBodies).toHaveLength(1));
    expect(server.estimateBodies[0]).toContainEqual(
      expect.objectContaining({
        kind: "new",
        name: "올리고당",
        amountBlank: true,
      }),
    );
  });
});

const LARGE_LINE =
  "한 끼 분량보다 많을 수 있음: 1,102 kcal. 여러 인분의 분량이 그대로 들어왔을 수 있습니다. 재료 분량이 1인분인지 확인해 주세요.";

/** 가짜 AI 초안 "닭조림" 한 끼 1,102 kcal (F3-69 8-1, api-v3 16.5): 인분 없음, 서버가 largeForOneMeal을 준다 */
function largeStewDraft(
  notes: Partial<AssistantRecipeDraft["notes"]> = {},
): AssistantRecipeDraft {
  const draft = stewDraft({
    servings: { source: null, dividedToOne: false },
    largeForOneMeal: true,
    ...notes,
  });
  draft.input.kcal = 1102;
  return draft;
}

/** 영양 묶음 결과 줄 글자를 그린 순서대로 */
function resultTexts(): string[] {
  return (
    form()
      .getAllByText(
        /^(한 끼 분량보다|분량이 빈 재료 빠짐|양념·기름 빠짐|영양 값이 없는 재료 빠짐|재료로 계산해 칸을|계산할 수 있는)/,
      )
      // 보이는 글자의 줄 바꿈 금지 문자(U+2060, NoticeLine)는 빼고 원래 문자열로 견준다 (58.12 3차 fe 1번)
      .map((node) => String(node.props.children).replace(/\u2060/g, ""))
  );
}

describe("F3-69 8번 초안 한 끼 칼로리 큼 (design-v3 58.7-8, v2 15.3 1''번)", () => {
  it("8-1·8-4: 연 모양 — 칼로리 칸 1102 그대로, 1''번 줄이 쉼표 표기로 빠진 재료 줄(2'·2·3) 위", async () => {
    openWith(largeStewDraft());
    await openDraftForm();

    expect(form().getByLabelText("칼로리, AI 추정")).toHaveProp(
      "value",
      "1102",
    );
    expect(resultTexts()).toEqual([
      LARGE_LINE,
      BLANK_LINE,
      SEASONING_LINE,
      "영양 값이 없는 재료 빠짐: 현미밥. 그만큼 직접 더해 주세요.",
    ]);
    // 맨 위 알림 줄 자리에는 두지 않는다 (3'번 인분 없음 줄은 그대로)
    const top = within(screen.getByTestId("recipe-draft-notices"));
    expect(top.queryByText(LARGE_LINE)).toBeNull();
    expect(
      top.getByText(
        "몇 인분인지 알 수 없어 분량을 그대로 두었습니다. 1인분이 맞는지 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("8-2: 칼로리 칸을 고치면 사라지고 초안 값으로 돌아오면 다시 보인다. 재료를 바꿔도 남는다", async () => {
    openWith(largeStewDraft());
    await openDraftForm();

    await fireEvent.changeText(form().getByLabelText("칼로리, AI 추정"), "900");
    expect(form().queryByText(LARGE_LINE)).toBeNull();
    await fireEvent.changeText(form().getByLabelText("칼로리"), "1102");
    expect(form().getByText(LARGE_LINE)).toBeOnTheScreen();

    // 재료(분량)를 바꿔도 칼로리 칸이 그대로면 남는다 (2'번 줄은 사라진다)
    await fireEvent.changeText(form().getByLabelText("재료 3 분량"), "2");
    expect(form().getByText(LARGE_LINE)).toBeOnTheScreen();
    expect(form().queryByText(BLANK_LINE)).toBeNull();
  });

  it("8-2: 두 끼 분량을 켜면 사라지고 끄면 다시 보인다", async () => {
    openWith(largeStewDraft());
    await openDraftForm();

    await fireEvent(form().getByLabelText("두 끼 분량"), "valueChange", true);
    expect(form().queryByText(LARGE_LINE)).toBeNull();
    await fireEvent(form().getByLabelText("두 끼 분량"), "valueChange", false);
    expect(form().getByText(LARGE_LINE)).toBeOnTheScreen();
  });

  it("8-2: 계산으로 칸이 바뀌면 사라지고, 되돌리기로 1,102로 돌아오면 다시 보인다", async () => {
    openWith(largeStewDraft());
    await openDraftForm();

    // 분량을 채워 저절로 다시 계산 (58.7-5 4번): 1102 → 278
    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");
    await screen.findByTestId("refill-notice");
    expect(form().getByLabelText("칼로리")).toHaveProp("value", "278");
    expect(form().queryByText(LARGE_LINE)).toBeNull();

    await fireEvent.press(form().getByRole("button", { name: "되돌리기" }));
    expect(form().getByLabelText(/^칼로리/)).toHaveProp("value", "1102");
    expect(form().getByText(LARGE_LINE)).toBeOnTheScreen();
  });

  it("19.3 되돌리기 뒤의 알약: 계산 → 되돌리기면 네 칸 알약·꼬리말·VoiceOver 이름이 계산 직전 상태로", async () => {
    openWith(largeStewDraft());
    await openDraftForm();
    const footer = /재료와 분량은 AI가 골랐고, 네 칸은 그 재료로 계산했습니다./;
    for (const name of ["칼로리", "단백질", "탄수화물", "지방"])
      expect(form().getByLabelText(`${name}, AI 추정`)).toBeOnTheScreen();

    // 계산할 수 있는 재료는 분량 빈 등심뿐이라, 분량을 채워 같은 계산을 돌린다 (58.7-5 4번, 1번 줄과 되돌리기는 같다)
    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");
    await screen.findByTestId("refill-notice");
    // 주 단백질·새 재료 출처의 AI 추정은 계산과 상관없어 네 칸 이름으로 본다
    for (const name of ["칼로리", "단백질", "탄수화물", "지방"])
      expect(form().queryByLabelText(`${name}, AI 추정`)).toBeNull();
    expect(form().getByLabelText("칼로리")).toHaveProp("value", "278");
    expect(form().queryByText(footer)).toBeNull();

    await fireEvent.press(form().getByRole("button", { name: "되돌리기" }));
    for (const name of ["칼로리", "단백질", "탄수화물", "지방"])
      expect(form().getByLabelText(`${name}, AI 추정`)).toBeOnTheScreen();
    expect(form().getByLabelText("칼로리, AI 추정")).toHaveProp(
      "value",
      "1102",
    );
    expect(form().getByText(footer)).toBeOnTheScreen();
  });

  it("19.3 되돌리기 뒤의 알약: 칼로리만 손으로 고친 뒤 계산 → 되돌리기면 칼로리 칸만 알약이 없다", async () => {
    openWith(largeStewDraft());
    await openDraftForm();
    await fireEvent.changeText(form().getByLabelText("칼로리, AI 추정"), "900");

    await fireEvent.changeText(sirloinAmount(), "150");
    await fireEvent(sirloinAmount(), "blur");
    await screen.findByTestId("refill-notice");
    for (const name of ["칼로리", "단백질", "탄수화물", "지방"])
      expect(form().queryByLabelText(`${name}, AI 추정`)).toBeNull();
    await fireEvent.press(form().getByRole("button", { name: "되돌리기" }));

    expect(form().getByLabelText("칼로리")).toHaveProp("value", "900");
    for (const name of ["단백질", "탄수화물", "지방"])
      expect(form().getByLabelText(`${name}, AI 추정`)).toBeOnTheScreen();
    // 알약이 하나라도 돌아오면 묶음 꼬리말도 다시 보인다 (19.3 "되돌리기 뒤의 알약", design-v3 58.12 4차 3번)
    expect(
      form().getByText(
        /재료와 분량은 AI가 골랐고, 네 칸은 그 재료로 계산했습니다./,
      ),
    ).toBeOnTheScreen();
  });

  it("8-3: largeForOneMeal이 false이거나 칸이 없으면 줄이 없고 나머지는 그대로", async () => {
    openWith(largeStewDraft({ largeForOneMeal: false }));
    await openDraftForm();
    expect(form().queryByText(/한 끼 분량보다/)).toBeNull();
    expect(form().getByText(BLANK_LINE)).toBeOnTheScreen();
  });

  it("8-3: 칸이 없는 응답(B3-58 고침 전 서버)", async () => {
    const draft = largeStewDraft();
    delete draft.notes.largeForOneMeal;
    openWith(draft);
    await openDraftForm();
    expect(form().queryByText(/한 끼 분량보다/)).toBeNull();
    expect(form().getByText(SEASONING_LINE)).toBeOnTheScreen();
  });
});
