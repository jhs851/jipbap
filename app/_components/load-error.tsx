"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useTransition } from "react";
import { SECONDARY_BUTTON } from "./button-class";

interface LoadErrorProps {
  error: unknown;
  retry: () => void;
}

/**
 * 화면을 불러오지 못했을 때 (읽기 실패, docs/design.md 1.9). 내용 자리 전체가 이 화면이 되고 하단 탭은 남는다.
 * 네 화면이 같은 문구를 쓴다. 문구는 원인을 단정하지 않는다 (V6). 각 화면의 error.tsx가 이 컴포넌트를 그린다.
 */
export function LoadError({ error, retry }: LoadErrorProps) {
  const [isRetrying, startRetrying] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <TriangleAlert aria-hidden="true" className="size-8 text-danger" />
      <h2 className="text-title">화면을 불러오지 못했습니다</h2>
      <p className="text-body text-ink-muted">
        잠시 뒤 다시 시도해 주세요. 여러 번 해도 같으면 인터넷 연결을 확인하고,
        그래도 안 되면 Supabase 대시보드에서 프로젝트가 멈춰 있지 않은지 확인해
        주세요.
      </p>
      <button
        type="button"
        className={`${SECONDARY_BUTTON} mt-4 h-11 w-full`}
        disabled={isRetrying}
        aria-busy={isRetrying}
        onClick={() => startRetrying(() => retry())}
      >
        {isRetrying ? "불러오는 중…" : "다시 시도"}
      </button>
    </div>
  );
}
