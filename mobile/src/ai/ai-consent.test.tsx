import * as Haptics from "expo-haptics";
import { act, fireEvent, screen, within } from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { writeAssistantDraft } from "../assistant/assistant-draft";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
} from "../assistant/testing/assistant-fake";
import { renderAppWithBar } from "../assistant/testing/render-app-with-bar";
import { resetSecureStore } from "../assistant/testing/secure-store-mock";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

// F3-08 (v2 14장, design-v3 33장). 서버 응답(B3-13)은 가짜 서버로 본다.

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

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  fake = createAssistantFake();
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

function consentRequired(version = "2026-12-01") {
  server.me = { ...server.me, aiConsent: { required: true, version } };
}

/** 앱을 열고 /api/me를 읽을 때까지 기다린다 */
async function openApp(url = "/") {
  const app = await renderAppWithBar(url);
  await act(async () => {});
  return app;
}

async function pressBar() {
  await fireEvent.press(await screen.findByTestId("assistant-bar"));
}

async function pressAlertButton(text: string) {
  const buttons = (alert.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
}

describe("F3-08 1번 잠금 코드가 없다", () => {
  it("설정에 AI 잠금 코드 칸이 없고 AI 묶음이 있다", async () => {
    await openApp("/settings");
    const group = within(await screen.findByTestId("settings-ai"));
    expect(screen.queryByLabelText("잠금 코드")).toBeNull();
    expect(group.getByText("AI")).toBeOnTheScreen();
    expect(group.getByLabelText("말로 시키기, 켜짐")).toBeOnTheScreen();
  });
});

describe("F3-08 2번 AI가 꺼진 사람 (v2 14.3)", () => {
  it("막대는 '꺼짐', 누르면 경고창이고 시트가 열리지 않는다. 설정은 꺼짐 꼬리말", async () => {
    server.me = { ...server.me, aiEnabled: false, role: "user" };
    await openApp("/settings");
    expect(
      await screen.findAllByLabelText(
        "말로 시키기, 꺼짐",
        {},
        { timeout: 3000 },
      ),
    ).toHaveLength(2); // 막대와 설정의 칸
    await pressBar();

    expect(alert.mock.calls.at(-1)?.[0]).toBe("말로 시키기가 꺼져 있습니다");
    expect(screen.queryByTestId("assistant-sheet")).toBeNull();
    expect(screen.queryByTestId("ai-consent-sheet")).toBeNull();
    expect(
      screen.getByText(
        "AI 기능은 심바가 켜 준 사람만 쓸 수 있습니다. 쓰고 싶으면 심바에게 요청해 주세요.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-08 3번 동의 전에 막대를 누르면 동의 시트 (33장)", () => {
  it("동의하지 않음: 아무것도 보내지 않고 닫힘, 다시 누르면 또 나온다", async () => {
    consentRequired();
    await openApp();
    await pressBar();
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(sheet.getByText("AI 기능을 쓰기 전에")).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "말로 시키기와 사진으로 영양 채우기는 미국의 AI 회사 Anthropic의 AI를 씁니다. 쓰려면 아래 내용에 동의해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.getByLabelText("받는 곳, Anthropic (미국)")).toBeOnTheScreen();
    // 칸 넷 (F3-27 5번, F3-67 1번: 33.2 2026-12-11 문구, design-v3 60.6)
    expect(
      sheet.getByText(
        /^내가 쓴 문장.*그 대화의 앞부분\(내 말과 AI의 말\), 몸 정보 AI 전송에 따로 동의한 경우 저장된 몸 정보와 몸무게 기록\(건강 앱에서 가져온 값은 빼고\), 그리고 사진으로 영양 채우기에서 찍거나 고른 포장지 영양성분표 사진$/,
      ),
    ).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "말로 시키기를 쓸 때(AI가 되물어 대화가 이어지면 주고받을 때마다), 일요일에 다음 주 초안에서 싫어하는 재료를 거를 때, 그리고 레시피 폼에서 사진으로 영양을 채울 때",
      ),
    ).toBeOnTheScreen();
    expect(sheet.getByText("집밥에 남는 것")).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "AI가 되물어 이어진 대화는 내용(몸 이야기를 썼다면 그것도)이 몸 정보 저장 동의와 상관없이 설정 > AI > 대화 기록에 마지막으로 주고받은 때부터 90일 남습니다. 그 전에 직접 지울 수 있습니다. 아래 '말로 시키기 기록 남기기'를 켜면 한 번에 끝난 말로 시키기도 운영자가 읽는 기록으로 90일 남습니다. 보낸 사진은 집밥에 저장하지 않습니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(sheet.getByRole("button", { name: "동의하지 않음" }));
    expect(screen.queryByTestId("ai-consent-sheet")).toBeNull();
    expect(server.aiConsentVersions).toEqual([]);
    expect(jest.mocked(Haptics.notificationAsync)).not.toHaveBeenCalled();

    await pressBar();
    expect(await screen.findByTestId("ai-consent-sheet")).toBeOnTheScreen();
  });

  it("동의하고 쓰기: 앱에 든 문구의 버전을 보내고 대화 시트가 열린다, 진동 success", async () => {
    consentRequired();
    await openApp();
    await pressBar();
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 쓰기" }),
    );

    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(screen.queryByTestId("ai-consent-sheet")).toBeNull();
    expect(server.aiConsentVersions).toEqual(["2026-12-11"]);
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("서버의 문구 버전이 이 앱과 다르면 시트 대신 업데이트 경고창 (33.1)", async () => {
    consentRequired("2027-01-01");
    await openApp();
    await pressBar();
    expect(alert.mock.calls.at(-1)?.[0]).toBe("앱을 업데이트해 주세요");
    expect(screen.queryByTestId("ai-consent-sheet")).toBeNull();
  });

  it("앱의 문구 버전이 서버보다 새것이면 동의 시트를 띄우고 앱의 버전을 보낸다 (설계 7.1의 2단계)", async () => {
    consentRequired("2026-11-01");
    await openApp();
    await pressBar();
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 쓰기" }),
    );
    expect(server.aiConsentVersions).toEqual(["2026-12-11"]);
  });

  it("오프라인이면 실패 알림 줄, 시트는 열린 채, 진동 error", async () => {
    consentRequired();
    await openApp();
    await pressBar();
    await screen.findByTestId("ai-consent-sheet");
    const previous = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 쓰기" }),
    );
    globalThis.fetch = previous;

    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("ai-consent-sheet")).toBeOnTheScreen();
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});

describe("F3-08 4번 설정의 AI 묶음 (v2 14.5)", () => {
  it("동의 거두기 → 경고창 → 거둠: 동의 전이 되고 완료 문구, 막대를 누르면 동의 시트", async () => {
    await openApp("/settings");
    const group = within(await screen.findByTestId("settings-ai"));
    await fireEvent.press(group.getByRole("button", { name: "동의 거두기" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("AI 사용 동의를 거둘까요?");
    await pressAlertButton("거두기");

    expect(await screen.findByText("동의를 거뒀습니다.")).toBeOnTheScreen();
    expect(server.aiConsentWithdrawals).toBe(1);
    expect(
      within(screen.getByTestId("settings-ai")).getByLabelText(
        "말로 시키기, 동의 전",
      ),
    ).toBeOnTheScreen();

    await pressBar();
    expect(await screen.findByTestId("ai-consent-sheet")).toBeOnTheScreen();
  });

  it("동의하고 켜기: 시트의 주 버튼이 '동의하고 켜기', 동의하면 대화 시트 없이 켜짐", async () => {
    consentRequired();
    await openApp("/settings");
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 켜기" }),
    );
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 켜기" }));

    expect(await screen.findByLabelText("말로 시키기, 켜짐")).toBeOnTheScreen();
    expect(screen.queryByTestId("ai-consent-sheet")).toBeNull();
    expect(screen.queryByTestId("assistant-sheet")).toBeNull();
  });
});

describe("F3-67 3번 B3-71 3단계 뒤 서버 흉내: 옛 버전에만 동의한 사람의 다시 동의 판 2 (design-v3 60.7)", () => {
  it("대화 막대를 처음 누르면 판 2가 한 번 나오고, 동의한 뒤에는 나오지 않는다", async () => {
    server.me = {
      ...server.me,
      aiConsent: {
        required: true,
        version: "2026-12-11",
        agreedVersion: "2026-12-07",
      },
    };
    await openApp();
    await pressBar();
    const sheet = within(await screen.findByTestId("ai-consent-sheet"));
    expect(
      sheet.getByText("AI 사용 동의 내용이 바뀌었습니다"),
    ).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "사진으로 영양 채우기가 생겨 보내는 것에 포장지 영양성분표 사진이 더해졌습니다. AI 기능을 계속 쓰려면 바뀐 내용에 다시 동의해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "보내는 것과 언제에 포장지 영양성분표 사진이 더해졌습니다. 사진은 집밥에 저장하지 않습니다.",
      ),
    ).toBeOnTheScreen();
    // 나머지 넷은 새 문구 전문 (동의는 전체 내용에 받는다)
    expect(sheet.getByText("집밥에 남는 것")).toBeOnTheScreen();
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(server.aiConsentVersions).toEqual(["2026-12-11"]);
    expect(server.me.aiConsent.agreedVersion).toBe("2026-12-11");
  });
});
