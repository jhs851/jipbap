import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import type { MobileCartPart } from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import type { CartRunItem } from "./cart-run-model";
import { addCartedToday } from "./carted-today-storage";
import type { CoupangWebViewHandle } from "./coupang-native-web-view";
import type { PageMessage } from "./page-message";
import { useCartRun } from "./use-cart-run";

jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock("./carted-today-storage", () => ({ addCartedToday: jest.fn() }));

const keepAwake = jest.requireMock("expo-keep-awake") as {
  activateKeepAwakeAsync: jest.Mock;
  deactivateKeepAwake: jest.Mock;
};

const appStateListeners = new Set<(state: AppStateStatus) => void>();
jest
  .spyOn(AppState, "addEventListener")
  .mockImplementation((_type, handler) => {
    appStateListeners.add(handler);
    return { remove: () => appStateListeners.delete(handler) };
  });

async function changeAppState(state: AppStateStatus) {
  Object.defineProperty(AppState, "currentState", {
    value: state,
    configurable: true,
  });
  await act(async () => {
    for (const listener of appStateListeners) listener(state);
  });
}

function itemOf(
  index: number,
  overrides: Partial<CartRunItem> = {},
): CartRunItem {
  const productId = String(7000 + index);
  return {
    ingredientId: index,
    name: ["목살", "두부", "계란"][index - 1] ?? `품목${index}`,
    count: 2,
    original: 2,
    stockCheck: false,
    cartUnit: "개",
    itemUnit: null,
    unitAmount: null,
    productUrl: `https://www.coupang.com/vp/products/${productId}`,
    productId,
    savedName: null,
    ...overrides,
  };
}

const ITEMS = [itemOf(1), itemOf(2), itemOf(3)];
const added = (count = 2): MobileCartPart => ({
  size: null,
  count,
  bundle: null,
  result: "added",
});

/** 웹뷰 대신: 앱이 보낸 명령을 모은다 */
async function setUp(items: readonly CartRunItem[] = ITEMS) {
  const posted: Record<string, unknown>[] = [];
  const handle: CoupangWebViewHandle = {
    postMessage: (message) =>
      posted.push(JSON.parse(message) as Record<string, unknown>),
    goBack: () => {},
    reload: () => {},
  };
  const hook = await renderHook(() =>
    useCartRun({ items, today: "2026-12-10", random: () => 0 }),
  );
  const attach = () => {
    const view = hook.result.current.webView;
    if (view === null) throw new Error("웹뷰 없음");
    (view.ref as { current: CoupangWebViewHandle | null }).current = handle;
    return view;
  };
  const lastRunId = () => {
    const run = posted.filter((command) => command.cmd === "cart-run").at(-1);
    return String(run?.runId);
  };
  const page = async (message: PageMessage) => {
    const view = attach();
    await act(async () => view.onPageMessage(message));
  };
  const ready = (index: number) =>
    page({ v: 1, kind: "cart-ready", href: items[index]?.productUrl ?? "" });
  const outcome = (parts: MobileCartPart[], noCartParts = false) =>
    page({
      v: 1,
      kind: "cart-outcome",
      runId: lastRunId(),
      outcome: {
        kind: "done",
        openedName: "가짜 상품",
        parts,
        sizeNotChosen: false,
        notTried: [],
      },
      plan: [],
      sizeNames: [],
      noCartParts,
    });
  const stoppedOutcome = (done: MobileCartPart[] = []) =>
    page({
      v: 1,
      kind: "cart-outcome",
      runId: lastRunId(),
      outcome: { kind: "stopped", done, openedName: "가짜 상품" },
      plan: [],
      sizeNames: [],
      noCartParts: false,
    });
  return {
    hook,
    posted,
    attach,
    ready,
    outcome,
    stoppedOutcome,
    page,
    lastRunId,
  };
}

async function settle() {
  await act(async () => {});
}

async function between() {
  await act(async () => {
    jest.advanceTimersByTime(5_000);
  });
}

function resultOf(hook: Awaited<ReturnType<typeof setUp>>["hook"]) {
  const phase = hook.result.current.phase;
  if (phase.kind !== "result") throw new Error(`결과 아님: ${phase.kind}`);
  return {
    stopReason: phase.stopReason,
    rows: phase.rows.map((row) => [
      row.item.name,
      row.result.kind,
      "why" in row.result ? row.result.why : null,
    ]),
  };
}

beforeEach(async () => {
  jest.useFakeTimers();
  webDataStoreFake.reset();
  webDataStoreFake.signInToCoupang();
  jest.mocked(addCartedToday).mockClear();
  keepAwake.activateKeepAwakeAsync.mockClear();
  keepAwake.deactivateKeepAwake.mockClear();
  Object.defineProperty(AppState, "currentState", {
    value: "active",
    configurable: true,
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("F3-47 1번·54.6 — 쿠팡 확인", () => {
  it("CT_AT 없으면 로그인 판, 로그인 끝을 알리면 담기 시작", async () => {
    webDataStoreFake.reset();
    const { hook } = await setUp();
    await settle();
    expect(hook.result.current.phase).toEqual({ kind: "signin" });
    expect(hook.result.current.webView).toBeNull();
    await act(async () => hook.result.current.signedIn());
    expect(hook.result.current.phase).toEqual({
      kind: "running",
      index: 0,
      stopping: false,
    });
    expect(hook.result.current.webView?.url).toBe(ITEMS[0]?.productUrl);
  });

  it("F3-47 2번: CT_AT이 남아 있으면 로그인 판 없이 바로 담기", async () => {
    const { hook } = await setUp();
    await settle();
    expect(hook.result.current.phase.kind).toBe("running");
    expect(keepAwake.activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
  });
});

describe("F3-48 3·9·11번 — 차례로 담기", () => {
  it("품목마다 상품 화면을 열고 준비되면 담기 명령, 끝나면 간격 뒤 다음 품목, 다 끝나면 결과와 담은 기록", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    const run = await setUp();
    await settle();
    for (const [index, item] of ITEMS.entries()) {
      expect(run.hook.result.current.webView?.url).toBe(item.productUrl);
      expect(run.hook.result.current.webView?.messageSource).toEqual({
        kind: "cart",
        productId: item.productId,
      });
      await run.ready(index);
      expect(run.posted.at(-1)).toMatchObject({
        cmd: "cart-run",
        item: { count: 2, cartUnit: "개", itemUnit: null, unitAmount: null },
        resume: null,
      });
      await run.outcome([added()]);
      if (index < ITEMS.length - 1) {
        // 사람보다 빠르지 않은 간격: 바로 다음 품목을 열지 않는다
        expect(run.hook.result.current.phase).toMatchObject({ index });
        await between();
      }
    }
    expect(resultOf(run.hook)).toEqual({
      stopReason: null,
      rows: [
        ["목살", "added", null],
        ["두부", "added", null],
        ["계란", "added", null],
      ],
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [1, 2, 3]);
    expect(keepAwake.deactivateKeepAwake).toHaveBeenCalled();
    // 담는 동안 서버에 요청을 보내지 않는다 (F3-48 11번)
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("묶음을 누르기 직전 이어 줄 값을 받았다가, 화면을 새로 읽으면 그 값으로 이어 준다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    const resume = {
      progress: {
        choice: { kind: "plain" as const },
        parts: [{ size: null, count: 2, bundle: null }],
        done: [],
        bannerClosed: true,
        openedName: "가짜 상품",
      },
      bundle: { size: 2, unit: "개" as const },
    };
    await run.page({
      v: 1,
      kind: "cart-resume",
      runId: run.lastRunId(),
      resume,
    });
    await run.ready(0);
    expect(
      run.posted.filter((command) => command.cmd === "cart-run"),
    ).toHaveLength(2);
    expect(run.posted.at(-1)).toMatchObject({ cmd: "cart-run", resume });
  });

  it("다른 회의 번호를 단 결과는 버린다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.page({
      v: 1,
      kind: "cart-outcome",
      runId: "other-run",
      outcome: {
        kind: "done",
        openedName: "가짜 상품",
        parts: [added()],
        sizeNotChosen: false,
        notTried: [],
      },
      plan: [],
      sizeNames: [],
      noCartParts: false,
    });
    expect(run.hook.result.current.phase).toEqual({
      kind: "running",
      index: 0,
      stopping: false,
    });
  });
});

describe("F3-48 4번 — 한 품목이 담기지 않으면 그 자리에서 멈춤", () => {
  it("남은 품목은 실패에서 멈춤, 담은 것 없는 실패는 기록하지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await between();
    await run.ready(1);
    await run.outcome([{ ...added(), result: "quantity_mismatch" }]);
    expect(resultOf(run.hook)).toEqual({
      stopReason: "failure",
      rows: [
        ["목살", "added", null],
        ["두부", "failed", null],
        ["계란", "remaining", "after_failure"],
      ],
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [1]);
  });

  it("13-1번: 한 품목 시간 제한이 지나면 확인 필요로 멈춘다 (쿠팡 경고창을 대신 누르지 않음)", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    const phase = run.hook.result.current.phase;
    expect(phase.kind === "result" && phase.rows[0]?.result).toMatchObject({
      kind: "failed",
      reason: "unconfirmed",
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [1]);
  });
});

describe("F3-48 5번 — 멈추기", () => {
  it("품목을 보낸 뒤면 멈춤 명령을 보내고 '멈추는 중', 끝나면 결과 '멈춤'", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await act(async () => run.hook.result.current.stop());
    expect(run.posted.at(-1)).toEqual({
      v: 1,
      cmd: "cart-stop",
      runId: run.lastRunId(),
    });
    expect(run.hook.result.current.phase).toEqual({
      kind: "running",
      index: 0,
      stopping: true,
    });
    await run.stoppedOutcome();
    expect(resultOf(run.hook)).toEqual({
      stopReason: "stopped",
      rows: [
        ["목살", "remaining", "stopped"],
        ["두부", "remaining", "stopped"],
        ["계란", "remaining", "stopped"],
      ],
    });
  });

  it("이미 누른 품목은 끝까지 하고 다음 품목을 열지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await act(async () => run.hook.result.current.stop());
    await run.outcome([added()]);
    expect(resultOf(run.hook).rows).toEqual([
      ["목살", "added", null],
      ["두부", "remaining", "stopped"],
      ["계란", "remaining", "stopped"],
    ]);
  });

  it("품목 사이 간격에서 멈추면 바로 결과", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await act(async () => run.hook.result.current.stop());
    expect(resultOf(run.hook).stopReason).toBe("stopped");
  });
});

describe("F3-48 6번 — 앱이 배경으로 감", () => {
  it("보낸 품목은 소식이 없으면 '앱을 떠난 사이 누른 품목', 남은 품목은 '앱을 떠나 멈춤'", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await changeAppState("background");
    expect(run.posted.at(-1)).toMatchObject({ cmd: "cart-stop" });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(run.hook.result.current.phase.kind).toBe("running");
    await changeAppState("active");
    expect(resultOf(run.hook)).toEqual({
      stopReason: "left_app",
      rows: [
        ["목살", "left_unknown", null],
        ["두부", "remaining", "left_app"],
        ["계란", "remaining", "left_app"],
      ],
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [1]);
  });

  it("떠난 사이 그 품목이 담겼다는 소식이 오면 담음, 다음 품목은 시작하지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await changeAppState("background");
    await run.outcome([added()]);
    await changeAppState("active");
    expect(resultOf(run.hook).rows).toEqual([
      ["목살", "added", null],
      ["두부", "remaining", "left_app"],
      ["계란", "remaining", "left_app"],
    ]);
  });

  it("품목 사이 간격에 떠나면 다음 품목을 열지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await changeAppState("background");
    await changeAppState("active");
    expect(resultOf(run.hook)).toEqual({
      stopReason: "left_app",
      rows: [
        ["목살", "added", null],
        ["두부", "remaining", "left_app"],
        ["계란", "remaining", "left_app"],
      ],
    });
  });
});

describe("F3-48 7번·54.9 — 쿠팡이 막음, 화면이 열리지 않음, 인터넷", () => {
  it("첫 품목을 보내기 전에 로그인 화면으로 넘어가면 담기 전 실패", async () => {
    const run = await setUp();
    await settle();
    await act(async () =>
      run.attach().onUrlChange("https://login.coupang.com/login/login.pang"),
    );
    expect(run.hook.result.current.phase).toEqual({
      kind: "before-failure",
      failure: "blocked",
    });
    expect(addCartedToday).not.toHaveBeenCalled();
  });

  it("담는 도중 로그인 화면으로 넘어가면 그 자리에서 멈춤, 남은 품목 처리 안 함", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await between();
    await act(async () =>
      run.attach().onUrlChange("https://login.coupang.com/login/login.pang"),
    );
    expect(resultOf(run.hook)).toEqual({
      stopReason: "blocked",
      rows: [
        ["목살", "added", null],
        ["두부", "blocked", null],
        ["계란", "remaining", "after_failure"],
      ],
    });
  });

  it("수량 칸도 담기 단추도 없는 화면(접근 거부 모양)이면 쿠팡이 막음", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([{ ...added(), result: "quantity_not_found" }], true);
    expect(resultOf(run.hook).stopReason).toBe("blocked");
  });

  it("인터넷 없음 오류: 첫 품목 전이면 담기 전 실패, 도중이면 그 품목 '인터넷이 끊김'", async () => {
    const first = await setUp();
    await settle();
    await act(async () =>
      first.attach().onFailure({
        kind: "load-error",
        url: "",
        description: "offline",
        code: -1009,
      }),
    );
    expect(first.hook.result.current.phase).toEqual({
      kind: "before-failure",
      failure: "offline",
    });
    await first.hook.unmount();

    const second = await setUp();
    await settle();
    await second.ready(0);
    await second.outcome([added()]);
    await between();
    await act(async () =>
      second.attach().onFailure({
        kind: "load-error",
        url: "",
        description: "offline",
        code: -1009,
      }),
    );
    expect(resultOf(second.hook).stopReason).toBe("offline");
  });

  it("웹뷰 프로세스가 끝나면 앱 안 화면이 열리지 않음", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await act(async () =>
      run.attach().onFailure({ kind: "process-terminated" }),
    );
    expect(resultOf(run.hook).stopReason).toBe("webview_failed");
  });

  it("상품 화면이 정해진 시간 안에 준비되지 않으면: 상품 주소면 화면이 열리지 않음, 다른 곳이면 상품 화면이 열리지 않음", async () => {
    const first = await setUp();
    await settle();
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(first.hook.result.current.phase).toEqual({
      kind: "before-failure",
      failure: "webview_failed",
    });
    await first.hook.unmount();

    const second = await setUp();
    await settle();
    await act(async () =>
      second.attach().onUrlChange("https://www.coupang.com/np/search?q=a"),
    );
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    const phase = second.hook.result.current.phase;
    expect(phase.kind === "result" && phase.rows[0]?.result).toMatchObject({
      kind: "failed",
      reason: "not_opened",
    });
  });
});

describe("품절 건너뛰기 (stack-v2 E.15.18 (바)) — 회를 멈추지 않고 다음 품목", () => {
  /** 웹뷰가 보낸 품절 끝 (품절 화면은 칸·담기 단추가 없어 noCartParts도 참) */
  const soldOut = (run: Awaited<ReturnType<typeof setUp>>) =>
    run.page({
      v: 1,
      kind: "cart-outcome",
      runId: run.lastRunId(),
      outcome: { kind: "sold_out", openedName: "국산콩 두부 300g" },
      plan: [],
      sizeNames: [],
      noCartParts: true,
    });

  it("가운데 품목이 품절이면 건너뛰고 간격 뒤 다음 품목을 담는다. 담은 기록에는 넣지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await between();
    await run.ready(1);
    await soldOut(run);
    // 결과로 가지 않고 같은 간격을 둔 뒤 다음 품목을 연다
    expect(run.hook.result.current.phase).toMatchObject({
      kind: "running",
      index: 1,
    });
    await between();
    expect(run.hook.result.current.webView?.url).toBe(ITEMS[2]?.productUrl);
    await run.ready(2);
    expect(
      run.posted.filter((command) => command.cmd === "cart-run"),
    ).toHaveLength(3);
    await run.outcome([added()]);
    expect(resultOf(run.hook)).toEqual({
      stopReason: null,
      rows: [
        ["목살", "added", null],
        ["두부", "sold_out", null],
        ["계란", "added", null],
      ],
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [1, 3]);
  });

  it("첫 품목이 품절이어도 '담기 전 실패'가 아니고 다음 품목으로 간다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await soldOut(run);
    await between();
    expect(run.hook.result.current.phase).toMatchObject({
      kind: "running",
      index: 1,
    });
    await run.ready(1);
    await run.outcome([added()]);
    await between();
    await run.ready(2);
    await soldOut(run);
    // 마지막 품목이 품절이면 그대로 결과 (멈춘 까닭 없음)
    expect(resultOf(run.hook)).toEqual({
      stopReason: null,
      rows: [
        ["목살", "sold_out", null],
        ["두부", "added", null],
        ["계란", "sold_out", null],
      ],
    });
    expect(addCartedToday).toHaveBeenCalledWith("2026-12-10", [2]);
  });

  it("경계: 품절 신호 없이 칸·단추가 없는 화면은 지금처럼 막힘으로 회를 멈추고 남은 품목은 하지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await run.outcome([added()]);
    await between();
    await run.ready(1);
    await run.outcome(
      [{ size: null, count: 2, bundle: null, result: "quantity_not_found" }],
      true,
    );
    expect(resultOf(run.hook)).toEqual({
      stopReason: "blocked",
      rows: [
        ["목살", "added", null],
        ["두부", "blocked", null],
        ["계란", "remaining", "after_failure"],
      ],
    });
  });

  it("경계: 품절 품목을 끝낸 뒤 멈추기를 눌렀으면 다음 품목을 열지 않는다", async () => {
    const run = await setUp();
    await settle();
    await run.ready(0);
    await act(async () => run.hook.result.current.stop());
    await soldOut(run);
    expect(resultOf(run.hook)).toEqual({
      stopReason: "stopped",
      rows: [
        ["목살", "sold_out", null],
        ["두부", "remaining", "stopped"],
        ["계란", "remaining", "stopped"],
      ],
    });
  });
});
