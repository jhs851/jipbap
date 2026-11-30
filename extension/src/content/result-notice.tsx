import { useState } from "react";
import type { ResultNotice as Notice } from "../messages.ts";
import { NoticeBox } from "./notice-box.tsx";
import { noticeContent } from "./notice-text.ts";

type Props = {
  notice: Notice;
  onClose: () => void;
  /** "저장한 상품 화면이 열리지 않음"의 "쿠팡에서 검색" (20.7) */
  onSearch: (ingredientId: number) => void;
};

/**
 * 판 맨 위의 결과 알림 (design-v2 20.6·20.7). 서비스 워커가 기억한 알림 하나.
 * "저장한 상품 화면이 열리지 않음"에는 글자 단추 둘: 쿠팡에서 검색 · 상품 바꾸는 법(한 줄을 펼친다).
 */
export function ResultNotice({ notice, onClose, onSearch }: Props) {
  const [howToOpen, setHowToOpen] = useState(false);
  const { tone, text } = noticeContent(notice);
  return (
    <NoticeBox tone={tone} text={text} onClose={onClose}>
      {notice.kind === "product_not_opened" ? (
        <>
          <span className="notice-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => onSearch(notice.ingredientId)}
            >
              쿠팡에서 검색
            </button>
            <button
              type="button"
              className="text-button"
              aria-expanded={howToOpen}
              onClick={() => setHowToOpen(!howToOpen)}
            >
              상품 바꾸는 법
            </button>
          </span>
          {howToOpen ? (
            <p className="notice-howto">
              원하는 상품 화면에서 … &gt; 지금 보는 상품으로 바꾸기를 누릅니다.
            </p>
          ) : null}
        </>
      ) : null}
    </NoticeBox>
  );
}
