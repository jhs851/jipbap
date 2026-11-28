import Link from "next/link";
import { PRIMARY_BUTTON } from "./_components/button-class";

/**
 * 없는 주소로 들어왔을 때 (docs/design.md 1.1). 빈 화면과 같은 모양(가운데 정렬, 위아래 여백 32).
 * 하단 탭은 레이아웃에 있어 그대로 보이고, 어느 탭도 지금 화면으로 표시되지 않는다.
 * "식단 화면으로 가기"는 주를 싣지 않은 주소라 오늘이 속한 주가 열린다.
 */
export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <h1 className="text-title">페이지를 찾을 수 없습니다</h1>
      <p className="text-body text-ink-muted">
        주소가 바뀌었거나 없는 화면입니다.
      </p>
      <Link href="/" className={`${PRIMARY_BUTTON} mt-4 w-full`}>
        식단 화면으로 가기
      </Link>
    </div>
  );
}
