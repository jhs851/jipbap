import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";
import { SheetCloseButton } from "../ui/sheet-close-button";
import { SheetHeader } from "../ui/sheet-header";

type CartRunHeaderProps = {
  title: string;
  /** 오른쪽 xmark (단계마다 있고 없음, design-v3 54.4 표). 없으면 자리도 없다 */
  close?: {
    onPress: () => void;
    accessibilityLabel?: string;
    /** 누를 수 없는 모양 (저장 중, design-v3 55.3) */
    disabled?: boolean;
  };
  /** 왼쪽 `chevron.left` (저장 화면에서 웹뷰가 뒤로 갈 수 있을 때만, 55.3) */
  back?: { onPress: () => void; disabled: boolean };
};

/**
 * 담는 화면(전체 화면 모달)의 머리 (design-v3 54.4): 위 안전 영역 + 33.2-1 시트 머리 값, 아래 끝 `line` 구분선은 늘 있다
 * (아래가 웹뷰라 경계가 필요하다). 모달이 열리면 VoiceOver 초점은 머리 제목(54.11). 좌우는 안전 영역 안쪽.
 */
export function CartRunHeader({ title, close, back }: CartRunHeaderProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const holder = useRef<HostInstance>(null);

  useEffect(() => {
    const handle = findNodeHandle(holder.current);
    if (typeof handle === "number")
      AccessibilityInfo.setAccessibilityFocus(handle);
  }, []);

  return (
    <View
      ref={holder}
      testID="cart-run-header"
      style={{
        paddingTop: insets.top,
        // 좌우 안전 영역 안쪽 (Duo 레일이 xmark를 덮지 않게, design-v2 1.16, stack-v2 E.15.18 (나)). 바탕은 창 폭 전체
        paddingLeft: insets.left,
        paddingRight: insets.right,
        backgroundColor: colors.surface,
      }}
    >
      <SheetHeader
        title={title}
        scrolled
        leading={
          back === undefined ? undefined : (
            <FadePressable
              accessibilityRole="button"
              accessibilityLabel="쿠팡 화면 뒤로"
              accessibilityState={{ disabled: back.disabled }}
              disabled={back.disabled}
              onPress={back.onPress}
              style={styles.back}
            >
              <SfSymbol
                name="chevron.left"
                size={size.iconButton}
                color={back.disabled ? colors.inkDisabled : colors.accent}
              />
            </FadePressable>
          )
        }
        trailing={
          close === undefined ? undefined : (
            <SheetCloseButton
              disabled={close.disabled ?? false}
              onPress={close.onPress}
              accessibilityLabel={close.accessibilityLabel}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
