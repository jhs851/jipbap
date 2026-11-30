/**
 * 쓰기(저장) 결과의 공통 모양 (docs/archive/api.md 1장).
 *
 * - data/의 쓰기 함수는 규칙에 따른 거절을 예외가 아니라 값으로 돌려준다: `{ ok: false, reason }`.
 *   reason은 문구가 아니라 코드다. 화면이 코드로 문구를 고른다 (R4).
 * - DB 연결 실패 같은 예상 못 한 오류는 data/ 함수가 예외로 던지고, fe의 서버 액션이 잡아
 *   아래 UnexpectedFailure로 바꿔 돌려준다 (V5, docs/stack.md 12.2).
 */

/** 예상 못 한 오류로 저장하지 못했을 때 서버 액션이 돌려주는 값. */
export type UnexpectedFailure = {
  ok: false;
  reason: "unexpected";
};
