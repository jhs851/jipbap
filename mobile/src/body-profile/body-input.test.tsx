import * as Haptics from "expo-haptics";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Alert } from "react-native";
import type { BodyProfileReadView } from "../../../domain/body-profile.ts";
import type { BodyRecommendationView } from "../../../domain/body-recommendation.ts";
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
const TODAY = "2026-12-07";

let server: FakeServer;
/** 몸 정보 PUT의 답: ok, network(서버에 닿지 못함), consent(403) */
let saveReply: "ok" | "network" | "consent";
let saved: Record<string, unknown>[];
let applied: { kcal: number; proteinG: number }[];
let recommendation: BodyRecommendationView;
let read: BodyProfileReadView;

/** 계산 예 가의 추천 */
const GA: BodyRecommendationView = {
  kcal: 2140,
  proteinG: 150,
  bmr: { kcal: 1673.75, source: "calculated" },
  warnings: [],
  savable: true,
  remeasureBmr: false,
  goalReached: false,
  currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
  staleWeight: null,
  disclaimer: "의학 조언 문구",
};

function installBodyEndpoints() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (path === "/api/today") {
        return json(200, { ok: true, today: TODAY, weekStart: TODAY });
      }
      if (path === "/api/weight-records") {
        return json(200, { ok: true, view: [] });
      }
      if (path === "/api/body-profile" && method === "GET") {
        return json(200, { ok: true, view: read });
      }
      if (path === "/api/body-profile" && method === "PUT") {
        server.calls.push(`PUT ${path}`);
        if (saveReply === "network") {
          throw new TypeError("Network request failed");
        }
        if (saveReply === "consent") {
          return json(403, { ok: false, reason: "body_consent_required" });
        }
        saved.push(JSON.parse(String(init?.body)));
        return json(200, { ok: true });
      }
      if (path === "/api/body-profile/recommendation") {
        return json(200, { ok: true, view: recommendation });
      }
      if (path === "/api/body-profile/recommendation/apply") {
        const body = JSON.parse(String(init?.body)) as {
          kcal: number;
          proteinG: number;
        };
        applied.push(body);
        server.settings = {
          ...server.settings,
          dailyKcal: body.kcal,
          dailyProteinG: body.proteinG,
        };
        return json(200, { ok: true });
      }
      return previous(input, init);
    },
  ) as typeof fetch;
}

beforeEach(() => {
  jest.clearAllMocks();
  server = createFakeServer(TODAY);
  installFakeServer(server);
  server.me = {
    ...server.me,
    bodyConsent: {
      storage: { status: "agreed", version: "e2e-test" },
      ai: { status: "none", version: "e2e-test" },
    },
  };
  server.settings = { ...server.settings, dailyKcal: 1800, dailyProteinG: 165 };
  saveReply = "ok";
  saved = [];
  applied = [];
  recommendation = GA;
  read = {
    profile: null,
    currentWeight: { date: "2026-12-05", weightKg: 73.6, source: "manual" },
    staleWeight: null,
  };
  installBodyEndpoints();
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function openInput() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/body-profile" });
  await fireEvent.press(
    await screen.findByRole("button", { name: "몸 정보 넣기" }),
  );
  await screen.findByTestId("body-input-screen");
}

/** 계산 예 가. height만 바꿔 넣을 수 있다 */
async function fillGa(height = "175.0") {
  await fireEvent.changeText(screen.getByTestId("body-birth-year"), "1991");
  await fireEvent.changeText(screen.getByTestId("body-weight"), "75.0");
  await fireEvent.press(screen.getByRole("button", { name: "남" }));
  await fireEvent.changeText(screen.getByTestId("body-height"), height);
  await fireEvent.press(screen.getByRole("button", { name: /^앉아서 지냄, / }));
  await fireEvent.press(screen.getByRole("button", { name: "함" }));
  await fireEvent.press(screen.getByRole("button", { name: "감량" }));
  await fireEvent.changeText(screen.getByTestId("body-goal-amount"), "5.0");
  await fireEvent.changeText(screen.getByTestId("body-goal-weeks"), "13");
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

describe("F3-29 몸 정보 입력과 공식 추천 (design-v3 48.2~48.4)", () => {
  it("10번: 오늘 기록이 없으면 몸무게 칸은 비고 마지막 기록이 보인다", async () => {
    await openInput();
    expect(screen.getByTestId("body-weight").props.value).toBe("");
    expect(
      screen.getByText("마지막 기록: 73.6 kg · 12.5(토) · 직접"),
    ).toBeOnTheScreen();
  });

  it("6번: 범위 밖 키는 칸 문구와 입력을 확인해 주세요, 보내지 않고 입력이 남는다", async () => {
    await openInput();
    await fillGa("250.1");
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 추천 보기" }),
    );
    expect(
      await screen.findByText("키는 100.0~250.0 cm 사이로 넣어 주세요."),
    ).toBeOnTheScreen();
    expect(screen.getByText("입력을 확인해 주세요.")).toBeOnTheScreen();
    expect(screen.getByTestId("body-height").props.value).toBe("250.1");
    expect(saved).toEqual([]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("6번: 서버에 닿지 못하면 저장 실패 문구, 입력이 남는다", async () => {
    saveReply = "network";
    await openInput();
    await fillGa();
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 추천 보기" }),
    );
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-weight").props.value).toBe("75.0");
    expect(screen.queryByTestId("body-recommendation-screen")).toBeNull();
  });

  it("2번: 저장하면 추천 기준, 이 기준으로 저장하면 몸 정보 화면에 완료 알림과 새 지금 기준", async () => {
    await openInput();
    await fillGa();
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 추천 보기" }),
    );
    await screen.findByTestId("body-recommendation-screen");
    expect(saved[0]).toMatchObject({
      birthYear: 1991,
      weightKg: 75,
      sex: "male",
      heightCm: 175,
      heightSource: "manual",
      activity: "sedentary",
      strengthTraining: true,
      goalKind: "lose",
      goalAmountKg: 5,
      goalWeeks: 13,
    });
    expect(
      await screen.findByLabelText(
        "칼로리, 지금 1,800킬로칼로리에서 추천 2,140킬로칼로리",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("의학 조언 문구")).toBeOnTheScreen();
    read = {
      ...read,
      currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
    };
    await fireEvent.press(
      screen.getByRole("button", { name: "이 기준으로 저장" }),
    );
    expect(
      await screen.findByText(
        "하루 기준을 바꿨습니다: 2,140 kcal · 단백질 150 g",
      ),
    ).toBeOnTheScreen();
    expect(applied).toEqual([{ kcal: 2140, proteinG: 150 }]);
    expect(
      screen.getByLabelText("지금 기준, 2,140 kcal · 단백질 150 g"),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("3번: 경고가 있으면 한 번 더 확인, 취소하면 보내지 않는다", async () => {
    recommendation = {
      ...GA,
      kcal: 1190,
      warnings: ["weekly_loss_over_1kg", "below_bmr"],
    };
    const alert = answerAlert("취소");
    await renderRouter(APP_DIR, {
      initialUrl: "/settings/body-recommendation?from=input",
    });
    expect(
      await screen.findByText("한 주에 1 kg 넘게 빼는 목표입니다."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("하루 칼로리가 기초대사량(1,674 kcal)보다 낮습니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "이 기준으로 저장" }),
    );
    expect(alert).toHaveBeenCalledWith(
      "경고가 있는 기준을 저장할까요?",
      "한 주에 1 kg 넘게 빼는 목표입니다.\n하루 칼로리가 기초대사량(1,674 kcal)보다 낮습니다.\n\n이 기준으로 지내기 전에 의사나 영양 전문가와 상담해 보세요.",
      expect.anything(),
    );
    await Promise.resolve();
    expect(applied).toEqual([]);
  });

  it("4번: 저장 불가면 저장 단추 대신 안내와 몸 정보 고치기·기준 직접 넣기", async () => {
    recommendation = { ...GA, kcal: -190, savable: false };
    await renderRouter(APP_DIR, {
      initialUrl: "/settings/body-recommendation?from=input",
    });
    expect(
      await screen.findByLabelText(
        "칼로리, 지금 1,800킬로칼로리에서 추천 -190킬로칼로리, 저장할 수 없는 값",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "이 기준으로 저장" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "기준 직접 넣기" }),
    ).toBeOnTheScreen();
  });

  it("47.2 넷째 줄: 저장이 403이면 ① 시트, 동의하지 않고 돌아오면 실패 문구", async () => {
    saveReply = "consent";
    await openInput();
    await fillGa();
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 추천 보기" }),
    );
    await screen.findByTestId("body-storage-consent-sheet");
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하지 않음" }),
    );
    expect(
      await screen.findByText("몸 정보 저장에 동의해야 저장할 수 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-weight").props.value).toBe("75.0");
  });
});
