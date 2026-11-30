/**
 * "모두 담기"(F2-41)가 기억하는 값.
 *
 * - 지금 한 번(CartRun): `storage.session`. 쿠팡 안에서 화면을 옮겨도(품목마다 새 화면) 이어지고, 서비스 워커가 잠들어도 남는다.
 *   결과 목록은 닫을 때까지 남는다 (design-v2 20.13-3). Chrome을 끄면 지워진다.
 * - 담은 기록(두 번 담기 막기): `storage.local`, 그 PC의 Chrome에만. 주마다 따로, 서버의 오늘(한국 날짜)이 바뀌면 모두 지운다
 *   ("열어봄"과 같은 저장소·같은 지우는 때, 20.5·20.13-3). 손으로 지우는 길은 없다. docs/stack-v2.md E.11.
 */
import { browser } from "wxt/browser";
import type {
  CartBundle,
  CartMark,
  CartMarkEntry,
  CartTarget,
} from "../cart-targets.ts";
import type { CartItemOutcome, CartRunView } from "../messages.ts";

/**
 * 지금 품목에서 어디까지 왔나.
 * navigating: 상품 화면으로 옮기는 중 / working: 새 화면이 채우는 중 / clicked: "장바구니 담기"를 눌렀고 확인을 기다림 /
 * bundling: 묶음 옵션을 누름 (쿠팡이 화면을 새로 읽을 수 있다) / gap: 담았고 다음 품목 전 간격 / finished: 결과 목록
 */
export type CartPhase =
  | "navigating"
  | "working"
  | "bundling"
  | "clicked"
  | "gap"
  | "finished";

export type CartRun = Omit<CartRunView, "state" | "items"> & {
  tabId: number;
  /** 서버의 오늘 (담은 기록의 날짜) */
  today: string;
  items: (CartTarget & {
    outcome: CartItemOutcome | null;
    bundle: CartBundle | null;
  })[];
  phase: CartPhase;
  /** 지금 단계가 시작된 때 (시간 초과 판단) */
  phaseAt: number;
  /** 멈추기를 눌렀다. 지금 품목은 "장바구니 담기"를 누르기 전이면 누르지 않는다 */
  stopRequested: boolean;
  /** bundling 단계에서 누른 묶음의 n (화면을 새로 읽으면 여기서 이어서 한다) */
  bundleSelecting?: CartBundle | null;
};

const RUN_KEY = "cartRun";
const MARKS_KEY = "cartMarks";

export async function readCartRun(): Promise<CartRun | null> {
  const stored = await browser.storage.session.get(RUN_KEY);
  return (stored[RUN_KEY] as CartRun | undefined) ?? null;
}

export async function writeCartRun(run: CartRun | null): Promise<void> {
  if (run === null) await browser.storage.session.remove(RUN_KEY);
  else await browser.storage.session.set({ [RUN_KEY]: run });
}

type MarksStore = {
  date: string;
  weeks: Record<string, Record<string, CartMark>>;
};

async function readMarksStore(today: string): Promise<MarksStore> {
  const stored = await browser.storage.local.get(MARKS_KEY);
  const value = stored[MARKS_KEY] as MarksStore | undefined;
  if (value === undefined || value.date !== today) {
    const fresh: MarksStore = { date: today, weeks: {} };
    await browser.storage.local.set({ [MARKS_KEY]: fresh });
    return fresh;
  }
  return value;
}

/** today는 서버의 오늘. 날짜가 바뀌었으면 지우고 빈 목록이다 */
export async function readCartMarks(
  today: string,
  weekStart: string,
): Promise<CartMarkEntry[]> {
  const week = (await readMarksStore(today)).weeks[weekStart] ?? {};
  return Object.entries(week).map(([id, mark]) => ({
    ingredientId: Number(id),
    mark,
  }));
}

/** 담음은 확인 필요를 덮는다 (둘 다면 담음만, 20.13-3). 확인 필요는 담음을 덮지 않는다 */
export async function writeCartMark(
  today: string,
  weekStart: string,
  ingredientId: number,
  mark: CartMark,
): Promise<void> {
  const store = await readMarksStore(today);
  const week = store.weeks[weekStart] ?? {};
  if (week[ingredientId] === "added") return;
  store.weeks[weekStart] = { ...week, [ingredientId]: mark };
  await browser.storage.local.set({ [MARKS_KEY]: store });
}
