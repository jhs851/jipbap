"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useEffect, useEffectEvent, useRef } from "react";
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from "../../_components/button-class";

interface DiscardConfirmDialogProps {
  open: boolean;
  /** "계속 입력", Esc, 브라우저 뒤로 가기 */
  onCancel: () => void;
  /** "버리기". 이 창이 쌓은 기록을 되돌린 다음에 부른다 */
  onDiscard: () => void;
}

/**
 * 고친 것이 있을 때 취소·뒤로 가기 버튼의 확인 창 (docs/design.md 1.10, 4.5).
 * 열리면 포커스는 "계속 입력"에 놓인다. 바깥을 눌러서는 닫히지 않고 Esc와 브라우저 뒤로 가기로는 닫힌다.
 *
 * 뒤로 가기로 닫히게 하려고 열 때 같은 주소의 기록을 하나 쌓는다 (식단 화면의 새로 짜기 확인 창과 같은 방식).
 * "버리기"는 화면을 떠나는 동작이라, 쌓은 기록을 먼저 되돌리고(popstate를 기다림) 그다음에 onDiscard를 부른다.
 * 기록을 되돌리는 것과 목록으로 가는 이동이 겹치면 브라우저가 둘을 하나로 합쳐 폼에 머물 수 있어서다.
 */
export function DiscardConfirmDialog({
  open,
  onCancel,
  onDiscard,
}: DiscardConfirmDialogProps) {
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  // 열 때 쌓은 기록이 아직 남아 있는지. 뒤로 가기로 닫혔으면 이미 빠졌으므로 되돌리지 않는다
  const hasHistoryEntry = useRef(false);
  // "버리기"를 눌러 기록을 되돌리는 중인지
  const isDiscarding = useRef(false);

  const handlePopState = useEffectEvent(() => {
    hasHistoryEntry.current = false;
    if (isDiscarding.current) {
      isDiscarding.current = false;
      onDiscard();
    } else {
      onCancel();
    }
  });

  useEffect(() => {
    if (!open) return;
    window.history.pushState(null, "", window.location.href);
    hasHistoryEntry.current = true;

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (hasHistoryEntry.current) {
        hasHistoryEntry.current = false;
        window.history.back();
      }
    };
  }, [open]);

  function discard() {
    if (!hasHistoryEntry.current) {
      onDiscard();
      return;
    }
    isDiscarding.current = true;
    window.history.back();
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 bg-scrim" />
        <AlertDialog.Popup
          initialFocus={keepEditingRef}
          className="-translate-1/2 fixed top-1/2 left-1/2 w-dialog rounded-card bg-surface p-6 text-ink"
        >
          <AlertDialog.Title className="text-heading">
            입력한 내용을 버릴까요?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-body text-ink-muted">
            저장하지 않은 내용이 사라집니다.
          </AlertDialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <AlertDialog.Close
              ref={keepEditingRef}
              className={`${SECONDARY_BUTTON} h-12`}
            >
              계속 입력
            </AlertDialog.Close>
            <button type="button" className={PRIMARY_BUTTON} onClick={discard}>
              버리기
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
