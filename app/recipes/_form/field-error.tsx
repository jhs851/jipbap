import { CircleAlert } from "lucide-react";

interface FieldErrorProps {
  id: string;
  message: string;
}

/**
 * 입력 칸 바로 아래의 오류 문구 (docs/design.md 1.6, 4.4): `circle-alert` 아이콘 + caption danger.
 * 아이콘은 16px이고 글자와 사이 8 (1.5). 칸과 문구 사이 4 (라벨과 칸 사이와 같은 값).
 */
export function FieldError({ id, message }: FieldErrorProps) {
  return (
    <p id={id} className="mt-1 flex items-start gap-2 text-caption text-danger">
      <span className="flex h-5 shrink-0 items-center">
        <CircleAlert aria-hidden="true" className="size-4" />
      </span>
      <span>{message}</span>
    </p>
  );
}
