/**
 * 모바일 쿠팡 상품 화면에서 "모두 담기"의 한 품목 (F3-40 2·8·9·10번, F3-43 1·5번의 화면 쪽, F3-44 3~8·10·11번).
 *
 * **운반 층과 분리된 순수 모듈이다** (decisions 391행 ①). 받은 문서(`doc`)·주소(`href`)·기다리기만 쓰고, 멈추기를 묻는 것(begin…)은
 * 부르는 쪽이 넘긴 함수로 한다. `browser.*`·`chrome.*`·`sendNativeMessage`·웹뷰 postMessage를 이 폴더에서 부르지 않는다
 * (src/mobile-cart/pure-module.test.ts가 지킨다). 그래서 Safari 확장 콘텐츠 스크립트와 앱 웹뷰 주입 스크립트(한 파일로 묶어 넣음,
 * docs/v3-research-webview.md 10장) 어느 쪽에서도 그대로 부른다.
 *
 * 한 품목의 차례 (PC src/content/cart-step.ts와 같은 안전장치에 모바일 몫을 더함):
 * ① 보이는 수량 칸이 그려질 때까지 기다린다 (visible-quantity.ts — 폭 466·951 모두 그때 보이는 칸).
 * ①-1 상품 이름 (F3-50, product-name.ts): 그려진 직후, 아무것도 누르기 전에 한 번 읽는다. 저장한 이름이 있으면 맞춘 글자가 같아야 하고,
 *    다르거나 이름을 읽지 못하면 아무것도 누르거나 채우지 않고 `other_product`로 끝낸다. 저장한 이름이 없으면(A-1) 그대로 담고
 *    읽은 이름을 결과에 실어 부르는 쪽이 기억하게 한다(읽지 못하면 역시 담지 않는다). 크기 탭을 누른 뒤에는 이름이 바뀌므로
 *    다시 견주지 않고 상품 번호만 본다(F3-50 6번, Q-F50-1).
 * ①-2 품절 (2026-12-11, sold-out.ts): 담기·구매 단추 글자가 없고 "재입고 알림신청"이 보이면, 이름을 맞춘 뒤 `sold_out`으로 끝낸다(누르거나 채우지 않음).
 * ② 덮개 X: 보이면 한 번 누른다 (close-app-banner.ts, 한 품목에 한 번까지).
 * ③ 크기: 담을 개수 > 0이고 1개의 양이 있으면 크기 탭을 읽어 `planSizes`로 정한다 (size-choice.ts). 결과가 없으면 열린 화면 그대로 +
 *    "크기를 고르지 못함", 탭 줄이 없으면 열린 화면 그대로.
 *    탭 줄이 없고 옵션 표의 줄이 **모두** "{크기} × 1개"(size-row.ts, F3-62·★ 팀 기본값 6)면 그 크기 줄로 같은 셈을 한다.
 *    탭 줄이 있으면 탭만 쓴다(stack-v2 E.15.19). 크기 줄로 정한 덩어리는 탭을 누르지 않고, ④의 묶음 옵션 누르기가
 *    그 크기 줄만 남긴 조건으로 그 줄(= 그 크기의 1개 묶음)을 고른다. 담기 직전에는 탭 대신 그 크기 줄이 골라졌는지 다시 읽는다.
 * ④ 크기마다(큰 것부터): 그 탭을 누르고 골라질 때까지 기다린 뒤 잠시 쉬고, 옵션 목록을 **새로 찾아** 231행 묶음(n = 그 크기의 개수)을 고르고,
 *    보이는 칸에 채운다. 담기 직전에 덮개를 한 번 더 보고(앞에서 누르지 않았을 때만), 보이는 칸 값·묶음·골라진 탭·주소의 상품 번호를
 *    다시 읽어 맞을 때만 멈추기를 묻고 "장바구니 담기"를 누른다.
 *    옵션 이름 앞에 크기가 있는 줄("15구 × 1개")은 그 크기가 이 덩어리의 크기(탭이 없으면 저장한 1개의 양)와 같은 줄만 묶음 후보다
 *    (F3-44 15번, 팀 기본값 18). 다른 크기 줄이 골라진 채 열렸으면 누르지 않고 그대로 채워 담고 "크기를 고르지 못함"을 단다.
 *    묶음은 크기 탭과 같은 셈으로 섞는다(심바 2026-12-11, bundle-mix.ts): 1·4개 묶음에서 5 → 4개 묶음 × 1을 담고, 1개를 골라 × 1을 담는다.
 *    섞은 덩어리는 `progress.parts`에서 그 자리를 나눠 적어 두고(화면을 새로 읽어 다시 이어 가도 같은 차례), 덩어리마다 ④를 따로 한다.
 *    1단위 묶음이 없으면 섞지 않고 지금처럼 `planBundle`(나누어떨어지는 가장 큰 묶음 하나, 못 고르면 멈춤).
 * ⑤ 한 크기(덩어리)가 담기지 않으면 그 자리에서 멈춘다. 남은 양을 다른 크기로 바꿔 다시 하지 않는다(F3-44 7번).
 */
import type { SizeCount } from "../../../domain/size-plan.ts";
import type { CartBundle, CartUnit } from "../cart-targets.ts";
import {
  CART_BEFORE_CLICK_MS,
  CART_BUNDLE_FIND_MS,
  CART_BUNDLE_TIMEOUT_MS,
  CART_CONFIRM_TIMEOUT_MS,
  CART_FILL_SETTLE_MS,
  CART_FILL_TIMEOUT_MS,
  pickDelay,
} from "../cart-timing.ts";
import {
  findCartButton,
  pressCartButton,
  watchCartConfirmation,
} from "../content/add-to-cart.ts";
import {
  type BundleOptionFilter,
  type BundlePlan,
  bundleUnitsFor,
  isBundleSelected,
  planBundle,
  pressBundleOption,
  waitBundleOptions,
  waitBundleSelected,
} from "../content/bundle-option.ts";
import { type BundleChunk, planBundleMix } from "./bundle-mix.ts";
import {
  findAppBannerClose,
  pressAppBannerClose,
  waitAppBannerHidden,
} from "./close-app-banner.ts";
import {
  APP_BANNER_CLOSE_WAIT_MS,
  CART_SIZE_TAB_SETTLE_MS,
  CART_SIZE_TAB_TIMEOUT_MS,
} from "./mobile-cart-timing.ts";
import { isSameProductName, readProductName } from "./product-name.ts";
import {
  chooseSizes,
  needsSizeTabs,
  type SizeChoice,
  type SizeChoiceItem,
} from "./size-choice.ts";
import { isSizeRowSelected, readSizeRows } from "./size-row.ts";
import {
  isSizeTabSelected,
  pressSizeTab,
  readSizeTabs,
  type SizeTabUnits,
  waitSizeTabSelected,
} from "./size-tab.ts";
import { parseSizeTabName } from "./size-tab-name.ts";
import { isSoldOutPage } from "./sold-out.ts";
import {
  fillVisibleQuantity,
  readVisibleQuantity,
  waitVisibleQuantityInput,
} from "./visible-quantity.ts";

export type MobileCartItem = {
  /** 담을 개수 (계산값 fillQuantity 또는 C-21로 바꾼 값). 0이면 이번에 뺌 — 문서를 읽지 않는다 */
  count: number;
  /** 수량 단위 (묶음 옵션 이름도 이 단위와 "개"로 찾는다, cart-targets.ts cartUnitOf) */
  cartUnit: CartUnit;
  /** 품목 단위 (g·ml·개·모 …). 분량 없는 살 것이면 null — 크기 탭을 읽지 않는다 */
  itemUnit: string | null;
  /** 저장한 상품 1개의 양 (품목 단위). 분량 없는 살 것이면 null */
  unitAmount: number | null;
  /** 저장한 상품 이름 (B3-55). 이름 없이 저장한 옛 상품이면 null — 견주지 않고 담은 뒤 읽은 이름을 돌려준다(A-1) */
  savedName: string | null;
};

/** 한 크기(또는 열린 화면 그대로)의 결과. PC CartStepResult에 크기 탭·상품 번호 둘을 더했다 */
export type MobileStepResult =
  | "added"
  | "unconfirmed"
  | "quantity_not_found"
  | "quantity_mismatch"
  | "button_not_found"
  | "bundle_not_selected"
  /** 크기 탭을 찾지 못했거나 눌러도 골라지지 않음, 담기 직전 다른 탭이 골라져 있음 */
  | "size_not_selected"
  /** 주소의 상품 번호(`/vp/products/{번호}`)가 처음과 다름 */
  | "product_changed";

/** 담은 한 덩어리: size가 null이면 열린 화면 그대로. bundle: 2 이상 묶음으로 담았거나 고르지 못한 묶음 */
export type MobileCartPart = {
  size: number | null;
  count: number;
  bundle: CartBundle | null;
  result: MobileStepResult;
};

/**
 * 한 품목의 진행. 묶음 옵션을 누르면 쿠팡이 화면을 새로 읽을 수 있어(PC 9016), 부르는 쪽이 이것을 쥐고 있다가 새 화면에서 resume으로 넘긴다.
 */
export type MobileCartProgress = {
  choice: SizeChoice;
  /** 담을 덩어리 차례 (크기를 정한 뒤 적고, 묶음을 섞으면 그 자리를 나눈다). 아직 정하지 않았으면 null */
  parts: MobileCartPlannedPart[] | null;
  /** 끝난 덩어리 (모두 added) */
  done: MobileCartPart[];
  /** 이 품목에서 덮개 X를 이미 눌렀나 */
  bannerClosed: boolean;
  /** 처음 그려진 화면에서 읽은 상품 이름 (읽지 못했으면 null) */
  openedName: string | null;
};

export type MobileCartResume = {
  progress: MobileCartProgress;
  /** 누른 묶음: 누르지 않고 그 묶음이 골라졌는지부터 본다 */
  bundle: CartBundle;
};

/** 누르기 전에 부르는 쪽에 묻는다(멈추기를 눌렀나). false면 누르지 않고 stopped */
export type MobileCartDeps = {
  doc: Document;
  /** 지금 주소 (상품 번호를 읽는다) */
  href: () => string;
  wait: (ms: number) => Promise<void>;
  random: () => number;
  beginSizeTab: (
    size: number,
    progress: MobileCartProgress,
  ) => Promise<boolean>;
  beginBundle: (
    bundle: CartBundle,
    progress: MobileCartProgress,
  ) => Promise<boolean>;
  beginClick: (
    part: Omit<MobileCartPart, "result">,
    progress: MobileCartProgress,
  ) => Promise<boolean>;
};

export type MobileCartOutcome =
  /** 담을 개수 0: 문서를 읽지 않았다 */
  | { kind: "skipped" }
  /** 멈추기를 눌러 누르지 않았다. done: 그 전에 담은 덩어리 */
  | { kind: "stopped"; done: MobileCartPart[]; openedName: string | null }
  /** 품절 화면 ("재입고 알림신청"만 있음, sold-out.ts). 아무것도 누르거나 채우지 않았다 — 그 품목만 건너뛴다 */
  | { kind: "sold_out"; openedName: string }
  /** 저장한 상품과 다른 이름이 열렸거나(openedName) 이름을 읽지 못함(null). 아무것도 누르거나 채우지 않았다 */
  | { kind: "other_product"; openedName: string | null }
  | {
      kind: "done";
      /** 처음 그려진 화면에서 읽은 상품 이름 (읽지 못했으면 null) */
      openedName: string | null;
      /** 시도한 덩어리 순서대로. 마지막이 added가 아니면 거기서 멈춘 것 */
      parts: MobileCartPart[];
      /** 크기 탭은 있는데 고르지 못해 열린 화면 그대로 담음 ("크기를 고르지 못함") */
      sizeNotChosen: boolean;
      /** 앞에서 멈춰 시도하지 않은 크기 (결과 목록의 "확인 필요"에 쓴다) */
      notTried: SizeCount[];
    };

/** 주소의 상품 번호. 상품 화면이 아니면 null */
export function productIdOf(href: string): string | null {
  try {
    return /^\/vp\/products\/(\d+)/.exec(new URL(href).pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** 담을 한 덩어리. bundle: 섞어 담기로 정해 둔 묶음(null이면 그 자리에서 묶음을 정한다) */
export type MobileCartPlannedPart = {
  size: number | null;
  count: number;
  bundle: CartBundle | null;
};

type Part = MobileCartPlannedPart;

/** 크기 탭이 있으면 탭으로, 없으면 옵션 표의 크기 줄로, 둘 다 없으면 열린 화면 그대로 (③, stack-v2 E.15.19) */
function chooseFromPage(
  doc: Document,
  units: SizeTabUnits,
  item: SizeChoiceItem,
): SizeChoice {
  const tabs = readSizeTabs(doc, units);
  if (tabs.length > 0) return chooseSizes(tabs, item, "tab");
  const rows = readSizeRows(doc, units);
  return rows.length > 0 ? chooseSizes(rows, item, "row") : { kind: "plain" };
}

function partsOf(choice: SizeChoice, count: number): Part[] {
  return choice.kind === "sizes"
    ? choice.plan.map(({ size, count: sizeCount }) => ({
        size,
        count: sizeCount,
        bundle: null,
      }))
    : [{ size: null, count, bundle: null }];
}

export async function runMobileCartStep(
  item: MobileCartItem,
  deps: MobileCartDeps,
  resume: MobileCartResume | null = null,
): Promise<MobileCartOutcome> {
  if (!(item.count > 0)) return { kind: "skipped" };
  const { doc, wait } = deps;
  const productId = productIdOf(deps.href());
  const sameProduct = () =>
    productId === null || productIdOf(deps.href()) === productId;
  const units: SizeTabUnits | null =
    item.itemUnit === null
      ? null
      : { itemUnit: item.itemUnit, cartUnit: item.cartUnit };

  // ① 보이는 수량 칸
  const ready = await waitVisibleQuantityInput(doc, {
    timeoutMs: CART_FILL_TIMEOUT_MS,
    wait,
  });
  const progress: MobileCartProgress = resume?.progress ?? {
    choice: { kind: "plain" },
    parts: null,
    done: [],
    bannerClosed: false,
    openedName: null,
  };
  // ①-1 상품 이름: 처음 그려진 화면에서만 (다시 이어 갈 때는 처음 읽은 것 그대로)
  if (resume === null) progress.openedName = readProductName(doc);
  const { openedName } = progress;
  // ①-2 품절 (2026-12-11, sold-out.ts): 처음 화면에서만, 이름을 맞춘 뒤. 아무것도 누르거나 채우지 않고 끝낸다 — 부르는 쪽은 다음 품목으로
  if (resume === null && isSoldOutPage(doc)) {
    if (
      openedName === null ||
      (item.savedName !== null &&
        !isSameProductName(item.savedName, openedName))
    ) {
      return { kind: "other_product", openedName };
    }
    return { kind: "sold_out", openedName };
  }
  if (ready === null) {
    return {
      kind: "done",
      openedName,
      parts: [
        ...progress.done,
        {
          size: null,
          count: item.count,
          bundle: null,
          result: "quantity_not_found",
        },
      ],
      sizeNotChosen: false,
      notTried: [],
    };
  }

  if (resume === null) {
    if (openedName === null) return { kind: "other_product", openedName };
    if (
      item.savedName !== null &&
      !isSameProductName(item.savedName, openedName)
    ) {
      return { kind: "other_product", openedName };
    }
  }

  // ② 덮개 X (한 품목에 한 번까지)
  const closeBannerOnce = async () => {
    if (progress.bannerClosed) return;
    const found = findAppBannerClose(doc);
    if (found === null) return;
    progress.bannerClosed = true;
    pressAppBannerClose(found);
    await waitAppBannerHidden(doc, {
      timeoutMs: APP_BANNER_CLOSE_WAIT_MS,
      wait,
    });
  };
  await closeBannerOnce();

  // ③ 크기 (다시 이어 갈 때는 처음 정한 것 그대로)
  if (resume === null) {
    progress.choice =
      units !== null && needsSizeTabs(item)
        ? chooseFromPage(doc, units, item)
        : { kind: "plain" };
  }
  if (progress.parts === null) {
    progress.parts = partsOf(progress.choice, item.count);
  }
  // 옵션 표의 크기 줄로 크기를 고른다 (F3-62): 탭을 누르지 않고, 다른 크기 줄이 골라져 있으면 그 덩어리의 줄을 누른다
  const byRow =
    progress.choice.kind === "sizes" && progress.choice.from === "row";
  // 옵션 표에서 다른 크기 줄이 골라진 채 열림 (F3-44 15번 ③, 크기 줄로 고르지 않을 때)
  let otherSizeRowSelected = false;

  /** 옵션 이름 앞 크기가 이 덩어리의 크기와 다른 줄을 뺀다. 앞 크기가 없거나 크기로 읽히지 않으면 지금과 같다(⑤) */
  const sameSizeRows = (
    rowSize: number | null,
  ): BundleOptionFilter | undefined =>
    units === null || rowSize === null
      ? undefined
      : (option) => {
          if (option.prefix === null) return true;
          const size = parseSizeTabName(
            option.prefix,
            units.itemUnit,
            units.cartUnit,
          );
          return size === null || size === rowSize;
        };

  // ④ 크기마다
  const runPart = async (
    planned: Part,
    index: number,
    resumeBundle: CartBundle | null,
  ): Promise<MobileCartPart | null> => {
    // 묶음을 섞으면 이 자리가 첫 덩어리로 바뀐다
    let part = planned;
    const outcome = (
      result: MobileStepResult,
      bundle: CartBundle | null = null,
    ): MobileCartPart => ({
      size: part.size,
      count: part.count,
      bundle,
      result,
    });
    if (!sameProduct()) return outcome("product_changed");

    if (
      part.size !== null &&
      units !== null &&
      resumeBundle === null &&
      !byRow
    ) {
      if (!isSizeTabSelected(doc, part.size, units)) {
        if (!(await deps.beginSizeTab(part.size, progress))) return null;
        if (!pressSizeTab(doc, part.size, units)) {
          return outcome("size_not_selected");
        }
        const selected = await waitSizeTabSelected(doc, part.size, units, {
          timeoutMs: CART_SIZE_TAB_TIMEOUT_MS,
          wait,
        });
        if (!selected) return outcome("size_not_selected");
        // 옵션 목록이 다시 그려지기를 기다린다 (그 뒤 매번 새로 찾는다)
        await wait(pickDelay(CART_SIZE_TAB_SETTLE_MS, deps.random));
        if (!sameProduct()) return outcome("product_changed");
      }
    }

    // 묶음 옵션 (231행, n = 이 크기의 개수). 탭을 고른 **뒤에** 새로 찾는다.
    // 이름 앞 크기가 이 덩어리의 크기와 다른 줄은 후보가 아니다 (F3-44 15번)
    const keep = sameSizeRows(part.size ?? item.unitAmount);
    const planNow = async (): Promise<
      BundlePlan | { kind: "mix"; chunks: BundleChunk[] }
    > => {
      const all = await waitBundleOptions(doc, bundleUnitsFor(item.cartUnit), {
        timeoutMs: CART_BUNDLE_FIND_MS,
        wait,
      });
      const kept = keep === undefined ? all : all.filter(keep);
      if (
        !byRow &&
        all.some((option) => option.selected && !kept.includes(option))
      ) {
        // ③ 다른 크기 줄이 골라져 있음: 누르지 않고 그대로 채운다
        otherSizeRowSelected = true;
        return { kind: "none", fill: part.count };
      }
      const chunks = planBundleMix(kept, part.count);
      if (chunks !== null) return { kind: "mix", chunks };
      return planBundle(kept, part.count);
    };
    const fixed = resumeBundle ?? part.bundle;
    let plan: BundlePlan;
    if (fixed !== null) {
      plan = { kind: "select", bundle: fixed, fill: part.count / fixed.size };
    } else {
      const planned = await planNow();
      if (planned.kind === "mix") {
        // 이 자리를 섞은 덩어리들로 나눠 적고 첫 덩어리부터 (큰 묶음부터)
        const split = planned.chunks.map(({ bundle, fill }) => ({
          size: part.size,
          count: bundle.size * fill,
          bundle,
        }));
        const all = progress.parts ?? [];
        progress.parts = [
          ...all.slice(0, index),
          ...split,
          ...all.slice(index + 1),
        ];
        const [first] = planned.chunks;
        const [firstPart] = split;
        if (first === undefined || firstPart === undefined) {
          return outcome("bundle_not_selected");
        }
        part = firstPart;
        plan = { kind: "select", bundle: first.bundle, fill: first.fill };
      } else {
        plan = planned;
      }
    }
    if (plan.kind === "unsure") {
      return outcome("bundle_not_selected", plan.bundle);
    }
    if (plan.kind === "select") {
      if (resumeBundle === null && !isBundleSelected(doc, plan.bundle, keep)) {
        if (!(await deps.beginBundle(plan.bundle, progress))) return null;
        if (!pressBundleOption(doc, plan.bundle, keep)) {
          return outcome("bundle_not_selected", plan.bundle);
        }
      }
      const selected = await waitBundleSelected(doc, plan.bundle, {
        timeoutMs: CART_BUNDLE_TIMEOUT_MS,
        wait,
        keep,
      });
      if (!selected) return outcome("bundle_not_selected", plan.bundle);
    }
    const bundle =
      plan.kind === "select" && plan.bundle.size > 1 ? plan.bundle : null;

    // 보이는 칸에 채우고 그때 보이는 칸을 다시 읽는다 (옵션을 고르면 쿠팡이 값을 1로 되돌릴 수 있어 고른 뒤에)
    const fill = await fillVisibleQuantity(doc, plan.fill, {
      timeoutMs: CART_FILL_TIMEOUT_MS,
      settleMs: CART_FILL_SETTLE_MS,
      wait,
    });
    if (fill === "not_found") return outcome("quantity_not_found", bundle);
    if (fill === "mismatch") return outcome("quantity_mismatch", bundle);

    await wait(pickDelay(CART_BEFORE_CLICK_MS, deps.random));
    // 채우는 동안 늦게 뜬 덮개 (앞에서 누르지 않았을 때만)
    await closeBannerOnce();
    // 담기 직전 다시 읽기: 그때 보이는 칸의 값, 묶음, 골라진 크기 탭, 상품 번호
    if (readVisibleQuantity(doc) !== String(plan.fill)) {
      return outcome("quantity_mismatch", bundle);
    }
    if (plan.kind === "select" && !isBundleSelected(doc, plan.bundle, keep)) {
      return outcome("bundle_not_selected", plan.bundle);
    }
    if (
      part.size !== null &&
      units !== null &&
      !(byRow
        ? isSizeRowSelected(doc, part.size, units)
        : isSizeTabSelected(doc, part.size, units))
    ) {
      return outcome("size_not_selected", bundle);
    }
    if (!sameProduct()) return outcome("product_changed", bundle);
    const found = findCartButton(doc);
    if (found.kind !== "one") return outcome("button_not_found", bundle);
    if (!(await deps.beginClick({ ...part, bundle }, progress))) return null;

    const confirmation = watchCartConfirmation(doc);
    pressCartButton(found);
    return outcome(
      (await confirmation.wait(CART_CONFIRM_TIMEOUT_MS))
        ? "added"
        : "unconfirmed",
      bundle,
    );
  };

  const resumeAt = resume === null ? -1 : progress.done.length;
  const tried: MobileCartPart[] = [...progress.done];
  for (
    let index = progress.done.length;
    index < (progress.parts?.length ?? 0);
    index++
  ) {
    const part = progress.parts?.[index];
    if (part === undefined) break;
    const result = await runPart(
      part,
      index,
      index === resumeAt && resume !== null ? resume.bundle : null,
    );
    if (result === null) {
      return { kind: "stopped", done: progress.done, openedName };
    }
    tried.push(result);
    if (result.result !== "added") break;
    progress.done = [...progress.done, result];
  }
  // 크기마다 계획한 개수에서 해 본 덩어리(담음·실패)를 뺀 나머지 (섞은 덩어리가 남아도 그 크기에 남는다)
  const notTried =
    progress.choice.kind === "sizes"
      ? progress.choice.plan
          .map(({ size, count }) => ({
            size,
            count:
              count -
              tried
                .filter((part) => part.size === size)
                .reduce((sum, part) => sum + part.count, 0),
          }))
          .filter((left) => left.count > 0)
      : [];
  return {
    kind: "done",
    openedName,
    parts: tried,
    sizeNotChosen: progress.choice.kind === "unsure" || otherSizeRowSelected,
    notTried,
  };
}
