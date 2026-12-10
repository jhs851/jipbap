import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../theme/use-colors";
import { SheetCloseButton } from "../ui/sheet-close-button";
import { SheetHeader } from "../ui/sheet-header";

type CartRunHeaderProps = {
  title: string;
  /** 오른쪽 xmark (단계마다 있고 없음, design-v3 54.4 표). 없으면 자리도 없다 */
  close?: { onPress: () => void; accessibilityLabel?: string };
};

/**
 * 담는 화면(전체 화면 모달)의 머리 (design-v3 54.4): 위 안전 영역 + 33.2-1 시트 머리 값, 아래 끝 `line` 구분선은 늘 있다
 * (아래가 웹뷰라 경계가 필요하다). 모달이 열리면 VoiceOver 초점은 머리 제목(54.11).
 */
export function CartRunHeader({ title, close }: CartRunHeaderProps) {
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
      style={{ paddingTop: insets.top, backgroundColor: colors.surface }}
    >
      <SheetHeader
        title={title}
        scrolled
        trailing={
          close === undefined ? undefined : (
            <SheetCloseButton
              disabled={false}
              onPress={close.onPress}
              accessibilityLabel={close.accessibilityLabel}
            />
          )
        }
      />
    </View>
  );
}
