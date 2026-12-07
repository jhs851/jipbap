/**
 * 몸무게 넣기·고치기·지우기 화면이 한 화면 뒤로(몸 정보 화면·몸무게 기록 화면) 건네는 완료 알림 줄 (design-v3 49.3).
 * 돌아간 화면이 그리고, 그 화면을 떠나면 지운다 (v2 1.11).
 */
import { createAppliedNoticeStore } from "../assistant/applied-notice-store";

const store = createAppliedNoticeStore<string>();

export const setWeightRecordNotice = store.set;
export const clearWeightRecordNotice = store.clear;
export const useWeightRecordNotice = store.use;
