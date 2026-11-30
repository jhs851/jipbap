/**
 * 키보드 위 완료 막대의 "칸 자리에 남는 뷰" (심바 실기기 버그, 2026-12-01).
 *
 * InputAccessoryView는 키보드 위로 옮겨 그리는 내용과 별도로, 그려진 자리(숫자 칸 안, 절대 위치·폭 전체)에 자기 네이티브 뷰를 남긴다.
 * 막대 바탕(backgroundColor)이 그 뷰에도 칠해져, 레시피 수정 폼을 다시 열어 네이티브 뷰가 재사용되면 숫자 칸 위가 회색 띠로 덮였다.
 * 그 뷰는 투명해야 한다(opacity 0: 보이지 않고 누름도 받지 않는다). 키보드 위 막대의 바탕색(레일까지 꽉 채움)은 duo-rail.test가 본다.
 */
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { NumberInputRow } from "./number-input-row";

type Node = {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[] | null;
};

function findAccessories(node: unknown, found: Node[] = []): Node[] {
  if (typeof node !== "object" || node === null) return found;
  if (Array.isArray(node)) {
    for (const child of node) findAccessories(child, found);
    return found;
  }
  const current = node as Node;
  if (current.type.includes("InputAccessory")) found.push(current);
  for (const child of current.children ?? []) findAccessories(child, found);
  return found;
}

describe("숫자 칸의 완료 막대: 칸 자리에 남는 뷰는 보이지 않는다", () => {
  it("막대 바탕색은 그대로 두고, 칸 자리의 뷰는 투명하다 (숫자 칸을 회색으로 덮지 않는다)", async () => {
    await render(
      <>
        <NumberInputRow
          label="칼로리"
          value="650"
          onChangeText={() => {}}
          unit="kcal"
        />
        <NumberInputRow
          label="단백질"
          value="53"
          onChangeText={() => {}}
          unit="g"
        />
      </>,
    );
    const accessories = findAccessories(screen.toJSON());
    expect(accessories).toHaveLength(2);
    for (const accessory of accessories) {
      expect(accessory.props.backgroundColor).toBeDefined();
      expect(StyleSheet.flatten(accessory.props.style as never)).toMatchObject({
        opacity: 0,
      });
    }
    expect(screen.getByText("칼로리")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("650")).toBeOnTheScreen();
  });
});
