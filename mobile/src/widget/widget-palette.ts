import { color } from "../theme/tokens";
import type { WidgetPalette } from "./today-widget-props";

function paletteOf(scheme: keyof typeof color): WidgetPalette {
  const { surface, ink, inkMuted, ok, warn } = color[scheme];
  return { surface, ink, inkMuted, ok, warn };
}

/** 위젯 색 (docs/design-v2.md 10.6: 바탕 surface, 글자 ink·inkMuted·상태색, 1.4의 두 벌) */
export const widgetPalette = {
  light: paletteOf("light"),
  dark: paletteOf("dark"),
};
