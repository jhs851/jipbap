/** 실패 알림의 느낌표 (design-v2 20.7·20.8 결과 알림, 16). 글자 색을 따른다. */
export function AlertIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.5" />
      <path d="M8 4.6v4" />
      <path d="M8 11.2v.1" />
    </svg>
  );
}
