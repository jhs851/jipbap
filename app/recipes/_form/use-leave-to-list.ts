"use client";

import { useRouter } from "next/navigation";

import { RECIPE_LIST_HREF as LIST_PATH } from "../recipe-href";

/** 바로 앞 기록이 레시피 목록인지. Navigation API가 없는 브라우저에서는 알 수 없어 false다 */
function cameFromList() {
  if (!("navigation" in window)) return false;
  const { navigation } = window;
  const index = navigation.currentEntry?.index ?? -1;
  const previous = navigation.entries()[index - 1];
  return (
    previous?.url !== undefined &&
    previous.url !== null &&
    new URL(previous.url).pathname === LIST_PATH
  );
}

/**
 * 폼에서 레시피 목록으로 돌아간다 (docs/design.md 4.5: 저장 성공, 취소, 뒤로 가기 버튼).
 * 목록에서 들어왔으면 뒤로 가서 기록이 "목록 → 폼 → 목록"으로 쌓이지 않게 한다 (브라우저 뒤로 가기가 직전 화면으로, 1.1).
 * 주소로 바로 들어왔으면 폼 자리를 목록으로 바꾼다.
 */
export function useLeaveToList() {
  const router = useRouter();

  return () => {
    if (cameFromList()) router.back();
    else router.replace(LIST_PATH);
  };
}
