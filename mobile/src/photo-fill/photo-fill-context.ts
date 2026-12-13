import { createContext, useContext } from "react";
import type { PhotoFill } from "./use-photo-fill";

/**
 * 레시피 폼 화면의 사진으로 채우기 (use-photo-fill.ts)를 재료 묶음까지 건네는 통로. 폼 → 재료 묶음 → 영양 칸으로 내리지 않는다.
 * null이면 칸을 그리지 않는다: 사진 네이티브 모듈이 없는 빌드(빌드 8, 지금 시뮬레이터 앱, stack-v2 F.15.5)나 폼 밖.
 */
export const PhotoFillContext = createContext<PhotoFill | null>(null);

export function usePhotoFillContext(): PhotoFill | null {
  return useContext(PhotoFillContext);
}
