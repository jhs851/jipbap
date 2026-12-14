import { router } from "expo-router";
import {
  act,
  cleanup,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert, AppState, type AppStateStatus, Linking } from "react-native";
import type { RecipeFormToolbar } from "../recipes/recipe-form-toolbar";
import {
  exampleIngredients,
  exampleRecipes,
} from "../recipes/testing/recipe-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { nativeAvailability } from "../ui/native-availability";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { cameraGranted, takePhoto } from "./take-photo";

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
  nativeAvailability: { symbols: false, expoUi: false, photoFill: true },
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
// 카메라·사진 고르기·줄이기는 네이티브라 테스트에서는 결과만 정한다 (실제 사진은 1월 시뮬레이터 빌드, stack-v2 F.15.5)
jest.mock("./take-photo", () => ({
  takePhoto: jest.fn(),
  cameraGranted: jest.fn(async () => false),
}));
jest.mock("../recipes/recipe-form-toolbar", () => {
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

const showOptionsSheetMock = jest.mocked(showOptionsSheet);
const takePhotoMock = jest.mocked(takePhoto);
const cameraGrantedMock = jest.mocked(cameraGranted);
const availability = nativeAvailability as { photoFill: boolean };

/** 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

/** 사진 액션 시트가 열린 횟수 (목록 고르기도 같은 시트 함수를 쓴다) */
const photoSheets = () =>
  showOptionsSheetMock.mock.calls.filter(
    ([labels]) => labels[0] === "사진 찍기",
  );

const APP_DIR = "./src/app";
const PHOTO = "anBlZy1waG90bw==";
const FILLED =
  "사진에서 읽어 영양 칸을 채웠습니다. 포장지와 같은지 확인하고 저장해 주세요.";
let server: FakeServer;
let alert: jest.SpiedFunction<typeof Alert.alert>;

/** api-v3 15.3 예시: 표 "1회 제공량(1스쿱 30 g)" 120 kcal·탄수 3·단백질 24·지방 1.5 */
const READ = { kcal: 120, proteinG: 24, carbG: 3, fatG: 1.5 };
const LABEL = {
  text: "1회 제공량(1스쿱 30 g)",
  weight: { amount: 30, unit: "g" },
  count: { amount: 1, unit: "스쿱" },
};
const converted = {
  status: 200,
  body: {
    ok: true,
    result: "read",
    read: READ,
    label: LABEL,
    ingredientBasis: { amount: 100, unit: "g" },
    conversion: "converted",
    values: { kcal: 400, proteinG: 80, carbG: 10, fatG: 5 },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  showOptionsSheetMock.mockReset();
  cameraGrantedMock.mockResolvedValue(false);
  availability.photoFill = true;
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  takePhotoMock.mockResolvedValue({ kind: "photo", base64: PHOTO });
  server = createFakeServer("2026-12-02");
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  server.photoReplies = [converted];
  installFakeServer(server);
});

afterEach(() => alert.mockRestore());

const form = () => within(screen.getByTestId("recipe-form-screen"));
const field = (label: string) =>
  screen.getByLabelText(`재료 1 100 g당 ${label}`);

/** 추가 폼을 열고 새 재료 줄을 만든다. unit을 주면 그 단위를 고른다 */
async function openNewIngredient(unit: string | null = "g") {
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
    "단백질 파우더",
  );
  if (unit !== null) {
    pickNext(unit);
    await fireEvent.press(screen.getByRole("button", { name: /^재료 1 단위/ }));
  }
}

/** 사진으로 채우기 → 액션 시트에서 고름 */
async function fillFromPhoto(source = "사진에서 고르기") {
  pickNext(source);
  await fireEvent.press(
    screen.getByRole("button", { name: "사진으로 채우기" }),
  );
}

describe("F3-65 사진으로 채우기 칸 (design-v3 60.1)", () => {
  it("사진 모듈이 없는 빌드(빌드 8·지금 시뮬레이터 앱)에서는 칸이 없다 (stack-v2 F.15.5)", async () => {
    availability.photoFill = false;
    await openNewIngredient();
    expect(screen.getByLabelText("재료 1 100 g당 칼로리")).toBeOnTheScreen();
    expect(screen.queryByTestId("photo-fill-cell")).toBeNull();
  });

  it("단위를 고르기 전에는 누를 수 없고 안내가 보인다. 분량 없음이면 칸이 없다", async () => {
    await openNewIngredient(null);
    expect(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    ).toBeDisabled();
    expect(form().getByText("단위를 고르면 쓸 수 있습니다.")).toBeOnTheScreen();
    pickNext("분량 없음");
    await fireEvent.press(screen.getByRole("button", { name: /^재료 1 단위/ }));
    expect(screen.queryByTestId("photo-fill-cell")).toBeNull();
  });

  it("AI 꺼짐이면 글자로 꺼짐을 알리고, 누르면 경고창만 뜬다", async () => {
    server.me = { ...server.me, aiEnabled: false };
    await openNewIngredient();
    const cell = await screen.findByRole("button", {
      name: "사진으로 채우기, 꺼짐",
    });
    expect(within(cell).getByText("사진으로 채우기 · 꺼짐")).toBeOnTheScreen();
    await fireEvent.press(cell);
    expect(alert).toHaveBeenCalledWith(
      "사진으로 채우기가 꺼져 있습니다",
      "AI 기능은 심바가 켜 준 사람만 쓸 수 있습니다. 쓰고 싶으면 심바에게 요청해 주세요. 영양 값은 포장지를 보고 직접 넣을 수 있습니다.",
      [{ text: "확인" }],
    );
    expect(photoSheets()).toHaveLength(0);
  });
});

describe("F3-65 1번 찍기·고르기로 읽어 폼에 채움 (60.2·60.4)", () => {
  it("액션 시트는 사진 찍기·사진에서 고르기 둘이고, 고르면 JPEG를 재료 단위와 함께 보낸다", async () => {
    await openNewIngredient();
    await fillFromPhoto();
    expect(photoSheets()[0]?.[0]).toEqual(["사진 찍기", "사진에서 고르기"]);
    expect(takePhotoMock).toHaveBeenCalledWith("library");
    await screen.findByText(FILLED);
    expect(server.photoBodies).toEqual([
      { unit: "g", photo: { mediaType: "image/jpeg", base64: PHOTO } },
    ]);
  });

  it("바꿔 넣음: 네 칸·출처를 바로 바꾸고, 완료 줄·기준 줄·읽은 값 줄. 사람이 고쳐 저장할 수 있다", async () => {
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "999");
    await fillFromPhoto();
    await screen.findByText(FILLED);
    expect(field("칼로리")).toHaveDisplayValue("400");
    expect(field("단백질")).toHaveDisplayValue("80");
    expect(field("탄수화물")).toHaveDisplayValue("10");
    expect(field("지방")).toHaveDisplayValue("5");
    expect(screen.getByLabelText("재료 1 영양 출처")).toHaveDisplayValue(
      "제품 포장 표기",
    );
    expect(
      form().getByText(
        "포장지 표는 1회 제공량(1스쿱 30 g)당입니다. 100 g당으로 바꿔 넣었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().getByText(
        "읽은 값: 120 kcal · 단백질 24 g · 탄수 3 g · 지방 1.5 g",
      ),
    ).toBeOnTheScreen();

    // 손으로 고치면 완료 줄과 되돌리기는 사라지고 기준 줄은 남는다
    await fireEvent.changeText(field("지방"), "5.5");
    expect(form().queryByText(FILLED)).toBeNull();
    expect(form().queryByRole("button", { name: "되돌리기" })).toBeNull();
    expect(form().getByText(/100 g당으로 바꿔 넣었습니다/)).toBeOnTheScreen();

    await fireEvent.changeText(form().getByLabelText("이름"), "프로틴 셰이크");
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "30");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "new",
          name: "단백질 파우더",
          unit: "g",
          // 폼은 입력한 글자 그대로 보낸다 (서버가 숫자로 읽는다)
          nutrition: { kcal: "400", proteinG: "80", carbG: "10", fatG: "5.5" },
          nutritionSource: "제품 포장 표기",
        },
      ],
    });
  });

  it("같은 낱개 기준(스쿱)과 같은 무게 기준(100 g)의 기준 줄", async () => {
    server.photoReplies = [
      {
        status: 200,
        body: {
          ...converted.body,
          ingredientBasis: { amount: 1, unit: "스쿱" },
          conversion: "same",
          values: READ,
        },
      },
    ];
    await openNewIngredient("스쿱");
    await fillFromPhoto();
    expect(
      await screen.findByText(
        "포장지 표는 1회 제공량(1스쿱 30 g)당입니다. 1스쿱당 값을 그대로 넣었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("재료 1 1스쿱당 지방")).toHaveDisplayValue(
      "1.5",
    );

    server.photoReplies = [
      {
        status: 200,
        body: {
          ...converted.body,
          label: {
            text: "100 g",
            weight: { amount: 100, unit: "g" },
            count: null,
          },
          ingredientBasis: { amount: 100, unit: "g" },
          conversion: "same",
          values: READ,
        },
      },
    ];
    pickNext("g");
    await fireEvent.press(screen.getByRole("button", { name: /^재료 1 단위/ }));
    await fillFromPhoto();
    expect(
      await screen.findByText("포장지 표도 100 g당이라 그대로 넣었습니다."),
    ).toBeOnTheScreen();
  });

  it("되돌리기: 네 칸·출처가 사진 전 값으로 돌아가고 줄이 사라진다", async () => {
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "100");
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 영양 출처"),
      "내 메모",
    );
    await fillFromPhoto();
    await screen.findByText(FILLED);
    await fireEvent.press(form().getByRole("button", { name: "되돌리기" }));
    expect(field("칼로리")).toHaveDisplayValue("100");
    expect(field("단백질")).toHaveDisplayValue("");
    expect(screen.getByLabelText("재료 1 영양 출처")).toHaveDisplayValue(
      "내 메모",
    );
    expect(form().queryByText(FILLED)).toBeNull();
    expect(form().queryByText(/바꿔 넣었습니다/)).toBeNull();
  });

  it("채운 뒤 단위를 바꾸면 기준 줄 대신 단위 알림, 칸 값은 그대로", async () => {
    await openNewIngredient();
    await fillFromPhoto();
    await screen.findByText(FILLED);
    pickNext("개");
    await fireEvent.press(screen.getByRole("button", { name: /^재료 1 단위/ }));
    expect(
      form().getByText(
        "단위를 바꿔 영양 칸의 기준이 100 g당에서 1개당으로 달라졌습니다. 다시 사진으로 채우거나 값을 고쳐 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(FILLED)).toBeNull();
    expect(screen.getByLabelText("재료 1 1개당 칼로리")).toHaveDisplayValue(
      "400",
    );
    // 네 칸을 고치면 사라진다
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 1개당 칼로리"),
      "120",
    );
    expect(form().queryByText(/단위를 바꿔 영양 칸의 기준이/)).toBeNull();
  });
});

describe("F3-65 2번 읽지 못함·실패: 폼 값을 지우지 않는다 (60.5)", () => {
  const cases: [
    string,
    FakeServer["photoReplies"][number],
    string,
    string | null,
  ][] = [
    [
      "표가 아님·흐림·잘림",
      { status: 200, body: { ok: false, reason: "unreadable" } },
      "영양성분표를 읽지 못했습니다. 표 전체가 밝고 반듯하게 나오도록 다시 찍어 주세요.",
      null,
    ],
    [
      "일부만 읽음",
      {
        status: 200,
        body: {
          ok: true,
          result: "partial",
          read: { kcal: 120, proteinG: 24, carbG: null, fatG: null },
        },
      },
      "열량·탄수화물·단백질·지방 네 값을 모두 읽지 못해 채우지 않았습니다. 표 전체가 나오게 다시 찍거나 직접 넣어 주세요.",
      "읽은 값: 120 kcal · 단백질 24 g",
    ],
    [
      "사진을 보낼 수 없음",
      { status: 200, body: { ok: false, reason: "photo_unsupported" } },
      "이 사진은 보낼 수 없습니다. 다른 사진을 찍거나 골라 주세요.",
      null,
    ],
    [
      "본문 한도 넘음 (413)",
      { status: 413, body: { ok: false, reason: "payload_too_large" } },
      "이 사진은 보낼 수 없습니다. 다른 사진을 찍거나 골라 주세요.",
      null,
    ],
    [
      "서버에 닿지 못함",
      "network",
      "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      null,
    ],
    [
      "AI 실패",
      { status: 200, body: { ok: false, reason: "ai_failed" } },
      "사진을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      null,
    ],
  ];
  it.each(cases)("%s", async (_name, reply, text, detail) => {
    server.photoReplies = [reply];
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "77");
    await fillFromPhoto();
    expect(await screen.findByText(text)).toBeOnTheScreen();
    if (detail !== null) expect(form().getByText(detail)).toBeOnTheScreen();
    expect(field("칼로리")).toHaveDisplayValue("77");
    // 그 묶음의 칸을 고치면 사라진다
    await fireEvent.changeText(field("단백질"), "1");
    expect(form().queryByText(text)).toBeNull();
  });

  it("기준을 바꿀 수 없음: 표가 g 기준이면 g 권유, ml이면 ml 권유, 낱개끼리면 앞 문장만", async () => {
    const notConvertible = (
      fillableUnit: "g" | "ml" | null,
      labelText: string,
    ) => ({
      status: 200,
      body: {
        ok: true,
        result: "read",
        read: READ,
        label: { text: labelText, weight: null, count: null },
        ingredientBasis: { amount: 1, unit: "개" },
        conversion: "not_convertible",
        values: null,
        fillableUnit,
      },
    });
    server.photoReplies = [
      notConvertible("g", "100 g"),
      notConvertible("ml", "100 ml"),
      notConvertible(null, "1봉"),
    ];
    await openNewIngredient("개");
    await fillFromPhoto();
    expect(
      await screen.findByText(
        "포장지 표는 100 g당이라 1개당으로 바꿀 수 없어 채우지 않았습니다. 1개의 무게를 알면 직접 계산해 넣거나, 단위를 g으로 고르면 채울 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().getByText(/^읽은 값: 120 kcal/)).toBeOnTheScreen();
    expect(screen.getByLabelText("재료 1 1개당 칼로리")).toHaveDisplayValue("");
    await fillFromPhoto();
    expect(
      await screen.findByText(
        "포장지 표는 100 ml당이라 1개당으로 바꿀 수 없어 채우지 않았습니다. 단위를 ml로 고르면 채울 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    await fillFromPhoto();
    expect(
      await screen.findByText(
        "포장지 표는 1봉당이라 1개당으로 바꿀 수 없어 채우지 않았습니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("그사이 AI가 꺼짐: 실패 줄, /api/me를 다시 읽어 칸이 꺼짐 모양", async () => {
    server.photoReplies = [
      { status: 403, body: { ok: false, reason: "ai_disabled" } },
    ];
    await openNewIngredient();
    server.me = { ...server.me, aiEnabled: false };
    await fillFromPhoto();
    expect(
      await screen.findByText(
        "심바가 AI를 꺼서 사진을 읽지 못했습니다. 영양 값은 직접 넣을 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: "사진으로 채우기, 꺼짐" }),
    ).toBeOnTheScreen();
  });
});

describe("F3-65 읽는 중 (60.3)", () => {
  it("읽는 동안 그 묶음의 칸·저장을 막고, 그만두기면 요청을 버리고 폼 값은 그대로다", async () => {
    let release = () => {};
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "50");
    server.hold = new Promise((resolve) => {
      release = () => resolve();
    });
    await fillFromPhoto();
    expect(await form().findByText("사진을 읽는 중…")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeDisabled();
    expect(field("칼로리")).not.toBeEnabled();
    await fireEvent.press(form().getByRole("button", { name: "그만두기" }));
    expect(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeEnabled();
    server.hold = null;
    await act(async () => release());
    expect(field("칼로리")).toHaveDisplayValue("50");
    expect(form().queryByText(FILLED)).toBeNull();
  });

  it("5초가 지나도 읽는 중이면 글자와 읽기 이름이 '조금 더 걸립니다'로 바뀐다 (그 전에는 그대로)", async () => {
    let release = () => {};
    await openNewIngredient();
    server.hold = new Promise((resolve) => {
      release = () => resolve();
    });
    // 읽기 시작 때 거는 5초 타이머(use-photo-fill LONG_AFTER_MS)를 가짜 시계로 넘긴다
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      await fillFromPhoto();
      expect(await form().findByText("사진을 읽는 중…")).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTime(4999));
      expect(form().getByText("사진을 읽는 중…")).toBeOnTheScreen();
      expect(
        form().queryByText("사진을 읽는 중… 조금 더 걸립니다."),
      ).toBeNull();
      await act(async () => jest.advanceTimersByTime(1));
      expect(
        form().getByText("사진을 읽는 중… 조금 더 걸립니다."),
      ).toBeOnTheScreen();
      expect(
        form().getByLabelText("사진을 읽는 중… 조금 더 걸립니다."),
      ).toBeOnTheScreen();
      expect(form().queryByText("사진을 읽는 중…")).toBeNull();
      expect(screen.getByRole("button", { name: "막대 저장" })).toBeDisabled();
      // 읽기가 끝나면 줄이 사라지고 결과 줄
      server.hold = null;
      await act(async () => release());
      expect(await form().findByText(FILLED)).toBeOnTheScreen();
      expect(
        form().queryByText("사진을 읽는 중… 조금 더 걸립니다."),
      ).toBeNull();
      // 가짜 시계인 채로 화면을 내리고 남은 타이머를 버린다. 진짜 시계로 내리면 캐시 정리 타이머(TanStack gcTime 5분)가
      // 남아 이 파일만 돌릴 때 jest가 5분 동안 끝나지 않았다
      await cleanup();
      jest.clearAllTimers();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("F3-65 동의 (60.1, 60.5)", () => {
  it("동의 전이면 동의 시트 → 동의하면 시트가 닫히고 액션 시트가 뜬다", async () => {
    server.me = {
      ...server.me,
      aiConsent: { required: true, version: "2026-12-01", agreedVersion: null },
    };
    await openNewIngredient();
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    const sheet = await screen.findByTestId("ai-consent-sheet");
    expect(photoSheets()).toHaveLength(0);
    pickNext("사진에서 고르기");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: "동의하고 쓰기" }),
    );
    await screen.findByText(FILLED);
    expect(server.aiConsentVersions).toHaveLength(1);
  });

  it("동의하지 않음이면 폼으로 돌아가고 사진을 보내지 않는다", async () => {
    server.me = {
      ...server.me,
      aiConsent: { required: true, version: "2026-12-01", agreedVersion: null },
    };
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "12");
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    const sheet = await screen.findByTestId("ai-consent-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: "동의하지 않음" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("ai-consent-sheet")).toBeNull(),
    );
    expect(field("칼로리")).toHaveDisplayValue("12");
    expect(photoSheets()).toHaveLength(0);
    expect(server.photoBodies).toHaveLength(0);
  });

  it("보낸 뒤 동의 없음(다른 기기에서 거둠): 줄 없이 동의 시트, 동의하면 같은 사진을 다시 보낸다", async () => {
    server.photoReplies = [
      { status: 403, body: { ok: false, reason: "ai_consent_required" } },
      converted,
    ];
    await openNewIngredient();
    await fillFromPhoto();
    const sheet = await screen.findByTestId("ai-consent-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: "동의하고 쓰기" }),
    );
    await screen.findByText(FILLED);
    expect(takePhotoMock).toHaveBeenCalledTimes(1);
    expect(server.photoBodies.map((body) => body.photo.base64)).toEqual([
      PHOTO,
      PHOTO,
    ]);
  });
});

describe("F3-68 카메라 권한 (60.8)", () => {
  it("거부면 카메라 대신 알림 줄과 아이폰 설정 열기, 돌아와 허용이면 줄이 사라진다", async () => {
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue();
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        listeners.push(listener as (state: AppStateStatus) => void);
        return { remove: () => {} };
      });
    takePhotoMock.mockResolvedValueOnce({ kind: "camera_denied" });
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "33");
    await fillFromPhoto("사진 찍기");
    expect(takePhotoMock).toHaveBeenCalledWith("camera");
    const text =
      "카메라 권한이 꺼져 있어 찍을 수 없습니다. 사진에서 고르기는 쓸 수 있습니다.";
    expect(await form().findByText(text)).toBeOnTheScreen();
    expect(server.photoBodies).toHaveLength(0);
    expect(field("칼로리")).toHaveDisplayValue("33");
    await fireEvent.press(
      form().getByRole("button", { name: "아이폰 설정 열기" }),
    );
    expect(openSettings).toHaveBeenCalledTimes(1);

    cameraGrantedMock.mockResolvedValue(true);
    await act(async () => {
      for (const listener of listeners) listener("active");
    });
    await waitFor(() => expect(form().queryByText(text)).toBeNull());

    // 사진에서 고르기는 카메라 권한과 상관없이 된다
    await fillFromPhoto();
    await screen.findByText(FILLED);
  });

  it("카메라가 없는 기기(시뮬레이터)면 안내 줄", async () => {
    takePhotoMock.mockResolvedValueOnce({ kind: "no_camera" });
    await openNewIngredient();
    await fillFromPhoto("사진 찍기");
    expect(
      await form().findByText(
        "이 기기에서는 카메라를 쓸 수 없습니다. 사진에서 고르기를 써 주세요.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-67 2번 옛 버전(2026-12-07)에만 동의한 계정의 다시 동의 판 1 (design-v3 60.7)", () => {
  function oldConsentOnly() {
    server.me = {
      ...server.me,
      aiConsent: {
        required: false,
        version: "2026-12-07",
        agreedVersion: "2026-12-07",
      },
    };
  }

  it("사진으로 채우기를 처음 누르면 판 1 → 동의하고 계속 → 새 버전으로 기록되고 액션 시트", async () => {
    oldConsentOnly();
    await openNewIngredient();
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(
      sheet.getByText("AI 사용 동의 내용이 바뀌었습니다"),
    ).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "사진으로 영양 채우기가 생겨 보내는 것에 포장지 영양성분표 사진이 더해졌습니다. 사진을 보내려면 바뀐 내용에 다시 동의해 주세요. 말로 시키기는 지금처럼 쓸 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.getByText("바뀐 것")).toBeOnTheScreen();
    expect(photoSheets()).toHaveLength(0);
    pickNext("사진에서 고르기");
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 계속" }));
    await screen.findByText(FILLED);
    expect(server.aiConsentVersions).toEqual(["2026-12-11"]);
  });

  it("거절하면 폼으로 돌아가고 사진을 보내지 않는다. 다시 누르면 다시 나온다", async () => {
    oldConsentOnly();
    await openNewIngredient();
    await fireEvent.changeText(field("칼로리"), "40");
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    let sheet = within(await screen.findByTestId("ai-consent-sheet"));
    await fireEvent.press(sheet.getByRole("button", { name: "동의하지 않음" }));
    await waitFor(() =>
      expect(screen.queryByTestId("ai-consent-sheet")).toBeNull(),
    );
    expect(field("칼로리")).toHaveDisplayValue("40");
    expect(photoSheets()).toHaveLength(0);
    expect(server.photoBodies).toHaveLength(0);
    expect(server.aiConsentVersions).toEqual([]);
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(
      sheet.getByText("AI 사용 동의 내용이 바뀌었습니다"),
    ).toBeOnTheScreen();
  });

  it("앱이 미리 몰랐으면(agreedVersion 없는 응답) 서버 거절 ai_reconsent_required로 판 1, 동의하면 같은 사진을 다시 보낸다", async () => {
    server.photoReplies = [
      { status: 403, body: { ok: false, reason: "ai_reconsent_required" } },
      converted,
    ];
    await openNewIngredient();
    await fillFromPhoto();
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(
      sheet.getByText("AI 사용 동의 내용이 바뀌었습니다"),
    ).toBeOnTheScreen();
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 계속" }));
    await screen.findByText(FILLED);
    expect(server.photoBodies.map((body) => body.photo.base64)).toEqual([
      PHOTO,
      PHOTO,
    ]);
  });

  it("B3-71 3단계 뒤(required + 동의한 버전 있음)에는 판 2, 주 버튼은 동의하고 쓰기", async () => {
    server.me = {
      ...server.me,
      aiConsent: {
        required: true,
        version: "2026-12-11",
        agreedVersion: "2026-12-07",
      },
    };
    await openNewIngredient();
    await fireEvent.press(
      screen.getByRole("button", { name: "사진으로 채우기" }),
    );
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(
      sheet.getByText(
        "사진으로 영양 채우기가 생겨 보내는 것에 포장지 영양성분표 사진이 더해졌습니다. AI 기능을 계속 쓰려면 바뀐 내용에 다시 동의해 주세요.",
      ),
    ).toBeOnTheScreen();
    pickNext("사진에서 고르기");
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    await screen.findByText(FILLED);
  });
});
