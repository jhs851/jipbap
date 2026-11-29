/**
 * 콘텐츠 스크립트 → 서비스 워커. 답이 없거나(확장을 다시 로드함 등) 보내지 못하면 null이다.
 * 받은 값의 모양은 부르는 쪽이 본다.
 */
import { browser } from "wxt/browser";
import type { ContentMessage } from "../messages.ts";

export async function sendToBackground(
  message: ContentMessage,
): Promise<unknown> {
  try {
    return (await browser.runtime.sendMessage(message)) ?? null;
  } catch {
    return null;
  }
}
