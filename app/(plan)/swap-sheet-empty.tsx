import { Drawer } from "@base-ui/react/drawer";
import { SECONDARY_BUTTON } from "../_components/button-class";

interface SwapSheetEmptyProps {
  /** 지금 "기준 벗어남"인 날이면 설명 문장이 다르다 (2.6) */
  isMissedDay: boolean;
}

/**
 * 교체 후보가 0개일 때 시트의 목록 자리 (docs/design.md 2.6). 기존 메뉴는 그대로다.
 * 간격은 빈 화면·오류 화면의 규칙을 따른다: 위아래 32, 좌우 16, 제목 → 8 → 본문 → 24 → 버튼 (1.9, 2.7).
 */
export function SwapSheetEmpty({ isMissedDay }: SwapSheetEmptyProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p className="text-body">바꿀 수 있는 메뉴가 없습니다</p>
      <p className="text-caption text-ink-muted">
        {isMissedDay
          ? "이틀 연속 금지와 같은 날 단백질 겹침을 지키면서 하루 기준에서 지금보다 멀어지지 않는 다른 메뉴가 없습니다. 지금 메뉴가 그대로 유지됩니다."
          : "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 모두 지키는 다른 메뉴가 없습니다. 지금 메뉴가 그대로 유지됩니다."}
      </p>
      <Drawer.Close className={`${SECONDARY_BUTTON} mt-4 h-11 w-full`}>
        닫기
      </Drawer.Close>
    </div>
  );
}
