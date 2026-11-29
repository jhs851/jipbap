/** 처음 읽는 중 (design-v2 20.8): 개수 줄 자리 막대 하나와 품목 줄 자리 막대 셋. 동작 줄이기면 깜빡이지 않는다 */
export function PanelSkeleton() {
  return (
    <div
      className="skeleton"
      role="status"
      aria-label="장보기 목록을 불러오는 중"
    >
      <div className="skeleton-counts" />
      <div className="skeleton-row" />
      <div className="skeleton-row" />
      <div className="skeleton-row" />
    </div>
  );
}
