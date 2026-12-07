/**
 * 추천 기준 화면에서 "돌아갈 곳"(몸 정보 화면·온보딩)으로 건네는 완료 알림 줄 (design-v3 48.4 동작 표).
 * 하루 기준 묶음 아래에 그 화면이 그리고, 다음 동작(입력 시작, 다른 화면으로 감)에 지운다 (v2 1.11).
 */
import { createAppliedNoticeStore } from "../assistant/applied-notice-store";

const store = createAppliedNoticeStore<string>();

export const setBodyStandardNotice = store.set;
export const clearBodyStandardNotice = store.clear;
export const useBodyStandardNotice = store.use;
