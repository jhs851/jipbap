/**
 * 입력 칸과 선택 칸의 모양 (docs/design.md 1.6): 높이 48, 바탕 surface, 테두리 1px line-strong, 모서리 12, 글자 body.
 * 오류가 있으면 테두리가 2px danger다. 안내 글자는 ink-disabled (1.3).
 */
export function controlClass(hasError: boolean) {
  return `h-12 w-full rounded-control bg-surface px-4 text-body text-ink placeholder:text-ink-disabled disabled:text-ink-disabled ${
    hasError ? "border-2 border-danger" : "border border-line-strong"
  }`;
}

/** 입력 칸 위의 라벨: caption ink-muted, 칸과 사이 4 (1.5) */
export const FIELD_LABEL = "mb-1 block text-caption text-ink-muted";
