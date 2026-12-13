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
 *
 * 결과에 붙이는 화면 사실 둘 (F3-48, 순수 모듈 밖에서 같은 모듈의 읽기 함수로):
 * - `sizeNames`: 담은·못 담은 크기의 쿠팡 탭 이름(결과 목록은 탭 이름 그대로 적는다, design-v2 20.15 "담은 모양").
 *   옵션 표의 크기 줄로 고른 품목(F3-62)은 그 줄의 곱하기 앞 글자("30구 × 1개" → "30구", design-v3 54.8 `계란 · 30구 1개`).
 * - `noCartParts`: 보이는 수량 칸도 "장바구니 담기" 단추도 없는 화면 — 접근 거부 화면 모양(design-v3 54.9, F3-48 7번).
 */
import type { SizeCount } from "../../../domain/size-plan.ts";
import { findCartButton } from "../content/add-to-cart.ts";
import {
  type MobileCartItem,
  type MobileCartOutcome,
  type MobileCartProgress,
  type MobileCartResume,
  runMobileCartStep,
} from "../mobile-cart/mobile-cart-step.ts";
import { readSizeRows } from "../mobile-cart/size-row.ts";
import { readSizeTabs, sameSize } from "../mobile-cart/size-tab.ts";
import { findVisibleQuantityInput } from "../mobile-cart/visible-quantity.ts";
import type { AppCommand, PageMessage, SizeName } from "./webview-messages.ts";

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

function planOf(progress: MobileCartProgress | null): SizeCount[] {
  return progress?.choice.kind === "sizes" ? progress.choice.plan : [];
}

/**
 * 결과에 나온 크기의 이름 (탭을 다시 읽어 크기가 같은 탭의 이름). 크기를 쓰지 않았으면 [].
 * 탭 줄이 없으면 옵션 표의 크기 줄 이름 (F3-62 — 한 품목 파일과 같이 탭이 있으면 탭만 본다)
 */
function sizeNamesOf(
  doc: Document,
  item: MobileCartItem,
  outcome: MobileCartOutcome,
  plan: readonly SizeCount[],
): SizeName[] {
  if (item.itemUnit === null) return [];
  const sizes = new Set<number>(plan.map((left) => left.size));
  if (outcome.kind === "stopped") {
    for (const part of outcome.done)
      if (part.size !== null) sizes.add(part.size);
  }
  if (outcome.kind === "done") {
    for (const part of outcome.parts)
      if (part.size !== null) sizes.add(part.size);
    for (const left of outcome.notTried) sizes.add(left.size);
  }
  if (sizes.size === 0) return [];
  const units = { itemUnit: item.itemUnit, cartUnit: item.cartUnit };
  const tabs = readSizeTabs(doc, units);
  const named = tabs.length > 0 ? tabs : readSizeRows(doc, units);
  return [...sizes].flatMap((size) => {
    const tab = named.find(
      (candidate) => candidate.size !== null && sameSize(candidate.size, size),
    );
    return tab === undefined || tab.name === ""
      ? []
      : [{ size, name: tab.name }];
  });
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
    // 크기로 나눠 담는 계획 (멈춘 결과에 남은 크기를 적으려고 쥐고 있는다)
    let plan: SizeCount[] = planOf(resume?.progress ?? null);
    try {
      const outcome = await runMobileCartStep(
        item,
        {
          doc: win.document,
          href: () => win.location.href,
          wait: (ms) => new Promise((done) => win.setTimeout(done, ms)),
          random: Math.random,
          beginSizeTab: (_size, progress) => {
            plan = planOf(progress);
            return mayPress();
          },
          beginBundle: async (bundle, progress) => {
            plan = planOf(progress);
            if (stopped) return false;
            send({
              v: 1,
              kind: "cart-resume",
              runId: id,
              resume: { progress, bundle },
            });
            return true;
          },
          beginClick: (_part, progress) => {
            plan = planOf(progress);
            return mayPress();
          },
        },
        resume,
      );
      send({
        v: 1,
        kind: "cart-outcome",
        runId: id,
        outcome,
        plan,
        sizeNames: sizeNamesOf(win.document, item, outcome, plan),
        noCartParts:
          findVisibleQuantityInput(win.document) === null &&
          findCartButton(win.document).kind === "none",
      });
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
    if (command.cmd !== "cart-run" || runId !== null) return;
    runId = command.runId;
    void run(command.runId, command.item, command.resume);
  });
  send({ v: 1, kind: "cart-ready", href: win.location.href });
}
