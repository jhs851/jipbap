import { type Href, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, AppState, Linking } from "react-native";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import { OUTDATED_ALERT } from "../ai/ai-messages";
import { useAuth } from "../auth/auth-context";
import type { LineDraft, RecipeDraft } from "../recipes/recipe-draft";
import { haptic } from "../theme/tokens";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { E2E_FAKE_PHOTO, takeFakePhoto } from "./e2e-fake-photo";
import { waitForPhotoConsent } from "./photo-consent-gate";
import {
  type PhotoConsentNeed,
  photoConsentNeedOf,
} from "./photo-consent-need";
import {
  CHOOSE_PHOTO,
  PHOTO_FILL_DISABLED_ALERT,
  READING_ANNOUNCE,
  TAKE_PHOTO,
} from "./photo-fill-messages";
import {
  failureState,
  type LinePhoto,
  outcomeOfRead,
  undoPatch,
} from "./photo-fill-state";
import { readNutritionPhoto } from "./read-nutrition-photo";
import { cameraGranted, type PhotoSource, takePhoto } from "./take-photo";

/** 읽는 중 이 시간이 지나면 "조금 더 걸립니다" (60.3, v2 16.3과 같은 꼴) */
const LONG_AFTER_MS = 5000;

/**
 * 동의 시트가 닫히는 움직임을 기다리는 시간. 닫히는 중인 시트 위에는 iOS가 액션 시트를 띄우지 않고 알리지도 않는다
 * (2026-12-13 F3-67 Maestro: 동의 뒤 액션 시트가 나오지 않음). 닫힘이 끝났다는 신호가 JS에 오지 않아(시트 화면이 먼저 사라짐) 시간으로 기다린다.
 * 명세에 없는 값이라 보고에 적었다
 */
const SHEET_CLOSE_MS = 600;

type Reading = { lineKey: string; long: boolean };

export type PhotoFill = {
  /** 읽는 중인 재료 줄. 그 묶음의 칸·재료로 계산·저장을 막는다 (60.3) */
  reading: Reading | null;
  stateOf: (lineKey: string) => LinePhoto | undefined;
  press: (line: LineDraft) => void;
  stop: () => void;
  undo: (lineKey: string) => void;
  openSettings: () => void;
};

type Options = {
  draft: RecipeDraft | null;
  setDraft: (update: (draft: RecipeDraft) => RecipeDraft) => void;
};

function consentHref(
  need: Exclude<PhotoConsentNeed, "ready" | "disabled" | "outdated">,
): Href {
  return `/recipes/ai-consent?from=photo&variant=${need}` as Href;
}

/**
 * 레시피 폼의 사진으로 채우기 (docs/design-v3/30-photo-nutrition.md 60.1~60.5, 60.7, 60.8). 폼 화면마다 하나.
 * 누름 → (꺼짐·옛 앱·동의) → 액션 시트 → 찍기·고르기 → 읽는 중 → 채움 또는 알림 줄.
 * 사진은 폼이 열린 동안 메모리에만 들고, 동의가 필요하다는 거절이면 동의한 뒤 같은 사진을 다시 보낸다 (60.5).
 * 화면을 떠나면 요청을 버린다.
 */
export function usePhotoFill({ draft, setDraft }: Options): PhotoFill {
  const { session, refreshMe } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  const [states, setStates] = useState<Record<string, LinePhoto>>({});
  const [reading, setReading] = useState<Reading | null>(null);
  const abort = useRef<AbortController | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const hasCameraNotice = Object.values(states).some(
    (state) => state.kind === "camera" && state.reason === "denied",
  );

  // 화면을 떠나면 요청을 버린다 (60.3 뒤로 가기 → 버리기)
  useEffect(() => () => abort.current?.abort(), []);

  // 설정에서 카메라를 켜고 돌아오면 알림 줄이 사라진다 (60.8)
  useEffect(() => {
    if (!hasCameraNotice) return;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      void cameraGranted().then((granted) => {
        if (!granted) return;
        setStates((current) =>
          Object.fromEntries(
            Object.entries(current).filter(
              ([, state]) => state.kind !== "camera",
            ),
          ),
        );
      });
    });
    return () => subscription.remove();
  }, [hasCameraNotice]);

  function setState(lineKey: string, state: LinePhoto | null) {
    setStates((current) => {
      const { [lineKey]: _removed, ...rest } = current;
      return state === null ? rest : { ...rest, [lineKey]: state };
    });
  }

  function currentLine(lineKey: string): LineDraft | undefined {
    return draftRef.current?.lines.find((line) => line.key === lineKey);
  }

  async function askConsent(need: PhotoConsentNeed): Promise<boolean> {
    if (need === "ready") return true;
    if (need === "disabled") {
      const alert = PHOTO_FILL_DISABLED_ALERT;
      Alert.alert(alert.title, alert.body, [{ text: alert.ok }]);
      return false;
    }
    if (need === "outdated") {
      Alert.alert(OUTDATED_ALERT.title, OUTDATED_ALERT.body, [
        { text: OUTDATED_ALERT.ok },
      ]);
      return false;
    }
    const agreed = waitForPhotoConsent();
    router.push(consentHref(need));
    return agreed;
  }

  async function send(
    lineKey: string,
    unit: IngredientUnit,
    base64: string,
    consentRetried: boolean,
  ) {
    const controller = new AbortController();
    abort.current = controller;
    setReading({ lineKey, long: false });
    AccessibilityInfo.announceForAccessibility(READING_ANNOUNCE);
    const longTimer = setTimeout(
      () =>
        setReading((current) =>
          current?.lineKey === lineKey ? { lineKey, long: true } : current,
        ),
      LONG_AFTER_MS,
    );
    const outcome = await readNutritionPhoto(unit, base64, controller.signal);
    clearTimeout(longTimer);
    if (abort.current === controller) abort.current = null;
    if (outcome.kind === "stopped") return;
    setReading(null);
    const line = currentLine(lineKey);
    if (line === undefined) return;

    if (
      outcome.kind === "ai_consent_required" ||
      outcome.kind === "ai_reconsent_required"
    ) {
      // 다른 기기에서 거둠·옛 버전 동의만 있음: 줄 없이 동의 시트, 동의하면 같은 사진을 다시 보낸다 (60.5).
      // 한 사진에 한 번만 묻는다 (동의했는데 또 거절되면 서버와 앱의 버전이 어긋난 것이라 실패로 알린다)
      if (consentRetried) {
        haptic.error();
        setState(lineKey, failureState("ai_failed", line));
        return;
      }
      const agreed = await askConsent(
        outcome.kind === "ai_consent_required" ? "consent" : "reconsent-photo",
      );
      // 거절하면 들고 있던 사진을 버린다 (60.7)
      if (agreed) await send(lineKey, unit, base64, true);
      return;
    }
    if (outcome.kind === "read") {
      const result = outcomeOfRead(outcome.result, line, unit);
      if (result.kind === "fill") {
        setDraft((current) => ({
          ...current,
          lines: current.lines.map((item) =>
            item.key === lineKey ? { ...item, ...result.patch } : item,
          ),
        }));
      } else {
        haptic.error();
      }
      setState(lineKey, result.state);
      return;
    }
    haptic.error();
    if (outcome.kind === "ai_disabled") void refreshMe();
    setState(lineKey, failureState(outcome.kind, line));
  }

  async function run(line: LineDraft) {
    const unit = line.unit;
    if (unit === "" || unit === "none") return;
    const need = photoConsentNeedOf(me);
    if (!(await askConsent(need))) return;
    // 동의 시트를 거쳤으면 시트가 다 닫힌 뒤에 액션 시트 (60.2)
    if (need !== "ready") {
      await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    }
    // 액션 시트 (60.2): 제목·설명 없이 사진 찍기·사진에서 고르기·취소. 취소면 아무 일 없음
    showOptionsSheet([TAKE_PHOTO, CHOOSE_PHOTO], (index) => {
      void continueWith(line.key, index === 0 ? "camera" : "library");
    });
  }

  async function continueWith(lineKey: string, source: PhotoSource) {
    const photo = E2E_FAKE_PHOTO
      ? await takeFakePhoto(source)
      : await takePhoto(source);
    const now = currentLine(lineKey);
    if (now === undefined) return;
    if (photo.kind === "cancelled") return;
    if (photo.kind === "camera_denied" || photo.kind === "no_camera") {
      setState(lineKey, {
        kind: "camera",
        reason: photo.kind === "camera_denied" ? "denied" : "no_camera",
      });
      return;
    }
    if (photo.kind === "unusable") {
      haptic.error();
      setState(lineKey, failureState("photo_unsupported", now));
      return;
    }
    // 고르는 사이 단위가 바뀌었으면 지금 단위로 보낸다
    const nowUnit = now.unit;
    if (nowUnit === "" || nowUnit === "none") return;
    await send(lineKey, nowUnit, photo.base64, false);
  }

  return {
    reading,
    stateOf: (lineKey) => states[lineKey],
    press: (line) => {
      if (reading !== null) return;
      // 다음에 누르면 앞의 알림 줄은 사라진다 (60.5)
      setState(line.key, null);
      void run(line);
    },
    stop: () => {
      // 요청을 버리고 칸이 보통 모양으로. 폼 값은 그대로, 진동 없음 (60.3)
      abort.current?.abort();
      abort.current = null;
      setReading(null);
    },
    undo: (lineKey) => {
      const state = states[lineKey];
      const patch = state === undefined ? null : undoPatch(state);
      if (patch === null) return;
      setDraft((current) => ({
        ...current,
        lines: current.lines.map((item) =>
          item.key === lineKey ? { ...item, ...patch } : item,
        ),
      }));
      setState(lineKey, null);
    },
    openSettings: () => void Linking.openSettings(),
  };
}
