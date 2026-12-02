/** 싫어하는 재료 경고창의 글자 (design-v3 43.3). 걸린 재료는 서버가 준 이름(가나다순)을 쉼표로 잇는다 */
import { SUBJECT, withParticle } from "../text/korean-particle";

export const DISLIKED_TITLE = "싫어하는 재료가 들어 있습니다";

export function dislikedMessage(found: readonly string[]): string {
  return `설정의 싫어하는 재료와 맞춰 보니 ${withParticle(found.join(", "), SUBJECT)} 걸립니다. AI가 판단한 것이라 틀릴 수 있습니다. 저장해도 식단 짜기는 막지 않습니다.`;
}
