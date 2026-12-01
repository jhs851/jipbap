/**
 * 확장 연결 코드 받기와 남은 시간 (design-v3 35.2 "코드를 받는 때와 상태").
 * - 화면이 열리면 바로 받는다. 코드는 기기에 저장하지 않는다 (화면을 떠났다 돌아오면 이 훅이 새로 시작해 새로 받는다).
 * - 남은 시간은 응답의 expiresAt에서 1초마다 다시 센다. 다른 앱에 다녀오면 같은 코드로 다시 센다 (그사이 끝났으면 끝남).
 * - 새 코드 받기: 앞 코드를 지우고 받는다. 실패하면 받아 둔 코드는 그대로 둔다 (35.2 실패).
 */
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "../auth/auth-context";
import { haptic } from "../theme/tokens";
import { type PairingCodeOutcome, requestPairingCode } from "./pairing-request";

export type PairingFailure = "offline" | "failed";

export type PairingCode = {
  code: { code: string; expiresAt: string } | null;
  /** 받는 중. renewing이면 "새 코드 받기"를 누른 것 */
  loading: "first" | "renewing" | null;
  failure: PairingFailure | null;
  /** 403 auto_cart_disabled: 상자 자리 전체를 바꾼다 */
  disabled: boolean;
  /** 지금 (1초마다 바뀐다) */
  now: number;
  renew: () => void;
  retry: () => void;
};

export function usePairingCode(): PairingCode {
  const { refreshMe } = useAuth();
  const [code, setCode] = useState<PairingCode["code"]>(null);
  const [loading, setLoading] = useState<PairingCode["loading"]>("first");
  const [failure, setFailure] = useState<PairingFailure | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(0);

  function apply(outcome: PairingCodeOutcome, renewing: boolean) {
    setLoading(null);
    if (outcome.kind === "issued") {
      setCode({ code: outcome.code, expiresAt: outcome.expiresAt });
      setNow(Date.now());
      if (renewing) haptic.light();
      return;
    }
    haptic.error();
    if (outcome.kind === "auto-cart-disabled") {
      setDisabled(true);
      // 설정으로 돌아가면 35.1 묶음이 없게 /api/me를 다시 읽는다
      void refreshMe();
      return;
    }
    setFailure(outcome.kind === "offline" ? "offline" : "failed");
  }

  function load(kind: "first" | "renewing", clear: boolean) {
    const id = latest.current + 1;
    latest.current = id;
    setLoading(kind);
    setFailure(null);
    if (clear) setCode(null);
    requestPairingCode().then((outcome) => {
      if (latest.current === id) apply(outcome, kind === "renewing");
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 화면이 열릴 때 한 번
  useEffect(() => {
    load("first", false);
    return () => {
      // 떠난 뒤 온 응답은 버린다
      latest.current += 1;
    };
  }, []);

  // 1초마다, 그리고 다른 앱에서 돌아오면 바로 다시 센다
  useEffect(() => {
    if (code === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(Date.now());
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [code]);

  return {
    code,
    loading,
    failure,
    disabled,
    now,
    renew: () => load("renewing", true),
    // 다시 시도: 받아 둔 코드는 그대로 두고 받는다 (성공하면 새 코드가 바꾼다)
    retry: () => load(code === null ? "first" : "renewing", false),
  };
}
