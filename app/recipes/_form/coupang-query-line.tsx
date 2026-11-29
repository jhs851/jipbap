import { TextField } from "./text-field";

interface CoupangQueryLineProps {
  inputId: string;
  /** 그 재료의 지금 검색어 */
  currentQuery: string;
  isEditing: boolean;
  value: string;
  onStartEditing: () => void;
  onChange: (value: string) => void;
  error?: string;
}

/**
 * 기존 재료의 쿠팡 검색어 줄 (docs/design.md 4.3의 재료 카드 2번).
 * 처음에는 `쿠팡 검색어: …`와 오른쪽 글자 버튼 "고치기"(accent). 누르면 글자 입력 칸으로 바뀌고
 * 지금 검색어가 들어 있으며, 레시피를 저장할 때 함께 저장된다.
 */
export function CoupangQueryLine({
  inputId,
  currentQuery,
  isEditing,
  value,
  onStartEditing,
  onChange,
  error,
}: CoupangQueryLineProps) {
  if (isEditing) {
    return (
      <TextField
        id={inputId}
        label="쿠팡 검색어"
        value={value}
        onChange={onChange}
        error={error}
        help="이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다. 비우면 재료 이름으로 검색합니다."
      />
    );
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <p className="min-w-0 text-caption text-ink-muted">
        쿠팡 검색어: {currentQuery}
      </p>
      {/* 보이는 크기는 글자 한 줄이고 누르는 영역만 44로 넓힌다 (1.5) */}
      <button
        type="button"
        className="pressable hit-area-44 relative shrink-0 text-accent text-label"
        onClick={onStartEditing}
      >
        고치기
      </button>
    </div>
  );
}
