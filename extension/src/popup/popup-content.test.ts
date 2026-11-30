import { describe, expect, it } from "vitest";
import { popupContentFor } from "./popup-content.ts";

describe("design-v2 20.9·20.13-1: 작은 창의 글", () => {
  it("못 붙임", () => {
    expect(popupContentFor("failed")).toMatchObject({
      title: "쿠팡 화면에 목록을 붙이지 못했습니다",
      action: null,
    });
  });
  it("숨기는 화면", () => {
    expect(popupContentFor("hidden")).toMatchObject({
      title: "이 화면에서는 목록을 숨깁니다",
      action: null,
    });
  });
  it("쿠팡 탭인데 목록이 아직 붙지 않음: 새로 고치기 (20.13-1 ①)", () => {
    expect(popupContentFor("needs-reload")).toMatchObject({
      title: "이 탭을 새로 고쳐 주세요",
      action: "reload-tab",
    });
  });
  it("쿠팡이 아닌 탭: 쿠팡 열기", () => {
    expect(popupContentFor("not-coupang")).toMatchObject({
      title: "쿠팡에서 보입니다",
      action: "open-coupang",
    });
  });
});
