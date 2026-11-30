/**
 * 콘텐츠 스크립트 쪽 "모두 담기"(F2-41): 지금 한 번의 모습(서비스 워커가 쥔 것)을 화면에 나눠 주고, 이 화면이 지금 품목이면 한 품목을 한다.
 *
 * React 바깥의 작은 저장소다. 쿠팡이 우리 요소를 지워 목록을 다시 붙여도(remount-guard) 같은 화면에서 품목을 두 번 하지 않게,
 * 한 품목 하기는 콘텐츠 스크립트가 뜰 때 한 번만 부른다(startCartRunner). 화면은 useCartRun으로 구독한다.
 */
import type { CartRunView, StartCartRunReply } from "../messages.ts";
import { runCartStep } from "./cart-step.ts";
import {
  asCartDelay,
  asCartGo,
  asCartResumeBundle,
  asCartRun,
  asCartStep,
  asStartCartRunReply,
} from "./panel-replies.ts";
import { sendToBackground } from "./send-to-background.ts";

let current: CartRunView | null = null;
const listeners = new Set<() => void>();

function setRun(reply: unknown): void {
  const run = asCartRun(reply);
  if (run === undefined || run === current) return;
  current = run;
  for (const listener of listeners) listener();
}

export function subscribeCartRun(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function cartRunSnapshot(): CartRunView | null {
  return current;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 이 화면이 지금 품목의 상품 화면이면: 채우고 담고 알린 뒤, 간격을 두고 다음 품목으로 */
async function runStepIfMine(): Promise<void> {
  const taken = await sendToBackground({ type: "takeCartStep" });
  setRun(taken);
  const step = asCartStep(taken);
  if (step === null) return;
  const resumeBundle = asCartResumeBundle(taken);

  const result = await runCartStep(
    step,
    {
      doc: document,
      wait,
      random: Math.random,
      beginBundle: async (bundle) => {
        const reply = await sendToBackground({
          type: "beginBundleSelect",
          bundle,
        });
        setRun(reply);
        return asCartGo(reply);
      },
      beginClick: async (bundle) => {
        const reply = await sendToBackground({
          type: "beginCartClick",
          bundle,
        });
        setRun(reply);
        return asCartGo(reply);
      },
    },
    resumeBundle,
  );
  if (result === null) return;
  const reported = await sendToBackground({
    type: "reportCartStep",
    result: result.result,
    bundle: result.bundle,
  });
  setRun(reported);
  const delayMs = asCartDelay(reported);
  if (delayMs === null) return;
  await wait(delayMs);
  setRun(await sendToBackground({ type: "continueCartRun" }));
}

/**
 * 콘텐츠 스크립트가 뜰 때 한 번 (entrypoints/coupang.content). 숨기는 화면(결제·로그인)에서는 부르지 않는다.
 * 탭이 다시 보이면 서비스 워커에서 다시 받는다 (다른 탭에서 멈추기 등).
 */
export function startCartRunner(): void {
  runStepIfMine().catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      sendToBackground({ type: "getCartRun" }).then(setRun);
    }
  });
}

export async function startCartRun(
  weekStart: string,
  ingredientIds: number[],
): Promise<StartCartRunReply> {
  const reply = asStartCartRunReply(
    await sendToBackground({ type: "startCartRun", weekStart, ingredientIds }),
  );
  if (reply.kind !== "changed") setRun(reply);
  return reply;
}

export function stopCartRun(): void {
  sendToBackground({ type: "stopCartRun" }).then(setRun);
}

export function closeCartRun(): void {
  sendToBackground({ type: "closeCartRun" }).then(setRun);
}

export function openCart(): void {
  sendToBackground({ type: "openCart" });
}
