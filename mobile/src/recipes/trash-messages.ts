/** 휴지통 화면의 문구 (design-v3 36.4·36.6). */
import { OBJECT, withParticle } from "../text/korean-particle";

export const TRASH_GUIDE =
  "휴지통의 레시피는 새로 짜기와 교체 후보에 나오지 않습니다. 되살리면 레시피 목록의 원래 자리로 돌아갑니다. 휴지통은 저절로 비워지지 않습니다.";

export const PURGE_IN_USE =
  "식단 기록에 있어 완전히 삭제할 수 없습니다. 휴지통에만 둘 수 있습니다.";

/** 이미 되살렸거나 지워짐 등 거절 코드로 온 경우 (v2 2.9와 같은 문장) */
export const TRASH_OTHER_REFUSAL =
  "지금은 할 수 없는 동작입니다. 화면을 아래로 당겨 새로 고친 뒤 다시 시도해 주세요.";

export function restoredMessage(name: string): string {
  return `${withParticle(name, OBJECT)} 되살렸습니다. 레시피 목록에 다시 보입니다.`;
}

export function purgedMessage(name: string): string {
  return `${withParticle(name, OBJECT)} 완전히 삭제했습니다.`;
}

export function purgeConfirmMessage(name: string): string {
  return `${withParticle(name, OBJECT)} 지웁니다. 되돌릴 수 없습니다. 레시피에 쓴 재료와 저장한 쿠팡 상품은 남습니다.`;
}
