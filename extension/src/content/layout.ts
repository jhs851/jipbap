/**
 * 창 폭으로 나누는 규칙 (design-v2 20.2 "쌓임과 겹침 규칙", 20.11). 쿠팡 내용의 위치를 읽지 않으므로 창 폭만 본다.
 * WIDE_WIDTH는 가정값이다. 심바 PC에서 "상품 화면 담기 단추의 오른쪽 끝 + 376"을 재어 바꾼다 (20.12 4번).
 */
/** `ext.minWidth`: 이보다 좁은 창에서는 펼치지 않는다 */
export const MIN_WIDTH = 1024;
/** `ext.wideWidth`: 이 이상이면 품목을 눌러 쿠팡 화면을 옮겨도 펼친 채 둔다 (F2-29·F2-39에서 쓴다) */
export const WIDE_WIDTH = 1600;

export function canExpand(windowWidth: number): boolean {
  return windowWidth >= MIN_WIDTH;
}
