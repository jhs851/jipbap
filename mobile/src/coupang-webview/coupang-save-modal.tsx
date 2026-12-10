import { router } from "expo-router";
import { useEffect, useState } from "react";
import { CoupangSaveScreen } from "./coupang-save-screen";
import { takeCoupangSaveSession } from "./coupang-save-session";

/**
 * 저장 화면 (design-v3 55.3, 전체 화면 모달 — 쓸어 닫히지 않는다).
 * 세션이 없으면(앱을 다시 켜 화면만 되살아남) 바로 닫는다.
 */
export function CoupangSaveModal() {
  const [session] = useState(takeCoupangSaveSession);

  useEffect(() => {
    if (session === null) router.back();
  }, [session]);

  if (session === null) return null;
  return <CoupangSaveScreen session={session} />;
}
