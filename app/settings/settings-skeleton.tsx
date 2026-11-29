import { SettingsGuideBox } from "./settings-guide-box";

const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

/**
 * 설정을 불러오는 동안 (docs/design.md 5.4의 로딩 뼈대). 제목은 바로 보이고(page.tsx), 간격은 실제 화면과 같다 (5.1).
 * 카드 자리의 높이는 실제 카드의 바깥 높이(테두리 포함, 1.5)다: 하루 영양 기준 282, 치팅밀 226, 상시 재고 품목 504
 * (시드 상태의 상시 재고 6개, 폭 360·430에서 같다). 안내 상자는 고정 문구라 뼈대 대신 실제 상자를 그린다.
 * 저장 버튼 자리 48은 누를 수 있는 버튼으로 그리지 않는다.
 */
export function SettingsSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div className="flex flex-col gap-4 pb-6">
        <div aria-hidden="true" className={`h-70.5 rounded-card ${BLOCK}`} />
        <div aria-hidden="true" className={`h-56.5 rounded-card ${BLOCK}`} />
        <SettingsGuideBox />
        <div aria-hidden="true" className={`h-12 rounded-control ${BLOCK}`} />
        <div aria-hidden="true" className={`h-126 rounded-card ${BLOCK}`} />
      </div>
    </>
  );
}
