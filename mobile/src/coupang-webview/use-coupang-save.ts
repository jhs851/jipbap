import { useEffect, useRef, useState } from "react";
import { CART_NAVIGATION_TIMEOUT_MS } from "../../../extension/src/cart-timing.ts";
import {
  checkUnitAmount,
  UNIT_AMOUNT_ERRORS,
} from "../../../extension/src/content/unit-amount.ts";
import { haptic } from "../theme/tokens";
import type {
  CoupangWebViewHandle,
  WebViewFailure,
} from "./coupang-native-web-view";
import {
  amountStartTextOf,
  firstUrlOf,
  type PageInfo,
  panelStateOf,
  type SaveDone,
  type SaveTarget,
} from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import { hasCoupangSignIn } from "./has-coupang-sign-in";
import type { PageMessage } from "./page-message";
import { productIdOfPage } from "./page-message";
import {
  removeCoupangProduct,
  saveCoupangProduct,
} from "./save-coupang-product";

/** 상품 화면이 다 실린 뒤 save-page를 기다리는 시간. 주입 코드는 이름을 5초까지 기다린 뒤 보낸다(save-entry.ts) */
const SAVE_PAGE_WAIT_MS = 8000;
const OFFLINE_CODES = new Set([-1009, -1020, -1018]);

export type SaveFailure = "webview_failed" | "offline";

export type AmountEntry = {
  mode: "save" | "fix";
  /** 저장할 상품 (로드 직후 이름, Q-F50-1) */
  page: PageInfo & { productName: string };
  /** 입력을 연 때의 웹뷰 주소. 바뀌면 입력을 버린다(55.5) */
  openedAt: string;
  text: string;
  error: string | null;
};

type Phase = "checking" | "signin" | "browse";

/**
 * 저장 화면의 상태와 동작 (design-v3 55.3~55.7, F3-51).
 * 쿠팡 확인 → (로그인 판) → 웹뷰를 사용자가 직접 누르며 상품을 고름 → 아래 판 → 1개의 양 → 저장.
 * 쿠팡 화면에서 읽는 것은 주입 코드가 보낸 탭 주소와 로드 직후 상품 이름뿐이다(F3-51 3번).
 */
export function useCoupangSave(input: {
  target: SaveTarget;
  /** 성공(완료 알림 종류) 또는 그냥 닫기(null) */
  onFinish: (done: SaveDone | null) => void;
}) {
  const { target, onFinish } = input;
  const webView = useRef<CoupangWebViewHandle>(null);
  const closed = useRef(false);
  const rereadExpect = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [web, setWeb] = useState({ key: 0, url: firstUrlOf(target) });
  const [nav, setNav] = useState<{
    url: string;
    loading: boolean;
    canGoBack: boolean;
  } | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [waitedOut, setWaitedOut] = useState<string | null>(null);
  const [failure, setFailure] = useState<SaveFailure | null>(null);
  const [amount, setAmount] = useState<AmountEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "removing" | null>(null);

  const productId = nav === null ? null : productIdOfPage(nav.url);
  const hasPage =
    page !== null &&
    productId !== null &&
    productIdOfPage(page.href) === productId;
  const panel = panelStateOf({
    url: nav?.url ?? null,
    loading: nav?.loading ?? true,
    page,
    pageWaitOver: productId !== null && waitedOut === productId,
    saved: target.saved,
  });

  async function check() {
    const signedIn = await hasCoupangSignIn();
    if (closed.current) return;
    setPhase(signedIn ? "browse" : "signin");
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 모달을 열 때 한 번
  useEffect(() => {
    void check();
    return () => {
      closed.current = true;
    };
  }, []);

  // 웹뷰가 정해진 시간 안에 이동 알림을 한 번도 주지 않음 = 웹뷰가 열리지 않음 (F3-54 4번, 55.6).
  // 기다리는 시간은 담기의 "상품 화면이 열리지 않음"과 같은 값
  // biome-ignore lint/correctness/useExhaustiveDependencies: 웹뷰를 (다시) 열 때마다 한 번
  useEffect(() => {
    if (phase !== "browse" || nav !== null || failure !== null) return;
    const timer = setTimeout(
      () => onFailure({ kind: "no-response" }),
      CART_NAVIGATION_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, nav, failure, web.key]);

  // 상품 화면이 다 실렸는데 이름 메시지가 오지 않으면 "이름을 읽지 못함"으로 (55.4)
  useEffect(() => {
    if (productId === null || nav?.loading !== false || hasPage) return;
    const timer = setTimeout(() => setWaitedOut(productId), SAVE_PAGE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [productId, nav?.loading, hasPage]);

  // 입력 중 웹뷰에서 다른 화면으로 옮김: 입력과 저장 실패 줄을 버린다 (55.5)
  useEffect(() => {
    if (amount !== null && nav !== null && nav.url !== amount.openedAt) {
      setAmount(null);
      setNotice(null);
    }
  }, [amount, nav]);

  // 지우기 실패 줄은 그 화면에서만: 웹뷰가 다른 화면으로 옮기면 막대는 그 화면의 상태로 (55.14-3)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 주소가 바뀔 때만
  useEffect(() => {
    setNotice((current) => (amount === null ? null : current));
  }, [nav?.url]);

  function onNavigationState(state: {
    url: string;
    loading: boolean;
    canGoBack: boolean;
  }) {
    setNav(state);
  }

  function onPageMessage(message: PageMessage) {
    if (message.kind === "save-page") {
      setPage({ href: message.href, productName: message.productName });
      return;
    }
    if (message.kind !== "save-name") return;
    const expected = rereadExpect.current;
    rereadExpect.current = null;
    // Q-F50-1: 저장은 로드 직후 이름으로 한다. 누른 때의 이름이 다르면 기록만 (실기기 확인용)
    if (expected !== null && message.productName !== expected) {
      console.info(
        "[coupang-save] 누른 때 이름이 로드 직후 이름과 다름",
        JSON.stringify({ loaded: expected, now: message.productName }),
      );
    }
  }

  function onFailure(next: WebViewFailure) {
    const kind: SaveFailure =
      next.kind === "load-error" && OFFLINE_CODES.has(next.code)
        ? "offline"
        : "webview_failed";
    void haptic.error();
    setFailure(kind);
  }

  /** 인터넷 없음의 "다시 불러오기": 마지막 주소로 웹뷰를 다시 연다 (55.6). 로그인 판이었으면 쿠팡 확인부터 */
  function reopen() {
    setFailure(null);
    if (phase !== "browse") {
      setPhase("checking");
      void check();
      return;
    }
    setPage(null);
    setWaitedOut(null);
    setWeb((current) => ({
      key: current.key + 1,
      url: nav?.url ?? current.url,
    }));
  }

  /** 이름을 읽지 못함의 "새로 고치기" (55.4) */
  function reload() {
    setPage(null);
    setWaitedOut(null);
    webView.current?.reload();
  }

  function signedIn() {
    setPhase("browse");
  }

  function openAmount(mode: "save" | "fix") {
    if (
      nav === null ||
      (panel.kind !== "new" && panel.kind !== "other" && panel.kind !== "same")
    ) {
      return;
    }
    setNotice(null);
    setAmount({
      mode,
      page: panel.page,
      openedAt: nav.url,
      text: amountStartTextOf(mode, target.saved?.unitAmount ?? null),
      error: null,
    });
  }

  function typeAmount(text: string) {
    setNotice(null);
    setAmount((current) =>
      current === null ? null : { ...current, text, error: null },
    );
  }

  function cancelAmount() {
    setNotice(null);
    setAmount(null);
  }

  /** 저장 (55.5 "저장"). 1개의 양이 잘못되면 보내지 않는다. 오류면 false (숫자 칸에 초점) */
  async function save(): Promise<boolean> {
    if (amount === null || busy !== null) return true;
    let unitAmount: number | null = null;
    if (target.amount.kind === "unit") {
      const checked = checkUnitAmount(amount.text);
      if (!checked.ok) {
        void haptic.error();
        setAmount({ ...amount, error: UNIT_AMOUNT_ERRORS[checked.reason] });
        return false;
      }
      unitAmount = checked.value;
    }
    const fix = amount.mode === "fix" && target.saved !== null;
    // 고치기는 저장한 상품 그대로 1개의 양만 바꾼다. 이름이 없던 옛 상품이면 지금 읽은 이름을 함께 적는다
    const body = fix
      ? {
          url: target.saved?.url ?? amount.page.href,
          unitAmount,
          productName: target.saved?.productName ?? amount.page.productName,
        }
      : {
          url: amount.page.href,
          unitAmount,
          productName: amount.page.productName,
        };
    rereadExpect.current = amount.page.productName;
    webView.current?.postMessage(JSON.stringify({ v: 1, cmd: "save-reread" }));
    setNotice(null);
    setBusy("saving");
    const result = await saveCoupangProduct(target.ingredientId, body);
    if (closed.current) return true;
    setBusy(null);
    if (result.kind === "success") {
      void haptic.success();
      onFinish(fix ? "fixed" : target.saved === null ? "saved" : "changed");
      return true;
    }
    void haptic.error();
    if (result.kind === "rejected") {
      const { reason } = result.body;
      setNotice(
        reason === "invalid_product_url" || reason === "invalid_input"
          ? COUPANG_SAVE_TEXT.failure.productUrl
          : reason === "invalid_product_name"
            ? COUPANG_SAVE_TEXT.failure.productName
            : COUPANG_SAVE_TEXT.failure.other,
      );
      return true;
    }
    setNotice(
      result.network === true
        ? COUPANG_SAVE_TEXT.failure.offline
        : COUPANG_SAVE_TEXT.failure.other,
    );
    return true;
  }

  /** 저장한 상품 지우기 — 경고창에서 "지우기"를 누른 뒤 (55.7) */
  async function remove() {
    if (busy !== null) return;
    setNotice(null);
    setBusy("removing");
    const result = await removeCoupangProduct(target.ingredientId);
    if (closed.current) return;
    setBusy(null);
    if (result.kind === "success") {
      void haptic.success();
      onFinish("removed");
      return;
    }
    void haptic.error();
    setNotice(COUPANG_SAVE_TEXT.failure.remove);
  }

  return {
    phase,
    web,
    webView,
    nav,
    panel,
    failure,
    amount,
    notice,
    busy,
    onNavigationState,
    onPageMessage,
    onFailure,
    reopen,
    reload,
    signedIn,
    openAmount,
    typeAmount,
    cancelAmount,
    save,
    remove,
    close: () => onFinish(null),
  };
}
