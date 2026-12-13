/**
 * 웹뷰에서 온 메시지 받기 (F3-46 3번 완화책, decisions 399행 Q-W2 A).
 *
 * 집밥 주입 코드와 쿠팡 페이지 스크립트는 같은 공간에서 돌아, 페이지도 `ReactNativeWebView.postMessage`를 부를 수 있다. 그래서
 * ① 보낸 프레임 주소(`onMessage`의 `url`)가 쿠팡 상품 화면이고, 담기 웹뷰면 그 품목의 상품 번호일 때만 받고
 * ② 모양을 zod로 검사하며 ③ 받은 메시지로는 진행·결과 표시만 한다(누르기·이동·저장을 하지 않는다 — 저장 요청은 사람이
 * 앱의 "이 상품으로 저장"을 눌렀을 때 앱이 만든다).
 *
 * 모양은 `extension/src/webview/webview-messages.ts`와 같다(아래 타입 검사).
 */
import { z } from "zod";
import type { PageMessage as InjectedPageMessage } from "../../../extension/src/webview/webview-messages.ts";

/** 주입 파일 맨 앞 가드와 같은 식 (page-message.test.ts가 생성 파일의 가드와 같은지 본다) */
export const PRODUCT_PAGE_PATTERN =
  /^https:\/\/www\.coupang\.com\/vp\/products\/(\d+)(?:[/?#]|$)/;

/** 쿠팡 상품 화면이면 상품 번호, 아니면 null */
export function productIdOfPage(href: string): string | null {
  return PRODUCT_PAGE_PATTERN.exec(href)?.[1] ?? null;
}

const cartUnit = z.enum(["개", "모", "봉", "구", "스쿱", "쪽"]);
const bundle = z.object({ size: z.number(), unit: cartUnit }).strict();
const stepResult = z.enum([
  "added",
  "unconfirmed",
  "quantity_not_found",
  "quantity_mismatch",
  "button_not_found",
  "bundle_not_selected",
  "size_not_selected",
  "product_changed",
]);
const part = z
  .object({
    size: z.number().nullable(),
    count: z.number().int(),
    bundle: bundle.nullable(),
    result: stepResult,
  })
  .strict();
// 열린 상품 이름 (F3-50, normalizeCoupangProductName 뒤라 300자 안)
const openedName = z.string().min(1).max(300).nullable();
const sizeCount = z.object({ size: z.number(), count: z.number() }).strict();
const choice = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("plain") }).strict(),
  z.object({ kind: z.literal("unsure") }).strict(),
  z
    .object({
      kind: z.literal("sizes"),
      plan: z.array(sizeCount),
      // 크기를 고르는 곳: 크기 탭 / 옵션 표의 크기 줄 (F3-62, size-choice.ts)
      from: z.enum(["tab", "row"]),
    })
    .strict(),
]);
const resume = z
  .object({
    progress: z
      .object({
        choice,
        // 담을 덩어리 차례 (묶음 섞어 담기로 나눈 자리 포함, 2026-12-11)
        parts: z
          .array(
            z
              .object({
                size: z.number().nullable(),
                count: z.number().int(),
                bundle: bundle.nullable(),
              })
              .strict(),
          )
          .nullable(),
        done: z.array(part),
        bannerClosed: z.boolean(),
        openedName,
      })
      .strict(),
    bundle,
  })
  .strict();
const outcome = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("skipped") }).strict(),
  z
    .object({ kind: z.literal("stopped"), done: z.array(part), openedName })
    .strict(),
  z.object({ kind: z.literal("other_product"), openedName }).strict(),
  z
    .object({
      kind: z.literal("sold_out"),
      openedName: z.string().min(1).max(300),
    })
    .strict(),
  z
    .object({
      kind: z.literal("done"),
      openedName,
      parts: z.array(part),
      sizeNotChosen: z.boolean(),
      notTried: z.array(sizeCount),
    })
    .strict(),
]);

const pageMessage = z.discriminatedUnion("kind", [
  z
    .object({
      v: z.literal(1),
      kind: z.literal("cart-ready"),
      href: z.string(),
    })
    .strict(),
  z
    .object({
      v: z.literal(1),
      kind: z.literal("cart-resume"),
      runId: z.string(),
      resume,
    })
    .strict(),
  z
    .object({
      v: z.literal(1),
      kind: z.literal("cart-outcome"),
      runId: z.string(),
      outcome,
      plan: z.array(sizeCount).max(20),
      sizeNames: z
        .array(
          z.object({ size: z.number(), name: z.string().max(100) }).strict(),
        )
        .max(20),
      noCartParts: z.boolean(),
    })
    .strict(),
  z
    .object({
      v: z.literal(1),
      kind: z.literal("cart-error"),
      runId: z.string(),
      message: z.string().max(500),
    })
    .strict(),
  z
    .object({
      v: z.literal(1),
      kind: z.literal("save-page"),
      href: z.string(),
      productName: openedName,
    })
    .strict(),
  z
    .object({
      v: z.literal(1),
      kind: z.literal("save-name"),
      href: z.string(),
      productName: openedName,
    })
    .strict(),
]);

export type PageMessage = z.infer<typeof pageMessage>;

// 주입 코드가 보내는 모양과 앱이 받는 모양이 같다 (한쪽만 바뀌면 mobile tsc가 실패)
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShape: Same<PageMessage, InjectedPageMessage> = true;
void sameShape;

export type MessageSource =
  /** 담기 웹뷰: 이 상품 번호의 화면에서 온 것만 */
  | { kind: "cart"; productId: string }
  /** 저장 웹뷰: 쿠팡 상품 화면에서 온 것만 */
  | { kind: "save" };

/**
 * `onMessage`의 한 이벤트를 받을지 정한다. 받지 않으면 null (기록만 하고 버린다).
 * frameUrl은 라이브러리가 주는 보낸 프레임의 주소(`message.frameInfo.request.URL`)다.
 */
export function acceptPageMessage(
  event: { data: string; url: string },
  source: MessageSource,
): PageMessage | null {
  const frameProductId = productIdOfPage(event.url);
  if (frameProductId === null) return null;
  if (source.kind === "cart" && frameProductId !== source.productId) {
    return null;
  }
  if (event.data.length > 100_000) return null;
  let value: unknown;
  try {
    value = JSON.parse(event.data);
  } catch {
    return null;
  }
  const parsed = pageMessage.safeParse(value);
  if (!parsed.success) return null;
  const message = parsed.data;
  const isSaveMessage =
    message.kind === "save-page" || message.kind === "save-name";
  if (isSaveMessage !== (source.kind === "save")) return null;
  if (
    (message.kind === "cart-ready" ||
      message.kind === "save-page" ||
      message.kind === "save-name") &&
    productIdOfPage(message.href) !== frameProductId
  ) {
    return null;
  }
  return message;
}
