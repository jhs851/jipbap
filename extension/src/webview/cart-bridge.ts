/**
 * 담기 웹뷰의 주입 코드 몸통 (F3-46 2·3번, F3-48). 생성 파일의 주소 가드를 지난 뒤(쿠팡 상품 화면)에만 돈다.
 *
 * 순수 모듈(`../mobile-cart/`)을 고치지 않고 부른다. 이 파일은 운반만 한다:
 * - 상품 화면이 열리면 앱에 `cart-ready`를 보내고 명령을 기다린다.
 * - 앱의 `cart-run`(그 회 번호 runId)을 받으면 한 품목을 `runMobileCartStep`으로 담고 `cart-outcome`을 보낸다.
 * - 앱의 `cart-stop`을 받으면 다음 누르기 전에 멈춘다(누르기 전 묻기 셋이 false).
 * - 묶음 옵션을 누르기 직전 `cart-resume`을 보낸다. 쿠팡이 화면을 새로 읽으면 새 문서의 이 코드가 다시 `cart-ready`를 보내고,
 *   앱이 그 값을 resume으로 다시 준다(순수 모듈 E.14.12 "부르는 모양").
 * 한 문서에서 한 품목만 담는다(두 번째 `cart-run`은 따르지 않는다).
 */
import {
  type MobileCartItem,
  type MobileCartResume,
  runMobileCartStep,
} from "../mobile-cart/mobile-cart-step.ts";
import type { AppCommand, PageMessage } from "./webview-messages.ts";

type Bridge = {
  postMessage: (data: string) => void;
};

function bridgeOf(win: Window): Bridge | null {
  const bridge = (win as Window & { ReactNativeWebView?: Bridge })
    .ReactNativeWebView;
  return bridge && typeof bridge.postMessage === "function" ? bridge : null;
}

function parseCommand(data: unknown): AppCommand | null {
  if (typeof data !== "string") return null;
  try {
    const value: unknown = JSON.parse(data);
    if (typeof value !== "object" || value === null) return null;
    const record = value as Record<string, unknown>;
    if (record.v !== 1 || typeof record.runId !== "string") return null;
    if (record.cmd === "cart-stop") return value as AppCommand;
    if (record.cmd === "cart-run" && typeof record.item === "object") {
      return value as AppCommand;
    }
    return null;
  } catch {
    return null;
  }
}

export function startCartBridge(win: Window = window): void {
  const bridge = bridgeOf(win);
  if (bridge === null) return;
  const send = (message: PageMessage) =>
    bridge.postMessage(JSON.stringify(message));
  let runId: string | null = null;
  let stopped = false;
  const mayPress = async () => !stopped;

  const run = async (
    id: string,
    item: MobileCartItem,
    resume: MobileCartResume | null,
  ) => {
    try {
      const outcome = await runMobileCartStep(
        item,
        {
          doc: win.document,
          href: () => win.location.href,
          wait: (ms) => new Promise((done) => win.setTimeout(done, ms)),
          random: Math.random,
          beginSizeTab: mayPress,
          beginBundle: async (bundle, progress) => {
            if (stopped) return false;
            send({
              v: 1,
              kind: "cart-resume",
              runId: id,
              resume: { progress, bundle },
            });
            return true;
          },
          beginClick: mayPress,
        },
        resume,
      );
      send({ v: 1, kind: "cart-outcome", runId: id, outcome });
    } catch (error) {
      send({
        v: 1,
        kind: "cart-error",
        runId: id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  win.addEventListener("message", (event: MessageEvent) => {
    const command = parseCommand(event.data);
    if (command === null) return;
    if (command.cmd === "cart-stop") {
      if (command.runId === runId) stopped = true;
      return;
    }
    if (runId !== null) return;
    runId = command.runId;
    void run(command.runId, command.item, command.resume);
  });
  send({ v: 1, kind: "cart-ready", href: win.location.href });
}
