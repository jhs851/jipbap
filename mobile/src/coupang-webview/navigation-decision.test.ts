import { NAVIGATION_CASES } from "./navigation-cases";
import { decideNavigation } from "./navigation-decision";

describe("F3-46 4번: 웹뷰 이동 판정 표", () => {
  it.each(NAVIGATION_CASES)("$note — $url (메인 $isTopFrame)", (testCase) => {
    expect(
      decideNavigation({ url: testCase.url, isTopFrame: testCase.isTopFrame }),
    ).toEqual(testCase.expected);
  });

  it("저장 웹뷰를 위한 예외 허락 목록이 없다 — 결제 중 쿠팡 밖·앱 스킴은 담기와 같이 취소 (F3-51 3-1번, 398행)", () => {
    // 판정 함수는 웹뷰 종류(담기·저장)를 받지 않는다. 같은 주소는 늘 같은 답이다.
    expect(decideNavigation.length).toBe(1);
    expect(
      decideNavigation({
        url: "https://pay.card-company.example/auth",
        isTopFrame: true,
      }),
    ).toEqual({ kind: "cancel", reason: "outside-coupang" });
    expect(
      decideNavigation({ url: "ispmobile://pay?x=1", isTopFrame: true }),
    ).toEqual({ kind: "cancel", reason: "other-scheme" });
  });
});
