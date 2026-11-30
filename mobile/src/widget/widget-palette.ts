import { color } from "../theme/tokens";
import type { WidgetPalette } from "./today-widget-props";

function paletteOf(scheme: keyof typeof color): WidgetPalette {
  const { surface, ink, inkMuted } = color[scheme];
  return { surface, ink, inkMuted };
}

/** 위젯 색 (docs/design-v2.md 10.6: 바탕 surface, 글자 ink·inkMuted, 1.4의 두 벌. 상태색은 10.11부터 쓰지 않는다) */
export const widgetPalette = {
  light: paletteOf("light"),
  dark: paletteOf("dark"),
};
