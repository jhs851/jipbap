import { useEffect, useRef, useState } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic, space } from "../theme/tokens";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { AiLockCodeRow } from "./ai-lock-code-row";
import { useAiLock } from "./ai-lock-context";
import {
  AI_LOCK_HEADER,
  LOCKED_FOOTER,
  NOT_CONFIGURED,
  RELOCKED_SETTINGS_NOTICE,
  TOO_MANY_ATTEMPTS,
  UNLOCKED_DONE,
  UNLOCKED_FOOTER,
  WRONG_CODE,
} from "./ai-lock-messages";
import { unlockAi } from "./ai-lock-requests";
import { AiLockStatusRow } from "./ai-lock-status-row";

/** 입력 칸 아래 오류(1.7)인가, 묶음 안 아래 알림 줄(1.11)인가 */
type Outcome =
  | { place: "field"; text: string }
  | { place: "notice"; kind: "failure" | "done"; text: string };

/**
 * 설정의 "AI 잠금" 묶음 (docs/design-v2.md 14.3·14.4, F2-23). 자리는 설정 맨 아래 (알림 묶음 다음, 5.1).
 * 위쪽 **저장** 단추와 상관없이 따로 동작한다. 서버를 읽지 않으므로 로딩·오류 화면이 없다.
 * 화면을 떠나면 입력 칸과 알림 줄은 비워진다: 설정 화면이 떠날 때 안쪽을 새로 그린다 (5.3과 같다).
 */
export function AiLockGroup() {
  const lock = useAiLock();
  const [code, setCode] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const { codeFocusPending, takeCodeFocus } = lock;

  // 잠긴 막대의 "설정으로 가기" (14.2): 코드 칸에 커서를 놓는다. 키보드가 올라오면 스크롤이 칸을 키보드 위로 올린다
  useEffect(() => {
    if (!codeFocusPending) return;
    takeCodeFocus();
    inputRef.current?.focus();
  }, [codeFocusPending, takeCodeFocus]);

  async function unlock() {
    if (unlocking || code.trim() === "") return;
    setUnlocking(true);
    setOutcome(null);
    const result = await unlockAi(code);
    setUnlocking(false);
    if (result.kind === "success") {
      if (lock.unlocked(result.body.unlockKey)) {
        setCode("");
        setOutcome({ place: "notice", kind: "done", text: UNLOCKED_DONE });
        haptic.success();
        return;
      }
      // 아이폰에 둘 수 없음 (보안 저장소가 없는 빌드 등): 풀리지 않았다
      setOutcome({ place: "notice", kind: "failure", text: SAVE_FAILED });
      haptic.error();
      return;
    }
    if (result.kind === "rejected") {
      const reason = result.body.reason;
      if (reason === "wrong_code") {
        // 가려 보여 어디가 틀렸는지 고칠 수 없으므로 비운다. 커서는 칸에 남는다
        setCode("");
        setOutcome({ place: "field", text: WRONG_CODE });
        requestAnimationFrame(() => inputRef.current?.focus());
      } else if (reason === "too_many_attempts") {
        setOutcome({ place: "field", text: TOO_MANY_ATTEMPTS });
      } else {
        // 넣은 코드가 틀린 것이 아니라 칸 아래 오류 표시를 붙이지 않고, 칸도 비우지 않는다
        setOutcome({ place: "notice", kind: "failure", text: NOT_CONFIGURED });
      }
      haptic.error();
      return;
    }
    setOutcome({ place: "notice", kind: "failure", text: SAVE_FAILED });
    haptic.error();
  }

  const unlocked = lock.unlockKey !== null;
  const notice =
    outcome?.place === "notice" ? (
      <View style={styles.notice}>
        <NoticeLine kind={outcome.kind} text={outcome.text} />
      </View>
    ) : null;

  if (unlocked) {
    return (
      <FormGroup
        header={AI_LOCK_HEADER}
        footer={UNLOCKED_FOOTER}
        testID="settings-ai-lock"
      >
        <AiLockStatusRow unlocked />
        {notice}
      </FormGroup>
    );
  }

  return (
    <FormGroup
      header={AI_LOCK_HEADER}
      footer={LOCKED_FOOTER}
      testID="settings-ai-lock"
    >
      {lock.relocked && (
        <View style={styles.notice}>
          <NoticeLine kind="notice" text={RELOCKED_SETTINGS_NOTICE} />
        </View>
      )}
      <AiLockStatusRow unlocked={false} />
      <AiLockCodeRow
        code={code}
        onChangeCode={(next) => {
          setCode(next);
        }}
        onUnlock={unlock}
        unlocking={unlocking}
        invalid={outcome?.place === "field"}
        inputRef={inputRef}
      />
      {outcome?.place === "field" && <FormFieldError message={outcome.text} />}
      {notice}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
