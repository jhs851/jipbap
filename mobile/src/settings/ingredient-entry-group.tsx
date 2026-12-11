import { router } from "expo-router";
import {
  ENTRY_FOOTER,
  ENTRY_HEADER,
  MANAGE_TITLE,
} from "../ingredients/ingredient-messages";
import { FormGroup } from "../ui/form-group";
import { PushRow } from "../ui/push-row";

/**
 * 설정의 재료 묶음 (design-v3 58.1): 상시 재고 묶음 다음, 알림 묶음 앞. 칸 하나 **재료 관리**, 누르면 재료 관리 화면.
 * 저장 단추와 상관없고, 고정 글이라 설정 로딩 중에도 뼈대 없이 그린다.
 */
export function IngredientEntryGroup() {
  return (
    <FormGroup header={ENTRY_HEADER} footer={ENTRY_FOOTER}>
      <PushRow
        label={MANAGE_TITLE}
        value=""
        accessibilityLabel={MANAGE_TITLE}
        accessibilityHint="두 번 탭하면 재료 목록을 엽니다"
        onPress={() => router.push("/settings/ingredients")}
        testID="ingredient-manage-entry"
      />
    </FormGroup>
  );
}
