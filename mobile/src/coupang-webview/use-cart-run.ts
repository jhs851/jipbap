import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  CART_BETWEEN_ITEMS_MS,
  CART_NAVIGATION_TIMEOUT_MS,
  CART_STEP_TIMEOUT_MS,
  pickDelay,
} from "../../../extension/src/cart-timing.ts";
import type {
  MobileCartItem,
  MobileCartResume,
} from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import type { AppCommand } from "../../../extension/src/webview/webview-messages.ts";
import {
  type CartRunItem,
  type CartRunRow,
  cartedIdsOf,
  firstNamesOf,
  type ItemResult,
  itemResultOf,
  remainWhyOf,
  type StopReason,
  stopReasonOf,
} from "./cart-run-model";
import type { BeforeStartFailure } from "./cart-run-text";
import { addCartedToday } from "./carted-today-storage";
import type {
  CoupangWebViewHandle,
  WebViewFailure,
} from "./coupang-native-web-view";
import { hasCoupangSignIn } from "./has-coupang-sign-in";
import { parseUrl } from "./navigation-decision";
import { type PageMessage, productIdOfPage } from "./page-message";
import { rememberCoupangProductNames } from "./remember-coupang-product-names";

/** NSURLErrorNotConnectedToInternet 등 인터넷이 없다는 오류 번호 */
const OFFLINE_CODES = new Set([-1009, -1020, -1018]);

const KEEP_AWAKE_TAG = "coupang-cart-run";

export type CartRunPhase =
  | { kind: "checking" }
  | { kind: "signin" }
  | { kind: "running"; index: number; stopping: boolean }
  | { kind: "result"; rows: CartRunRow[]; stopReason: StopReason | null }
  | { kind: "before-failure"; failure: BeforeStartFailure };

/** 지금 품목에서 일어난 일 (앱 메모리, 공통 사실 2) */
type Current = {
  index: number;
  runId: string;
  /** cart-run을 보냈나 (보낸 뒤에는 누름이 있었을 수 있다) */
  sent: boolean;
  resume: MobileCartResume | null;
  /** 웹뷰가 이 품목을 끝냈을 때의 결과 (앱을 떠난 사이 온 것 포함) */
  ended: ItemResult | null;
  /** 웹뷰가 마지막으로 알린 메인 프레임 주소 */
  lastUrl: string | null;
};

function commandOf(command: AppCommand): string {
  return JSON.stringify(command);
}

function moduleItemOf(item: CartRunItem): MobileCartItem {
  return {
    count: item.count,
    cartUnit: item.cartUnit,
    itemUnit: item.itemUnit,
    unitAmount: item.unitAmount,
    savedName: item.savedName,
  };
}

/**
 * 상품 화면이 정해진 시간 안에 명령을 받을 준비가 되지 않음: 웹뷰가 상품 화면이 아닌 곳에 있으면 "상품 화면이 열리지 않음"(20.15 실패 이유),
 * 상품 화면인데 주입 코드가 답하지 않으면 "앱 안 쿠팡 화면이 열리지 않음"(54.9).
 */
function notReadyResultOf(
  now: Current | null,
  item: CartRunItem | undefined,
): ItemResult {
  const url = now?.lastUrl ?? null;
  if (
    url !== null &&
    item !== undefined &&
    productIdOfPage(url) !== item.productId
  ) {
    return {
      kind: "failed",
      reason: "not_opened",
      failed: null,
      done: [],
      notTried: [],
      sizeNames: [],
    };
  }
  return { kind: "webview_failed" };
}

/**
 * 앱 웹뷰 "모두 담기"의 ② 쿠팡 확인 → (로그인) → ③ 담는 동안 → ④ 결과 (design-v3 54.6~54.9, F3-48 3~9·11·13-1번).
 *
 * - 품목마다 저장한 상품 주소를 웹뷰에 열고, 그 상품 화면의 `cart-ready`를 받으면 `cart-run`을 보낸다. 묶음 옵션을 누른 뒤 화면을
 *   새로 읽으면 마지막 `cart-resume`으로 이어 준다. 한 품목이 끝나면 사람보다 빠르지 않은 간격(CART_BETWEEN_ITEMS_MS)을 둔다.
 * - 한 품목이라도 실패하면 거기서 멈추고 남은 품목은 "실패에서 멈춤". 저절로 다시 하지 않는다(★17).
 * - 멈추기: `cart-stop`을 보내 다음 누르기 전에 멈춘다. 아직 품목을 보내지 않았으면 바로 결과.
 * - 앱이 배경으로 감: 다음 품목을 시작하지 않는다(`cart-stop`). 돌아왔을 때 그 품목이 끝났다는 소식이 없고 이미 보냈으면 "앱을 떠난 사이 누른 품목".
 * - 로그인 화면으로 넘어감·수량 칸도 담기 단추도 없는 화면 → "쿠팡이 막았거나 로그인이 풀림". 웹뷰 오류·내용 프로세스 끝남·주입 코드가
 *   답하지 않음 → "앱 안 쿠팡 화면이 열리지 않음". 인터넷 없음 → "인터넷이 끊김". 첫 품목을 보내기 전이면 54.9 "담기 전 실패".
 * - 담는 동안 서버를 부르지 않는다(F3-48 11번). 결과가 나오면 담은 기록(기기, 그날)만 적는다.
 * - 담는 동안에만 화면 자동 잠금을 막는다(54.4).
 */
export function useCartRun(input: {
  items: readonly CartRunItem[];
  /** 서버가 준 오늘 (담은 기록의 날짜) */
  today: string;
  /** 시험에서 간격을 고정하려고 */
  random?: () => number;
}) {
  const { items, today, random = Math.random } = input;
  const [phase, setPhase] = useState<CartRunPhase>({ kind: "checking" });
  const webView = useRef<CoupangWebViewHandle | null>(null);
  const rows = useRef<CartRunRow[]>([]);
  const current = useRef<Current | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);
  const stopRequested = useRef<"stopped" | "left_app" | null>(null);
  const awayWhileSent = useRef(false);
  const session = useRef(`run-${Date.now().toString(36)}`);

  function clearTimer() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  function finish(stopReason: StopReason | null) {
    if (finished.current) return;
    finished.current = true;
    clearTimer();
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    const doneCount = rows.current.length;
    const remaining: CartRunRow[] =
      stopReason === null
        ? []
        : items.slice(doneCount).map((item) => ({
            item,
            result: { kind: "remaining", why: remainWhyOf(stopReason) },
          }));
    const all = [...rows.current, ...remaining];
    addCartedToday(today, cartedIdsOf(all));
    setPhase({ kind: "result", rows: all, stopReason });
    // 결과 목록을 보일 때 처음 담은 상품의 이름을 기억한다 (담는 동안에는 부르지 않음, F3-48 11번)
    void rememberCoupangProductNames(firstNamesOf(all));
  }

  /** 지금 품목을 이 결과로 끝내고, 멈출지 다음으로 갈지 정한다 */
  function endItem(result: ItemResult) {
    const now = current.current;
    if (now === null || finished.current) return;
    clearTimer();
    current.current = null;
    const item = items[now.index];
    if (item === undefined) return;
    // 첫 품목을 보내기 전의 막힘·오류는 "담기 전 실패" (54.9) — 아무것도 담지 않았다
    if (
      now.index === 0 &&
      !now.sent &&
      (result.kind === "blocked" ||
        result.kind === "webview_failed" ||
        result.kind === "offline")
    ) {
      finished.current = true;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      setPhase({ kind: "before-failure", failure: result.kind });
      return;
    }
    rows.current = [...rows.current, { item, result }];
    const reason = stopReasonOf(result);
    if (reason !== null) {
      finish(reason);
      return;
    }
    if (stopRequested.current !== null) {
      finish(stopRequested.current);
      return;
    }
    if (now.index + 1 >= items.length) {
      finish(null);
      return;
    }
    timer.current = setTimeout(
      () => openItem(now.index + 1),
      pickDelay(CART_BETWEEN_ITEMS_MS, random),
    );
  }

  function openItem(index: number) {
    if (finished.current) return;
    if (stopRequested.current !== null) {
      finish(stopRequested.current);
      return;
    }
    current.current = {
      index,
      runId: `${session.current}-${index}`,
      sent: false,
      resume: null,
      ended: null,
      lastUrl: null,
    };
    setPhase({ kind: "running", index, stopping: false });
    // 상품 화면이 정해진 시간 안에 명령을 받을 준비가 되지 않음 (54.9 "앱 안 쿠팡 화면이 열리지 않음")
    clearTimer();
    timer.current = setTimeout(
      () => endItem(notReadyResultOf(current.current, items[index])),
      CART_NAVIGATION_TIMEOUT_MS,
    );
  }

  function startRunning() {
    if (finished.current) return;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG);
    openItem(0);
  }

  function armStepTimer() {
    clearTimer();
    // 한 품목 시간 제한: 쿠팡 경고창이 떠서 멈춘 경우 등 — 누름이 있었을 수 있어 "확인 필요" (F3-48 13-1번)
    timer.current = setTimeout(
      () =>
        endItem({
          kind: "failed",
          reason: "unconfirmed",
          failed: null,
          done: [],
          notTried: [],
          sizeNames: [],
        }),
      CART_STEP_TIMEOUT_MS,
    );
  }

  function send(command: AppCommand) {
    webView.current?.postMessage(commandOf(command));
  }

  function onPageMessage(message: PageMessage) {
    const now = current.current;
    if (now === null || finished.current) return;
    const item = items[now.index];
    if (item === undefined) return;
    if (message.kind === "cart-ready") {
      if (now.sent && now.resume === null) {
        // 보낸 뒤 이어 줄 값 없이 화면이 새로 읽힘: 눌렀는지 알 수 없다
        endItem({
          kind: "failed",
          reason: "unconfirmed",
          failed: null,
          done: [],
          notTried: [],
          sizeNames: [],
        });
        return;
      }
      if (stopRequested.current !== null) {
        endItem({ kind: "remaining", why: stopRequested.current });
        return;
      }
      now.sent = true;
      send({
        v: 1,
        cmd: "cart-run",
        runId: now.runId,
        item: moduleItemOf(item),
        resume: now.resume,
      });
      armStepTimer();
      return;
    }
    if (!("runId" in message) || message.runId !== now.runId) return;
    if (message.kind === "cart-resume") {
      now.resume = message.resume;
      armStepTimer();
      return;
    }
    if (message.kind === "cart-error") {
      endItem({ kind: "webview_failed" });
      return;
    }
    if (message.kind === "cart-outcome") {
      if (message.outcome.kind === "skipped") {
        endItem({ kind: "remaining", why: "stopped" });
        return;
      }
      const result = itemResultOf(
        {
          outcome: message.outcome,
          plan: message.plan,
          sizeNames: message.sizeNames,
          noCartParts: message.noCartParts,
        },
        stopRequested.current ?? "stopped",
        item.savedName,
      );
      if (stopRequested.current === "left_app") {
        // 앱을 떠난 사이 끝남: 돌아왔을 때 결과로 쓴다
        now.ended = result;
        return;
      }
      endItem(result);
    }
  }

  function onUrlChange(url: string) {
    if (current.current === null || finished.current) return;
    current.current.lastUrl = url;
    // 담는 도중 로그인 화면으로 넘어감 = 로그인이 풀림 (F3-48 7번)
    if (parseUrl(url)?.host === "login.coupang.com") {
      endItem({ kind: "blocked" });
    }
  }

  function onFailure(failure: WebViewFailure) {
    if (current.current === null || finished.current) return;
    if (failure.kind === "load-error" && OFFLINE_CODES.has(failure.code)) {
      endItem({ kind: "offline" });
      return;
    }
    endItem({ kind: "webview_failed" });
  }

  async function check() {
    const signedIn = await hasCoupangSignIn();
    if (finished.current) return;
    if (signedIn) startRunning();
    else setPhase({ kind: "signin" });
  }

  /** 로그인 판의 웹뷰가 열리지 않음: 아직 아무것도 담지 않았으므로 담기 전 실패 (54.9) */
  function signInFailed(failure: WebViewFailure) {
    if (finished.current) return;
    finished.current = true;
    setPhase({
      kind: "before-failure",
      failure:
        failure.kind === "load-error" && OFFLINE_CODES.has(failure.code)
          ? "offline"
          : "webview_failed",
    });
  }

  function stop() {
    if (finished.current || stopRequested.current !== null) return;
    stopRequested.current = "stopped";
    const now = current.current;
    if (now === null || !now.sent) {
      // 아직 품목을 보내지 않음(여는 중·간격): 바로 멈춘다. 그 품목은 남은 품목 "멈춤"
      current.current = null;
      finish("stopped");
      return;
    }
    send({ v: 1, cmd: "cart-stop", runId: now.runId });
    setPhase({ kind: "running", index: now.index, stopping: true });
  }

  // 시작: 쿠팡 로그인 확인 (54.6 "쿠팡 확인 중")
  // biome-ignore lint/correctness/useExhaustiveDependencies: 모달을 열 때 한 번
  useEffect(() => {
    void check();
    return () => {
      finished.current = true;
      if (timer.current !== null) clearTimeout(timer.current);
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    };
  }, []);

  // 앱이 배경으로 가면 다음 품목을 시작하지 않는다 (F3-48 6번, 54.9 "앱을 떠나 멈춤")
  // biome-ignore lint/correctness/useExhaustiveDependencies: 담는 동안 내내 같은 구독
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (finished.current || current.current === null) {
        if (state === "background" && !finished.current && timer.current) {
          // 품목 사이 간격 중: 다음 품목을 열지 않고 멈춘다
          stopRequested.current = "left_app";
        }
        if (state === "active" && stopRequested.current === "left_app") {
          finish("left_app");
        }
        return;
      }
      const now = current.current;
      if (state === "background") {
        stopRequested.current = "left_app";
        awayWhileSent.current = now.sent;
        if (now.sent) send({ v: 1, cmd: "cart-stop", runId: now.runId });
        clearTimer();
        return;
      }
      if (state === "active" && stopRequested.current === "left_app") {
        if (now.ended !== null) {
          endItem(now.ended);
          return;
        }
        endItem(
          awayWhileSent.current
            ? { kind: "left_unknown" }
            : { kind: "remaining", why: "left_app" },
        );
      }
    });
    return () => subscription.remove();
  }, []);

  const runningIndex = phase.kind === "running" ? phase.index : null;
  const runningItem = runningIndex === null ? null : items[runningIndex];

  return {
    phase,
    /** 담는 웹뷰 (③). 품목마다 새로 만든다(그 품목의 상품 화면 프레임 메시지만 받는다) */
    webView:
      runningItem === null || runningItem === undefined
        ? null
        : {
            key: `${session.current}-${runningIndex}`,
            url: runningItem.productUrl,
            messageSource: {
              kind: "cart" as const,
              productId: runningItem.productId,
            },
            ref: webView,
            onPageMessage,
            onUrlChange,
            onFailure,
          },
    /** 로그인 판에서 로그인을 마침 (F3-47 1번 두 겹 판정 뒤) */
    signedIn: startRunning,
    signInFailed,
    stop,
  };
}
