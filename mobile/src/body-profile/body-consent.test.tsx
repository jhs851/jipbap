import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import type {
  BodyConsentStatus,
  BodyConsentView,
} from "../../../domain/body-consent.ts";
import { json } from "../testing/fake-response";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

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

const APP_DIR = "./src/app";
const E2E_VERSION = "e2e-test";

let server: FakeServer;
/** 받은 동의 요청 (주소와 version) */
let agreed: { path: string; version: unknown }[];
/** network: 서버에 닿지 못함, 그 밖의 글자: 그 사유로 거절 */
let reply: "ok" | "network" | string;

function consentOf(
  storage: BodyConsentStatus,
  ai: BodyConsentStatus,
  version: string | null = E2E_VERSION,
): BodyConsentView {
  return {
    storage: { status: storage, version },
    ai: { status: ai, version },
  };
}

function setConsent(view: BodyConsentView) {
  server.me = { ...server.me, bodyConsent: view };
}

/** 몸 정보 동의 주소 둘 (api-v3 8.5)만 따로 답한다. 나머지는 fake-server */
function installBodyConsent() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const kind =
        path === "/api/me/body-storage-consent"
          ? "storage"
          : path === "/api/me/body-ai-consent"
            ? "ai"
            : null;
      if (kind === null) return previous(input, init);
      const method = init?.method ?? "GET";
      server.calls.push(`${method} ${path}`);
      if (reply === "network") throw new TypeError("Network request failed");
      const current = server.me.bodyConsent;
      if (method === "POST") {
        const { version } = JSON.parse(String(init?.body)) as {
          version: unknown;
        };
        agreed.push({ path, version });
        if (reply === "invalid_input") {
          return json(400, { ok: false, reason: reply });
        }
        if (reply !== "ok") return json(403, { ok: false, reason: reply });
        setConsent({
          ...current,
          [kind]: { ...current[kind], status: "agreed" },
        });
        return json(200, { ok: true });
      }
      if (reply !== "ok") return json(500, { ok: false, reason: "unexpected" });
      // ①을 거두면 ②도 거둔다 (api-v3 8.1)
      setConsent(
        kind === "storage"
          ? {
              storage: { ...current.storage, status: "none" },
              ai: { ...current.ai, status: "none" },
            }
          : { ...current, ai: { ...current.ai, status: "none" } },
      );
      return json(200, { ok: true });
    },
  ) as typeof fetch;
}

function answerAlert(label: string) {
  return jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      queueMicrotask(() =>
        buttons?.find((button) => button.text === label)?.onPress?.(),
      );
    });
}

beforeEach(() => {
  jest.clearAllMocks();
  server = createFakeServer("2026-12-07");
  installFakeServer(server);
  agreed = [];
  reply = "ok";
  installBodyConsent();
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function openSettings() {
  await renderRouter(APP_DIR, { initialUrl: "/settings" });
  await screen.findByTestId("settings-ai");
}

async function openBodyProfile() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/body-profile" });
  await screen.findByTestId("body-profile-screen");
}

describe("F3-28 몸 정보 동의 둘 (design-v3 47장, 48.1·48.2)", () => {
  it("6번: version이 null이면 설정에 몸 정보 입구가 없고 하루 기준은 그대로", async () => {
    setConsent(consentOf("none", "none", null));
    await openSettings();
    expect(await screen.findByTestId("settings-kcal")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-entrance")).toBeNull();
    expect(screen.queryByText("몸 정보로 추천받기")).toBeNull();
  });

  it("1번: ① 없음이면 설정 칸이 ① 시트를 연다. 동의하지 않으면 아무것도 보내지 않고 설정 그대로", async () => {
    setConsent(consentOf("none", "none"));
    await openSettings();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보로 추천받기" }),
    );
    await screen.findByTestId("body-storage-consent-sheet");
    expect(screen.getByText("몸 정보 저장 동의")).toBeOnTheScreen();
    expect(screen.getByText("몸 정보를 넣기 전에")).toBeOnTheScreen();
    for (const label of ["저장하는 것", "쓰는 곳", "두는 기간"]) {
      expect(
        screen.getByLabelText(new RegExp(`^${label}, `)),
      ).toBeOnTheScreen();
    }
    expect(
      screen.getByRole("button", { name: "처리방침 보기" }),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하지 않음" }),
    );
    expect(await screen.findByTestId("body-entrance")).toBeOnTheScreen();
    expect(agreed).toEqual([]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("1번: 동의하면 /api/me의 version을 보내고 몸 정보 화면과 입력 화면으로, 진동 success. ①은 동의함, ②는 동의 안 함", async () => {
    setConsent(consentOf("none", "none"));
    await openSettings();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보로 추천받기" }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 계속" }),
    );
    // 입력 화면이 보이고, 뒤로 가면 몸 정보 화면 (47.2 표 둘째 줄)
    await screen.findByTestId("body-input-screen");
    await act(() => router.back());
    await screen.findByTestId("body-profile-screen");
    expect(agreed).toEqual([
      { path: "/api/me/body-storage-consent", version: E2E_VERSION },
    ]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(screen.getByLabelText("저장, 동의함")).toBeOnTheScreen();
    expect(screen.getByLabelText("AI로 보내기, 동의 안 함")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "동의하고 켜기" }),
    ).toBeOnTheScreen();
  });

  it("2번: ② 시트는 ①과 다른 머리·칸이고, 동의하면 ② 묶음이 동의함과 완료 알림", async () => {
    setConsent(consentOf("agreed", "none"));
    await openBodyProfile();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 켜기" }),
    );
    await screen.findByTestId("body-ai-consent-sheet");
    expect(screen.getByText("몸 정보 AI 전송 동의")).toBeOnTheScreen();
    expect(screen.getByText("대화에서 몸 정보를 쓰기 전에")).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "보내지 않는 것, 건강 앱에서 가져온 몸무게·체지방률·키와, 그 값으로 계산한 숫자. 다만 하루 기준으로 저장한 값은 다른 설정처럼 AI가 읽습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("받는 곳, Anthropic (미국)"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 켜기" }),
    );
    expect(await screen.findByText("동의했습니다.")).toBeOnTheScreen();
    expect(screen.getByLabelText("AI로 보내기, 동의함")).toBeOnTheScreen();
    expect(agreed).toEqual([
      { path: "/api/me/body-ai-consent", version: E2E_VERSION },
    ]);
  });

  it("3번: ② 거두기 → 확인하면 ②만 동의 안 함, ①은 그대로", async () => {
    setConsent(consentOf("agreed", "agreed"));
    await openBodyProfile();
    const alert = answerAlert("거두기");
    await fireEvent.press(screen.getByTestId("body-ai-withdraw"));
    expect(await screen.findByText("동의를 거뒀습니다.")).toBeOnTheScreen();
    expect(alert.mock.calls[0]?.[0]).toBe("몸 정보 AI 전송 동의를 거둘까요?");
    expect(screen.getByLabelText("AI로 보내기, 동의 안 함")).toBeOnTheScreen();
    expect(screen.getByLabelText("저장, 동의함")).toBeOnTheScreen();
    expect(server.calls).toContain("DELETE /api/me/body-ai-consent");
    expect(server.calls).not.toContain("DELETE /api/me/body-storage-consent");
  });

  it("4번: ① 거두기 취소면 아무것도 바뀌지 않는다", async () => {
    setConsent(consentOf("agreed", "agreed"));
    await openBodyProfile();
    const alert = answerAlert("취소");
    await fireEvent.press(screen.getByTestId("body-storage-withdraw"));
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("몸 정보 저장 동의를 거둘까요?");
    expect(message).toBe(
      "몸 정보와 몸무게 기록(건강 앱에서 가져온 기록 포함)이 바로 지워지고 되돌릴 수 없습니다. 몸 정보 AI 전송 동의도 함께 거둬집니다. 하루 기준과 AI 대화 기록은 그대로 남습니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.",
    );
    expect(screen.getByLabelText("저장, 동의함")).toBeOnTheScreen();
    expect(server.calls.filter((call) => call.startsWith("DELETE"))).toEqual(
      [],
    );
  });

  it("4번: ① 거두기 확인이면 빈 상태와 완료 알림, ②도 꺼짐. 빈 상태 단추는 ① 시트", async () => {
    setConsent(consentOf("agreed", "agreed"));
    await openBodyProfile();
    answerAlert("거두고 지우기");
    await fireEvent.press(screen.getByTestId("body-storage-withdraw"));
    expect(
      await screen.findByText("몸 정보와 몸무게 기록을 지웠습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-storage-blank")).toBeOnTheScreen();
    expect(screen.getByText("몸 정보가 없습니다")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-ai-group")).toBeNull();
    expect(server.me.bodyConsent.ai.status).toBe("none");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    await fireEvent.press(screen.getByRole("button", { name: "몸 정보 넣기" }));
    expect(
      await screen.findByTestId("body-storage-consent-sheet"),
    ).toBeOnTheScreen();
  });

  it("5번: 서버에 닿지 못하면 거두기 실패 문구, 값은 그대로, 진동 error", async () => {
    setConsent(consentOf("agreed", "agreed"));
    await openBodyProfile();
    reply = "network";
    answerAlert("거두고 지우기");
    await fireEvent.press(screen.getByTestId("body-storage-withdraw"));
    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("저장, 동의함")).toBeOnTheScreen();
    expect(screen.getByLabelText("AI로 보내기, 동의함")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("5번: 서버에 닿지 못하면 시트 안 실패 문구, 시트는 열린 채, 상태는 그대로", async () => {
    setConsent(consentOf("none", "none"));
    await openSettings();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보로 추천받기" }),
    );
    reply = "network";
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 계속" }),
    );
    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-storage-consent-sheet")).toBeOnTheScreen();
    expect(server.me.bodyConsent.storage.status).toBe("none");
  });

  it("362행: 다시 동의 전(outdated)이면 설정 칸은 시트 없이 몸 정보 화면으로, 거두기를 누를 수 있다. 라벨은 ① 상태로 **몸 정보** (48.1)", async () => {
    setConsent(consentOf("outdated", "none"));
    await openSettings();
    expect(
      await screen.findByRole("button", { name: "몸 정보" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("몸 정보로 추천받기")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "몸 정보" }));
    await screen.findByTestId("body-profile-screen");
    expect(screen.queryByTestId("body-storage-consent-sheet")).toBeNull();
    expect(
      screen.getByRole("button", { name: "동의 거두기" }),
    ).toBeOnTheScreen();
    expect(agreed).toEqual([]);
  });

  it("다시 동의 전(outdated): 맨 위 알림과 다시 동의하기, 시트 제목만 바뀜", async () => {
    setConsent(consentOf("outdated", "none"));
    await openBodyProfile();
    expect(
      screen.getByText(
        "몸 정보 저장 동의 문구가 바뀌었습니다. 다시 동의해야 새로 저장할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("저장, 다시 동의 필요")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("body-storage-agree-again"));
    await screen.findByTestId("body-storage-consent-sheet");
    expect(
      screen.getByText("바뀐 내용에 다시 동의해 주세요"),
    ).toBeOnTheScreen();
  });

  it("② 묶음: AI가 꺼지고 ②를 준 적 없으면 묶음이 없고, 준 뒤 꺼졌으면 '지금은 보내지 않음'과 거두기", async () => {
    server.me = { ...server.me, aiEnabled: false };
    setConsent(consentOf("agreed", "none"));
    await openBodyProfile();
    expect(screen.queryByTestId("body-ai-group")).toBeNull();

    server.me = { ...server.me, aiEnabled: false };
    setConsent(consentOf("agreed", "agreed"));
    await openBodyProfile();
    expect(
      screen.getByLabelText("AI로 보내기, 동의함 · 지금은 보내지 않음"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-ai-withdraw")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-ai-agree")).toBeNull();
  });

  it("② 묶음: AI 동의 전이면 단추 없이 먼저 AI 동의하라는 꼬리말", async () => {
    server.me = {
      ...server.me,
      aiConsent: { required: true, version: "2026-12-01" },
    };
    setConsent(consentOf("agreed", "none"));
    await openBodyProfile();
    expect(
      screen.getByText("먼저 설정 > AI에서 AI 사용에 동의해야 켤 수 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("body-ai-agree")).toBeNull();
  });

  it("② 동의가 ai_consent_required로 거절되면 시트가 닫히고 묶음 안 실패 알림, 진동 error", async () => {
    setConsent(consentOf("agreed", "none"));
    await openBodyProfile();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 켜기" }),
    );
    await screen.findByTestId("body-ai-consent-sheet");
    reply = "ai_consent_required";
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 켜기" }),
    );
    expect(
      await screen.findByText("먼저 설정 > AI에서 AI 사용에 동의해 주세요."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("body-ai-consent-sheet")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("서버가 그 버전을 받지 않으면(400) 시트를 닫고 업데이트 경고창", async () => {
    setConsent(consentOf("none", "none"));
    await openSettings();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보로 추천받기" }),
    );
    reply = "invalid_input";
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 계속" }),
    );
    await screen.findByTestId("body-entrance");
    expect(alert.mock.calls[0]?.[0]).toBe("앱을 업데이트해 주세요");
    expect(alert.mock.calls[0]?.[1]).toMatch(/^몸 정보 동의 문구가 바뀌어/);
  });
});

describe("F3-70 8번 ① 거두기 경고창·꼬리말의 말로 시키기 기록 문장 (design-v3 47.4, decisions 461행)", () => {
  const WITH_LOG_BODY =
    "몸 정보와 몸무게 기록(건강 앱에서 가져온 기록 포함)이 바로 지워지고 되돌릴 수 없습니다. 몸 정보 AI 전송 동의도 함께 거둬집니다. 하루 기준과 AI 대화 기록, 말로 시키기 기록은 그대로 남습니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.";
  const PLAIN_BODY =
    "몸 정보와 몸무게 기록(건강 앱에서 가져온 기록 포함)이 바로 지워지고 되돌릴 수 없습니다. 몸 정보 AI 전송 동의도 함께 거둬집니다. 하루 기준과 AI 대화 기록은 그대로 남습니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.";
  const WITH_LOG_FOOTER =
    "거두면 몸 정보와 몸무게 기록을 바로 지웁니다. 하루 기준과 AI 대화 기록, 말로 시키기 기록은 남습니다.";
  const PLAIN_FOOTER =
    "거두면 몸 정보와 몸무게 기록을 바로 지웁니다. 하루 기준과 AI 대화 기록은 남습니다.";

  async function withdrawMessage() {
    const alert = answerAlert("취소");
    await fireEvent.press(screen.getByTestId("body-storage-withdraw"));
    const [title, message, buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe("몸 정보 저장 동의를 거둘까요?");
    expect(buttons?.map((button) => button.text)).toEqual([
      "취소",
      "거두고 지우기",
    ]);
    return message;
  }

  it.each([
    ["agreed", WITH_LOG_BODY, WITH_LOG_FOOTER],
    ["outdated", WITH_LOG_BODY, WITH_LOG_FOOTER],
    ["none", PLAIN_BODY, PLAIN_FOOTER],
  ] as const)(
    "기록 동의 %s: 경고창 셋째 문장과 꼬리말 둘째 문장",
    async (status, body, footer) => {
      setConsent(consentOf("agreed", "agreed"));
      server.me = {
        ...server.me,
        assistantLogConsent: { status, version: "2026-12-11" },
      };
      await openBodyProfile();
      expect(screen.getByText(footer)).toBeOnTheScreen();
      expect(await withdrawMessage()).toBe(body);
    },
  );

  it("assistantLogConsent 칸이 없는 응답(빌드 8 시절 서버)과 버전이 null인 서버는 지금 문장 그대로", async () => {
    setConsent(consentOf("agreed", "agreed"));
    expect(server.me.assistantLogConsent).toBeUndefined();
    await openBodyProfile();
    expect(screen.getByText(PLAIN_FOOTER)).toBeOnTheScreen();
    expect(await withdrawMessage()).toBe(PLAIN_BODY);
  });

  it("① outdated면 꼬리말은 47.4 outdated 줄 그대로이고, 거두기 경고창은 기록 상태를 따른다", async () => {
    setConsent(consentOf("outdated", "none"));
    server.me = {
      ...server.me,
      assistantLogConsent: { status: "agreed", version: "2026-12-11" },
    };
    await openBodyProfile();
    expect(
      screen.getByText(
        "동의 문구가 바뀌었습니다. 다시 동의할 때까지 저장된 몸 정보는 볼 수 있지만 새로 저장할 수 없습니다.",
      ),
    ).toBeOnTheScreen();
    expect(await withdrawMessage()).toBe(WITH_LOG_BODY);
  });
});
