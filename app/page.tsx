// 식단 화면. 내용(주 이동 줄, 요일 줄, 끼니 카드)은 F-02부터 채운다.
export default function PlanPage() {
  // 이 화면은 보이는 제목을 두지 않는다. 주 이동 줄이 제목 자리를 맡는다 (docs/design.md 2.1).
  // 빈 틀 단계에서는 스크린리더가 읽는 제목만 둔다.
  return <h1 className="sr-only">식단</h1>;
}
