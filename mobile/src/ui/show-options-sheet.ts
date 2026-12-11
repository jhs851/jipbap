import { Alert } from "react-native";

/** iOS 밖(웹 미리보기 등)의 대신 그리기. 앱은 iOS 전용이라 쓰이지 않는다 (show-options-sheet.ios.ts). */
export function showOptionsSheet(
  labels: readonly string[],
  onPick: (index: number) => void,
  destructiveIndex?: number,
): void {
  Alert.alert("", "", [
    ...labels.map((label, index) => ({
      text: label,
      style:
        index === destructiveIndex
          ? ("destructive" as const)
          : ("default" as const),
      onPress: () => onPick(index),
    })),
    { text: "취소", style: "cancel" as const },
  ]);
}
