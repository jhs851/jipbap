import { ScrollView } from "react-native";
import { useColors } from "../../theme/use-colors";

/** 식단 화면. F2-01은 뼈대만 둔다. 내용은 뒤 티켓에서 채운다. */
export default function PlanScreen() {
  const colors = useColors();

  return (
    <ScrollView
      testID="plan-screen"
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.canvas }}
    />
  );
}
