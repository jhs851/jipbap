import { Info } from "lucide-react";

/**
 * 설정의 안내 상자 (docs/design.md 5.1): 바탕 surface-muted, 모서리 12, 안쪽 여백 12, info 16px + caption ink-muted.
 * 고정 문구라 로딩 중에도 뼈대 대신 이 상자를 그대로 보인다 (5.4).
 */
export function SettingsGuideBox() {
  return (
    <p className="flex items-start gap-2 rounded-control bg-surface-muted p-3 text-caption text-ink-muted">
      {/* 아이콘을 첫 줄 글자 높이(20)의 가운데에 둔다 */}
      <span className="flex h-5 shrink-0 items-center">
        <Info aria-hidden="true" className="size-4" />
      </span>
      <span>
        설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 다음에 새로 짤
        때부터 반영됩니다. 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시
        판정됩니다.
      </span>
    </p>
  );
}
