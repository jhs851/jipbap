/**
 * 품목 줄이 쓰는 동작과 "지금 열린 것"(메뉴·저장 칸·지우기 확인은 한 번에 하나, design-v2 20.6).
 * 판 → 목록 → 묶음 → 줄로 내려가는 값이 많아 props로 넘기지 않고 이 컨텍스트로 준다. 판(ShoppingPanel)이 채운다.
 */
import { createContext, useContext } from "react";
import type { RemoveProductResult, SaveProductResult } from "../messages.ts";

/** 한 줄 아래에 열린 것 */
export type ActiveRow =
  | { ingredientId: number; mode: "menu" }
  | { ingredientId: number; mode: "save" }
  | { ingredientId: number; mode: "remove" };

export type ItemActions = {
  weekStart: string;
  opened: readonly number[];
  active: ActiveRow | null;
  setActive: (active: ActiveRow | null) => void;
  openItem: (ingredientId: number) => void;
  openSearch: (ingredientId: number) => void;
  saveProduct: (
    ingredientId: number,
    unitAmount: number | null,
  ) => Promise<SaveProductResult>;
  removeProduct: (ingredientId: number) => Promise<RemoveProductResult>;
};

export const ItemActionsContext = createContext<ItemActions | null>(null);

export function useItemActions(): ItemActions {
  const value = useContext(ItemActionsContext);
  if (value === null) throw new Error("ItemActionsContext 안에서만 쓴다");
  return value;
}
