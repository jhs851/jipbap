import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
  UNLOCK_CODE,
  UNLOCK_KEY,
} from "../assistant/testing/assistant-fake";
import { renderAppWithBar } from "../assistant/testing/render-app-with-bar";
import {
  resetSecureStore,
  secureStoreState,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from "../assistant/testing/secure-store-mock";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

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

// 보안 저장소가 있는 빌드 (다음 네이티브 빌드). 없는 빌드는 아래 "보안 저장소가 없는 빌드"에서 바꾼다
const mockAvailability = { secureStore: true };
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    get secureStore() {
      return mockAvailability.secureStore;
    },
  },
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

const WRONG_CODE = "코드가 맞지 않습니다. 다시 확인해 주세요.";
const TOO_MANY =
  "틀린 시도가 많아 잠시 막혔습니다. 10분 뒤 다시 시도해 주세요.";
const NOT_CONFIGURED =
  "서버에 잠금 코드가 설정되어 있지 않아 풀 수 없습니다. Vercel 환경 변수 AI_LOCK_CODE를 넣고 다시 배포한 뒤 시도해 주세요.";
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const UNLOCKED_DONE = "잠금을 풀었습니다. 말로 시키기를 쓸 수 있습니다.";
const RELOCKED = "잠금 코드가 바뀌어 다시 잠겼습니다. 새 코드를 넣어 주세요.";

let server: FakeServer;
let fake: AssistantFake;

let alert: jest.SpiedFunction<typeof Alert.alert>;
afterEach(() => {
  alert.mockRestore();
});

beforeEach(() => {
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  mockAvailability.secureStore = true;
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  fake = createAssistantFake();
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

function lastHaptic() {
  return jest.mocked(Haptics.notificationAsync).mock.calls.at(-1)?.[0];
}

/** 잠긴 막대의 경고창 (앱이 뜰 때 알림 권한 안내 경고창이 먼저 뜰 수 있어 제목으로 찾는다) */
function lockedAlert() {
  return alert.mock.calls.find(
    (call) => call[0] === "말로 시키기가 잠겨 있습니다",
  );
}

/** 대화 막대 (이름으로 잠김·풀림을 가린다) */
async function findBar(name: string) {
  const bar = await screen.findByTestId("assistant-bar");
  expect(bar).toHaveAccessibleName(name);
  return bar;
}

async function openSettings() {
  await renderAppWithBar("/settings");
  await screen.findByLabelText("칼로리", {}, { timeout: 3000 });
}

async function typeCode(code: string) {
  await fireEvent.changeText(screen.getByLabelText("잠금 코드"), code);
}

async function pressUnlock() {
  await fireEvent.press(screen.getByRole("button", { name: "풀기" }));
}

describe("F2-23 1번 잠금을 풀지 않은 앱: 대화 막대가 보이되 잠김", () => {
  it("막대는 잠긴 모양이고, 누르면 경고창이 뜬다. 문장을 보낼 곳이 없다", async () => {
    await renderAppWithBar("/");

    const bar = await findBar("말로 시키기, 잠김");
    expect(screen.getByText("말로 시키기 · 잠김")).toBeOnTheScreen();
    await fireEvent.press(bar);

    expect(alert).toHaveBeenCalledWith(
      "말로 시키기가 잠겨 있습니다",
      "잠금 코드를 넣은 아이폰에서만 쓸 수 있습니다. 설정의 AI 잠금에 코드를 넣어 주세요. 식단·장보기·레시피는 지금처럼 화면에서 할 수 있습니다.",
      [
        { text: "닫기", style: "cancel" },
        expect.objectContaining({ text: "설정으로 가기" }),
      ],
    );
    expect(screen.queryByTestId("assistant-sheet")).toBeNull();
    expect(screen.queryByLabelText("말로 시키기 입력")).toBeNull();
  });

  it('"설정으로 가기"를 누르면 설정 탭으로 가고 코드 칸이 보인다', async () => {
    const app = await renderAppWithBar("/");
    await fireEvent.press(await findBar("말로 시키기, 잠김"));
    const toSettings = (lockedAlert()?.[2] ?? []).find(
      (button) => button.text === "설정으로 가기",
    );

    await act(async () => toSettings?.onPress?.());

    expect(app.getPathname()).toBe("/settings");
    // 커서가 놓이는 것(키보드가 올라옴)은 jest에서 볼 수 없어 Maestro(f2-23-1.yaml)와 실기기로 본다
    expect(await screen.findByLabelText("잠금 코드")).toBeOnTheScreen();
  });

  it("경고창을 닫으면 보던 화면 그대로다", async () => {
    const app = await renderAppWithBar("/shopping");
    await fireEvent.press(await findBar("말로 시키기, 잠김"));
    const close = (lockedAlert()?.[2] ?? []).find(
      (button) => button.text === "닫기",
    );

    // 닫기는 시스템 경고창의 취소(cancel)라 앱이 하는 일이 없다
    expect(close).toEqual({ text: "닫기", style: "cancel" });
    expect(app.getPathname()).toBe("/shopping");
  });

  it("코드 칸은 설정에만 있다 (식단·장보기·레시피에는 없다)", async () => {
    await renderAppWithBar("/");
    for (const screenId of [
      "plan-screen",
      "shopping-screen",
      "recipes-screen",
    ]) {
      const shown = await screen.findByTestId(screenId, {
        includeHiddenElements: true,
      });
      expect(
        within(shown).queryByLabelText("잠금 코드", {
          includeHiddenElements: true,
        }),
      ).toBeNull();
    }
  });
});

describe("F2-23 2번 설정에서 코드를 넣는다", () => {
  it("잠김 묶음: 상태 잠김, 가려 보이는 코드 칸, 비어 있으면 풀기를 누를 수 없다", async () => {
    await openSettings();

    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
    const input = screen.getByLabelText("잠금 코드");
    expect(input).toHaveProp("secureTextEntry", true);
    expect(input).toHaveProp("autoCapitalize", "none");
    expect(input).toHaveProp("autoCorrect", false);
    expect(screen.getByRole("button", { name: "풀기" })).toBeDisabled();
    await typeCode("   ");
    expect(screen.getByRole("button", { name: "풀기" })).toBeDisabled();
    expect(
      screen.getByText(
        "말로 시키기는 잠금 코드를 넣은 아이폰에서만 쓸 수 있습니다. 한 번 풀면 코드가 바뀌기 전까지 이 아이폰에서 풀린 채입니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("틀린 코드: 틀림 문구, 칸을 비우고 잠긴 채, 진동 error", async () => {
    await openSettings();
    await typeCode("wrong-code");
    await pressUnlock();

    expect(await screen.findByText(WRONG_CODE)).toBeOnTheScreen();
    expect(screen.getByLabelText("잠금 코드")).toHaveProp("value", "");
    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
    expect(lastHaptic()).toBe(Haptics.NotificationFeedbackType.Error);
    expect(secureStoreState.values.size).toBe(0);
  });

  it("맞는 코드: 풀림 표시와 완료 문구, 막대가 열린다, 진동 success", async () => {
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(UNLOCKED_DONE)).toBeOnTheScreen();
    expect(screen.getByLabelText("상태, 풀림")).toBeOnTheScreen();
    expect(screen.queryByLabelText("잠금 코드")).toBeNull();
    expect(
      screen.getByText(
        "이 아이폰에서 말로 시키기를 쓸 수 있습니다. 잠금 코드가 바뀌면 다시 잠깁니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-bar")).toHaveAccessibleName(
      "말로 시키기",
    );
    expect(lastHaptic()).toBe(Haptics.NotificationFeedbackType.Success);
  });
});

describe("F2-23 3번 앱을 완전히 닫았다 열어도 풀린 채 (Q24)", () => {
  it("아이폰에 둔 풀기 값이 있으면 처음부터 풀린 모양이다", async () => {
    secureStoreState.values.set("ai-lock.unlock-key", UNLOCK_KEY);
    await openSettings();

    expect(screen.getByLabelText("상태, 풀림")).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-bar")).toHaveAccessibleName(
      "말로 시키기",
    );
  });

  it("값은 Keychain에 WHEN_UNLOCKED_THIS_DEVICE_ONLY로 둔다 (F2-23 6번, stack-v2 F.14)", async () => {
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();
    await screen.findByText(UNLOCKED_DONE);

    expect(secureStoreState.values.get("ai-lock.unlock-key")).toBe(UNLOCK_KEY);
    expect(secureStoreState.options).toContainEqual({
      keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    expect(
      secureStoreState.options.every(
        (options) =>
          (options as { keychainAccessible: number }).keychainAccessible ===
          WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      ),
    ).toBe(true);
  });
});

describe("F2-23 4번 코드가 바뀌면 다시 잠긴다 (Q26, 14.4)", () => {
  it("앱이 앞으로 나올 때 상태가 unlocked: false면 다시 잠김 문구와 잠긴 막대", async () => {
    secureStoreState.values.set("ai-lock.unlock-key", UNLOCK_KEY);
    fake.keyValid = false;
    await openSettings();

    expect(await screen.findByText(RELOCKED)).toBeOnTheScreen();
    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-bar")).toHaveAccessibleName(
      "말로 시키기, 잠김",
    );
    expect(secureStoreState.values.get("ai-lock.unlock-key")).toBeUndefined();
    expect(secureStoreState.values.get("ai-lock.relocked")).toBe("1");
  });

  it("상태 읽기가 실패하면(비행기 모드 등) 풀린 채 그대로다", async () => {
    secureStoreState.values.set("ai-lock.unlock-key", UNLOCK_KEY);
    fake.failLock = true;
    await openSettings();
    await waitFor(() =>
      expect(server.calls).toContain("GET /api/ai-lock/status"),
    );

    expect(screen.getByLabelText("상태, 풀림")).toBeOnTheScreen();
    expect(screen.queryByText(RELOCKED)).toBeNull();
  });

  it("다시 잠긴 막대를 누르면 경고창 본문 앞 문장이 바뀐다", async () => {
    secureStoreState.values.set("ai-lock.relocked", "1");
    await renderAppWithBar("/");
    await fireEvent.press(await findBar("말로 시키기, 잠김"));

    expect(lockedAlert()?.[1]).toBe(
      "잠금 코드가 바뀌어 다시 잠겼습니다. 설정의 AI 잠금에 코드를 넣어 주세요. 식단·장보기·레시피는 지금처럼 화면에서 할 수 있습니다.",
    );
  });

  it("새 코드로 풀면 다시 잠김 문구가 사라진다", async () => {
    secureStoreState.values.set("ai-lock.relocked", "1");
    await openSettings();
    expect(screen.getByText(RELOCKED)).toBeOnTheScreen();

    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(UNLOCKED_DONE)).toBeOnTheScreen();
    expect(screen.queryByText(RELOCKED)).toBeNull();
  });
});

describe("F2-23 5번 코드가 화면에 그대로 보이는 곳이 없다", () => {
  it("코드 칸은 가려 보이고, 푼 뒤에는 코드도 풀기 값도 화면에 없다", async () => {
    await openSettings();
    await typeCode(UNLOCK_CODE);
    expect(screen.getByLabelText("잠금 코드")).toHaveProp(
      "secureTextEntry",
      true,
    );
    await pressUnlock();
    await screen.findByText(UNLOCKED_DONE);

    expect(screen.queryByText(UNLOCK_CODE)).toBeNull();
    expect(screen.queryByText(UNLOCK_KEY)).toBeNull();
    expect([...secureStoreState.values.values()].includes(UNLOCK_CODE)).toBe(
      false,
    );
  });
});

describe("F2-23 6번 실패·경계", () => {
  it("틀린 시도가 많아 멈춤(429): 10분 문구, 칸은 그대로, 진동 error", async () => {
    fake.tooManyAttempts = true;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(TOO_MANY)).toBeOnTheScreen();
    expect(screen.getByLabelText("잠금 코드")).toHaveProp("value", UNLOCK_CODE);
    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
    expect(lastHaptic()).toBe(Haptics.NotificationFeedbackType.Error);
  });

  it("멈춘 뒤(10분이 지나 서버가 받으면) 맞는 코드로 풀린다", async () => {
    fake.tooManyAttempts = true;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();
    await screen.findByText(TOO_MANY);

    fake.tooManyAttempts = false;
    await pressUnlock();

    expect(await screen.findByText(UNLOCKED_DONE)).toBeOnTheScreen();
  });

  it("붙여 넣은 코드의 앞뒤 공백은 그대로 보내고 서버가 떼고 비교한다", async () => {
    await openSettings();
    await typeCode(`  ${UNLOCK_CODE}\n`);
    await pressUnlock();

    expect(fake.unlockCodes).toEqual([`  ${UNLOCK_CODE}\n`]);
    expect(await screen.findByText(UNLOCKED_DONE)).toBeOnTheScreen();
  });

  it("서버·네트워크 오류(비행기 모드 등)는 틀림이 아니라 저장 실패 문구, 칸은 그대로", async () => {
    fake.failLock = true;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    expect(screen.queryByText(WRONG_CODE)).toBeNull();
    expect(screen.getByLabelText("잠금 코드")).toHaveProp("value", UNLOCK_CODE);
    expect(lastHaptic()).toBe(Haptics.NotificationFeedbackType.Error);
  });

  it("서버에 코드가 없음(not_configured): 운영자 문구, 칸은 비우지 않고 칸 아래 오류는 없다", async () => {
    fake.code = null;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(NOT_CONFIGURED)).toBeOnTheScreen();
    expect(screen.getByLabelText("잠금 코드")).toHaveProp("value", UNLOCK_CODE);
    expect(screen.queryByText(WRONG_CODE)).toBeNull();
  });

  it("보안 저장소가 없는 빌드: 맞는 코드라도 저장 실패 문구이고 잠긴 채", async () => {
    mockAvailability.secureStore = false;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
  });

  it("Keychain에 쓰지 못하면 저장 실패 문구이고 잠긴 채", async () => {
    secureStoreState.failWrites = true;
    await openSettings();
    await typeCode(UNLOCK_CODE);
    await pressUnlock();

    expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    expect(screen.getByLabelText("상태, 잠김")).toBeOnTheScreen();
  });

  it("화면을 떠나면 입력 칸과 문구가 비워진다 (5.3과 같다)", async () => {
    await openSettings();
    await typeCode("wrong");
    await pressUnlock();
    await screen.findByText(WRONG_CODE);
    await typeCode("half-typed");

    await act(async () => router.navigate("/shopping"));
    await act(async () => router.navigate("/settings"));

    expect(screen.queryByText(WRONG_CODE)).toBeNull();
    expect(screen.getByLabelText("잠금 코드")).toHaveProp("value", "");
  });
});
