import { COUPANG_HOME_URL } from "./popup-content.ts";

type Props = {
  /** 지금 탭이 쿠팡인가 */
  onCoupang: boolean;
  onOpenCoupang: (url: string) => void;
};

/** 작은 창에서 연결한 뒤 (design-v3 35.3 "누른 뒤" 성공): ✓ 연결했습니다 + 쿠팡 안내 */
export function PopupPaired({ onCoupang, onOpenCoupang }: Props) {
  return (
    <>
      {/* 바뀐 내용을 화면 읽기 프로그램이 읽는다. 제목의 역할(heading)은 그대로 둔다 */}
      <div role="status">
        <h1 className="popup-title">
          <span className="popup-check" aria-hidden="true">
            ✓
          </span>{" "}
          연결했습니다
        </h1>
        <p className="popup-body">
          {onCoupang
            ? "오른쪽의 장보기 손잡이를 눌러 목록을 보세요."
            : "쿠팡을 열면 오른쪽에 장보기 목록이 보입니다."}
        </p>
      </div>
      {onCoupang ? null : (
        <button
          type="button"
          className="popup-button"
          onClick={() => onOpenCoupang(COUPANG_HOME_URL)}
        >
          쿠팡 열기
        </button>
      )}
    </>
  );
}
