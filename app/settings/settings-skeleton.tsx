const BLOCK = "motion-safe:animate-skeleton rounded-card bg-surface-muted";

/**
 * 설정을 불러오는 동안 (docs/design.md 5.4의 로딩). 제목은 바로 보이고(page.tsx), 카드 3장 자리가 로딩 뼈대다.
 * 높이는 실제 카드의 바깥 높이(테두리 포함, 1.5)다: 하루 영양 기준 282, 치팅밀 226, 상시 재고 품목 504
 * (시드 상태의 상시 재고 6개, 폭 360·430에서 같다. 2026-11-29 F-10 수정에서 잰 값). 카드 사이는 화면과 같은 16 (5.1).
 */
export function SettingsSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className={`h-70.5 ${BLOCK}`} />
        <div className={`h-56.5 ${BLOCK}`} />
        <div className={`h-126 ${BLOCK}`} />
      </div>
    </>
  );
}
