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

// F3-70 말로 시키기 기록 동의 (design-v3 33.2 6-1·33.3·33.9, v2 14.5, api-v3 19.5). 서버 응답은 가짜 서버로 본다.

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

const SWITCH = "말로 시키기 기록 남기기, 선택 항목";

function logConsent(
  status: "none" | "agreed" | "outdated",
  version: string | null = "2026-12-11",
) {
  server.me = { ...server.me, assistantLogConsent: { status, version } };
}

/** 대화 막대에서 동의 시트를 연다 */
async function openSheet() {
  consentRequired("2026-12-11");
  await openApp();
  await pressBar();
  return within(await screen.findByTestId("ai-consent-sheet"));
}

function logPosts() {
  return server.calls.filter(
    (call) => call === "POST /api/me/assistant-log-consent",
  );
}

describe("F3-70 1·2번 동의 시트의 6-1 (33.2·33.3)", () => {
  it("서버가 기록 동의 칸을 주지 않으면 6-1이 없다 (33.9 보이는 때)", async () => {
    expect(server.me.assistantLogConsent).toBeUndefined();
    const sheet = await openSheet();
    expect(sheet.queryByTestId("log-consent-section")).toBeNull();
  });

  it("서버가 기록 동의 버전을 null로 주면 6-1이 없다 (33.9 보이는 때)", async () => {
    logConsent("none", null);
    const sheet = await openSheet();
    expect(sheet.queryByTestId("log-consent-section")).toBeNull();
  });

  it("1번: 처음에는 꺼진 채 보이고, 켜지 않고 동의하면 AI 동의만 보낸다", async () => {
    logConsent("none");
    const sheet = await openSheet();
    expect(sheet.getByText("선택 항목")).toBeOnTheScreen();
    const toggle = sheet.getByLabelText(SWITCH);
    expect(toggle.props.value).toBe(false);
    expect(toggle.props.accessibilityHint).toBe(
      "켜고 동의하면 운영자가 읽는 기록이 90일 남습니다. 아래에 목적과 남는 것이 있습니다",
    );
    for (const label of ["목적", "남는 것", "기간", "켜지 않으면"]) {
      expect(sheet.getByText(label)).toBeOnTheScreen();
    }
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(server.aiConsentVersions).toEqual(["2026-12-11"]);
    expect(logPosts()).toEqual([]);
    expect(server.me.assistantLogConsent?.status).toBe("none");
  });

  it("2번: 켜고 동의하면 AI 동의 다음에 기록 동의(앱의 기록 문구 버전)를 보낸다. 진동 success 한 번", async () => {
    logConsent("none");
    const sheet = await openSheet();
    await fireEvent(sheet.getByLabelText(SWITCH), "valueChange", true);
    // 스위치만으로는 아무것도 보내지 않는다
    expect(logPosts()).toEqual([]);
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    const consentCalls = server.calls.filter((call) =>
      /^POST \/api\/me\/(ai|assistant-log)-consent$/.test(call),
    );
    expect(consentCalls).toEqual([
      "POST /api/me/ai-consent",
      "POST /api/me/assistant-log-consent",
    ]);
    expect(server.logConsentVersions).toEqual(["2026-12-11"]);
    expect(server.me.assistantLogConsent?.status).toBe("agreed");
    expect(
      jest
        .mocked(Haptics.notificationAsync)
        .mock.calls.filter(
          ([type]) => type === Haptics.NotificationFeedbackType.Success,
        ),
    ).toHaveLength(1);
  });

  it("2번: 기록 동의만 실패하면 시트가 열린 채 실패 줄·계속, 동의하지 않음 없음, 스위치 꺼짐. 계속(꺼짐)이면 보내지 않고 닫는다", async () => {
    logConsent("none");
    server.logConsentReplies = [
      { status: 500, body: { ok: false, reason: "unexpected" } },
    ];
    const sheet = await openSheet();
    await fireEvent(sheet.getByLabelText(SWITCH), "valueChange", true);
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(
      await sheet.findByText(
        "AI 사용 동의는 저장했습니다. 말로 시키기 기록은 켜지 못했습니다. 다시 켜거나 그대로 계속해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.getByRole("button", { name: "계속" })).toBeOnTheScreen();
    expect(sheet.queryByRole("button", { name: "동의하지 않음" })).toBeNull();
    expect(sheet.getByLabelText(SWITCH).props.value).toBe(false);
    expect(server.me.aiConsent.required).toBe(false);
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    await fireEvent.press(sheet.getByRole("button", { name: "계속" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(logPosts()).toHaveLength(1);
    expect(server.aiConsentVersions).toHaveLength(1);
  });

  it("2번: 실패 뒤 다시 켜고 계속이면 기록 동의만 다시 보낸다. 서버에 닿지 못한 줄은 인터넷 문장이 붙는다", async () => {
    logConsent("none");
    server.logConsentReplies = ["network"];
    const sheet = await openSheet();
    await fireEvent(sheet.getByLabelText(SWITCH), "valueChange", true);
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(
      await sheet.findByText(
        "AI 사용 동의는 저장했습니다. 말로 시키기 기록은 켜지 못했습니다. 인터넷 연결을 확인해 주세요. 다시 켜거나 그대로 계속해 주세요.",
      ),
    ).toBeOnTheScreen();
    await fireEvent(sheet.getByLabelText(SWITCH), "valueChange", true);
    await fireEvent.press(sheet.getByRole("button", { name: "계속" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(server.aiConsentVersions).toHaveLength(1);
    expect(logPosts()).toHaveLength(2);
    expect(server.me.assistantLogConsent?.status).toBe("agreed");
  });

  it("2번: 서버가 앱의 기록 문구 버전을 받지 않으면(400) 줄 전체가 33.3 문장이고 스위치는 꺼진 채 켤 수 없고 라벨 아래 33.9 줄", async () => {
    logConsent("none");
    server.logConsentReplies = [
      { status: 400, body: { ok: false, reason: "invalid_input" } },
    ];
    const sheet = await openSheet();
    await fireEvent(sheet.getByLabelText(SWITCH), "valueChange", true);
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(
      await sheet.findByText(
        "AI 사용 동의는 저장했습니다. 이 버전의 앱으로는 말로 시키기 기록을 켤 수 없습니다. 기록 없이 계속하려면 계속을 눌러 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.queryByText(/다시 켜거나/)).toBeNull();
    const rejected = sheet.getByLabelText(
      `${SWITCH}, 문구가 바뀌어 이 버전의 앱으로는 켤 수 없습니다. App Store에서 업데이트해 주세요.`,
    );
    expect(rejected.props.disabled).toBe(true);
    expect(rejected.props.value).toBe(false);
    expect(
      sheet.getByText(
        "문구가 바뀌어 이 버전의 앱으로는 켤 수 없습니다. App Store에서 업데이트해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.getByRole("button", { name: "계속" })).toBeOnTheScreen();
  });

  it("이미 켠 사람은 스위치 대신 켜짐과 끄는 곳 안내, 동의해도 기록 요청이 없다 (33.9 4·5번)", async () => {
    logConsent("agreed");
    const sheet = await openSheet();
    expect(sheet.queryByLabelText(SWITCH)).toBeNull();
    expect(
      sheet.getByLabelText("말로 시키기 기록 남기기, 켜짐"),
    ).toBeOnTheScreen();
    expect(
      sheet.getByText(
        "이미 켜 두었습니다. 끄려면 설정의 AI에서 끄면 되고, 끄면 그때까지의 기록을 바로 모두 지웁니다.",
      ),
    ).toBeOnTheScreen();
    expect(sheet.queryByText("목적")).toBeNull();
    await fireEvent.press(sheet.getByRole("button", { name: "동의하고 쓰기" }));
    expect(await screen.findByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(
      server.calls.filter((call) => call.includes("assistant-log-consent")),
    ).toEqual([]);
  });

  it("outdated면 꺼진 스위치로 다시 켤 수 있다", async () => {
    logConsent("outdated");
    const sheet = await openSheet();
    expect(sheet.getByLabelText(SWITCH).props.value).toBe(false);
    expect(sheet.getByLabelText(SWITCH).props.disabled).toBe(false);
  });

  it("앱의 기록 문구가 서버보다 옛것이면 켤 수 없고 라벨 아래 안내", async () => {
    logConsent("none", "2027-01-01");
    const sheet = await openSheet();
    const toggle = sheet.getByLabelText(
      `${SWITCH}, 문구가 바뀌어 이 버전의 앱으로는 켤 수 없습니다. App Store에서 업데이트해 주세요.`,
    );
    expect(toggle.props.disabled).toBe(true);
  });
});

describe("F3-70 3·5번 설정의 말로 시키기 기록 묶음 (v2 14.5)", () => {
  async function openSettings() {
    await openApp("/settings");
    return within(await screen.findByTestId("settings-log"));
  }

  it("서버가 기록 동의 버전을 주지 않으면 묶음이 없다", async () => {
    logConsent("none", null);
    await openApp("/settings");
    await screen.findByTestId("settings-ai");
    expect(screen.queryByTestId("settings-log")).toBeNull();
  });

  it("켜기: 바로 POST, 알림 줄 없이 켜짐", async () => {
    logConsent("none");
    const group = await openSettings();
    const toggle = group.getByLabelText("말로 시키기 기록 남기기");
    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, "valueChange", true);
    await act(async () => {});
    expect(server.logConsentVersions).toEqual(["2026-12-11"]);
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.value).toBe(
      true,
    );
  });

  it("3번: 끄기 → 경고창 → 끄고 지우기 → DELETE, 꺼짐과 완료 줄, 진동 success", async () => {
    logConsent("agreed");
    const group = await openSettings();
    await fireEvent(
      group.getByLabelText("말로 시키기 기록 남기기"),
      "valueChange",
      false,
    );
    expect(alert.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      "말로 시키기 기록을 끌까요?",
      "끄면 지금까지 남은 말로 시키기 기록이 바로 모두 지워지고 되돌릴 수 없습니다. 대화 기록의 대화는 그대로입니다.",
    ]);
    // 경고창 동안 스위치는 켜짐 그대로
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.value).toBe(
      true,
    );
    await pressAlertButton("끄고 지우기");
    expect(
      await screen.findByText("말로 시키기 기록을 끄고 지웠습니다."),
    ).toBeOnTheScreen();
    expect(server.logConsentWithdrawals).toBe(1);
    expect(server.me.assistantLogConsent?.status).toBe("none");
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.value).toBe(
      false,
    );
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("끄기 취소면 아무 일도 없고, 끄기 실패면 켜짐 그대로 실패 줄", async () => {
    logConsent("agreed");
    const group = await openSettings();
    await fireEvent(
      group.getByLabelText("말로 시키기 기록 남기기"),
      "valueChange",
      false,
    );
    await pressAlertButton("취소");
    expect(server.logConsentWithdrawals).toBe(0);

    server.logWithdrawReplies = [
      { status: 500, body: { ok: false, reason: "unexpected" } },
    ];
    await fireEvent(
      group.getByLabelText("말로 시키기 기록 남기기"),
      "valueChange",
      false,
    );
    await pressAlertButton("끄고 지우기");
    expect(
      await screen.findByText(
        "기록을 끄지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.value).toBe(
      true,
    );
  });

  it("켜짐 + outdated: 라벨 아래 줄과 꼬리말 앞 문장", async () => {
    logConsent("outdated");
    const group = await openSettings();
    expect(
      group.getByLabelText(
        "말로 시키기 기록 남기기, 문구가 바뀌어 멈췄습니다. 다시 켜면 이어서 남깁니다.",
      ).props.disabled,
    ).toBe(false);
    expect(
      group.getByText(
        /^멈추기 전 기록은 남긴 때부터 90일이 지나면 지워집니다\. 바로 지우려면 대화 기록에서 모두 지우기를 눌러 주세요\. 켜면 말로 시키기 기록이 남고/,
      ),
    ).toBeOnTheScreen();
  });

  it("5번: AI가 꺼진 사람은 켤 수 없다", async () => {
    server.me = { ...server.me, aiEnabled: false };
    logConsent("none");
    const group = await openSettings();
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.disabled).toBe(
      true,
    );
    expect(
      group.getByText(/^AI 기능을 쓸 수 있을 때 켤 수 있습니다\. 켜면/),
    ).toBeOnTheScreen();
  });

  it("5번: AI가 꺼져도 이미 켠 사람은 끌 수 있다", async () => {
    server.me = { ...server.me, aiEnabled: false };
    logConsent("agreed");
    const group = await openSettings();
    const toggle = group.getByLabelText("말로 시키기 기록 남기기");
    expect(toggle.props.disabled).toBe(false);
    expect(toggle.props.value).toBe(true);
    expect(
      group.getByText(
        /^AI를 쓰지 않는 동안에는 새 기록이 남지 않습니다\. 켜면/,
      ),
    ).toBeOnTheScreen();
  });

  it("동의 전이면 켤 수 없고 동의 때 함께 켤 수 있다는 꼬리말", async () => {
    consentRequired("2026-12-11");
    logConsent("none");
    const group = await openSettings();
    expect(group.getByLabelText("말로 시키기 기록 남기기").props.disabled).toBe(
      true,
    );
    expect(
      group.getByText(
        /^AI 사용에 동의할 때 함께 켜거나, 동의한 뒤 여기서 켤 수 있습니다\. 켜면/,
      ),
    ).toBeOnTheScreen();
  });
});
