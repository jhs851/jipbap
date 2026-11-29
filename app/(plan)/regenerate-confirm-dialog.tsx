"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useEffect, useEffectEvent, useRef } from "react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../_components/button-class";

interface RegenerateConfirmDialogProps {
  open: boolean;
  /** 그만둘 때 (취소, Esc, 브라우저 뒤로 가기) */
  onCancel: () => void;
  /** "새로 짜기"를 눌렀을 때 */
  onConfirm: () => void;
}

/**
 * 초안이 있는 주의 "새로 짜기" 확인 창 (docs/design.md 1.10, 2.6).
 * 화면 가운데, 폭은 화면 폭 − 32 (최대 320). 열리면 포커스는 "취소"에 놓인다.
 * 바깥을 눌러서는 닫히지 않고(알림 대화상자), Esc와 브라우저 뒤로 가기로는 닫힌다.
 *
 * 뒤로 가기로 닫히게 하려고 열 때 같은 주소의 기록을 하나 쌓는다. 버튼이나 Esc로 닫으면 그 기록을 되돌린다.
 */
export function RegenerateConfirmDialog({
  open,
  onCancel,
  onConfirm,
}: RegenerateConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  // 열 때 쌓은 기록이 아직 남아 있는지. 뒤로 가기로 닫혔으면 이미 빠졌으므로 되돌리지 않는다
  const hasHistoryEntry = useRef(false);

  const cancelByBack = useEffectEvent(() => {
    hasHistoryEntry.current = false;
    onCancel();
  });

  useEffect(() => {
    if (!open) return;
    window.history.pushState(null, "", window.location.href);
    hasHistoryEntry.current = true;

    window.addEventListener("popstate", cancelByBack);
    return () => {
      window.removeEventListener("popstate", cancelByBack);
      if (hasHistoryEntry.current) {
        hasHistoryEntry.current = false;
        window.history.back();
      }
    };
  }, [open]);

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
          initialFocus={cancelRef}
          className="-translate-1/2 fixed top-1/2 left-1/2 w-dialog rounded-card bg-surface p-6 text-ink"
        >
          <AlertDialog.Title className="text-heading">
            식단을 새로 짤까요?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-body text-ink-muted">
            지금 초안의 메뉴가 모두 바뀝니다. 외식·스킵으로 표시한 끼니는 그대로
            남습니다.
          </AlertDialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <AlertDialog.Close
              ref={cancelRef}
              className={`${SECONDARY_BUTTON} h-12`}
            >
              취소
            </AlertDialog.Close>
            <button
              type="button"
              className={PRIMARY_BUTTON}
              onClick={onConfirm}
            >
              새로 짜기
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
