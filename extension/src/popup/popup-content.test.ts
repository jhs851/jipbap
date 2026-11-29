import { describe, expect, it } from "vitest";
import { popupContentFor } from "./popup-content.ts";

describe("design-v2 20.9: 작은 창의 글", () => {
  it("못 붙임", () => {
    expect(popupContentFor("failed")).toMatchObject({
      title: "쿠팡 화면에 목록을 붙이지 못했습니다",
      openCoupang: false,
    });
  });
  it("숨기는 화면", () => {
    expect(popupContentFor("hidden")).toMatchObject({
      title: "이 화면에서는 목록을 숨깁니다",
      openCoupang: false,
    });
  });
  it("쿠팡이 아닌 탭: 쿠팡 열기", () => {
    expect(popupContentFor("not-coupang")).toMatchObject({
      title: "쿠팡에서 보입니다",
      openCoupang: true,
    });
  });
});
