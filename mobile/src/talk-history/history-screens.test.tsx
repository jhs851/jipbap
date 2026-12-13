import * as Haptics from "expo-haptics";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import type {
  ConversationListItem,
  ConversationView,
} from "../../../domain/conversation.ts";
import { line } from "../assistant/testing/proposal-fixtures";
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

/** 2026-12-06(일) 오후 3:20 한국 시간 */
const NOW = new Date("2026-12-06T06:20:00.000Z");

let server: FakeServer;
/** 서버에 남은 대화 (최신이 앞) */
let stored: ConversationView[];
/** network: 서버에 닿지 못함, fail: 500 */
let deleteReply: "ok" | "network" | "fail";
let failReads: boolean;

const OUT = line(
  "line-1",
  { type: "mark_meal_out", date: "2026-12-09", slot: "dinner", kind: null },
  [],
);
const SWAP = line(
  "line-2",
  { type: "swap_meal", date: "2026-12-10", slot: "lunch", recipeId: 3 },
  [],
);

function applied(): ConversationView {
  return {
    id: 7,
    state: "applied",
    startedAt: "2026-12-06T06:00:00.000Z",
    lastActivityAt: "2026-12-06T06:05:00.000Z",
    turns: [
      {
        turnNo: 1,
        userText: "Change Wednesday dinner",
        replyKind: "clarification",
        replyText: "외식으로 할까요, 스킵으로 할까요?",
        replyLines: null,
        appliedLines: null,
        at: "2026-12-06T06:01:00.000Z",
      },
      {
        turnNo: 2,
        userText: "Eat out",
        replyKind: "proposal",
        replyText: null,
        replyLines: { lines: [OUT, SWAP], notes: [] },
        // 외식 줄만 외식으로 골라 적용, 교체 줄은 체크를 풀어 뺐다
        appliedLines: [
          {
            action: { ...OUT.preview.action, kind: "eat_out" },
            basis: { before: "b", after: "a" },
          },
        ],
        at: "2026-12-06T06:05:00.000Z",
      },
    ],
  } as ConversationView;
}

function abandoned(): ConversationView {
  return {
    id: 3,
    state: "abandoned",
    startedAt: "2026-12-04T01:00:00.000Z",
    lastActivityAt: "2026-12-04T01:02:00.000Z",
    turns: [
      {
        turnNo: 1,
        userText: `${"가".repeat(78)}\n나다라`,
        replyKind: "clarification",
        replyText: "어느 날인가요?",
        replyLines: null,
        appliedLines: null,
        at: "2026-12-04T01:02:00.000Z",
      },
    ],
  };
}

function listOf(views: ConversationView[]): ConversationListItem[] {
  return views.map((view) => ({
    id: view.id,
    startedAt: view.startedAt,
    lastActivityAt: view.lastActivityAt,
    firstText: (view.turns[0]?.userText ?? "").slice(0, 80),
    turnCount: view.turns.length,
    state: view.state,
  }));
}

/** 대화 기록 API (api-v3 8.5)만 따로 답한다. 나머지는 fake-server */
function installHistory() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (!path.startsWith("/api/conversations")) return previous(input, init);
      const method = init?.method ?? "GET";
      server.calls.push(`${method} ${path}`);
      const one = path.match(/^\/api\/conversations\/(\d+)$/);
      if (method === "DELETE") {
        if (deleteReply === "network") {
          throw new TypeError("Network request failed");
        }
        if (deleteReply === "fail") {
          return json(500, { ok: false, reason: "unexpected" });
        }
        stored = one ? stored.filter((view) => view.id !== Number(one[1])) : [];
        return json(200, { ok: true });
      }
      if (failReads) return json(500, { ok: false, reason: "unexpected" });
      if (one) {
        const view = stored.find((item) => item.id === Number(one[1]));
        return view
          ? json(200, { ok: true, view })
          : json(404, { ok: false, reason: "not_found" });
      }
      return json(200, { ok: true, view: listOf(stored) });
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
  jest.useFakeTimers({ now: NOW, doNotFake: ["queueMicrotask"] });
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  stored = [applied(), abandoned()];
  deleteReply = "ok";
  failReads = false;
  installHistory();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function openList() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/conversations" });
  return screen.findByTestId("history-row-7");
}

async function openConversation(id: number) {
  await openList();
  await fireEvent.press(screen.getByTestId(`history-row-${id}`));
  await screen.findByTestId("conversation-delete");
}

describe("F3-27 대화 기록 (design-v3 46장)", () => {
  it("1번: 설정 AI 묶음에 대화 기록 칸이 있고 누르면 목록. 최신이 위, 칸마다 처음 말·때·적용", async () => {
    await renderRouter(APP_DIR, { initialUrl: "/settings" });
    const entry = await screen.findByRole("button", { name: "대화 기록" });
    await fireEvent.press(entry);
    await screen.findByTestId("history-row-7");
    expect(
      screen.getByText(
        "AI가 되물어 이어진 대화만 여기에 보입니다. 한 번에 끝난 말로 시키기는 여기에 보이지 않습니다. 대화는 마지막으로 주고받은 때부터 90일이 지나면 저절로 지워집니다. 모두 지우기는 말로 시키기 기록(설정의 AI에서 켠 경우)도 함께 지웁니다.",
      ),
    ).toBeOnTheScreen();
    const rows = screen.getAllByTestId(/^history-row-/);
    expect(rows.map((row) => row.props.testID)).toEqual([
      "history-row-7",
      "history-row-3",
    ]);
    expect(
      screen.getByLabelText("Change Wednesday dinner, 오늘 오후 3:05, 적용함"),
    ).toBeOnTheScreen();
    // 80글자로 잘린 말 + …, 줄 바꿈은 빈칸 (46.2)
    expect(screen.getByText(`${"가".repeat(78)} 나…`)).toBeOnTheScreen();
    expect(
      screen.getByText("12.4(금) 오전 10:02 · 적용 안 함"),
    ).toBeOnTheScreen();
  });

  it("1번: 적용한 대화를 열면 읽기만, 머리 줄·말풍선·적용한 줄 표시", async () => {
    await openConversation(7);
    expect(
      screen.getByText("오늘 오후 3:00 시작 · 할 일을 적용한 대화입니다."),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("AI, 외식으로 할까요, 스킵으로 할까요?"),
    ).toBeOnTheScreen();
    const card = screen.getByTestId("talk-past-lines");
    expect(within(card).getByText("할 일 목록 · 적용함")).toBeOnTheScreen();
    expect(within(card).getByText("적용함")).toBeOnTheScreen();
    expect(within(card).getByText("적용하지 않음")).toBeOnTheScreen();
    // 외식을 고른 줄은 제목에 고른 값
    expect(card.props.accessibilityLabel).toMatch(
      /^AI, 할 일 목록, 적용함, .*외식, 적용함, .*, 적용하지 않음$/,
    );
    expect(
      screen.getByText(
        "기록은 보기만 할 수 있습니다. 이어서 하려면 말로 시키기에서 새로 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByPlaceholderText(/./)).toBeNull();
  });

  it("2번: 한 대화 지우기 → 확인하면 목록으로 돌아가 그 대화가 없고 완료 알림, 진동 success", async () => {
    await openConversation(7);
    const alert = answerAlert("지우기");
    await fireEvent.press(screen.getByTestId("conversation-delete"));
    expect(await screen.findByText("대화를 지웠습니다.")).toBeOnTheScreen();
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("이 대화를 지울까요?");
    expect(message).toBe(
      "지운 대화는 되돌릴 수 없습니다. 이 대화로 적용한 식단·설정은 그대로입니다.",
    );
    expect(screen.queryByTestId("history-row-7")).toBeNull();
    expect(screen.getByTestId("history-row-3")).toBeOnTheScreen();
    expect(server.calls).toContain("DELETE /api/conversations/7");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("2번: 취소하면 아무 일도 없다", async () => {
    await openConversation(7);
    answerAlert("취소");
    await fireEvent.press(screen.getByTestId("conversation-delete"));
    await act(async () => {});
    expect(screen.getByTestId("conversation-delete")).toBeOnTheScreen();
    expect(server.calls.some((call) => call.startsWith("DELETE"))).toBe(false);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("2번: 모두 지우기 → 개수가 든 확인 → 빈 기록 위에 완료 알림", async () => {
    await openList();
    const alert = answerAlert("모두 지우기");
    await fireEvent.press(screen.getByTestId("history-delete-all"));
    expect(
      await screen.findByText("대화 기록을 모두 지웠습니다."),
    ).toBeOnTheScreen();
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("대화 기록을 모두 지울까요?");
    expect(message).toBe(
      "대화 2개가 지워지고 되돌릴 수 없습니다. 대화로 적용한 식단·설정은 그대로입니다.",
    );
    expect(screen.getByText("대화 기록이 없습니다")).toBeOnTheScreen();
    expect(server.calls).toContain("DELETE /api/conversations");
  });

  it("3번: 빈 기록이면 안내·목록·모두 지우기 대신 빈 화면", async () => {
    stored = [];
    await renderRouter(APP_DIR, { initialUrl: "/settings/conversations" });
    expect(await screen.findByText("대화 기록이 없습니다")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "말로 시키기에서 AI가 되물어 이어진 대화가 여기에 90일 동안 남습니다. 한 번에 끝난 말로 시키기는 여기에 보이지 않습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("history-delete-all")).toBeNull();
  });

  it("3번: 불러오기 실패면 오류 화면, 다시 시도하면 목록", async () => {
    failReads = true;
    await renderRouter(APP_DIR, { initialUrl: "/settings/conversations" });
    expect(
      await screen.findByText("화면을 불러오지 못했습니다"),
    ).toBeOnTheScreen();
    failReads = false;
    await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByTestId("history-row-7")).toBeOnTheScreen();
  });

  it("3번: 비행기 모드에서 한 대화 지우기 실패 → 연결 문구, 지워진 것처럼 보이지 않고 다시 누를 수 있다, 진동 error", async () => {
    await openConversation(7);
    deleteReply = "network";
    answerAlert("지우기");
    await fireEvent.press(screen.getByTestId("conversation-delete"));
    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("talk-past-lines")).toBeOnTheScreen();
    expect(screen.getByTestId("conversation-delete")).toBeEnabled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("3번: 모두 지우기 서버 오류 → 실패 문구, 목록 그대로", async () => {
    await openList();
    deleteReply = "fail";
    answerAlert("모두 지우기");
    await fireEvent.press(screen.getByTestId("history-delete-all"));
    expect(
      await screen.findByText("지우지 못했습니다. 잠시 뒤 다시 시도해 주세요."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("history-row-7")).toBeOnTheScreen();
    expect(screen.getByTestId("history-row-3")).toBeOnTheScreen();
  });

  it("3번: 다른 기기에서 지운 대화는 찾지 못함", async () => {
    await openList();
    stored = stored.filter((view) => view.id !== 3);
    await fireEvent.press(screen.getByTestId("history-row-3"));
    expect(await screen.findByText("대화를 찾지 못했습니다")).toBeOnTheScreen();
    expect(
      screen.getByText("지웠거나 90일이 지나 저절로 지워진 대화입니다."),
    ).toBeOnTheScreen();
  });

  it("4번: AI가 꺼진 사람도 칸이 있고 보고 지운다. 보기만 안내는 말로 시키기를 권하지 않는다", async () => {
    server.me = { ...server.me, aiEnabled: false };
    await renderRouter(APP_DIR, { initialUrl: "/settings" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "대화 기록" }),
    );
    await fireEvent.press(await screen.findByTestId("history-row-3"));
    expect(
      await screen.findByText("기록은 보기만 할 수 있습니다."),
    ).toBeOnTheScreen();
    answerAlert("지우기");
    await fireEvent.press(screen.getByTestId("conversation-delete"));
    expect(await screen.findByText("대화를 지웠습니다.")).toBeOnTheScreen();
    expect(screen.queryByTestId("history-row-3")).toBeNull();
  });

  it("목록 칸의 이름과 힌트 (46.2 VoiceOver)", async () => {
    await openList();
    const row = screen.getByTestId("history-row-7");
    expect(row.props.accessibilityHint).toBe("두 번 탭하면 대화를 엽니다");
    expect(row.props.accessibilityRole).toBe("button");
  });
});
