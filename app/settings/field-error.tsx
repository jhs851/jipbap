import { CircleAlert } from "lucide-react";

interface FieldErrorProps {
  id: string;
  children: string;
}

/**
 * 항목 바로 아래의 오류 문구 (docs/design.md 1.6, 4.4, 5.3): circle-alert 16px + caption danger.
 * 입력 칸이 aria-describedby로 이 문구를 가리킨다.
 */
export function FieldError({ id, children }: FieldErrorProps) {
  return (
    <p id={id} className="flex items-start gap-2 text-caption text-danger">
      {/* 아이콘을 첫 줄 글자 높이(20)의 가운데에 둔다 */}
      <span className="flex h-5 shrink-0 items-center">
        <CircleAlert aria-hidden="true" className="size-4" />
      </span>
      <span>{children}</span>
    </p>
  );
}
