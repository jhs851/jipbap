import { StyleSheet, View } from "react-native";
import { useAiLock } from "../ai-lock/ai-lock-context";
import {
  AI_LOCK_HEADER,
  LOCKED_FOOTER,
  UNLOCKED_FOOTER,
} from "../ai-lock/ai-lock-messages";
import { radius, size, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { SkeletonBlock } from "../ui/skeleton-block";
import { NotificationGroup } from "./notification-group";
import { SettingsGuide } from "./settings-guide";
import {
  CARB_FAT_FOOTER,
  DISLIKED_FOOTER,
  STANDARD_FOOTER,
  STAPLE_FOOTER,
} from "./settings-messages";

/** 상시 재고 뼈대의 칸 수 (5.5: 해제할 수 없는 5개 + 단백질 파우더 + 추가 칸) */
const STAPLE_ROWS = 7;

/**
 * 설정 로딩 (docs/design-v2.md 5.5): 머리말·꼬리말·안내 상자(고정 문구)는 바로 보이고, 칸 자리만 뼈대다.
 * 영양 기준 2칸(88), 탄수화물·지방 2칸(88), 치팅밀 2칸(88), 싫어하는 재료 칸(88), 저장 단추(50, radius.control),
 * 상시 재고 7칸(308). 묶음 자리는 radius.group. 알림 묶음은 기기에서 바로 읽으므로 뼈대 없이 그린다.
 * AI 잠금 묶음은 칸 자리만 뼈대다: 잠김 2칸(88), 풀림 1칸(44). 잠금 상태는 기기에서 바로 알아 꼬리말을 그린다 (14.3, 14.5).
 */
export function SettingsSkeleton() {
  const unlocked = useAiLock().unlockKey !== null;
  return (
    <View testID="settings-skeleton">
      <FormGroup
        header="하루 영양 기준"
        footer={STANDARD_FOOTER}
        skeletonHeight={size.row * 2}
      />
      <FormGroup
        header="탄수화물·지방 참고값"
        footer={CARB_FAT_FOOTER}
        skeletonHeight={size.row * 2}
      />
      <FormGroup header="치팅밀" skeletonHeight={size.row * 2} />
      <FormGroup
        header="싫어하는 재료"
        footer={DISLIKED_FOOTER}
        skeletonHeight={size.row * 2}
      />
      <SettingsGuide />
      <View style={styles.save}>
        <SkeletonBlock
          width="100%"
          height={size.buttonLarge}
          borderRadius={radius.control}
        />
      </View>
      <FormGroup
        header="상시 재고 품목"
        footer={STAPLE_FOOTER}
        skeletonHeight={size.row * STAPLE_ROWS}
      />
      {/* 권한은 기기에서 바로 읽으므로 뼈대 없이 그린다 (5.5) */}
      <NotificationGroup />
      <FormGroup
        header={AI_LOCK_HEADER}
        footer={unlocked ? UNLOCKED_FOOTER : LOCKED_FOOTER}
        skeletonHeight={size.row * (unlocked ? 1 : 2)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  save: { marginTop: space.md, paddingHorizontal: space.md },
});
