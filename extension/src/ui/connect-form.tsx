import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { AlertIcon } from "../content/icons/alert-icon.tsx";
import type { PairReply } from "../messages.ts";
import {
  formatPairingCode,
  PAIRING_CODE_LENGTH,
  pairFailureText,
  pairingDigits,
} from "./pairing-code.ts";

type Props = {
  /** 서비스 워커에 코드를 보낸다 (숫자 8개) */
  onSubmit: (code: string) => Promise<PairReply>;
  /** 연결됐을 때. 판은 목록으로, 작은 창은 "연결했습니다"로 바뀐다 */
  onPaired: () => void;
  /** 판에서만: 아래 16의 안내 "연결은 이 PC의 Chrome에만 남습니다." */
  showNote?: boolean;
};

/**
 * 연결 칸 (design-v3 35.3). 쿠팡 화면의 판과 도구 막대 아이콘의 작은 창에 같은 모양으로 나온다.
 * - 처음 열리면 코드 칸에 초점. 숫자만 받고 8개를 넘으면 앞 8개, 보일 때는 네 자리마다 띄운다.
 * - 숫자가 8개일 때만 연결을 누를 수 있다. Enter = 연결.
 * - 실패 글은 칸 아래에 바로 읽힌다(assertive). 코드가 틀리면 칸의 글자를 모두 골라 둔다.
 * - 판이 접히거나 작은 창이 닫히면 이 부품이 사라져 넣던 값과 실패 글도 버려진다.
 */
export function ConnectForm({ onSubmit, onPaired, showNote = false }: Props) {
  const [digits, setDigits] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const ready = digits.length === PAIRING_CODE_LENGTH;

  // 판이 밀려 나오는 중에 초점을 주면 브라우저가 판 안을 옆으로 스크롤해 판이 어긋나 보였다 (F3-10 캡처). 스크롤하지 않는다
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    setFailure(null);
    const reply = await onSubmit(digits);
    setSending(false);
    if (reply.kind === "paired") {
      onPaired();
      return;
    }
    setFailure(pairFailureText(reply));
    // 막혔던 칸이 다시 열린 뒤에 초점과 고르기를 준다
    requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      if (reply.kind === "invalid-code") inputRef.current?.select();
    });
  }

  return (
    <form className="connect" onSubmit={submit}>
      <h2 className="connect-title">앱과 연결해 주세요</h2>
      <p className="connect-body">
        아이폰의 집밥 플래너 앱 &gt; 설정 &gt; 쿠팡 PC 확장 &gt; 확장 연결에서
        받은 8자리 코드를 넣어 주세요. 쿠팡 자동 담기가 켜진 계정만 연결할 수
        있습니다.
      </p>
      <input
        ref={inputRef}
        className={
          failure === null
            ? "connect-input"
            : "connect-input connect-input-error"
        }
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="8자리 코드"
        aria-label="연결 코드 8자리"
        aria-invalid={failure !== null}
        aria-describedby={failure === null ? undefined : errorId}
        disabled={sending}
        value={formatPairingCode(digits)}
        onChange={(event) => setDigits(pairingDigits(event.target.value))}
      />
      <p
        id={errorId}
        className="connect-error"
        role="alert"
        aria-live="assertive"
      >
        {failure === null ? null : (
          <>
            <AlertIcon />
            <span>{failure}</span>
          </>
        )}
      </p>
      <button
        type="submit"
        className="connect-button"
        disabled={!ready || sending}
      >
        {sending ? (
          <span className="connect-spinner" aria-hidden="true" />
        ) : null}
        {sending ? "연결하는 중…" : "연결"}
      </button>
      {showNote ? (
        <p className="connect-note">연결은 이 PC의 Chrome에만 남습니다.</p>
      ) : null}
    </form>
  );
}
