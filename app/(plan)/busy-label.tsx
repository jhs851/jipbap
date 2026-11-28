import { LoaderCircle } from "lucide-react";

interface BusyLabelProps {
  children: string;
}

/** 처리 중인 버튼의 글자: 앞에 16px 돌아가는 표시 (docs/design.md 1.6) */
export function BusyLabel({ children }: BusyLabelProps) {
  return (
    <>
      <LoaderCircle
        aria-hidden="true"
        className="size-4 motion-safe:animate-spin"
      />
      {children}
    </>
  );
}
