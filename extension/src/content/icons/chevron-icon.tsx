type Props = { direction: "right" | "down"; size: 12 | 16 };

/** `chevron.right`(접기 단추) / `chevron.down`(집에 있음 묶음) 모양 (design-v2 20.3). 글자 색을 따른다. */
export function ChevronIcon({ direction, size }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "right" ? (
        <path d="M6 3l5 5-5 5" />
      ) : (
        <path d="M3 6l5 5 5-5" />
      )}
    </svg>
  );
}
