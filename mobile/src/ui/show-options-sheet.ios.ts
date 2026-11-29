import { ActionSheetIOS } from "react-native";

/** iOS 동작 시트로 항목을 보이고, 고른 항목의 번호를 넘긴다 (취소는 넘기지 않는다). */
export function showOptionsSheet(
  labels: readonly string[],
  onPick: (index: number) => void,
): void {
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...labels, "취소"], cancelButtonIndex: labels.length },
    (index) => {
      if (index < labels.length) onPick(index);
    },
  );
}
