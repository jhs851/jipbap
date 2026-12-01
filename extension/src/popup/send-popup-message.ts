/** 작은 창 → 서비스 워커. 답이 없거나 보내지 못하면 null이다. 받은 값의 모양은 부르는 쪽이 본다 */
import { browser } from "wxt/browser";
import type { PopupMessage } from "../messages.ts";

export async function sendPopupMessage(
  message: PopupMessage,
): Promise<unknown> {
  try {
    return (await browser.runtime.sendMessage(message)) ?? null;
  } catch {
    return null;
  }
}
