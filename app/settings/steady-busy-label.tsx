import { BusyLabel } from "../(plan)/busy-label";

interface SteadyBusyLabelProps {
  busy: boolean;
  /** 평소 글자 ("해제") */
  idle: string;
  /** 처리 중 글자 ("해제 중…") */
  busyText: string;
}

/**
 * 글자 폭에 맞는 버튼의 처리 중 글자 (docs/design.md 1.6: 처리 중에도 버튼 폭은 변하지 않는다).
 * 두 글자를 같은 칸에 겹쳐 두고 하나만 보이게 해서, 버튼 폭이 늘 둘 중 넓은 쪽(처리 중 글자)에 맞는다.
 */
export function SteadyBusyLabel({
  busy,
  idle,
  busyText,
}: SteadyBusyLabelProps) {
  return (
    <span className="grid">
      <span
        className={`col-start-1 row-start-1 flex items-center justify-center gap-2 ${busy ? "" : "invisible"}`}
      >
        <BusyLabel>{busyText}</BusyLabel>
      </span>
      <span
        className={`col-start-1 row-start-1 text-center ${busy ? "invisible" : ""}`}
      >
        {idle}
      </span>
    </span>
  );
}
