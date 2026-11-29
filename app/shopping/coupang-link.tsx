import { ExternalLink } from "lucide-react";
import { SECONDARY_BUTTON } from "../_components/button-class";

interface CoupangLinkProps {
  itemName: string;
  href: string;
}

/**
 * 쿠팡 버튼 (docs/design.md 3.3): 카드 폭 전체, 높이 48, 보조 버튼. 새 탭으로 열린다.
 * `rel="noreferrer"`는 붙이지 않는다 (T8). "열어봄" 표시(3.4)는 F-13에서 붙인다.
 */
export function CoupangLink({ itemName, href }: CoupangLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      aria-label={`${itemName} 쿠팡에서 찾기, 새 탭`}
      className={`${SECONDARY_BUTTON} mt-2 h-12 w-full`}
      rel="noopener"
    >
      쿠팡에서 찾기
      <ExternalLink aria-hidden="true" className="size-4" />
    </a>
  );
}
