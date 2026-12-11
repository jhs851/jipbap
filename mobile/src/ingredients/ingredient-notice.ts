/**
 * 지우기·단위 바꾸기 결과 알림 줄 (design-v3 58.5·58.6-5): 확인 화면이 돌아갈 화면(재료 관리 목록·재료 화면)에 건넨다.
 * 돌아간 화면이 그리고, 그 화면을 떠나거나 당겨서 새로 고치면 지운다 (v2 1.11).
 */
import { createAppliedNoticeStore } from "../assistant/applied-notice-store";
import type { NoticeKind } from "../ui/notice-line";

export type IngredientNotice = { kind: NoticeKind; text: string };

const listStore = createAppliedNoticeStore<IngredientNotice>();
const detailStore = createAppliedNoticeStore<IngredientNotice>();

export const setManageListNotice = listStore.set;
export const clearManageListNotice = listStore.clear;
export const useManageListNotice = listStore.use;

export const setIngredientNotice = detailStore.set;
export const clearIngredientNotice = detailStore.clear;
export const useIngredientNotice = detailStore.use;
