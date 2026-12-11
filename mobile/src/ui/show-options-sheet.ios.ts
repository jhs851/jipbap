import { ActionSheetIOS } from "react-native";

/**
 * iOS 동작 시트로 항목을 보이고, 고른 항목의 번호를 넘긴다 (취소는 넘기지 않는다).
 * destructiveIndex: 되돌릴 수 없는 항목(빨간 글자)의 번호 (design-v3 55.14-3 **저장한 상품 지우기**)
 */
export function showOptionsSheet(
  labels: readonly string[],
  onPick: (index: number) => void,
  destructiveIndex?: number,
): void {
  ActionSheetIOS.showActionSheetWithOptions(
    {
      options: [...labels, "취소"],
      cancelButtonIndex: labels.length,
      destructiveButtonIndex: destructiveIndex,
    },
    (index) => {
      if (index < labels.length) onPick(index);
    },
  );
}
