/**
 * 대화의 몸 정보 줄 (v3 F3-31, design-v3 50장, 47.3-2·47.5, api-v3 8.14). 서버는 가짜(assistant-fake + 몸 정보 주소)이고 AI는 부르지 않는다.
 * 오늘 2026-12-07(월), 계산 예 가(2,140·150).
 */
import * as Haptics from "expo-haptics";
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import type { BodyProfileReadView } from "../../../domain/body-profile.ts";
import { conversationInfo } from "../../../domain/conversation.ts";
import { json } from "../testing/fake-response";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { color } from "../theme/tokens";
import { writeAssistantDraft } from "./assistant-draft";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
} from "./testing/assistant-fake";
import {
  BODY_TODAY,
  DISCLAIMER,
  FIRST_SAVE_LINE,
  RECORD_LINE,
  standardLine,
} from "./testing/body-line-fixtures";
import { openSheet, openUnlockedApp, sendText } from "./testing/open-assistant";
import { note, proposalOf } from "./testing/proposal-fixtures";
import { resetSecureStore } from "./testing/secure-store-mock";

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
  jest.requireActual("./testing/app-tabs-with-bar"),
);
jest.mock("expo-secure-store", () =>
  jest.requireActual("./testing/secure-store-mock"),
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

const WEEK = "2026-12-07";
const FIRST = "175에 75킬로, 91년생 남자인데 3개월에 5킬로 빼고 싶어";
const WEIGHT_TEXT = "오늘 72.4킬로";
const FOOTER =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 하루 상태는 바뀐 기준으로 바로 다시 판정됩니다.";
const DECLINED =
  "몸 정보를 AI로 보내지 않아 대화로는 할 수 없습니다. 몸 정보 화면에서는 직접 넣고 기준을 계산할 수 있습니다.";
const ID = 21;

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;
/** 받은 ② 동의 요청 수와 답 */
let aiAgreed: number;
let aiReply: "ok" | "body_consent_required" | "network";
let read: BodyProfileReadView;

/** 몸 정보 화면의 읽기 주소와 ② 동의 주소 (나머지는 fake-server) */
function installBodyEndpoints() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (path === "/api/today") {
        return json(200, { ok: true, today: BODY_TODAY, weekStart: WEEK });
      }
      if (path === "/api/weight-records") {
        return json(200, { ok: true, view: [] });
      }
      if (path === "/api/body-profile" && method === "GET") {
        return json(200, { ok: true, view: read });
      }
      if (path === "/api/me/body-ai-consent" && method === "POST") {
        aiAgreed += 1;
        if (aiReply === "network")
          throw new TypeError("Network request failed");
        if (aiReply !== "ok") {
          return json(403, { ok: false, reason: aiReply });
        }
        server.me = {
          ...server.me,
          bodyConsent: {
            ...server.me.bodyConsent,
            ai: { ...server.me.bodyConsent.ai, status: "agreed" },
          },
        };
        return json(200, { ok: true });
      }
      return previous(input, init);
    },
  ) as typeof fetch;
}

function setStorage(
  status: "none" | "agreed" | "outdated",
  version: string | null,
) {
  server.me = {
    ...server.me,
    bodyConsent: {
      storage: { status, version },
      ai: { status: "none", version },
    },
  };
}

beforeEach(() => {
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer(BODY_TODAY);
  server.weeks[WEEK] = { status: "draft" };
  server.settings = { ...server.settings, dailyKcal: 1800, dailyProteinG: 165 };
  setStorage("agreed", "e2e-test");
  installFakeServer(server);
  aiAgreed = 0;
  aiReply = "ok";
  read = { profile: null, currentWeight: null, staleWeight: null };
  installBodyEndpoints();
  fake = createAssistantFake();
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

async function openTalk(path = "/") {
  await openUnlockedApp(WEEK, BODY_TODAY, path);
  await openSheet();
}

/** 경고창의 단추를 누른다 */
async function pressAlert(label: string) {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[] | undefined;
  await waitFor(() => expect(buttons).toBeDefined());
  buttons?.find((button) => button.text === label)?.onPress?.();
}

describe("F3-31 features (design-v3 50.0)", () => {
  it("몸 정보 저장 동의 버전이 있으면 body_info를 싣는다", async () => {
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await waitFor(() => expect(fake.proposalBodies).toHaveLength(1));
    expect(
      (fake.proposalBodies[0] as unknown as { features: string[] }).features,
    ).toContain("body_info");
  });

  it("버전이 null이면 싣지 않는다", async () => {
    setStorage("none", null);
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await waitFor(() => expect(fake.proposalBodies).toHaveLength(1));
    expect(
      (fake.proposalBodies[0] as unknown as { features: string[] }).features,
    ).not.toContain("body_info");
  });
});

describe("F3-31 1번 몸 정보 줄과 적용 (50.1, 50.3)", () => {
  it("저장 줄·하루 기준 줄, 꼬리말, 의학 조언 문구는 줄을 빼도 보인다", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    await openTalk();
    await sendText(FIRST);

    expect(await screen.findByText("몸 정보 저장")).toBeOnTheScreen();
    expect(screen.getByText("오늘 몸무게 75.0 kg (새 기록)")).toBeOnTheScreen();
    expect(screen.getByText("칼로리 1,800 → 2,140 kcal")).toBeOnTheScreen();
    expect(screen.getByText("기초대사량: 계산값(어림)")).toBeOnTheScreen();
    expect(screen.getByText(FOOTER)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("checkbox", { name: "하루 기준 바꾸기, 적용에 넣기" }),
    );
    expect(screen.getByText(DISCLAIMER)).toBeOnTheScreen();
  });

  it("몸 정보 줄만 적용하면 몸 정보 화면, 하루 기준 묶음 아래 완료 알림, 진동 success", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    await openTalk();
    await sendText(FIRST);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (2)" }),
    );

    expect(await screen.findByTestId("body-profile-screen")).toBeOnTheScreen();
    expect(
      within(await screen.findByTestId("body-standard-notice")).getByText(
        "적용했습니다. 2줄이 바뀌었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(fake.applyBodies[0]?.lines.map((line) => line.action.type)).toEqual([
      "save_body_profile",
      "apply_daily_standard",
    ]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("5번: 비행기 모드에서 적용하면 시트 그대로 실패 문구, 하루 기준은 그대로", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    await openTalk();
    await sendText(FIRST);
    const apply = await screen.findByRole("button", { name: "적용 (2)" });
    const working = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await fireEvent.press(apply);

    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    globalThis.fetch = working;
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-profile-screen")).toBeNull();
    expect(server.settings.dailyKcal).toBe(1800);
  });

  it("경고가 있는 하루 기준 줄은 경고창부터. 취소면 보내지 않고, 적용이면 보낸다", async () => {
    fake.proposal = proposalOf([
      FIRST_SAVE_LINE,
      standardLine({ warnings: ["weekly_loss_over_1kg"] }),
    ]);
    await openTalk();
    await sendText(FIRST);
    expect(
      await screen.findByText("한 주에 1 kg 넘게 빼는 목표입니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (2)" }));

    expect(alert).toHaveBeenCalledWith(
      "경고가 있는 기준을 적용할까요?",
      "한 주에 1 kg 넘게 빼는 목표입니다.\n\n이 기준으로 지내기 전에 의사나 영양 전문가와 상담해 보세요.",
      expect.any(Array),
    );
    await pressAlert("취소");
    expect(fake.applyBodies).toHaveLength(0);

    await fireEvent.press(screen.getByRole("button", { name: "적용 (2)" }));
    await pressAlert("적용");
    await waitFor(() => expect(fake.applyBodies).toHaveLength(1));
  });

  it("하루 기준 줄의 체크를 풀면 경고창 없이 보낸다", async () => {
    fake.proposal = proposalOf([
      FIRST_SAVE_LINE,
      standardLine({ warnings: ["below_bmr"] }),
    ]);
    await openTalk();
    await sendText(FIRST);
    await fireEvent.press(
      await screen.findByRole("checkbox", {
        name: "하루 기준 바꾸기, 적용에 넣기",
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "적용 (1)" }));
    await waitFor(() => expect(fake.applyBodies).toHaveLength(1));
    expect(alert).not.toHaveBeenCalled();
  });

  it("recommendation_changed면 줄 안 문구와 다시 보내기 안내", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 1, reason: "recommendation_changed" }],
    };
    await openTalk();
    await sendText(FIRST);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (2)" }),
    );

    expect(
      await screen.findByText(
        "하루 기준: 목록을 만든 뒤 몸 정보나 몸무게가 달라져 계산이 바뀌었습니다. 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "적용하지 않았습니다. 하루 기준 계산이 바뀌었습니다. 다시 보내 새 목록을 받아 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "다시 보내기" }),
    ).toBeOnTheScreen();
  });

  it("50.3: 적용 거절 invalid_input에 칸 오류가 오면 줄 이름과 칸 문구, 칸 오류가 없으면 공통 거절", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [
        {
          index: 0,
          reason: "invalid_input",
          errors: [
            { field: "weightKg", code: "out_of_range" },
            { field: "heightCm", code: "out_of_range" },
          ],
        },
        { index: 1, reason: "invalid_input" },
      ],
    };
    await openTalk();
    await sendText(FIRST);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (2)" }),
    );
    const text = await screen.findByText(/^몸 정보 저장: 몸무게는/);
    expect(text).toHaveTextContent(
      /^몸 정보 저장: 몸무게는 30\.0~300\.0 kg 사이로 넣어 주세요\.\s*몸 정보 저장: 키는 .+/,
    );
  });

  it("50.3: 적용 거절의 양 칸 required는 그 줄의 목표 종류로 빼고/늘리고, 목록 사유처럼 모르면 목표의 양", async () => {
    fake.proposal = proposalOf([FIRST_SAVE_LINE, standardLine()]);
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [
        {
          index: 0,
          reason: "invalid_input",
          errors: [{ field: "goalAmountKg", code: "required" }],
        },
      ],
    };
    await openTalk();
    await sendText(FIRST);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (2)" }),
    );
    expect(
      await screen.findByText("몸 정보 저장: 빼고 싶은 양을 넣어 주세요."),
    ).toBeOnTheScreen();

    const { bodyReasonMessage } = jest.requireActual<
      typeof import("./assistant-body-reasons")
    >("./assistant-body-reasons");
    expect(
      bodyReasonMessage(
        "invalid_input",
        {
          actionType: "save_body_profile",
          fieldErrors: [{ field: "goalAmountKg", code: "required" }],
        },
        "2026-12-07",
      ),
    ).toBe("몸 정보 저장: 목표의 양을 넣어 주세요.");
  });

  it("관찰 1: 무리한 목표면 저장 줄은 처음에 빠져 있고 칸 안 알림", async () => {
    fake.proposal = proposalOf(
      [FIRST_SAVE_LINE],
      [
        note("recommendation_out_of_range", {
          actionType: "recalculate_daily_standard",
        }),
      ],
    );
    await openTalk();
    await sendText(FIRST);
    expect(
      await screen.findByText(
        "이 목표로는 하루 기준을 낼 수 없습니다. 넣고 적용하면 몸 정보만 저장되고 하루 기준은 그대로입니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("checkbox", { name: "몸 정보 저장, 적용에 넣기" }),
    ).not.toBeChecked();
    expect(
      screen.getByText("적용할 줄을 하나 이상 넣어 주세요."),
    ).toBeOnTheScreen();
  });

  it("관찰 3: 저장 줄과 겹치는 오늘 몸무게 기록 줄은 그리지 않고 보내지 않는다", async () => {
    const same = {
      ...RECORD_LINE,
      id: "same",
      preview: {
        ...RECORD_LINE.preview,
        action: {
          type: "record_weight" as const,
          date: BODY_TODAY,
          weightKg: 75,
          skeletalMuscleKg: null,
        },
        fields: [],
      },
    };
    fake.proposal = proposalOf([FIRST_SAVE_LINE, same, standardLine()]);
    await openTalk();
    await sendText(FIRST);
    expect(
      await screen.findByRole("button", { name: "적용 (2)" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("몸무게 기록: 오늘 75.0 kg")).toBeNull();
  });
});

describe("F3-31 2번 ②가 필요할 때 (50.2, 47.3-2)", () => {
  it("한 문장: 시트가 ② 내용으로 바뀌고, 동의하면 같은 말을 같은 키로 다시 보낸다", async () => {
    let calls = 0;
    fake.proposal = () => {
      calls += 1;
      return calls === 1
        ? { ok: false, reason: "body_ai_consent_required" }
        : proposalOf([RECORD_LINE]);
    };
    await openTalk();
    await sendText(WEIGHT_TEXT);

    expect(await screen.findByTestId("talk-body-ai-consent")).toBeOnTheScreen();
    expect(screen.getByText("몸 정보 AI 전송 동의")).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 이어 말하기" }),
    );

    expect(
      await screen.findByText("몸무게 기록: 오늘 72.4 kg"),
    ).toBeOnTheScreen();
    expect(aiAgreed).toBe(1);
    expect(fake.proposalBodies.map((body) => body.text)).toEqual([
      WEIGHT_TEXT,
      WEIGHT_TEXT,
    ]);
    expect(fake.proposalKeys[1]).toBe(fake.proposalKeys[0]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("한 문장: 동의 뒤 기다리는 중에 처음 그려진 입력칸은 결과가 오면 새로 그려져 고칠 수 있고 글자가 ink다 (design-v3 50.15 fe 고칠 것 1)", async () => {
    let calls = 0;
    fake.proposal = () => {
      calls += 1;
      return calls === 1
        ? { ok: false, reason: "body_ai_consent_required" }
        : proposalOf([RECORD_LINE]);
    };
    await openTalk();
    await sendText(WEIGHT_TEXT);
    let release = () => {};
    fake.holdProposal = new Promise((resolve) => {
      release = resolve;
    });
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 이어 말하기" }),
    );

    // iOS 입력칸은 색 스타일이 바뀌어도 이미 있는 글자를 다시 칠하지 않아, 기다림이 풀릴 때 새 입력칸이어야 한다
    const waitingInput = await screen.findByLabelText("말로 시키기 입력");
    expect(waitingInput).toHaveProp("editable", false);
    expect(waitingInput).toHaveStyle({ color: color.light.inkMuted });
    release();

    expect(
      await screen.findByText("몸무게 기록: 오늘 72.4 kg"),
    ).toBeOnTheScreen();
    const input = screen.getByLabelText("말로 시키기 입력");
    expect(input).not.toBe(waitingInput);
    expect(input).toHaveProp("editable", true);
    expect(input).toHaveProp("defaultValue", WEIGHT_TEXT);
    expect(input).toHaveStyle({ color: color.light.ink });
  });

  it("한 문장: 동의하지 않으면 원래 모양, 보낸 글은 그대로, 할 수 없는 것에 거절 안내와 몸 정보 화면 열기", async () => {
    fake.proposal = { ok: false, reason: "body_ai_consent_required" };
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하지 않음" }),
    );

    expect(await screen.findByText(DECLINED)).toBeOnTheScreen();
    expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
      "defaultValue",
      WEIGHT_TEXT,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "몸 정보 화면 열기" }),
    );
    expect(await screen.findByTestId("body-profile-screen")).toBeOnTheScreen();
  });

  it("대화: 머리 닫기는 동의하지 않음과 같다. 아래 막대 ① 자리에 거절 안내, 대화는 열린 채", async () => {
    fake.proposal = {
      ok: true,
      clarification: { question: "어떤 활동량인가요?" },
      conversation: conversationInfo(ID, 1),
    } as never;
    fake.message = () => ({
      ok: false,
      reason: "body_ai_consent_required",
      conversation: conversationInfo(ID, 1),
    });
    await openTalk();
    await sendText(FIRST);
    await fireEvent.changeText(
      await screen.findByTestId("talk-input"),
      "앉아서 일하고 근력 운동은 해",
    );
    await fireEvent.press(screen.getByRole("button", { name: "보내기" }));
    await screen.findByTestId("talk-body-ai-consent");
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));

    expect(
      within(await screen.findByTestId("talk-body-notice")).getByText(DECLINED),
    ).toBeOnTheScreen();
    expect(fake.ended).toEqual([]);
    expect(screen.getByTestId("talk-input")).toBeOnTheScreen();
  });

  it("동의 중 그사이 ①을 거뒀으면 ① 안내", async () => {
    aiReply = "body_consent_required";
    fake.proposal = { ok: false, reason: "body_ai_consent_required" };
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 이어 말하기" }),
    );
    expect(
      await screen.findByText(
        "몸 정보 저장 동의가 없어 대화로는 몸 정보를 다룰 수 없습니다. 몸 정보 화면에서 먼저 동의하고 넣어 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("동의 요청이 서버에 닿지 못하면 ② 내용 그대로 실패 알림", async () => {
    aiReply = "network";
    fake.proposal = { ok: false, reason: "body_ai_consent_required" };
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await fireEvent.press(
      await screen.findByRole("button", { name: "동의하고 이어 말하기" }),
    );
    await waitFor(() => expect(aiAgreed).toBe(1));
    expect(screen.getByTestId("talk-body-ai-consent")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});

describe("F3-31 3번 사유 (50.4, 47.5)", () => {
  it("① 없음 사유의 몸 정보 화면 열기: ① 없음이면 ① 시트부터", async () => {
    setStorage("none", "e2e-test");
    fake.proposal = proposalOf(
      [],
      [
        note("body_consent_required", {
          actionType: "record_weight",
          screen: "settings",
        }),
      ],
    );
    await openTalk();
    await sendText(WEIGHT_TEXT);
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보 화면 열기" }),
    );
    expect(
      await screen.findByTestId("body-storage-consent-sheet"),
    ).toBeOnTheScreen();
  });

  it("다시 동의 전·동의함이면 시트 없이 몸 정보 화면 (decisions 362)", async () => {
    fake.proposal = proposalOf([], [note("no_current_weight")]);
    await openTalk();
    await sendText("기준 다시 계산해 줘");
    expect(
      await screen.findByText(/^몸무게 기록이 없어 하루 기준을/),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "몸 정보 화면 열기" }),
    );
    expect(await screen.findByTestId("body-profile-screen")).toBeOnTheScreen();
  });

  it("F3-34 (마) 362행: ① 다시 동의 전(outdated)이면 ① 시트 없이 몸 정보 화면, 맨 위 알림이 다시 동의를 권한다 (48.2 0번)", async () => {
    setStorage("outdated", "e2e-test");
    fake.proposal = proposalOf([], [note("no_current_weight")]);
    await openTalk();
    await sendText("기준 다시 계산해 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보 화면 열기" }),
    );
    expect(await screen.findByTestId("body-profile-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-storage-consent-sheet")).toBeNull();
    expect(
      screen.getByText(
        "몸 정보 저장 동의 문구가 바뀌었습니다. 다시 동의해야 새로 저장할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-storage-agree-again")).toBeOnTheScreen();
  });

  it("나이 밖은 설정 화면으로 가기", async () => {
    fake.proposal = proposalOf(
      [],
      [
        note("age_out_of_range", {
          actionType: "recalculate_daily_standard",
          currentValues: [{ field: "age", value: 18 }],
        }),
      ],
    );
    await openTalk();
    await sendText("기준 다시 계산해 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "설정 화면으로 가기" }),
    );
    expect(await screen.findByTestId("settings-ai")).toBeOnTheScreen();
  });
});
