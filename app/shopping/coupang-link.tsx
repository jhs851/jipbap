import { Check, ExternalLink } from "lucide-react";
import { SECONDARY_BUTTON } from "../_components/button-class";

interface CoupangLinkProps {
  itemName: string;
  href: string;
  /** 오늘 이 주에서 이미 연 품목인지 ("열어봄", docs/design.md 3.4) */
  opened: boolean;
  /** 링크를 눌렀을 때 (열어봄으로 기억한다) */
  onOpen: () => void;
}

/** 조용한 테두리 버튼 (docs/design.md 1.6): 바탕 없음, 테두리 1px line, 글자 ink-muted label. 이 버튼에서만 쓴다 */
const QUIET_OUTLINE_BUTTON =
  "pressable inline-flex items-center justify-center gap-2 rounded-control border border-line text-ink-muted text-label";

/**
 * 쿠팡 버튼 (docs/design.md 3.3): 카드 폭 전체, 높이 48. 새 탭으로 열린다.
 * `rel="noreferrer"`는 붙이지 않는다 (T8).
 *
 * 열어 본 품목은 조용한 테두리 버튼으로 바뀌고 글자가 "✓ 열어봄 · 쿠팡에서 다시 찾기"가 된다 (3.4, V4).
 * 이름은 "품목 + 공백 + 보이는 글자 + , 새 탭" 규칙이다 (3.3). 가운데점과 check 아이콘은 읽지 않는다.
 * 다시 누르면 쿠팡이 또 열리고 표시는 그대로다.
 */
export function CoupangLink({
  itemName,
  href,
  opened,
  onOpen,
}: CoupangLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      aria-label={
        opened
          ? `${itemName} 열어봄, 쿠팡에서 다시 찾기, 새 탭`
          : `${itemName} 쿠팡에서 찾기, 새 탭`
      }
      className={`${opened ? QUIET_OUTLINE_BUTTON : SECONDARY_BUTTON} mt-2 h-12 w-full`}
      rel="noopener"
      onClick={onOpen}
      // 가운데 버튼 클릭도 새 탭을 연다
      onAuxClick={onOpen}
    >
      {opened ? (
        <>
          <Check aria-hidden="true" className="size-4" />
          <span>
            열어봄<span aria-hidden="true"> · </span>쿠팡에서 다시 찾기
          </span>
        </>
      ) : (
        <>
          쿠팡에서 찾기
          <ExternalLink aria-hidden="true" className="size-4" />
        </>
      )}
    </a>
  );
}
