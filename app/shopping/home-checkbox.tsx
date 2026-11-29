import { Check } from "lucide-react";
import type { Ref } from "react";

interface HomeCheckboxProps {
  /** 품목 이름. 스크린리더 이름은 "목살 집에 있음" (docs/design.md 3.3) */
  itemName: string;
  checked: boolean;
  /** 누를 수 없음. 과거 주의 목록 (3.7) */
  disabled: boolean;
  /** 바뀐 뒤의 값을 넘긴다 */
  onCheckedChange: (checked: boolean) => void;
  ref?: Ref<HTMLInputElement>;
}

/**
 * "집에 있음" 체크박스 (docs/design.md 1.6, 3.5, 3.7). 네이티브 체크박스를 24 × 24로 그리고 누르는 영역은 44 × 44다.
 *
 * - 누를 수 있는 것: 테두리 1.5px line-strong, 속 surface. 체크하면 바탕 accent에 on-accent 체크 표시
 * - 누를 수 없는 것: 테두리 1.5px ink-disabled, 속 surface-muted. 체크된 것은 바탕 ink-disabled에 surface 체크 표시
 */
export function HomeCheckbox({
  itemName,
  checked,
  disabled,
  onCheckedChange,
  ref,
}: HomeCheckboxProps) {
  return (
    // 라벨이 누르는 영역을 44 × 44로 넓힌다 (1.5). 누를 수 없는 것은 넓히지 않는다 (3.7)
    <label
      className={`relative flex size-6 shrink-0 ${disabled ? "" : "hit-area-44"}`}
    >
      <input
        ref={ref}
        type="checkbox"
        aria-label={`${itemName} 집에 있음`}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
        className="peer pressable size-6 appearance-none rounded-checkbox border-1.5 border-line-strong bg-surface checked:border-accent checked:bg-accent disabled:border-ink-disabled disabled:bg-surface-muted disabled:checked:bg-ink-disabled"
      />
      <Check
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden size-4 text-on-accent peer-checked:block peer-disabled:text-surface"
      />
    </label>
  );
}
