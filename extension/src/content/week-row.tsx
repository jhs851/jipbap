type Props = {
  /** 주 줄 글자 (`다음 주 · 12.7(월) ~ 12.13(일) · 확정됨`) */
  line: string;
  onPrevious: () => void;
  onNext: () => void;
  /** "모두 담기"가 도는 중: 주 넘기기를 누를 수 없다 (design-v2 20.13-3) */
  disabled?: boolean;
};

/** 주 줄 (design-v2 20.3 2번): ‹ 이전 주 · 가운데 글자 · 다음 주 › (Q51 A의 주 넘기기, 횟수 제한 없음) */
export function WeekRow({ line, onPrevious, onNext, disabled = false }: Props) {
  return (
    <div className="week-row">
      <button
        type="button"
        className="week-button"
        aria-label="이전 주"
        disabled={disabled}
        onClick={onPrevious}
      >
        ‹
      </button>
      <p className="week-line">{line}</p>
      <button
        type="button"
        className="week-button"
        aria-label="다음 주"
        disabled={disabled}
        onClick={onNext}
      >
        ›
      </button>
    </div>
  );
}
