import { router, Stack, useFocusEffect, usePreventRemove } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useRef, useState } from "react";
import {
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useAiState } from "../ai/use-ai-state";
import { fontScale, space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useScrollToTopOn } from "../ui/use-scroll-to-top-on";
import { BodyAiConsentGroup } from "./body-ai-consent-group";
import { AGREE_AGAIN, STORAGE_OUTDATED_NOTICE } from "./body-consent-messages";
import { type BodyAiNotice, takeBodyAiNotice } from "./body-consent-notice";
import { AI_CONSENT_PATH, storageConsentHref } from "./body-consent-paths";
import { BodyProfileSections } from "./body-profile-sections";
import { useBodyStandardNotice } from "./body-standard-notice";
import { StorageConsentBlank } from "./storage-consent-blank";
import { StorageConsentGroup } from "./storage-consent-group";
import { useBodyConsent } from "./use-body-consent";
import { useBodyConsentWithdraw } from "./use-body-consent-withdraw";

/**
 * 몸 정보 화면 (docs/design-v3/18-body-profile.md 48.2). 설정에서 밀어 들어간다. 작은 제목 **몸 정보**, 뒤로 **‹ 설정**.
 * 맨 위 다시 동의 알림(0번), 1~3번 묶음(BodyProfileSections), 동의 묶음 둘과 거두기(6번, 47.4), ① 없음 빈 상태.
 */
export function BodyProfileScreen() {
  const consent = useBodyConsent();
  const aiState = useAiState();
  // AI 켜짐 + AI 사용 동의 있음 (지금 보낼 수 있음). AI 켜짐만은 aiState가 disabled가 아님 (14.2)
  const aiReady = aiState === "enabled";
  const aiOn = aiState !== "disabled";
  const { withdrawing, notice, setNotice, confirm } = useBodyConsentWithdraw();
  const [aiSheetNotice, setAiSheetNotice] = useState<BodyAiNotice | null>(null);
  const busy = withdrawing !== null;
  // 배율 1.5 이상이면 0번 알림의 **다시 동의하기**를 문구 아래 줄에 (48.2, 오른쪽 버튼에 폭을 뺏겨 문구가 세로 줄이 됐다)
  const actionBelow = useWindowDimensions().fontScale >= fontScale.stackAt;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const headerHeight = useHeaderHeight();
  const standardNotice = useBodyStandardNotice();
  // 추천 화면에서 돌아와 하루 기준 묶음 아래 완료 알림 줄이 생기면 맨 위로 (48.2, 입력 화면으로 가기 전 위치가 남아 화면 밖이었다)
  useScrollToTopOn(standardNotice, scrollRef, -headerHeight);

  // 거두는 동안 뒤로 가기를 막는다 (47.4). 뒤로 단추를 숨겼다 다시 보이면(headerBackVisible 토글) 시스템이
  // 단추 폭을 다시 재지 않아 큰 글자에서 빈 상태의 **‹ 설정** 알약이 넓어진 채 남았다 (F3-28 AX5 캡처)
  usePreventRemove(busy, () => {});

  // ② 시트가 닫힌 뒤 그 결과를 ② 묶음 알림 줄로 (47.4)
  useFocusEffect(
    useCallback(() => {
      const taken = takeBodyAiNotice();
      if (taken !== null) setAiSheetNotice(taken);
    }, []),
  );

  if (consent === null) return null;
  const storage = consent.storage;
  const ai = consent.ai;
  // ② 묶음: 버전이 있고, AI 켜짐이거나 ②를 준 적이 있을 때만 (47.4). 쓸 수 없는 동의는 보이지 않는다
  const showAiGroup = ai.version !== null && (aiOn || ai.status !== "none");

  function openStorageSheet() {
    setNotice(null);
    router.push(storageConsentHref("screen"));
  }

  function openAiSheet() {
    setNotice(null);
    setAiSheetNotice(null);
    router.push(AI_CONSENT_PATH);
  }

  const aiNotice =
    notice?.kind === "body_ai"
      ? { kind: notice.tone, text: notice.text }
      : aiSheetNotice;

  return (
    <ReadableScroll
      testID="body-profile-screen"
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      {storage.status === "none" ? (
        <>
          {notice?.kind === "body_storage" && notice.tone === "done" && (
            <View style={styles.notice}>
              <NoticeLine kind="done" text={notice.text} />
            </View>
          )}
          <StorageConsentBlank onAgree={openStorageSheet} />
        </>
      ) : (
        <>
          {storage.status === "outdated" && (
            <View style={styles.notice}>
              <NoticeLine
                kind="notice"
                text={STORAGE_OUTDATED_NOTICE}
                action={{ label: AGREE_AGAIN, onPress: openStorageSheet }}
                actionBelow={actionBelow}
              />
            </View>
          )}
          {/* 1 하루 기준, 2 몸 정보, 3 지금 몸무게 (48.2). 4 건강 앱(51장)·5 몸무게 기록(49.1)은 F3-30·F3-31이 더한다 */}
          <BodyProfileSections />
          <StorageConsentGroup
            status={storage.status}
            withdrawing={withdrawing === "body_storage"}
            disabled={busy}
            failure={
              notice?.kind === "body_storage" && notice.tone === "failure"
                ? notice.text
                : null
            }
            onAgreeAgain={openStorageSheet}
            onWithdraw={() => confirm("body_storage")}
          />
          {showAiGroup && (
            <BodyAiConsentGroup
              status={ai.status}
              aiReady={aiReady}
              withdrawing={withdrawing === "body_ai"}
              disabled={busy}
              notice={aiNotice}
              onAgree={openAiSheet}
              onWithdraw={() => {
                setAiSheetNotice(null);
                confirm("body_ai");
              }}
            />
          )}
        </>
      )}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
