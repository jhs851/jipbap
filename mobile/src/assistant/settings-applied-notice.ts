/**
 * 대화로 설정 줄을 적용한 뒤 설정 화면의 완료 알림 (docs/design-v2.md 18.2: 저장 단추 아래 알림 줄).
 * 이 알림이 있는 동안 다시 읽은 서버 값은 적용한 항목의 칸에 들어가고, 다른 칸의 저장하지 않은 입력은 남는다.
 */
import { createAppliedNoticeStore } from "./applied-notice-store";

const store = createAppliedNoticeStore<string>();

export const setSettingsAppliedNotice = store.set;
export const clearSettingsAppliedNotice = store.clear;
export const settingsAppliedNotice = store.get;
export const useSettingsAppliedNotice = store.use;
